import { randomBytes } from "node:crypto";
import { prisma } from "@/server/db/prisma";
import { IncidentKind, Role } from "@/server/db/types";
import type {
  IssuePayload,
  PlantConfigInput,
  SaveIncidentInput,
} from "@/lib/schemas/core";
import { getPlantCatalogs } from "@/server/domain/plant/catalogs";
import { DomainHttpError } from "@/server/http/errors";

export interface IncidentEventView {
  id: string;
  issue_id: string;
  supersedes: string[];
  reported_by: string;
  author_id: string;
  recorded_at: string;
  issue: IssuePayload;
}

export interface IncidentRecordView {
  issue_id: string;
  leaves: IncidentEventView[];
  history: IncidentEventView[];
  can_correct: boolean;
}

export interface IncidentsOverviewView {
  records: IncidentRecordView[];
  legacy: Record<string, unknown>[];
  catalogs: PlantConfigInput;
}

function validateDatesOrder(occurrenceDate: string, targetDueDate: string): void {
  const end = targetDueDate || occurrenceDate;
  if (end < occurrenceDate) {
    throw new DomainHttpError(
      400,
      "La fecha compromiso no puede ser anterior a la fecha de ocurrencia.",
    );
  }
}

export async function getIncidentsOverview(
  userId: string,
  role: Role,
): Promise<IncidentsOverviewView> {
  const [{ config: catalogs }, events] = await Promise.all([
    getPlantCatalogs(role),
    prisma.incidentEvent.findMany({
      include: {
        supersedes: { select: { supersededEventId: true } },
        supersededBy: { select: { eventId: true } },
      },
      orderBy: [{ recordedAt: "asc" }, { id: "asc" }],
    }),
  ]);

  const byIssue = new Map<string, typeof events>();
  for (const ev of events) {
    const list = byIssue.get(ev.issueId) ?? [];
    list.push(ev);
    byIssue.set(ev.issueId, list);
  }

  const records: IncidentRecordView[] = [];
  for (const [issueId, list] of byIssue.entries()) {
    const mapped: IncidentEventView[] = list.map((ev) => ({
      id: ev.id,
      issue_id: ev.issueId,
      supersedes: ev.supersedes.map((s) => s.supersededEventId),
      reported_by: ev.reportedBy,
      author_id: ev.authorId,
      recorded_at: ev.recordedAt.toISOString(),
      issue: ev.payload as IssuePayload,
    }));

    const leaves = list
      .filter((ev) => ev.supersededBy.length === 0)
      .map((ev) => mapped.find((m) => m.id === ev.id)!);

    const canCorrect =
      role === Role.supervisor ||
      role === Role.admin ||
      list.some((ev) => ev.authorId === userId);

    records.push({
      issue_id: issueId,
      leaves,
      history: mapped,
      can_correct: canCorrect,
    });
  }

  return {
    records,
    legacy: [],
    catalogs,
  };
}

export async function saveIncident(
  userId: string,
  userName: string,
  role: Role,
  input: SaveIncidentInput,
): Promise<IncidentsOverviewView> {
  validateDatesOrder(input.issue.occurrence_date, input.issue.target_due_date);

  const existingByReq = await prisma.incidentEvent.findUnique({
    where: { requestId: input.request_id },
  });
  if (existingByReq) {
    return getIncidentsOverview(userId, role);
  }

  const issueId = input.issue_id ?? `issue_${randomBytes(8).toString("hex")}`;
  const eventId = `evt_${randomBytes(12).toString("hex")}`;

  await prisma.$transaction(async (tx) => {
    if (input.issue_id) {
      const existingEvents = await tx.incidentEvent.findMany({
        where: { issueId },
        select: { id: true, authorId: true },
      });
      if (existingEvents.length === 0) {
        throw new DomainHttpError(404, "Incidencia no encontrada.");
      }
      if (
        role !== Role.supervisor &&
        role !== Role.admin &&
        !existingEvents.some((e) => e.authorId === userId)
      ) {
        throw new DomainHttpError(
          403,
          "Solo el autor o Supervisor puede corregir esta incidencia.",
        );
      }
      const validIds = new Set(existingEvents.map((e) => e.id));
      for (const supId of input.supersedes) {
        if (!validIds.has(supId)) {
          throw new DomainHttpError(
            400,
            "Referencia de evento previo inválida para esta incidencia.",
          );
        }
      }
    } else if (input.supersedes.length > 0) {
      throw new DomainHttpError(
        400,
        "Una incidencia nueva no puede reemplazar eventos previos.",
      );
    }

    await tx.incidentEvent.create({
      data: {
        id: eventId,
        requestId: input.request_id,
        issueId,
        kind: IncidentKind.general_issue,
        authorId: userId,
        reportedBy: userName,
        payload: input.issue,
      },
    });

    if (input.supersedes.length > 0) {
      await tx.incidentSupersedes.createMany({
        data: input.supersedes.map((supId) => ({
          eventId,
          supersededEventId: supId,
        })),
      });
    }
  });

  return getIncidentsOverview(userId, role);
}

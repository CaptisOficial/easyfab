import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/server/db/prisma";
import {
  AttachmentScope,
  ResultsAction,
  ResultsActivityStatus,
  ResultsReviewStatus,
  Role,
  UserStatus,
} from "@/server/db/types";
import type {
  ResultsActivity,
  ResultsCommitment,
  ResultsCriterionResult,
  ResultsDeliverable,
} from "@/lib/project-results.generated";
import type {
  OperationsActivityInput,
  OperationsActivityRevisionInput,
  OperationsBlockerInput,
  OperationsClosureInput,
  OperationsCommitmentInput,
  OperationsConflict,
  OperationsDetail,
  OperationsHistoryEntry,
  OperationsResolveInput,
  OperationsReviewInput,
} from "@/lib/project-results-operations.generated";
import { DomainHttpError } from "@/server/http/errors";
import { getProjectDetail } from "@/server/domain/projects/service";
import { storeAttachment } from "@/server/storage/attachments";
import { getProjectResultsCapabilities } from "./capabilities";
import {
  validateActivityState,
  validateCommitmentDraft,
  validateDependencyGraph,
} from "./validation";

function revHash(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload) + randomBytes(8).toString("hex"))
    .digest("hex");
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function findStreamLeaves<T extends { revision: string }>(
  items: T[],
  parents: { revision: string; parentRevision: string; stream: string }[],
  stream: string,
): T[] {
  const parentSet = new Set(
    parents.filter((p) => p.stream === stream).map((p) => p.parentRevision),
  );
  return items.filter((item) => !parentSet.has(item.revision));
}

async function ensureSoleSupervisor(userId: string, role: Role): Promise<void> {
  if (role !== Role.supervisor) {
    throw new DomainHttpError(
      403,
      "Operación exclusiva de la cuenta Supervisor única activa.",
    );
  }
  const activeSups = await prisma.user.findMany({
    where: { role: Role.supervisor, status: UserStatus.active },
    select: { id: true },
  });
  if (activeSups.length !== 1 || activeSups[0]?.id !== userId) {
    throw new DomainHttpError(
      403,
      "Se requiere una única cuenta Supervisor activa.",
    );
  }
}

export async function getResultsDetail(
  projectId: string,
  userId: string,
  role: Role,
): Promise<OperationsDetail> {
  const [legacyDetail, capabilities, rp] = await Promise.all([
    getProjectDetail(projectId, userId, role),
    getProjectResultsCapabilities(projectId, userId, role),
    prisma.resultsProject.findUnique({
      where: { projectId },
      include: {
        revisionParents: true,
        commitments: { orderBy: [{ recordedAt: "asc" }, { revision: "asc" }] },
        activityRevisions: { orderBy: [{ recordedAt: "asc" }, { revision: "asc" }] },
        blockers: { orderBy: [{ recordedAt: "asc" }, { revision: "asc" }] },
        reviews: { orderBy: [{ recordedAt: "asc" }, { revision: "asc" }] },
        closures: { orderBy: [{ recordedAt: "asc" }, { revision: "asc" }] },
        partsScheduleSnapshots: {
          include: { items: { orderBy: { sourceRow: "asc" } } },
          orderBy: [{ recordedAt: "asc" }, { revision: "asc" }],
        },
      },
    }),
  ]);

  if (!rp) {
    return {
      project: legacyDetail.project,
      commitment: null,
      baseline: null,
      activities: [],
      blockers: [],
      reviews: [],
      closure: null,
      parts_schedule: null,
      capabilities,
      history: [],
      conflicts: [],
      legacy_entries: legacyDetail.entries,
      plan_issues: [],
    };
  }

  const parents = rp.revisionParents;
  const conflicts: OperationsConflict[] = [];
  const history: OperationsHistoryEntry[] = [];

  const toCommitmentDomain = (c: (typeof rp.commitments)[number]): ResultsCommitment => ({
    revision: c.revision,
    final_outcome: c.finalOutcome,
    scope: c.scope,
    start_date: isoDate(c.startDate),
    target_date: isoDate(c.targetDate),
    engineer_ids: c.engineerIds,
    deliverables: c.deliverables as unknown as ResultsDeliverable[],
  });

  for (const c of rp.commitments) {
    history.push({
      revision: c.revision,
      stream: "commitment",
      author_id: c.authorId,
      recorded_at: c.recordedAt.toISOString(),
      action: c.action,
      summary: c.comment || "Compromiso actualizado",
    });
  }

  const commitLeaves = findStreamLeaves(rp.commitments, parents, "commitment");
  if (commitLeaves.length > 1) {
    conflicts.push({
      stream: "commitment",
      revisions: commitLeaves.map((c) => ({
        revision: c.revision,
        author_id: c.authorId,
        recorded_at: c.recordedAt.toISOString(),
        summary: c.comment || c.finalOutcome,
      })),
    });
  }
  const latestCommitmentRow =
    commitLeaves[commitLeaves.length - 1] ??
    rp.commitments[rp.commitments.length - 1] ??
    null;
  const baselineRow = rp.commitments[0] ?? null;

  // Activities grouped by activityId
  const actGroups = new Map<string, typeof rp.activityRevisions>();
  for (const a of rp.activityRevisions) {
    const arr = actGroups.get(a.activityId) ?? [];
    arr.push(a);
    actGroups.set(a.activityId, arr);
    history.push({
      revision: a.revision,
      stream: `activity:${a.activityId}`,
      author_id: a.editedById,
      recorded_at: a.recordedAt.toISOString(),
      action: a.action,
      summary: a.title,
    });
  }
  const activities: OperationsDetail["activities"] = [];
  for (const [actId, list] of actGroups.entries()) {
    const stream = `activity:${actId}`;
    const leaves = findStreamLeaves(list, parents, stream);
    if (leaves.length > 1) {
      conflicts.push({
        stream,
        revisions: leaves.map((l) => ({
          revision: l.revision,
          author_id: l.editedById,
          recorded_at: l.recordedAt.toISOString(),
          summary: `${l.title} (${l.progress}%)`,
        })),
      });
    }
    const chosen = leaves[leaves.length - 1] ?? list[list.length - 1]!;
    activities.push({
      revision: chosen.revision,
      created_by: chosen.createdById,
      edited_by: chosen.editedById,
      recorded_at: chosen.recordedAt.toISOString(),
      activity: {
        id: chosen.activityId,
        deliverable_id: chosen.deliverableId,
        title: chosen.title,
        responsible_id: chosen.responsibleId,
        forecast_start: isoDate(chosen.forecastStart),
        forecast_due: isoDate(chosen.forecastDue),
        dependency_ids: chosen.dependencyIds,
        status: chosen.status,
        progress: chosen.progress as ResultsActivity["progress"],
        at_risk: chosen.atRisk,
        hours_spent:
          chosen.hoursSpent !== null ? Number(chosen.hoursSpent) : null,
        note: chosen.note,
      },
      evidence:
        (chosen.evidence as unknown as OperationsDetail["activities"][number]["evidence"]) ??
        [],
    });
  }

  // Blockers grouped by blockerId
  const blockerGroups = new Map<string, typeof rp.blockers>();
  for (const b of rp.blockers) {
    const arr = blockerGroups.get(b.blockerId) ?? [];
    arr.push(b);
    blockerGroups.set(b.blockerId, arr);
    history.push({
      revision: b.revision,
      stream: `blocker:${b.blockerId}`,
      author_id: b.editedById,
      recorded_at: b.recordedAt.toISOString(),
      action: b.action,
      summary: b.reason,
    });
  }
  const blockers: OperationsDetail["blockers"] = [];
  for (const [bId, list] of blockerGroups.entries()) {
    const stream = `blocker:${bId}`;
    const leaves = findStreamLeaves(list, parents, stream);
    if (leaves.length > 1) {
      conflicts.push({
        stream,
        revisions: leaves.map((l) => ({
          revision: l.revision,
          author_id: l.editedById,
          recorded_at: l.recordedAt.toISOString(),
          summary: l.reason,
        })),
      });
    }
    const chosen = leaves[leaves.length - 1] ?? list[list.length - 1]!;
    blockers.push({
      revision: chosen.revision,
      reported_by: chosen.reportedById,
      edited_by: chosen.editedById,
      recorded_at: chosen.recordedAt.toISOString(),
      blocker: {
        id: chosen.blockerId,
        activity_id: chosen.activityId,
        reason: chosen.reason,
        help_needed: chosen.helpNeeded,
        reported_at: chosen.reportedAt.toISOString(),
        first_attention_at: chosen.firstAttentionAt
          ? chosen.firstAttentionAt.toISOString()
          : null,
        resolved_at: chosen.resolvedAt ? chosen.resolvedAt.toISOString() : null,
        resolution_note: chosen.resolutionNote,
      },
    });
  }

  // Reviews grouped by deliverableId
  const reviewGroups = new Map<string, typeof rp.reviews>();
  for (const r of rp.reviews) {
    const arr = reviewGroups.get(r.deliverableId) ?? [];
    arr.push(r);
    reviewGroups.set(r.deliverableId, arr);
    history.push({
      revision: r.revision,
      stream: `review:${r.deliverableId}`,
      author_id: r.authorId,
      recorded_at: r.recordedAt.toISOString(),
      action: r.action,
      summary: `${r.deliverableId}: ${r.status}`,
    });
  }
  const reviews: OperationsDetail["reviews"] = [];
  for (const [dId, list] of reviewGroups.entries()) {
    const stream = `review:${dId}`;
    const leaves = findStreamLeaves(list, parents, stream);
    if (leaves.length > 1) {
      conflicts.push({
        stream,
        revisions: leaves.map((l) => ({
          revision: l.revision,
          author_id: l.authorId,
          recorded_at: l.recordedAt.toISOString(),
          summary: l.status,
        })),
      });
    }
    const chosen = leaves[leaves.length - 1] ?? list[list.length - 1]!;
    reviews.push({
      revision: chosen.revision,
      deliverable_id: chosen.deliverableId,
      commitment_revision: chosen.commitmentRevision,
      status: chosen.status,
      submission: chosen.submission as OperationsDetail["reviews"][number]["submission"],
      decision: chosen.decision as OperationsDetail["reviews"][number]["decision"],
    });
  }

  // Closure
  const closureLeaves = findStreamLeaves(rp.closures, parents, "closure");
  if (closureLeaves.length > 1) {
    conflicts.push({
      stream: "closure",
      revisions: closureLeaves.map((l) => ({
        revision: l.revision,
        author_id: l.authorId,
        recorded_at: l.recordedAt.toISOString(),
        summary: l.closed ? "closed" : "reopened",
      })),
    });
  }
  const latestClosure =
    closureLeaves[closureLeaves.length - 1] ??
    rp.closures[rp.closures.length - 1] ??
    null;

  // Parts schedule
  const partsLeaves = findStreamLeaves(
    rp.partsScheduleSnapshots,
    parents,
    "parts_schedule",
  );
  const latestParts =
    partsLeaves[partsLeaves.length - 1] ??
    rp.partsScheduleSnapshots[rp.partsScheduleSnapshots.length - 1] ??
    null;

  let planIssues: string[] = [];
  try {
    planIssues = validateDependencyGraph(activities.map((a) => a.activity));
  } catch {
    planIssues = [];
  }

  history.sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));

  const commitment = latestCommitmentRow
    ? toCommitmentDomain(latestCommitmentRow)
    : null;
  const projectProjected = commitment
    ? {
        ...legacyDetail.project,
        start_date: commitment.start_date,
        target_date: commitment.target_date,
        engineer_ids: commitment.engineer_ids,
        status: (latestClosure?.closed
          ? "Completed"
          : activities.some((a) => a.activity.progress > 0)
            ? "In Progress"
            : legacyDetail.project.status) as OperationsDetail["project"]["status"],
      }
    : legacyDetail.project;

  return {
    project: projectProjected,
    commitment,
    baseline: baselineRow ? toCommitmentDomain(baselineRow) : null,
    activities,
    blockers,
    reviews,
    closure: latestClosure
      ? {
          revision: latestClosure.revision,
          closed: latestClosure.closed,
          commitment_revision: latestClosure.commitmentRevision,
          recorded_at: latestClosure.recordedAt.toISOString(),
          author_id: latestClosure.authorId,
          comment: latestClosure.comment,
        }
      : null,
    parts_schedule: latestParts
      ? {
          revision: latestParts.revision,
          edited_by: latestParts.editedById,
          recorded_at: latestParts.recordedAt.toISOString(),
          schedule: {
            source: {
              file_name: latestParts.sourceFileName,
              sheet_name: latestParts.sourceSheetName,
              snapshot_date: latestParts.sourceSnapshotDate
                ? isoDate(latestParts.sourceSnapshotDate)
                : null,
              profile: latestParts.sourceProfile,
            },
            stage_definitions: latestParts.stageDefinitions as never,
            attribute_definitions: latestParts.attributeDefinitions as never,
            parts: latestParts.items.map((it) => ({
              id: it.partId,
              part_number: it.partNumber,
              name: it.name,
              model: it.model,
              source_row: it.sourceRow,
              attributes: it.attributes as never,
              milestones: it.milestones as never,
              photo: it.photo as never,
            })),
          },
        }
      : null,
    capabilities,
    history,
    conflicts,
    legacy_entries: legacyDetail.entries,
    plan_issues: planIssues,
  };
}

export async function saveResultsCommitment(
  userId: string,
  role: Role,
  input: OperationsCommitmentInput,
): Promise<OperationsDetail> {
  await ensureSoleSupervisor(userId, role);
  validateCommitmentDraft(input.commitment);

  const validEngineers = await prisma.user.findMany({
    where: {
      id: { in: input.commitment.engineer_ids },
      role: Role.engineer,
      status: UserStatus.active,
    },
    select: { id: true },
  });
  if (validEngineers.length !== input.commitment.engineer_ids.length) {
    throw new DomainHttpError(
      400,
      "Todos los asignados deben ser ingenieros activos.",
    );
  }

  await prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: input.project_id },
      include: { resultsProject: true },
    });
    if (!project) {
      throw new DomainHttpError(404, "Proyecto no encontrado.");
    }

    if (!project.resultsProject) {
      await tx.project.update({
        where: { id: project.id },
        data: { resultsMode: true },
      });
      await tx.resultsProject.create({
        data: {
          projectId: project.id,
          version: 1,
          activatedById: userId,
        },
      });
    }

    const existingCommits = await tx.resultsCommitment.findMany({
      where: { projectId: project.id },
      select: { revision: true },
    });
    const parents = await tx.resultsRevisionParent.findMany({
      where: { projectId: project.id, stream: "commitment" },
    });
    const leaves = findStreamLeaves(existingCommits, parents, "commitment");
    const expected = input.expected_revision;
    if (expected === null && leaves.length > 0) {
      throw new DomainHttpError(
        409,
        "El compromiso ya existe. Recarga antes de modificarlo.",
      );
    }
    if (
      expected !== null &&
      (leaves.length !== 1 || leaves[0]?.revision !== expected)
    ) {
      throw new DomainHttpError(
        409,
        "El compromiso cambió concurrentemente. Recarga antes de guardar.",
      );
    }

    const revision = revHash({ projectId: project.id, commitment: input.commitment });
    await tx.resultsCommitment.create({
      data: {
        revision,
        projectId: project.id,
        finalOutcome: input.commitment.final_outcome.trim(),
        scope: input.commitment.scope.trim(),
        startDate: new Date(`${input.commitment.start_date}T00:00:00.000Z`),
        targetDate: new Date(`${input.commitment.target_date}T00:00:00.000Z`),
        engineerIds: input.commitment.engineer_ids,
        deliverables: input.commitment.deliverables as never,
        authorId: userId,
        authorRole: role,
        action: expected
          ? ResultsAction.change_commitment
          : ResultsAction.activate,
        comment: input.change_reason.trim(),
        baseCommitment: expected ?? revision,
      },
    });
    if (expected) {
      await tx.resultsRevisionParent.create({
        data: {
          revision,
          parentRevision: expected,
          projectId: project.id,
          stream: "commitment",
        },
      });
    }
    await tx.resultsProject.update({
      where: { projectId: project.id },
      data: { currentCommitmentRevision: revision },
    });
  });

  return getResultsDetail(input.project_id, userId, role);
}

export async function saveResultsActivity(
  userId: string,
  role: Role,
  input: OperationsActivityInput,
  extraEvidenceIds?: string[],
): Promise<OperationsDetail> {
  const detailBefore = await getResultsDetail(input.project_id, userId, role);
  if (!detailBefore.capabilities.can_plan_activities || !detailBefore.commitment) {
    throw new DomainHttpError(
      403,
      "No tienes permisos para editar actividades en este proyecto DoD.",
    );
  }
  validateActivityState(input.activity, detailBefore.commitment);

  // Validar grafo completo de actividades con el cambio propuesto
  const nextActivities = detailBefore.activities
    .filter((a) => a.activity.id !== input.activity.id)
    .map((a) => a.activity)
    .concat([input.activity]);
  validateDependencyGraph(nextActivities);

  const stream = `activity:${input.activity.id}`;
  await prisma.$transaction(async (tx) => {
    const existing = await tx.resultsActivityRevision.findMany({
      where: { projectId: input.project_id, activityId: input.activity.id },
      orderBy: { recordedAt: "asc" },
    });
    const parents = await tx.resultsRevisionParent.findMany({
      where: { projectId: input.project_id, stream },
    });
    const leaves = findStreamLeaves(existing, parents, stream);
    if (input.expected_revision === null && leaves.length > 0) {
      throw new DomainHttpError(409, "La actividad ya existe. Recarga.");
    }
    if (
      input.expected_revision !== null &&
      (leaves.length !== 1 || leaves[0]?.revision !== input.expected_revision)
    ) {
      throw new DomainHttpError(
        409,
        "La actividad cambió concurrentemente. Recarga antes de guardar.",
      );
    }

    const prevEvidenceIds = leaves[0]?.evidenceIds ?? [];
    const mergedEvidenceIds = extraEvidenceIds
      ? [...new Set([...prevEvidenceIds, ...extraEvidenceIds])]
      : prevEvidenceIds;

    const atts = mergedEvidenceIds.length
      ? await tx.attachment.findMany({
          where: { id: { in: mergedEvidenceIds } },
        })
      : [];

    const revision = revHash({
      projectId: input.project_id,
      activity: input.activity,
      evidenceIds: mergedEvidenceIds,
    });
    await tx.resultsActivityRevision.create({
      data: {
        revision,
        projectId: input.project_id,
        activityId: input.activity.id,
        deliverableId: input.activity.deliverable_id,
        title: input.activity.title.trim(),
        responsibleId: input.activity.responsible_id,
        createdById: existing[0]?.createdById ?? userId,
        editedById: userId,
        forecastStart: new Date(`${input.activity.forecast_start}T00:00:00.000Z`),
        forecastDue: new Date(`${input.activity.forecast_due}T00:00:00.000Z`),
        dependencyIds: input.activity.dependency_ids,
        status: input.activity.status as ResultsActivityStatus,
        progress: input.activity.progress,
        atRisk: input.activity.at_risk,
        hoursSpent: input.activity.hours_spent,
        note: input.activity.note,
        evidenceIds: mergedEvidenceIds,
        evidence: atts.map((e) => ({
          id: e.id,
          name: e.originalName,
          relative_path: e.storageKey,
          sha256: e.sha256,
          size: e.sizeBytes,
        })) as never,
        baseCommitment: detailBefore.commitment!.revision,
        action: ResultsAction.save_activity,
        comment: "",
      },
    });
    if (input.expected_revision) {
      await tx.resultsRevisionParent.create({
        data: {
          revision,
          parentRevision: input.expected_revision,
          projectId: input.project_id,
          stream,
        },
      });
    }
  });

  return getResultsDetail(input.project_id, userId, role);
}

export async function attachResultsEvidence(params: {
  userId: string;
  role: Role;
  projectId: string;
  activityId: string;
  expectedRevision: string;
  fileName: string;
  bytes: Uint8Array;
}): Promise<OperationsDetail> {
  const detail = await getResultsDetail(
    params.projectId,
    params.userId,
    params.role,
  );
  if (!detail.capabilities.can_plan_activities) {
    throw new DomainHttpError(403, "No puedes adjuntar evidencias aquí.");
  }
  const entry = detail.activities.find(
    (a) => a.activity.id === params.activityId,
  );
  if (!entry) {
    throw new DomainHttpError(404, "Actividad no encontrada.");
  }
  if (entry.revision !== params.expectedRevision) {
    throw new DomainHttpError(
      409,
      "La actividad cambió antes de adjuntar la evidencia.",
    );
  }
  const stored = await storeAttachment({
    fileName: params.fileName,
    bytes: params.bytes,
    scopeType: AttachmentScope.results_evidence,
    scopeId: `${params.projectId}:${params.activityId}`,
    createdById: params.userId,
  });
  return saveResultsActivity(
    params.userId,
    params.role,
    {
      project_id: params.projectId,
      expected_revision: params.expectedRevision,
      activity: entry.activity,
    },
    [stored.id],
  );
}

export async function requestActivityRevision(
  userId: string,
  role: Role,
  input: OperationsActivityRevisionInput,
): Promise<OperationsDetail> {
  await ensureSoleSupervisor(userId, role);
  const detail = await getResultsDetail(input.project_id, userId, role);
  const entry = detail.activities.find(
    (a) => a.activity.id === input.activity_id,
  );
  if (!entry) {
    throw new DomainHttpError(404, "Actividad no encontrada.");
  }
  if (entry.revision !== input.expected_revision) {
    throw new DomainHttpError(409, "La actividad cambió antes de solicitar revisión.");
  }
  if (entry.activity.status !== "done") {
    throw new DomainHttpError(
      400,
      "Solo se solicita revisión sobre actividades marcadas como done.",
    );
  }

  const stream = `activity:${input.activity_id}`;
  const revision = revHash({
    projectId: input.project_id,
    activityId: input.activity_id,
    comment: input.comment,
  });

  await prisma.$transaction(async (tx) => {
    await tx.resultsActivityRevision.create({
      data: {
        revision,
        projectId: input.project_id,
        activityId: entry.activity.id,
        deliverableId: entry.activity.deliverable_id,
        title: entry.activity.title,
        responsibleId: entry.activity.responsible_id,
        createdById: entry.created_by,
        editedById: userId,
        forecastStart: new Date(`${entry.activity.forecast_start}T00:00:00.000Z`),
        forecastDue: new Date(`${entry.activity.forecast_due}T00:00:00.000Z`),
        dependencyIds: entry.activity.dependency_ids,
        status: ResultsActivityStatus.in_progress,
        progress: 75,
        atRisk: entry.activity.at_risk,
        hoursSpent: entry.activity.hours_spent,
        note: entry.activity.note,
        evidenceIds: entry.evidence.map((e) => e.id),
        evidence: entry.evidence as never,
        baseCommitment: detail.commitment?.revision ?? null,
        action: ResultsAction.request_activity_revision,
        comment: input.comment.trim(),
      },
    });
    await tx.resultsRevisionParent.create({
      data: {
        revision,
        parentRevision: input.expected_revision,
        projectId: input.project_id,
        stream,
      },
    });
  });

  return getResultsDetail(input.project_id, userId, role);
}

export async function saveResultsBlocker(
  userId: string,
  role: Role,
  input: OperationsBlockerInput,
): Promise<OperationsDetail> {
  const detail = await getResultsDetail(input.project_id, userId, role);
  if (input.action === "resolve" || input.action === "attend") {
    await ensureSoleSupervisor(userId, role);
  } else if (!detail.capabilities.can_plan_activities) {
    throw new DomainHttpError(403, "No puedes reportar bloqueadores aquí.");
  }

  const blockerId = input.blocker_id ?? `blk_${randomBytes(6).toString("hex")}`;
  const stream = `blocker:${blockerId}`;
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.resultsBlocker.findMany({
      where: { projectId: input.project_id, blockerId },
      orderBy: { recordedAt: "asc" },
    });
    const parents = await tx.resultsRevisionParent.findMany({
      where: { projectId: input.project_id, stream },
    });
    const leaves = findStreamLeaves(existing, parents, stream);

    if (input.expected_revision === null && leaves.length > 0) {
      throw new DomainHttpError(409, "El bloqueador ya existe.");
    }
    if (
      input.expected_revision !== null &&
      (leaves.length !== 1 || leaves[0]?.revision !== input.expected_revision)
    ) {
      throw new DomainHttpError(
        409,
        "El bloqueador cambió concurrentemente. Recarga.",
      );
    }

    const prev = leaves[0] ?? null;
    const revision = revHash({ blockerId, action: input.action, ts: now.toISOString() });

    await tx.resultsBlocker.create({
      data: {
        revision,
        projectId: input.project_id,
        blockerId,
        activityId: input.activity_id,
        reportedById: prev?.reportedById ?? userId,
        editedById: userId,
        reason: input.reason.trim(),
        helpNeeded: input.help_needed.trim(),
        reportedAt: prev?.reportedAt ?? now,
        firstAttentionAt:
          input.action === "attend"
            ? prev?.firstAttentionAt ?? now
            : prev?.firstAttentionAt ?? null,
        resolvedAt: input.action === "resolve" ? now : prev?.resolvedAt ?? null,
        resolutionNote:
          input.action === "resolve"
            ? input.comment.trim()
            : prev?.resolutionNote ?? null,
        baseCommitment: detail.commitment?.revision ?? null,
        action: input.action as ResultsAction,
        comment: input.comment.trim(),
      },
    });
    if (input.expected_revision) {
      await tx.resultsRevisionParent.create({
        data: {
          revision,
          parentRevision: input.expected_revision,
          projectId: input.project_id,
          stream,
        },
      });
    }
  });

  return getResultsDetail(input.project_id, userId, role);
}

export async function reviewResultsDeliverable(
  userId: string,
  role: Role,
  input: OperationsReviewInput,
): Promise<OperationsDetail> {
  const detail = await getResultsDetail(input.project_id, userId, role);
  if (!detail.commitment) {
    throw new DomainHttpError(400, "Activa primero el compromiso DoD.");
  }
  const deliverable = detail.commitment.deliverables.find(
    (d) => d.id === input.deliverable_id,
  );
  if (!deliverable) {
    throw new DomainHttpError(404, "Entregable no encontrado.");
  }

  const isDecision =
    input.action === "accept" ||
    input.action === "return" ||
    input.action === "revise";
  if (isDecision) {
    await ensureSoleSupervisor(userId, role);
  } else if (!detail.capabilities.can_plan_activities) {
    throw new DomainHttpError(403, "No puedes solicitar revisión aquí.");
  }

  if (input.action === "return" && !input.comment.trim()) {
    throw new DomainHttpError(400, "Devolver un entregable requiere motivo.");
  }

  if (input.action === "submit") {
    const byCrit = new Map(
      input.criteria.map((c: ResultsCriterionResult) => [c.criterion_id, c]),
    );
    for (const crit of deliverable.criteria) {
      const res = byCrit.get(crit.id);
      if (!res || !res.fulfilled) {
        throw new DomainHttpError(
          400,
          `El criterio ${crit.id} debe estar cumplido.`,
        );
      }
      if (crit.evidence_required && res.evidence_ids.length === 0) {
        throw new DomainHttpError(
          400,
          `El criterio ${crit.id} requiere al menos una evidencia adjunta.`,
        );
      }
    }
  }

  const stream = `review:${input.deliverable_id}`;
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const existing = await tx.resultsReview.findMany({
      where: {
        projectId: input.project_id,
        deliverableId: input.deliverable_id,
      },
      orderBy: { recordedAt: "asc" },
    });
    const parents = await tx.resultsRevisionParent.findMany({
      where: { projectId: input.project_id, stream },
    });
    const leaves = findStreamLeaves(existing, parents, stream);

    if (input.expected_revision === null && leaves.length > 0) {
      throw new DomainHttpError(409, "Ya existe una solicitud; recarga.");
    }
    if (
      input.expected_revision !== null &&
      (leaves.length !== 1 || leaves[0]?.revision !== input.expected_revision)
    ) {
      throw new DomainHttpError(409, "La revisión cambió concurrentemente.");
    }

    const prev = leaves[0] ?? null;
    const nextStatus =
      input.action === "submit"
        ? ResultsReviewStatus.submitted
        : input.action === "withdraw"
          ? ResultsReviewStatus.withdrawn
          : input.action === "accept"
            ? ResultsReviewStatus.accepted
            : input.action === "return"
              ? ResultsReviewStatus.returned
              : ResultsReviewStatus.preparing;

    const submission =
      input.action === "submit"
        ? {
            submitted_by: userId,
            submitted_at: now.toISOString(),
            criteria: input.criteria,
            comment: input.comment.trim(),
          }
        : prev?.submission ?? null;

    const decision = isDecision
      ? {
          supervisor_id: userId,
          decided_at: now.toISOString(),
          accepted: input.action === "accept",
          comment: input.comment.trim(),
        }
      : prev?.decision ?? null;

    const revision = revHash({
      stream,
      action: input.action,
      ts: now.toISOString(),
    });
    await tx.resultsReview.create({
      data: {
        revision,
        projectId: input.project_id,
        deliverableId: input.deliverable_id,
        commitmentRevision: detail.commitment!.revision,
        status: nextStatus,
        submission: submission as never,
        decision: decision as never,
        authorId: userId,
        authorRole: role,
        baseCommitment: detail.commitment!.revision,
        action: input.action as ResultsAction,
        comment: input.comment.trim(),
      },
    });
    if (input.expected_revision) {
      await tx.resultsRevisionParent.create({
        data: {
          revision,
          parentRevision: input.expected_revision,
          projectId: input.project_id,
          stream,
        },
      });
    }
  });

  return getResultsDetail(input.project_id, userId, role);
}

export async function setResultsClosure(
  userId: string,
  role: Role,
  input: OperationsClosureInput,
): Promise<OperationsDetail> {
  await ensureSoleSupervisor(userId, role);
  const detail = await getResultsDetail(input.project_id, userId, role);
  if (!detail.commitment) {
    throw new DomainHttpError(400, "No existe compromiso DoD activo.");
  }
  if (input.closed) {
    if (detail.conflicts.length > 0) {
      throw new DomainHttpError(
        409,
        "Resuelve los conflictos concurrentes antes de cerrar el proyecto.",
      );
    }
    if (!input.confirm_final_outcome) {
      throw new DomainHttpError(
        400,
        "Debes confirmar explícitamente el resultado final para cerrar.",
      );
    }
  }

  const stream = "closure";
  await prisma.$transaction(async (tx) => {
    const existing = await tx.resultsClosure.findMany({
      where: { projectId: input.project_id },
      orderBy: { recordedAt: "asc" },
    });
    const parents = await tx.resultsRevisionParent.findMany({
      where: { projectId: input.project_id, stream },
    });
    const leaves = findStreamLeaves(existing, parents, stream);

    if (input.expected_revision === null && leaves.length > 0) {
      throw new DomainHttpError(409, "El estado de cierre ya existe; recarga.");
    }
    if (
      input.expected_revision !== null &&
      (leaves.length !== 1 || leaves[0]?.revision !== input.expected_revision)
    ) {
      throw new DomainHttpError(409, "El cierre cambió concurrentemente.");
    }

    const revision = revHash({
      projectId: input.project_id,
      closed: input.closed,
    });
    await tx.resultsClosure.create({
      data: {
        revision,
        projectId: input.project_id,
        closed: input.closed,
        commitmentRevision: detail.commitment!.revision,
        reviewRevisions: detail.reviews.map((r) => r.revision),
        authorId: userId,
        authorRole: role,
        comment: input.comment.trim(),
        baseCommitment: detail.commitment!.revision,
        action: input.closed ? ResultsAction.close : ResultsAction.reopen,
      },
    });
    if (input.expected_revision) {
      await tx.resultsRevisionParent.create({
        data: {
          revision,
          parentRevision: input.expected_revision,
          projectId: input.project_id,
          stream,
        },
      });
    }
    await tx.resultsProject.update({
      where: { projectId: input.project_id },
      data: { currentClosureRevision: revision },
    });
  });

  return getResultsDetail(input.project_id, userId, role);
}

export async function resolveResultsConflict(
  userId: string,
  role: Role,
  input: OperationsResolveInput,
): Promise<OperationsDetail> {
  await ensureSoleSupervisor(userId, role);
  if (!input.expected_revisions.includes(input.keep_revision)) {
    throw new DomainHttpError(
      400,
      "La revisión elegida debe estar entre las variantes en conflicto.",
    );
  }
  const detail = await getResultsDetail(input.project_id, userId, role);
  const conflict = detail.conflicts.find((c) => c.stream === input.stream);
  if (!conflict) {
    throw new DomainHttpError(409, "No hay conflicto pendiente en ese stream.");
  }
  const actualSet = new Set(conflict.revisions.map((r) => r.revision));
  const expSet = new Set(input.expected_revisions);
  if (
    actualSet.size !== expSet.size ||
    [...actualSet].some((r) => !expSet.has(r))
  ) {
    throw new DomainHttpError(
      409,
      "Las variantes en conflicto cambiaron; recarga antes de resolver.",
    );
  }

  await prisma.$transaction(async (tx) => {
    const nextRev = revHash({
      stream: input.stream,
      keep: input.keep_revision,
      comment: input.comment,
    });

    if (input.stream.startsWith("activity:")) {
      const kept = await tx.resultsActivityRevision.findUnique({
        where: { revision: input.keep_revision },
      });
      if (!kept) throw new DomainHttpError(404, "Revisión no encontrada.");
      await tx.resultsActivityRevision.create({
        data: {
          revision: nextRev,
          projectId: kept.projectId,
          activityId: kept.activityId,
          deliverableId: kept.deliverableId,
          title: kept.title,
          responsibleId: kept.responsibleId,
          createdById: kept.createdById,
          editedById: userId,
          forecastStart: kept.forecastStart,
          forecastDue: kept.forecastDue,
          dependencyIds: kept.dependencyIds,
          status: kept.status,
          progress: kept.progress,
          atRisk: kept.atRisk,
          hoursSpent: kept.hoursSpent,
          note: kept.note,
          evidenceIds: kept.evidenceIds,
          evidence: kept.evidence as never,
          baseCommitment: kept.baseCommitment,
          action: ResultsAction.resolve,
          comment: input.comment.trim(),
        },
      });
    } else if (input.stream.startsWith("blocker:")) {
      const kept = await tx.resultsBlocker.findUnique({
        where: { revision: input.keep_revision },
      });
      if (!kept) throw new DomainHttpError(404, "Revisión no encontrada.");
      await tx.resultsBlocker.create({
        data: {
          revision: nextRev,
          projectId: kept.projectId,
          blockerId: kept.blockerId,
          activityId: kept.activityId,
          reportedById: kept.reportedById,
          editedById: userId,
          reason: kept.reason,
          helpNeeded: kept.helpNeeded,
          reportedAt: kept.reportedAt,
          firstAttentionAt: kept.firstAttentionAt,
          resolvedAt: kept.resolvedAt,
          resolutionNote: kept.resolutionNote,
          baseCommitment: kept.baseCommitment,
          action: ResultsAction.resolve,
          comment: input.comment.trim(),
        },
      });
    } else if (input.stream === "commitment") {
      const kept = await tx.resultsCommitment.findUnique({
        where: { revision: input.keep_revision },
      });
      if (!kept) throw new DomainHttpError(404, "Revisión no encontrada.");
      await tx.resultsCommitment.create({
        data: {
          revision: nextRev,
          projectId: kept.projectId,
          finalOutcome: kept.finalOutcome,
          scope: kept.scope,
          startDate: kept.startDate,
          targetDate: kept.targetDate,
          engineerIds: kept.engineerIds,
          deliverables: kept.deliverables as never,
          authorId: userId,
          authorRole: role,
          action: ResultsAction.resolve,
          comment: input.comment.trim(),
          baseCommitment: kept.baseCommitment,
        },
      });
    } else {
      throw new DomainHttpError(400, "Stream no soportado para resolución.");
    }

    await tx.resultsRevisionParent.createMany({
      data: input.expected_revisions.map((parentRev) => ({
        revision: nextRev,
        parentRevision: parentRev,
        projectId: input.project_id,
        stream: input.stream,
      })),
    });
  });

  return getResultsDetail(input.project_id, userId, role);
}

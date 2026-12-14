import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/server/db/prisma";
import {
  ActivityStatus,
  AttachmentScope,
  ProjectStatus,
  Role,
  UserStatus,
} from "@/server/db/types";
import type {
  NewProjectInput,
  ReviewActivityInput,
  SaveActivityInput,
} from "@/lib/schemas/core";
import { generateRevision } from "@/server/domain/auth/crypto";
import { DomainHttpError } from "@/server/http/errors";
import { storeAttachment } from "@/server/storage/attachments";

const WRITE_MESSAGE =
  "El Supervisor registra los proyectos. Admin administra las cuentas y consulta los proyectos.";

export interface ProjectView {
  id: string;
  wbs: string;
  name: string;
  process_area: string;
  engineer_ids: string[];
  start_date: string;
  target_date: string;
  target_hours?: number;
  priority?: number;
  status: "Not Started" | "In Progress" | "Completed" | "On Hold";
  results_mode: boolean;
}

export interface ProjectsOverviewView {
  projects: ProjectView[];
  leads: { id: string; name: string }[];
  can_create: boolean;
  write_message: string;
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function mapProjectStatus(
  status: ProjectStatus,
  hasPositiveWork: boolean,
): ProjectView["status"] {
  if (status === ProjectStatus.NotStarted && hasPositiveWork) {
    return "In Progress";
  }
  switch (status) {
    case ProjectStatus.NotStarted:
      return "Not Started";
    case ProjectStatus.InProgress:
      return "In Progress";
    case ProjectStatus.Completed:
      return "Completed";
    case ProjectStatus.OnHold:
      return "On Hold";
  }
}

function mapActivityStatus(status: ActivityStatus): string {
  switch (status) {
    case ActivityStatus.NotStarted:
      return "Not Started";
    case ActivityStatus.InProgress:
      return "In Progress";
    case ActivityStatus.Completed:
      return "Completed";
    case ActivityStatus.AtRisk:
      return "At Risk";
  }
}

function computeActivityRevision(payload: {
  id: string;
  projectId: string;
  ownerId: string;
  taskTitle: string;
  startDate: string;
  dueDate: string;
  milestoneGate: number;
  atRisk: boolean;
  hoursSpent: number | null;
  evidenceIds: string[];
}): string {
  const canonical = JSON.stringify({
    id: payload.id,
    project_id: payload.projectId,
    owner_id: payload.ownerId,
    task_title: payload.taskTitle,
    start_date: payload.startDate,
    due_date: payload.dueDate,
    milestone_gate: payload.milestoneGate,
    at_risk: payload.atRisk,
    hours_spent: payload.hoursSpent,
    supervisor_approved: false,
    evidence_ids: [...payload.evidenceIds].sort(),
  });
  return createHash("sha256").update(canonical).digest("hex");
}

function toProjectView(
  p: {
    id: string;
    wbs: string;
    name: string;
    processArea: string;
    startDate: Date;
    targetDate: Date;
    status: ProjectStatus;
    priority: number | null;
    targetHours: unknown;
    resultsMode: boolean;
    engineers: { userId: string; started: boolean }[];
    activities?: { milestoneGate: number }[];
  },
): ProjectView {
  const hasPositiveWork =
    p.engineers.some((e) => e.started) ||
    (p.activities?.some((a) => a.milestoneGate > 0) ?? false);

  return {
    id: p.id,
    wbs: p.wbs,
    name: p.name,
    process_area: p.processArea,
    engineer_ids: p.engineers.map((e) => e.userId),
    start_date: formatDateOnly(p.startDate),
    target_date: formatDateOnly(p.targetDate),
    ...(p.targetHours !== null && p.targetHours !== undefined
      ? { target_hours: Number(p.targetHours) }
      : {}),
    ...(p.priority !== null ? { priority: p.priority } : {}),
    status: mapProjectStatus(p.status, hasPositiveWork),
    results_mode: p.resultsMode,
  };
}

export async function getProjectsOverview(
  role: Role,
): Promise<ProjectsOverviewView> {
  const [projects, leads] = await Promise.all([
    prisma.project.findMany({
      include: {
        engineers: { select: { userId: true, started: true } },
        activities: { select: { milestoneGate: true } },
      },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    }),
    prisma.user.findMany({
      where: { role: Role.engineer, status: UserStatus.active },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return {
    projects: projects.map(toProjectView),
    leads,
    can_create: role === Role.supervisor,
    write_message: WRITE_MESSAGE,
  };
}

export async function createProject(
  role: Role,
  input: NewProjectInput,
): Promise<ProjectView> {
  if (role !== Role.supervisor) {
    throw new DomainHttpError(
      403,
      "El registro corresponde a la única cuenta Supervisor activa del equipo.",
    );
  }
  if (input.target_date < input.start_date) {
    throw new DomainHttpError(
      400,
      "La fecha objetivo no puede ser anterior a la fecha de inicio.",
    );
  }
  const uniqueIds = [...new Set(input.engineer_ids)];
  if (uniqueIds.length !== input.engineer_ids.length) {
    throw new DomainHttpError(400, "No dupliques ingenieros asignados.");
  }

  const validEngineers = await prisma.user.findMany({
    where: {
      id: { in: uniqueIds },
      role: Role.engineer,
      status: UserStatus.active,
    },
    select: { id: true },
  });
  if (validEngineers.length !== uniqueIds.length) {
    throw new DomainHttpError(
      400,
      "Todos los asignados deben ser ingenieros activos.",
    );
  }

  const id = `prj_${randomBytes(8).toString("hex")}`;
  const created = await prisma.$transaction(async (tx) => {
    const maxPrio = await tx.project.aggregate({ _max: { priority: true } });
    const priority = (maxPrio._max.priority ?? 0) + 1;

    return tx.project.create({
      data: {
        id,
        wbs: input.wbs.trim(),
        name: input.name.trim(),
        processArea: input.process_area.trim(),
        startDate: new Date(`${input.start_date}T00:00:00.000Z`),
        targetDate: new Date(`${input.target_date}T00:00:00.000Z`),
        status: ProjectStatus.NotStarted,
        priority,
        revision: generateRevision(),
        engineers: {
          create: uniqueIds.map((userId) => ({ userId, started: false })),
        },
      },
      include: {
        engineers: { select: { userId: true, started: true } },
        activities: { select: { milestoneGate: true } },
      },
    });
  });

  return toProjectView(created);
}

export async function reorderProjects(
  role: Role,
  projectIds: string[],
): Promise<ProjectsOverviewView> {
  if (role !== Role.supervisor) {
    throw new DomainHttpError(403, "Solo el Supervisor reordena proyectos.");
  }
  await prisma.$transaction(async (tx) => {
    const existing = await tx.project.findMany({ select: { id: true } });
    const existingSet = new Set(existing.map((p) => p.id));
    if (
      projectIds.length !== existing.length ||
      new Set(projectIds).size !== existing.length ||
      projectIds.some((id) => !existingSet.has(id))
    ) {
      throw new DomainHttpError(
        400,
        "La lista de proyectos no coincide con el catálogo actual.",
      );
    }
    for (const [idx, projectId] of projectIds.entries()) {
      await tx.project.update({
        where: { id: projectId },
        data: { priority: idx + 1 },
      });
    }
  });
  return getProjectsOverview(role);
}

export async function deleteProject(
  role: Role,
  projectId: string,
): Promise<ProjectsOverviewView> {
  if (role !== Role.supervisor) {
    throw new DomainHttpError(403, "Solo el Supervisor elimina proyectos.");
  }
  await prisma.$transaction(async (tx) => {
    const exists = await tx.project.findUnique({ where: { id: projectId } });
    if (!exists) {
      throw new DomainHttpError(404, "Proyecto no encontrado.");
    }
    await tx.project.delete({ where: { id: projectId } });
    const remaining = await tx.project.findMany({
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    for (const [idx, p] of remaining.entries()) {
      await tx.project.update({
        where: { id: p.id },
        data: { priority: idx + 1 },
      });
    }
  });
  return getProjectsOverview(role);
}

export async function setProjectTarget(
  role: Role,
  projectId: string,
  targetHours: number,
  expectedTargetHours: number | null,
): Promise<ProjectView> {
  if (role !== Role.supervisor) {
    throw new DomainHttpError(403, "Solo el Supervisor define horas objetivo.");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { targetHours: true },
    });
    if (!project) {
      throw new DomainHttpError(404, "Proyecto no encontrado.");
    }
    const currentVal =
      project.targetHours !== null ? Number(project.targetHours) : null;
    if (currentVal !== expectedTargetHours) {
      throw new DomainHttpError(
        409,
        "El objetivo cambió. Actualiza el proyecto.",
      );
    }
    return tx.project.update({
      where: { id: projectId },
      data: { targetHours, revision: generateRevision() },
      include: {
        engineers: { select: { userId: true, started: true } },
        activities: { select: { milestoneGate: true } },
      },
    });
  });
  return toProjectView(updated);
}

export async function getProjectDetail(
  projectId: string,
  userId: string,
  role: Role,
) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      engineers: {
        include: { user: { select: { id: true, name: true } } },
      },
      activities: {
        include: {
          owner: { select: { id: true, name: true } },
          reviews: { orderBy: { recordedAt: "desc" }, take: 1 },
        },
        orderBy: [{ startDate: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!project) {
    throw new DomainHttpError(404, "Proyecto no encontrado.");
  }

  const activityIds = project.activities.map((a) => a.id);
  const attachments = activityIds.length
    ? await prisma.attachment.findMany({
        where: {
          scopeType: AttachmentScope.activity,
          scopeId: { in: activityIds },
        },
        orderBy: { createdAt: "asc" },
      })
    : [];

  const attByActivity = new Map<string, typeof attachments>();
  for (const att of attachments) {
    const list = attByActivity.get(att.scopeId) ?? [];
    list.push(att);
    attByActivity.set(att.scopeId, list);
  }

  const isAssignedEngineer =
    role === Role.engineer &&
    project.engineers.some((e) => e.userId === userId);

  const entries = project.activities.map((act) => {
    const actAtts = attByActivity.get(act.id) ?? [];
    const latestReview = act.reviews[0] ?? null;
    return {
      owner_id: act.ownerId,
      owner_name: act.owner.name,
      revision: act.revision,
      activity: {
        id: act.id,
        project_id: act.projectId,
        wbs: act.wbs,
        task_title: act.taskTitle,
        start_date: formatDateOnly(act.startDate),
        due_date: formatDateOnly(act.dueDate),
        milestone_gate: act.milestoneGate,
        status: mapActivityStatus(act.status),
        supervisor_approved: act.supervisorApproved,
        hours_spent: act.hoursSpent !== null ? Number(act.hoursSpent) : null,
        evidence: actAtts.map((e) => ({
          id: e.id,
          name: e.originalName,
          relative_path: e.storageKey,
          sha256: e.sha256,
          size: e.sizeBytes,
        })),
      },
      decision: latestReview
        ? {
            id: latestReview.id,
            accepted: latestReview.accepted,
            comment: latestReview.comment,
            recorded_at: latestReview.recordedAt.toISOString(),
            supervisor_id: latestReview.supervisorId,
          }
        : null,
    };
  });

  const hoursValues = project.activities
    .map((a) => (a.hoursSpent !== null ? Number(a.hoursSpent) : null))
    .filter((v): v is number => v !== null);
  const totalHours =
    hoursValues.length > 0 ? hoursValues.reduce((s, v) => s + v, 0) : null;

  return {
    project: toProjectView(project),
    entries,
    can_edit: isAssignedEngineer && !project.resultsMode,
    can_review: role === Role.supervisor && !project.resultsMode,
    declared_progress: null as number | null,
    engineer_progress: project.engineers.map((e) => ({
      engineer_id: e.userId,
      engineer_name: e.user.name,
      progress: null as number | null,
    })),
    hours_spent: totalHours,
  };
}

export async function saveActivity(
  userId: string,
  role: Role,
  input: SaveActivityInput,
) {
  if (role !== Role.engineer) {
    throw new DomainHttpError(
      403,
      "Solo los ingenieros asignados editan sus actividades.",
    );
  }
  if (input.due_date < input.start_date) {
    throw new DomainHttpError(
      400,
      "La fecha límite no puede ser anterior al inicio.",
    );
  }

  await prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: input.project_id },
      include: { engineers: { select: { userId: true } } },
    });
    if (!project) {
      throw new DomainHttpError(404, "Proyecto no encontrado.");
    }
    if (project.resultsMode) {
      throw new DomainHttpError(
        409,
        "El proyecto usa resultados DoD; usa los endpoints de resultados.",
      );
    }
    if (!project.engineers.some((e) => e.userId === userId)) {
      throw new DomainHttpError(403, "No estás asignado a este proyecto.");
    }

    const nextStatus = input.at_risk
      ? ActivityStatus.AtRisk
      : input.milestone_gate === 100
        ? ActivityStatus.Completed
        : input.milestone_gate > 0
          ? ActivityStatus.InProgress
          : ActivityStatus.NotStarted;

    const hoursSpent = input.hours_spent ?? null;

    if (!input.id) {
      const id = `act_${randomBytes(8).toString("hex")}`;
      const rev = computeActivityRevision({
        id,
        projectId: input.project_id,
        ownerId: userId,
        taskTitle: input.task_title.trim(),
        startDate: input.start_date,
        dueDate: input.due_date,
        milestoneGate: input.milestone_gate,
        atRisk: input.at_risk,
        hoursSpent,
        evidenceIds: [],
      });
      await tx.activity.create({
        data: {
          id,
          projectId: input.project_id,
          ownerId: userId,
          wbs: input.wbs.trim() || `${project.wbs}.1`,
          taskTitle: input.task_title.trim(),
          startDate: new Date(`${input.start_date}T00:00:00.000Z`),
          dueDate: new Date(`${input.due_date}T00:00:00.000Z`),
          milestoneGate: input.milestone_gate,
          status: nextStatus,
          atRisk: input.at_risk,
          supervisorApproved: false,
          hoursSpent,
          revision: rev,
        },
      });
    } else {
      const existing = await tx.activity.findUnique({
        where: { id: input.id },
      });
      if (!existing || existing.projectId !== input.project_id) {
        throw new DomainHttpError(404, "Actividad no encontrada.");
      }
      if (existing.ownerId !== userId) {
        throw new DomainHttpError(
          403,
          "No puedes modificar actividades de otro ingeniero.",
        );
      }
      if (existing.revision !== input.expected_revision) {
        throw new DomainHttpError(
          409,
          "La actividad cambió en otra sesión. Recarga antes de guardar.",
        );
      }
      const atts = await tx.attachment.findMany({
        where: { scopeType: AttachmentScope.activity, scopeId: existing.id },
        select: { id: true },
      });
      const nextRev = computeActivityRevision({
        id: existing.id,
        projectId: input.project_id,
        ownerId: userId,
        taskTitle: input.task_title.trim(),
        startDate: input.start_date,
        dueDate: input.due_date,
        milestoneGate: input.milestone_gate,
        atRisk: input.at_risk,
        hoursSpent,
        evidenceIds: atts.map((a) => a.id),
      });
      const updated = await tx.activity.updateMany({
        where: { id: existing.id, revision: input.expected_revision! },
        data: {
          taskTitle: input.task_title.trim(),
          startDate: new Date(`${input.start_date}T00:00:00.000Z`),
          dueDate: new Date(`${input.due_date}T00:00:00.000Z`),
          milestoneGate: input.milestone_gate,
          status: nextStatus,
          atRisk: input.at_risk,
          supervisorApproved: false,
          hoursSpent,
          revision: nextRev,
        },
      });
      if (updated.count !== 1) {
        throw new DomainHttpError(
          409,
          "La actividad cambió concurrentemente. Recarga antes de guardar.",
        );
      }
    }

    if (input.milestone_gate > 0) {
      await tx.projectEngineer.update({
        where: {
          projectId_userId: { projectId: input.project_id, userId },
        },
        data: { started: true },
      });
    }
  });

  return getProjectDetail(input.project_id, userId, role);
}

export async function attachActivityEvidence(params: {
  userId: string;
  role: Role;
  projectId: string;
  activityId: string;
  expectedRevision: string;
  fileName: string;
  bytes: Uint8Array;
}) {
  if (params.role !== Role.engineer) {
    throw new DomainHttpError(403, "Solo el propietario adjunta evidencias.");
  }

  const activity = await prisma.activity.findUnique({
    where: { id: params.activityId },
  });
  if (!activity || activity.projectId !== params.projectId) {
    throw new DomainHttpError(404, "Actividad no encontrada.");
  }
  if (activity.ownerId !== params.userId) {
    throw new DomainHttpError(403, "No puedes adjuntar en actividad ajena.");
  }
  if (activity.revision !== params.expectedRevision) {
    throw new DomainHttpError(
      409,
      "La actividad cambió antes de adjuntar la evidencia.",
    );
  }

  await storeAttachment({
    fileName: params.fileName,
    bytes: params.bytes,
    scopeType: AttachmentScope.activity,
    scopeId: activity.id,
    createdById: params.userId,
  });

  const atts = await prisma.attachment.findMany({
    where: { scopeType: AttachmentScope.activity, scopeId: activity.id },
    select: { id: true },
  });
  const nextRev = computeActivityRevision({
    id: activity.id,
    projectId: activity.projectId,
    ownerId: activity.ownerId,
    taskTitle: activity.taskTitle,
    startDate: formatDateOnly(activity.startDate),
    dueDate: formatDateOnly(activity.dueDate),
    milestoneGate: activity.milestoneGate,
    atRisk: activity.atRisk,
    hoursSpent:
      activity.hoursSpent !== null ? Number(activity.hoursSpent) : null,
    evidenceIds: atts.map((a) => a.id),
  });

  await prisma.activity.update({
    where: { id: activity.id },
    data: { supervisorApproved: false, revision: nextRev },
  });

  return getProjectDetail(params.projectId, params.userId, params.role);
}

export async function reviewActivity(
  supervisorId: string,
  role: Role,
  input: ReviewActivityInput,
) {
  if (role !== Role.supervisor) {
    throw new DomainHttpError(403, "Solo el Supervisor aprueba o rechaza.");
  }
  if (!input.accepted && input.comment.trim().length === 0) {
    throw new DomainHttpError(
      400,
      "Indica un comentario cuando solicitas cambios.",
    );
  }

  await prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: input.project_id },
      select: { resultsMode: true },
    });
    if (!project) {
      throw new DomainHttpError(404, "Proyecto no encontrado.");
    }
    if (project.resultsMode) {
      throw new DomainHttpError(409, "Proyecto migrado a resultados DoD.");
    }

    const act = await tx.activity.findUnique({
      where: { id: input.activity_id },
    });
    if (
      !act ||
      act.projectId !== input.project_id ||
      act.ownerId !== input.owner_id
    ) {
      throw new DomainHttpError(404, "Actividad no encontrada.");
    }
    if (act.revision !== input.revision) {
      throw new DomainHttpError(
        409,
        "La actividad cambió desde que se solicitó revisión.",
      );
    }
    if (input.accepted && act.milestoneGate !== 100) {
      throw new DomainHttpError(
        400,
        "Solo se pueden aprobar actividades con avance al 100%.",
      );
    }

    await tx.activityReview.create({
      data: {
        id: `rev_${randomBytes(8).toString("hex")}`,
        projectId: input.project_id,
        ownerId: input.owner_id,
        activityId: input.activity_id,
        revision: input.revision,
        accepted: input.accepted,
        comment: input.comment.trim(),
        supervisorId,
      },
    });

    await tx.activity.update({
      where: { id: act.id },
      data: { supervisorApproved: input.accepted },
    });
  });

  return getProjectDetail(input.project_id, supervisorId, role);
}

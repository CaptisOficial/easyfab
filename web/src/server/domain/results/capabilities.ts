import { prisma } from "@/server/db/prisma";
import { Role, UserStatus } from "@/server/db/types";
import type { ResultsCapabilities } from "@/lib/project-results.generated";
import { DomainHttpError } from "@/server/http/errors";

export async function getProjectResultsCapabilities(
  projectId: string,
  userId: string,
  role: Role,
): Promise<ResultsCapabilities> {
  const [project, activeSupervisors] = await Promise.all([
    prisma.project.findUnique({
      where: { id: projectId },
      include: {
        engineers: { select: { userId: true } },
        resultsProject: {
          include: {
            commitments: {
              orderBy: { recordedAt: "desc" },
              take: 1,
            },
          },
        },
      },
    }),
    prisma.user.findMany({
      where: { role: Role.supervisor, status: UserStatus.active },
      select: { id: true },
    }),
  ]);

  if (!project) {
    throw new DomainHttpError(404, "Proyecto no encontrado.");
  }

  const isSoleActiveSupervisor =
    role === Role.supervisor &&
    activeSupervisors.length === 1 &&
    activeSupervisors[0]?.id === userId;

  const isAssignedLegacy = project.engineers.some((e) => e.userId === userId);
  const currentCommitment = project.resultsProject?.commitments[0] ?? null;
  const isAssignedCommitment =
    currentCommitment?.engineerIds.includes(userId) ?? isAssignedLegacy;

  const active = Boolean(project.resultsMode && project.resultsProject);
  const canPlan =
    active &&
    ((role === Role.engineer && isAssignedCommitment) || isSoleActiveSupervisor);

  return {
    can_plan_activities: canPlan,
    can_change_commitment: isSoleActiveSupervisor,
    can_review_deliverables: active && isSoleActiveSupervisor,
    can_resolve_blockers: active && isSoleActiveSupervisor,
    can_manage_parts_schedule: canPlan,
  };
}

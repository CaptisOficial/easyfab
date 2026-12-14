import { Prisma } from "@prisma/client";

// Re-exportación directa de modelos, enums y namespace Prisma desde @prisma/client.
// Prohibido duplicar interfaces manuales de tablas o columnas (regla de fuente única).
export {
  Prisma,
  Role,
  UserStatus,
  ThemePreference,
  UiScale,
  LanguagePreference,
  ProjectStatus,
  ActivityStatus,
  AttachmentScope,
  IncidentKind,
  ResultsActivityStatus,
  ResultsReviewStatus,
  ResultsAction,
} from "@prisma/client";

export type {
  User,
  LoginAttempt,
  UserPreference,
  PlantConfigMeta,
  PlantLine,
  PlantMachine,
  PlantFailureType,
  Project,
  ProjectEngineer,
  Activity,
  ActivityReview,
  Attachment,
  IncidentEvent,
  IncidentSupersedes,
  ResultsProject,
  ResultsRevisionParent,
  ResultsCommitment,
  ResultsActivityRevision,
  ResultsBlocker,
  ResultsReview,
  ResultsClosure,
  PartsScheduleSnapshot,
  PartsScheduleItem,
} from "@prisma/client";

// ============================================================================
// Payloads compuestos derivados con Prisma.*GetPayload
// ============================================================================

export type UserWithPreferences = Prisma.UserGetPayload<{
  include: { preferences: true };
}>;

export type ProjectWithEngineers = Prisma.ProjectGetPayload<{
  include: {
    engineers: {
      include: {
        user: {
          select: { id: true; name: true; role: true; status: true };
        };
      };
    };
  };
}>;

export type ActivityWithReviews = Prisma.ActivityGetPayload<{
  include: {
    owner: {
      select: { id: true; name: true };
    };
    reviews: true;
  };
}>;

export type ProjectDetailRecord = Prisma.ProjectGetPayload<{
  include: {
    engineers: {
      include: {
        user: {
          select: { id: true; name: true; role: true; status: true };
        };
      };
    };
    activities: {
      include: {
        owner: {
          select: { id: true; name: true };
        };
        reviews: true;
      };
    };
  };
}>;

export type IncidentEventWithSupersedes = Prisma.IncidentEventGetPayload<{
  include: {
    supersedes: true;
    supersededBy: true;
  };
}>;

export type PartsScheduleSnapshotWithItems =
  Prisma.PartsScheduleSnapshotGetPayload<{
    include: {
      items: true;
    };
  }>;

export type ResultsProjectDetail = Prisma.ResultsProjectGetPayload<{
  include: {
    project: {
      include: {
        engineers: true;
      };
    };
    commitments: true;
    activityRevisions: true;
    blockers: true;
    reviews: true;
    closures: true;
    partsScheduleSnapshots: {
      include: {
        items: true;
      };
    };
  };
}>;

import type * as Domain from "./project-results.generated";
import type { Project as LegacyProject, Evidence as LegacyEvidence, ActivityEntry as LegacyActivityEntry } from "./api";

export type OperationsCommitmentDraft = {
  final_outcome: Domain.ResultsText;
  scope: Domain.ResultsText;
  start_date: Domain.ResultsDate;
  target_date: Domain.ResultsDate;
  engineer_ids: Array<Domain.ResultsId>;
  deliverables: Array<Domain.ResultsDeliverable>;
};

export type OperationsCommitmentInput = {
  project_id: Domain.ResultsId;
  expected_revision: string | null;
  commitment: OperationsCommitmentDraft;
  change_reason: string;
  legacy_deliverable_id: Domain.ResultsId | null;
};

export type OperationsActivityEntry = {
  revision: Domain.ResultsRevision;
  created_by: Domain.ResultsId;
  edited_by: Domain.ResultsId;
  recorded_at: string;
  activity: Domain.ResultsActivity;
  evidence: Array<LegacyEvidence>;
};

export type OperationsBlockerEntry = {
  revision: Domain.ResultsRevision;
  reported_by: Domain.ResultsId;
  edited_by: Domain.ResultsId;
  recorded_at: string;
  blocker: Domain.ResultsBlocker;
};

export type OperationsReviewEntry = {
  revision: Domain.ResultsRevision;
  deliverable_id: Domain.ResultsId;
  commitment_revision: Domain.ResultsRevision;
  status: Domain.ResultsReviewStatus;
  submission: Domain.ResultsSubmission | null;
  decision: Domain.ResultsDecision | null;
};

export type OperationsClosure = {
  revision: Domain.ResultsRevision;
  closed: boolean;
  commitment_revision: Domain.ResultsRevision;
  recorded_at: string;
  author_id: Domain.ResultsId;
  comment: string;
};

export type OperationsHistoryEntry = {
  revision: Domain.ResultsRevision;
  stream: string;
  author_id: Domain.ResultsId;
  recorded_at: string;
  action: string;
  summary: string;
};

export type OperationsConflictVariant = {
  revision: Domain.ResultsRevision;
  author_id: Domain.ResultsId;
  recorded_at: string;
  summary: string;
};

export type OperationsConflict = {
  stream: string;
  revisions: Array<OperationsConflictVariant>;
};

export type OperationsPartsScheduleEntry = {
  revision: Domain.ResultsRevision;
  edited_by: Domain.ResultsId;
  recorded_at: string;
  schedule: Domain.ResultsPartsSchedule;
};

export type OperationsDetail = {
  project: LegacyProject;
  commitment: Domain.ResultsCommitment | null;
  baseline: Domain.ResultsCommitment | null;
  activities: Array<OperationsActivityEntry>;
  blockers: Array<OperationsBlockerEntry>;
  reviews: Array<OperationsReviewEntry>;
  closure: OperationsClosure | null;
  parts_schedule: OperationsPartsScheduleEntry | null;
  capabilities: Domain.ResultsCapabilities;
  history: Array<OperationsHistoryEntry>;
  conflicts: Array<OperationsConflict>;
  legacy_entries: Array<OperationsLegacyEntry>;
  plan_issues: Array<string>;
};

export type OperationsLegacyEntry = LegacyActivityEntry;

export type OperationsActivityInput = {
  project_id: Domain.ResultsId;
  expected_revision: string | null;
  activity: Domain.ResultsActivity;
};

export type OperationsActivityRevisionInput = {
  project_id: Domain.ResultsId;
  activity_id: Domain.ResultsId;
  expected_revision: Domain.ResultsRevision;
  comment: string;
};

export type OperationsBlockerInput = {
  project_id: Domain.ResultsId;
  blocker_id: Domain.ResultsId | null;
  expected_revision: string | null;
  activity_id: Domain.ResultsId;
  reason: string;
  help_needed: string;
  action: "report" | "attend" | "resolve";
  comment: string;
};

export type OperationsReviewInput = {
  project_id: Domain.ResultsId;
  deliverable_id: Domain.ResultsId;
  expected_revision: string | null;
  action: Domain.ResultsReviewAction;
  criteria: Array<Domain.ResultsCriterionResult>;
  comment: string;
};

export type OperationsClosureInput = {
  project_id: Domain.ResultsId;
  expected_revision: string | null;
  closed: boolean;
  confirm_final_outcome: boolean;
  comment: string;
};

export type OperationsResolveInput = {
  project_id: Domain.ResultsId;
  stream: string;
  expected_revisions: Array<Domain.ResultsRevision>;
  keep_revision: Domain.ResultsRevision;
  comment: string;
};

export type OperationsAttachmentInput = {
  project_id: Domain.ResultsId;
  activity_id: Domain.ResultsId;
  expected_revision: Domain.ResultsRevision;
  name: Domain.ResultsText;
  bytes: Array<number>;
};

export type OperationsPartsScheduleImportInput = {
  project_id: Domain.ResultsId;
  expected_revision: string | null;
  file_name: Domain.ResultsText;
  format: "json" | "csv";
  content: string;
  comment: string;
};

export type OperationsPartsSchedulePreviewChange = {
  part_id: Domain.ResultsId;
  part_number: string;
  name: string;
  source_row: number | null;
  status: "added" | "updated" | "unchanged" | "removed";
  changed_fields: Array<string>;
};

export type OperationsPartsSchedulePreviewConflict = {
  code: "duplicate_identity" | "wrong_project" | "invalid_date" | "invalid_photo" | "invalid_format";
  source_row: number | null;
  part_id: string | null;
  part_number: string | null;
  message: string;
};

export type OperationsPartsSchedulePreview = {
  project_id: Domain.ResultsId;
  expected_revision: string | null;
  source: Domain.ResultsPartsScheduleSource;
  total_parts: number;
  parts_with_dates: number;
  valid_dates: number;
  parts_with_photos: number;
  empty_date_cells: number;
  added: number;
  updated: number;
  unchanged: number;
  removed: number;
  conflicts: Array<OperationsPartsSchedulePreviewConflict>;
  changes: Array<OperationsPartsSchedulePreviewChange>;
  warnings: Array<string>;
  can_apply: boolean;
  is_noop: boolean;
};

export type OperationsPartsScheduleExport = {
  file_name: Domain.ResultsText;
  format: "json" | "csv";
  content: string;
};

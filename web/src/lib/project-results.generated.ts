// Structural types migrated from EasyFAB v1 contracts.

export type ResultsId = string;
export type ResultsRevision = string;
export type ResultsDate = string;
export type ResultsText = string;

export type ResultsCriterion = {
  id: ResultsId;
  description: ResultsText;
  evidence_required: boolean;
};

export type ResultsDeliverable = {
  id: ResultsId;
  title: ResultsText;
  due_date: ResultsDate;
  criteria: Array<ResultsCriterion>;
};

export type ResultsCommitment = {
  revision: ResultsRevision;
  final_outcome: ResultsText;
  scope: ResultsText;
  start_date: ResultsDate;
  target_date: ResultsDate;
  engineer_ids: Array<ResultsId>;
  deliverables: Array<ResultsDeliverable>;
};

export type ResultsActivityStatus = "not_started" | "in_progress" | "done";
export type ResultsReviewStatus = "preparing" | "submitted" | "returned" | "accepted" | "withdrawn";
export type ResultsReviewAction = "submit" | "withdraw" | "accept" | "return" | "revise";

export type ResultsActivity = {
  id: ResultsId;
  deliverable_id: ResultsId;
  title: ResultsText;
  responsible_id: ResultsId;
  forecast_start: ResultsDate;
  forecast_due: ResultsDate;
  dependency_ids: Array<ResultsId>;
  status: ResultsActivityStatus;
  progress: 0 | 25 | 50 | 75 | 100;
  at_risk: boolean;
  hours_spent: number | null;
  note: string | null;
};

export type ResultsCriterionResult = {
  criterion_id: ResultsId;
  fulfilled: true;
  evidence_ids: Array<ResultsRevision>;
};

export type ResultsSubmission = {
  id: ResultsRevision;
  deliverable_id: ResultsId;
  commitment_revision: ResultsRevision;
  criteria: Array<ResultsCriterionResult>;
};

export type ResultsBlocker = {
  id: ResultsId;
  activity_id: ResultsId;
  reason: ResultsText;
  help_needed: ResultsText;
  reported_at: string;
  first_attention_at: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
};

export type ResultsCapabilities = {
  can_plan_activities: boolean;
  can_change_commitment: boolean;
  can_review_deliverables: boolean;
  can_resolve_blockers: boolean;
  can_manage_parts_schedule: boolean;
};

export type ResultsPartStageKind = "date" | "range_start" | "range_end";

export type ResultsPartStageDefinition = {
  key: ResultsId;
  label: ResultsText;
  kind: ResultsPartStageKind;
  range_group: ResultsId | null;
  order: number;
};

export type ResultsPartAttributeGroup = "spec" | "process" | "notes";

export type ResultsPartAttributeDefinition = {
  key: ResultsId;
  label: ResultsText;
  group: ResultsPartAttributeGroup;
  order: number;
};

export type ResultsPartAttribute = {
  key: ResultsId;
  value: string;
};

export type ResultsPartMilestone = {
  stage_key: ResultsId;
  date: ResultsDate;
};

export type ResultsPartPhoto = {
  sha256: ResultsRevision;
  ext: "png" | "jpg";
  size: number;
  original_name: string;
};

export type ResultsPartScheduleItem = {
  id: ResultsId;
  part_number: string;
  name: ResultsText;
  model: string;
  source_row: number | null;
  attributes: Array<ResultsPartAttribute>;
  milestones: Array<ResultsPartMilestone>;
  photo: ResultsPartPhoto | null;
};

export type ResultsPartsScheduleSource = {
  file_name: string;
  sheet_name: string | null;
  snapshot_date: ResultsDate | null;
  profile: ResultsId;
};

export type ResultsPartsSchedule = {
  source: ResultsPartsScheduleSource;
  stage_definitions: Array<ResultsPartStageDefinition>;
  attribute_definitions: Array<ResultsPartAttributeDefinition>;
  parts: Array<ResultsPartScheduleItem>;
};

export type ResultsDecision = {
  id: ResultsRevision;
  project_id: ResultsId;
  deliverable_id: ResultsId;
  submission_id: ResultsRevision;
  commitment_revision: ResultsRevision;
  accepted: boolean;
  comment: string;
  supervisor_id: ResultsId;
  recorded_at: string;
  signature: ResultsRevision;
};

export type ResultsPlan = {
  version: 1;
  project_id: ResultsId;
  commitment: ResultsCommitment;
  activities: Array<ResultsActivity>;
};

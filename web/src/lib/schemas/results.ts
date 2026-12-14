import { z } from "zod";
import { isoDateSchema } from "./core";

export const resultsIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "ID inválido (solo letras, números, - o _).");

export const hex64Schema = z
  .string()
  .regex(/^[0-9a-f]{64}$/, "Revisión inválida.");

export const resultsCriterionSchema = z.object({
  id: resultsIdSchema,
  description: z.string().trim().min(1),
  evidence_required: z.boolean(),
});

export const resultsDeliverableSchema = z.object({
  id: resultsIdSchema,
  title: z.string().trim().min(1),
  due_date: isoDateSchema,
  criteria: z.array(resultsCriterionSchema).min(1),
});

export const resultsCommitmentDraftSchema = z.object({
  final_outcome: z.string().trim().min(1),
  scope: z.string().trim().min(1),
  start_date: isoDateSchema,
  target_date: isoDateSchema,
  engineer_ids: z.array(resultsIdSchema).min(1),
  deliverables: z.array(resultsDeliverableSchema).min(1),
});

export const resultsCommitmentInputSchema = z.object({
  project_id: resultsIdSchema,
  expected_revision: hex64Schema.nullable(),
  commitment: resultsCommitmentDraftSchema,
  change_reason: z.string(),
  legacy_deliverable_id: resultsIdSchema.nullable(),
});

export const resultsActivitySchema = z.object({
  id: resultsIdSchema,
  deliverable_id: resultsIdSchema,
  title: z.string().trim().min(1),
  responsible_id: resultsIdSchema,
  forecast_start: isoDateSchema,
  forecast_due: isoDateSchema,
  dependency_ids: z.array(resultsIdSchema),
  status: z.enum(["not_started", "in_progress", "done"]),
  progress: z.union([
    z.literal(0),
    z.literal(25),
    z.literal(50),
    z.literal(75),
    z.literal(100),
  ]),
  at_risk: z.boolean(),
  hours_spent: z.number().finite().min(0).nullable(),
  note: z.string().nullable(),
});

export const resultsActivityInputSchema = z.object({
  project_id: resultsIdSchema,
  expected_revision: hex64Schema.nullable(),
  activity: resultsActivitySchema,
});

export const resultsActivityRevisionInputSchema = z.object({
  project_id: resultsIdSchema,
  activity_id: resultsIdSchema,
  expected_revision: hex64Schema,
  comment: z.string().trim().min(1),
});

export const resultsBlockerInputSchema = z.object({
  project_id: resultsIdSchema,
  blocker_id: resultsIdSchema.nullable(),
  expected_revision: hex64Schema.nullable(),
  activity_id: resultsIdSchema,
  reason: z.string().trim().min(1),
  help_needed: z.string().trim().min(1),
  action: z.enum(["report", "attend", "resolve"]),
  comment: z.string(),
});

export const resultsCriterionResultSchema = z.object({
  criterion_id: resultsIdSchema,
  fulfilled: z.literal(true),
  evidence_ids: z.array(z.string().min(1)),
});

export const resultsReviewInputSchema = z.object({
  project_id: resultsIdSchema,
  deliverable_id: resultsIdSchema,
  expected_revision: hex64Schema.nullable(),
  action: z.enum(["submit", "withdraw", "accept", "return", "revise"]),
  criteria: z.array(resultsCriterionResultSchema),
  comment: z.string(),
});

export const resultsClosureInputSchema = z.object({
  project_id: resultsIdSchema,
  expected_revision: hex64Schema.nullable(),
  closed: z.boolean(),
  confirm_final_outcome: z.boolean(),
  comment: z.string(),
});

export const resultsResolveInputSchema = z.object({
  project_id: resultsIdSchema,
  stream: z.string().min(1),
  expected_revisions: z.array(hex64Schema).min(2),
  keep_revision: hex64Schema,
  comment: z.string(),
});

export const partsScheduleImportInputSchema = z.object({
  project_id: resultsIdSchema,
  expected_revision: hex64Schema.nullable(),
  file_name: z.string().trim().min(1),
  format: z.enum(["csv", "json"]),
  content: z.string().min(1),
  comment: z.string(),
});

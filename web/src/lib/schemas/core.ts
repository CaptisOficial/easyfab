import { z } from "zod";
import {
  LanguagePreference,
  ThemePreference,
  UiScale,
} from "@/server/db/types";

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD).");

// ============================================================================
// Plant Catalogs
// ============================================================================

export const catalogItemSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  active: z.boolean(),
  line_id: z.string().trim().min(1).optional(),
});
export type CatalogItemInput = z.infer<typeof catalogItemSchema>;

export const plantConfigSchema = z.object({
  version: z.literal(1),
  machines: z.array(catalogItemSchema),
  lines: z.array(catalogItemSchema),
  failure_types: z.array(catalogItemSchema),
});
export type PlantConfigInput = z.infer<typeof plantConfigSchema>;

export const savePlantCatalogsSchema = z.object({
  config: plantConfigSchema,
  expected_revision: z.string().min(1),
});
export type SavePlantCatalogsInput = z.infer<typeof savePlantCatalogsSchema>;

// ============================================================================
// User Preferences
// ============================================================================

export const savePreferencesSchema = z.object({
  theme: z.nativeEnum(ThemePreference),
  ui_scale: z.nativeEnum(UiScale),
  language: z.nativeEnum(LanguagePreference).default(LanguagePreference.es),
  expected_revision: z.string().nullable().optional(),
});
export type SavePreferencesInput = z.infer<typeof savePreferencesSchema>;

// ============================================================================
// Incidents (Append-only)
// ============================================================================

export const incidentStatusSchema = z.enum([
  "Open",
  "In Progress",
  "Contained",
  "Resolved",
]);

export const issuePayloadSchema = z.object({
  part_number: z.string().trim().min(1),
  description: z.string().trim().min(1),
  machine_station: z.string().trim().min(1),
  occurrence_date: isoDateSchema,
  target_due_date: z.union([isoDateSchema, z.literal("")]),
  downtime_hours: z.number().finite().min(0),
  scrap_pieces: z.number().int().min(0),
  impact_level: z.string().trim().min(1),
  status: incidentStatusSchema,
  root_cause_containment: z.string(),
  failure_type_id: z.string().nullable(),
});
export type IssuePayload = z.infer<typeof issuePayloadSchema>;

export const saveIncidentSchema = z.object({
  request_id: z.string().regex(/^[0-9a-f]{64}$/, "request_id inválido."),
  issue_id: z.string().min(1).nullable(),
  supersedes: z.array(z.string().min(1)),
  issue: issuePayloadSchema,
});
export type SaveIncidentInput = z.infer<typeof saveIncidentSchema>;

// ============================================================================
// Projects & Activities
// ============================================================================

export const newProjectSchema = z.object({
  wbs: z.string().trim().min(1),
  name: z.string().trim().min(1),
  process_area: z.string().trim().min(1),
  engineer_ids: z.array(z.string().trim().min(1)).min(1),
  start_date: isoDateSchema,
  target_date: isoDateSchema,
});
export type NewProjectInput = z.infer<typeof newProjectSchema>;

export const reorderProjectsSchema = z.object({
  projectIds: z.array(z.string().min(1)).min(1),
});

export const setProjectTargetSchema = z.object({
  project_id: z.string().min(1),
  target_hours: z.number().finite().positive("Las horas objetivo deben ser mayores que cero."),
  expected_target_hours: z.number().finite().nullable(),
});

export const setProjectProgressSchema = z.object({
  project_id: z.string().min(1),
  progress: z.number().int().min(0).max(100),
  expected_progress: z.number().int().min(0).max(100).nullable(),
});

export const saveActivitySchema = z.object({
  id: z.string().min(1).nullable(),
  expected_revision: z.string().nullable(),
  project_id: z.string().min(1),
  wbs: z.string(),
  task_title: z.string().trim().min(1),
  start_date: isoDateSchema,
  due_date: isoDateSchema,
  milestone_gate: z.union([
    z.literal(0),
    z.literal(25),
    z.literal(50),
    z.literal(75),
    z.literal(100),
  ]),
  at_risk: z.boolean(),
  hours_spent: z.number().finite().min(0).nullable().optional(),
});
export type SaveActivityInput = z.infer<typeof saveActivitySchema>;

export const reviewActivitySchema = z.object({
  project_id: z.string().min(1),
  owner_id: z.string().min(1),
  activity_id: z.string().min(1),
  revision: z.string().regex(/^[0-9a-f]{64}$/, "Revisión inválida."),
  accepted: z.boolean(),
  comment: z.string(),
});
export type ReviewActivityInput = z.infer<typeof reviewActivitySchema>;

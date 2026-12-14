import { signIn, signOut } from "next-auth/react";
import {
  downloadBlob,
  unwrapAction,
  uploadMultipart,
  type BlobDownload,
} from "./transport";
import {
  changePasswordAction,
  createUserAction,
  currentSessionAction,
  listLoginUsersAction,
  listUsersAction,
  provisionInitialAdminAction,
  resetPasswordAction,
  setUserActiveAction,
} from "@/app/actions/auth";
import {
  incidentsOverviewAction,
  plantCatalogsAction,
  resetUserPreferencesAction,
  saveIncidentAction,
  savePlantCatalogsAction,
  saveUserPreferencesAction,
  userPreferencesAction,
  weeklySnapshotAction,
} from "@/app/actions/operations";
import {
  createProjectAction,
  deleteProjectAction,
  projectDetailAction,
  projectsOverviewAction,
  reorderProjectsAction,
  reviewActivityAction,
  saveActivityAction,
  setProjectTargetAction,
} from "@/app/actions/projects";
import { projectResultsCapabilitiesAction } from "@/app/actions/results";
import type {
  DirectoryUser,
  LoginChoice,
  LoginDirectory,
  NewUser,
  SessionUser,
} from "./schemas/auth";

export type {
  DirectoryUser,
  LoginChoice,
  LoginDirectory,
  NewUser,
  SessionUser,
};

export const listLoginUsers = () =>
  unwrapAction(listLoginUsersAction(), { skipUnauthorizedRedirect: true });

export async function login(
  userId: string,
  password: string,
): Promise<SessionUser> {
  const res = await signIn("credentials", {
    userId,
    password,
    redirect: false,
  });
  if (res?.error) {
    throw new Error("Acceso rechazado.");
  }
  return unwrapAction(currentSessionAction(), {
    skipUnauthorizedRedirect: true,
  });
}

export async function logout(): Promise<void> {
  await signOut({ redirect: false });
}

export const changePassword = (newPassword: string) =>
  unwrapAction(changePasswordAction(newPassword));

export const resetPassword = (userId: string) =>
  unwrapAction(resetPasswordAction(userId));

export const listUsers = () => unwrapAction(listUsersAction());

export const createUser = (input: NewUser) =>
  unwrapAction(createUserAction(input));

export const setUserActive = (userId: string, active: boolean) =>
  unwrapAction(setUserActiveAction(userId, active));

export const provisionInitialAdmin = (id: string, name: string) =>
  unwrapAction(provisionInitialAdminAction({ id, name }), {
    skipUnauthorizedRedirect: true,
  });

export interface NewProject {
  wbs: string;
  name: string;
  process_area: string;
  engineer_ids: string[];
  start_date: string;
  target_date: string;
}

export interface Project extends NewProject {
  id: string;
  target_hours?: number;
  priority?: number;
  status: "Not Started" | "In Progress" | "Completed" | "On Hold";
}

export interface ProjectsOverview {
  projects: Project[];
  leads: { id: string; name: string }[];
  can_create: boolean;
  write_message: string;
}

export const projectsOverview = () => unwrapAction(projectsOverviewAction());

export const projectResultsCapabilities = (projectId: string) =>
  unwrapAction(projectResultsCapabilitiesAction(projectId));

export const createProject = (input: NewProject) =>
  unwrapAction(createProjectAction(input));

export const reorderProjects = (projectIds: string[]) =>
  unwrapAction(reorderProjectsAction(projectIds));

export const deleteProject = (projectId: string) =>
  unwrapAction(deleteProjectAction(projectId));

export interface Evidence {
  id: string;
  name: string;
  relative_path: string;
  sha256: string;
  size: number;
}

export interface Activity {
  id: string;
  project_id: string;
  wbs: string;
  task_title: string;
  start_date: string;
  due_date: string;
  milestone_gate: number;
  status: string;
  supervisor_approved: boolean;
  evidence: Evidence[];
  hours_spent: number | null;
}

export interface ActivityInput {
  id: string | null;
  expected_revision: string | null;
  project_id: string;
  wbs: string;
  task_title: string;
  start_date: string;
  due_date: string;
  milestone_gate: 0 | 25 | 50 | 75 | 100;
  at_risk: boolean;
  hours_spent: number | null;
}

export interface Decision {
  id: string;
  accepted: boolean;
  comment: string;
  recorded_at: string;
  supervisor_id: string;
}

export interface ActivityEntry {
  owner_id: string;
  owner_name: string;
  revision: string;
  activity: Activity;
  decision: Decision | null;
}

export interface ProjectDetail {
  project: Project;
  entries: ActivityEntry[];
  can_edit: boolean;
  can_review: boolean;
  declared_progress: number | null;
  engineer_progress: {
    engineer_id: string;
    engineer_name: string;
    progress: number | null;
  }[];
  hours_spent: number | null;
}

export const projectDetail = (projectId: string) =>
  unwrapAction(projectDetailAction(projectId));

export const setProjectTarget = (input: {
  project_id: string;
  target_hours: number;
  expected_target_hours: number | null;
}) => unwrapAction(setProjectTargetAction(input));

export const saveActivity = (input: ActivityInput) =>
  unwrapAction(saveActivityAction(input));

export const attachEvidence = (input: {
  project_id: string;
  activity_id: string;
  revision: string;
  file: File;
}): Promise<ProjectDetail> => {
  const form = new FormData();
  form.set("project_id", input.project_id);
  form.set("activity_id", input.activity_id);
  form.set("revision", input.revision);
  form.set("file", input.file, input.file.name);
  return uploadMultipart<ProjectDetail>("/api/v1/attachments/upload", form);
};

export const downloadEvidence = (evidenceId: string): Promise<BlobDownload> =>
  downloadBlob(`/api/v1/attachments/${encodeURIComponent(evidenceId)}`);

export const reviewActivity = (input: {
  project_id: string;
  owner_id: string;
  activity_id: string;
  revision: string;
  accepted: boolean;
  comment: string;
}) => unwrapAction(reviewActivityAction(input));

export function requestId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export interface CatalogItem {
  id: string;
  name: string;
  active: boolean;
  line_id?: string;
}

export interface PlantConfig {
  version: 1;
  machines: CatalogItem[];
  lines: CatalogItem[];
  failure_types: CatalogItem[];
}

export interface PlantCatalogs {
  config: PlantConfig;
  revision: string;
  can_edit: boolean;
}

export const plantCatalogs = () => unwrapAction(plantCatalogsAction());

export const savePlantCatalogs = (input: {
  config: PlantConfig;
  expected_revision: string;
}) => unwrapAction(savePlantCatalogsAction(input));

export interface Issue {
  part_number: string;
  description: string;
  machine_station: string;
  occurrence_date: string;
  target_due_date: string;
  downtime_hours: number;
  scrap_pieces: number;
  impact_level: string;
  status: "Open" | "In Progress" | "Contained" | "Resolved";
  root_cause_containment: string;
  failure_type_id: string | null;
}

export interface IncidentEvent {
  id: string;
  issue_id: string;
  supersedes: string[];
  reported_by: string;
  author_id: string;
  recorded_at: string;
  issue: Issue;
}

export interface IncidentRecord {
  issue_id: string;
  leaves: IncidentEvent[];
  history: IncidentEvent[];
  can_correct: boolean;
}

export interface IncidentsOverview {
  records: IncidentRecord[];
  legacy: Record<string, unknown>[];
  catalogs: PlantConfig;
}

export interface IncidentInput {
  request_id: string;
  issue_id: string | null;
  supersedes: string[];
  issue: Issue;
}

export const incidentsOverview = () => unwrapAction(incidentsOverviewAction());

export const saveIncident = (input: IncidentInput) =>
  unwrapAction(saveIncidentAction(input));

export interface UserPreferences {
  version: number;
  workspace_id: string;
  user_id: string;
  theme: "light" | "dark" | "system";
  ui_scale: "standard" | "large";
  language?: "es" | "en";
}

export interface PreferencesView {
  preferences: UserPreferences;
  revision: string | null;
  warning: string | null;
}

export const userPreferences = () => unwrapAction(userPreferencesAction());

export const saveUserPreferences = (input: {
  theme: UserPreferences["theme"];
  ui_scale: UserPreferences["ui_scale"];
  language: "es" | "en";
  expected_revision: string | null;
}) => unwrapAction(saveUserPreferencesAction(input));

export const resetUserPreferences = () =>
  unwrapAction(resetUserPreferencesAction());

export const weeklySnapshot = (reportingDate: string) =>
  unwrapAction(weeklySnapshotAction(reportingDate));

export const exportWeekly = (reportingDate: string): Promise<BlobDownload> =>
  downloadBlob("/api/v1/reports/weekly/export", {
    method: "POST",
    body: { reportingDate },
  });

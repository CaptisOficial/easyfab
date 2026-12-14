"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  newProjectSchema,
  reorderProjectsSchema,
  reviewActivitySchema,
  saveActivitySchema,
  setProjectTargetSchema,
} from "@/lib/schemas/core";
import {
  createProject,
  deleteProject,
  getProjectDetail,
  getProjectsOverview,
  reorderProjects,
  reviewActivity,
  saveActivity,
  setProjectTarget,
} from "@/server/domain/projects/service";
import { runServerAction } from "@/server/http/action";
import { requireSession } from "@/server/http/guard";

export async function projectsOverviewAction() {
  return runServerAction(async () => {
    const session = await requireSession();
    return getProjectsOverview(session.user.role);
  });
}

export async function createProjectAction(
  input: z.input<typeof newProjectSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = newProjectSchema.parse(input);
    const created = await createProject(session.user.role, parsed);
    revalidatePath("/projects");
    revalidatePath("/");
    return created;
  });
}

export async function reorderProjectsAction(projectIds: string[]) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = reorderProjectsSchema.parse({ projectIds });
    const overview = await reorderProjects(
      session.user.role,
      parsed.projectIds,
    );
    revalidatePath("/projects");
    return overview;
  });
}

export async function deleteProjectAction(projectId: string) {
  return runServerAction(async () => {
    const session = await requireSession();
    const overview = await deleteProject(session.user.role, projectId);
    revalidatePath("/projects");
    revalidatePath("/");
    return overview;
  });
}

export async function setProjectTargetAction(
  input: z.input<typeof setProjectTargetSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = setProjectTargetSchema.parse(input);
    const project = await setProjectTarget(
      session.user.role,
      parsed.project_id,
      parsed.target_hours,
      parsed.expected_target_hours,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    return project;
  });
}

export async function projectDetailAction(projectId: string) {
  return runServerAction(async () => {
    const session = await requireSession();
    return getProjectDetail(projectId, session.user.id, session.user.role);
  });
}

export async function saveActivityAction(
  input: z.input<typeof saveActivitySchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = saveActivitySchema.parse(input);
    const detail = await saveActivity(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    revalidatePath("/projects");
    return detail;
  });
}

export async function reviewActivityAction(
  input: z.input<typeof reviewActivitySchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = reviewActivitySchema.parse(input);
    const detail = await reviewActivity(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    return detail;
  });
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  partsScheduleImportInputSchema,
  resultsActivityInputSchema,
  resultsActivityRevisionInputSchema,
  resultsBlockerInputSchema,
  resultsClosureInputSchema,
  resultsCommitmentInputSchema,
  resultsResolveInputSchema,
  resultsReviewInputSchema,
} from "@/lib/schemas/results";
import {
  applyPartsScheduleImport,
  exportPartsSchedule,
  getPartsScheduleTemplate,
  previewPartsScheduleImport,
} from "@/server/domain/parts/schedule";
import { getProjectResultsCapabilities } from "@/server/domain/results/capabilities";
import {
  getResultsDetail,
  requestActivityRevision,
  resolveResultsConflict,
  reviewResultsDeliverable,
  saveResultsActivity,
  saveResultsBlocker,
  saveResultsCommitment,
  setResultsClosure,
} from "@/server/domain/results/store";
import { runServerAction } from "@/server/http/action";
import { requireSession } from "@/server/http/guard";

export async function projectResultsCapabilitiesAction(projectId: string) {
  return runServerAction(async () => {
    const session = await requireSession();
    return getProjectResultsCapabilities(
      projectId,
      session.user.id,
      session.user.role,
    );
  });
}

export async function resultsDetailAction(projectId: string) {
  return runServerAction(async () => {
    const session = await requireSession();
    return getResultsDetail(projectId, session.user.id, session.user.role);
  });
}

export async function saveResultsCommitmentAction(
  input: z.input<typeof resultsCommitmentInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = resultsCommitmentInputSchema.parse(input);
    const detail = await saveResultsCommitment(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    revalidatePath("/projects");
    return detail;
  });
}

export async function saveResultsActivityAction(
  input: z.input<typeof resultsActivityInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = resultsActivityInputSchema.parse(input);
    const detail = await saveResultsActivity(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    return detail;
  });
}

export async function saveResultsBlockerAction(
  input: z.input<typeof resultsBlockerInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = resultsBlockerInputSchema.parse(input);
    const detail = await saveResultsBlocker(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    return detail;
  });
}

export async function requestActivityRevisionAction(
  input: z.input<typeof resultsActivityRevisionInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = resultsActivityRevisionInputSchema.parse(input);
    const detail = await requestActivityRevision(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    return detail;
  });
}

export async function reviewResultsDeliverableAction(
  input: z.input<typeof resultsReviewInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = resultsReviewInputSchema.parse(input);
    const detail = await reviewResultsDeliverable(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    return detail;
  });
}

export async function setResultsClosureAction(
  input: z.input<typeof resultsClosureInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = resultsClosureInputSchema.parse(input);
    const detail = await setResultsClosure(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    revalidatePath("/projects");
    return detail;
  });
}

export async function resolveResultsConflictAction(
  input: z.input<typeof resultsResolveInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = resultsResolveInputSchema.parse(input);
    const detail = await resolveResultsConflict(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    return detail;
  });
}

export async function previewPartsScheduleImportAction(
  input: z.input<typeof partsScheduleImportInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = partsScheduleImportInputSchema.parse(input);
    return previewPartsScheduleImport(
      session.user.id,
      session.user.role,
      parsed,
    );
  });
}

export async function applyPartsScheduleImportAction(
  input: z.input<typeof partsScheduleImportInputSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = partsScheduleImportInputSchema.parse(input);
    const detail = await applyPartsScheduleImport(
      session.user.id,
      session.user.role,
      parsed,
    );
    revalidatePath(`/projects/${parsed.project_id}`);
    return detail;
  });
}

export async function exportPartsScheduleAction(
  projectId: string,
  format: "json" | "csv",
) {
  return runServerAction(async () => {
    const session = await requireSession();
    return exportPartsSchedule(
      projectId,
      session.user.id,
      session.user.role,
      format,
    );
  });
}

export async function downloadPartsScheduleTemplateAction(projectId: string) {
  return runServerAction(async () => {
    await requireSession();
    return getPartsScheduleTemplate(projectId);
  });
}

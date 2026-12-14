"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  isoDateSchema,
  saveIncidentSchema,
  savePlantCatalogsSchema,
  savePreferencesSchema,
} from "@/lib/schemas/core";
import {
  getIncidentsOverview,
  saveIncident,
} from "@/server/domain/incidents/incidents";
import {
  getPlantCatalogs,
  savePlantCatalogs,
} from "@/server/domain/plant/catalogs";
import {
  getUserPreferences,
  resetUserPreferences,
  saveUserPreferences,
} from "@/server/domain/preferences/preferences";
import { runServerAction } from "@/server/http/action";
import { requireSession } from "@/server/http/guard";
import { getWeeklySnapshot } from "@/server/reporting/weekly";

export async function plantCatalogsAction() {
  return runServerAction(async () => {
    const session = await requireSession();
    return getPlantCatalogs(session.user.role);
  });
}

export async function savePlantCatalogsAction(
  input: z.input<typeof savePlantCatalogsSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = savePlantCatalogsSchema.parse(input);
    const view = await savePlantCatalogs(session.user.role, parsed);
    revalidatePath("/settings");
    return view;
  });
}

export async function incidentsOverviewAction() {
  return runServerAction(async () => {
    const session = await requireSession();
    return getIncidentsOverview(session.user.id, session.user.role);
  });
}

export async function saveIncidentAction(
  input: z.input<typeof saveIncidentSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = saveIncidentSchema.parse(input);
    const overview = await saveIncident(
      session.user.id,
      session.user.name,
      session.user.role,
      parsed,
    );
    revalidatePath("/incidents");
    revalidatePath("/");
    return overview;
  });
}

export async function userPreferencesAction() {
  return runServerAction(async () => {
    const session = await requireSession();
    return getUserPreferences(session.user.id);
  });
}

export async function saveUserPreferencesAction(
  input: z.input<typeof savePreferencesSchema>,
) {
  return runServerAction(async () => {
    const session = await requireSession();
    const parsed = savePreferencesSchema.parse(input);
    const view = await saveUserPreferences(session.user.id, parsed);
    revalidatePath("/settings");
    return view;
  });
}

export async function resetUserPreferencesAction() {
  return runServerAction(async () => {
    const session = await requireSession();
    const view = await resetUserPreferences(session.user.id);
    revalidatePath("/settings");
    return view;
  });
}

export async function weeklySnapshotAction(reportingDate: string) {
  return runServerAction(async () => {
    const session = await requireSession();
    const date = isoDateSchema.parse(reportingDate);
    return getWeeklySnapshot(
      session.user.id,
      session.user.name,
      session.user.role,
      date,
    );
  });
}

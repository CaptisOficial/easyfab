import { prisma } from "@/server/db/prisma";
import {
  LanguagePreference,
  ThemePreference,
  UiScale,
} from "@/server/db/types";
import type { SavePreferencesInput } from "@/lib/schemas/core";
import { DomainHttpError } from "@/server/http/errors";

export interface PreferencesView {
  preferences: {
    version: 1;
    workspace_id: string;
    user_id: string;
    theme: ThemePreference;
    ui_scale: UiScale;
    language: LanguagePreference;
  };
  revision: string | null;
  warning: string | null;
}

const WEB_WORKSPACE_ID = "00000000000000000000000000000001";

function toView(
  userId: string,
  row: {
    theme: ThemePreference;
    uiScale: UiScale;
    language: LanguagePreference;
    updatedAt: Date;
  } | null,
): PreferencesView {
  if (!row) {
    return {
      preferences: {
        version: 1,
        workspace_id: WEB_WORKSPACE_ID,
        user_id: userId,
        theme: ThemePreference.light,
        ui_scale: UiScale.standard,
        language: LanguagePreference.es,
      },
      revision: null,
      warning: null,
    };
  }
  return {
    preferences: {
      version: 1,
      workspace_id: WEB_WORKSPACE_ID,
      user_id: userId,
      theme: row.theme,
      ui_scale: row.uiScale,
      language: row.language,
    },
    revision: row.updatedAt.toISOString(),
    warning: null,
  };
}

export async function getUserPreferences(
  userId: string,
): Promise<PreferencesView> {
  const row = await prisma.userPreference.findUnique({ where: { userId } });
  return toView(userId, row);
}

export async function saveUserPreferences(
  userId: string,
  input: SavePreferencesInput,
): Promise<PreferencesView> {
  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.userPreference.findUnique({ where: { userId } });
    if (
      input.expected_revision &&
      existing &&
      existing.updatedAt.toISOString() !== input.expected_revision
    ) {
      throw new DomainHttpError(
        409,
        "Las preferencias cambiaron en otra sesión. Actualiza antes de guardar.",
      );
    }
    return tx.userPreference.upsert({
      where: { userId },
      create: {
        userId,
        theme: input.theme,
        uiScale: input.ui_scale,
        language: input.language,
      },
      update: {
        theme: input.theme,
        uiScale: input.ui_scale,
        language: input.language,
      },
    });
  });
  return toView(userId, saved);
}

export async function resetUserPreferences(
  userId: string,
): Promise<PreferencesView> {
  await prisma.userPreference.deleteMany({ where: { userId } });
  return toView(userId, null);
}

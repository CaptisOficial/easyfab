import { requireSession } from "@/server/http/guard";
import { getPlantCatalogs } from "@/server/domain/plant/catalogs";
import { getUserPreferences } from "@/server/domain/preferences/preferences";
import { SettingsClient } from "@/features/settings/SettingsClient";

export default async function SettingsPage() {
  const session = await requireSession();
  const [prefs, catalogs] = await Promise.all([
    getUserPreferences(session.user.id),
    getPlantCatalogs(session.user.role),
  ]);

  return (
    <SettingsClient
      initialPrefs={{
        ...prefs,
        preferences: { ...prefs.preferences },
      }}
      initialCatalogs={catalogs}
    />
  );
}

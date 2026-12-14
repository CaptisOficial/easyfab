"use client";

import { useState } from "react";
import {
  resetUserPreferences,
  saveUserPreferences,
  type PlantCatalogs,
  type PreferencesView,
} from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Props {
  initialPrefs: PreferencesView;
  initialCatalogs: PlantCatalogs;
}

export function SettingsClient({ initialPrefs, initialCatalogs }: Props) {
  const { lang, setLang, tError } = useI18n();
  const [prefs, setPrefs] = useState(initialPrefs);
  const [theme, setTheme] = useState<"light" | "dark" | "system">(
    prefs.preferences.theme,
  );
  const [uiScale, setUiScale] = useState<"standard" | "large">(
    prefs.preferences.ui_scale,
  );
  const [prefLang, setPrefLang] = useState<"es" | "en">(
    prefs.preferences.language ?? "es",
  );
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  function applyDomTheme(t: "light" | "dark" | "system", s: "standard" | "large") {
    if (typeof document === "undefined") return;
    if (t === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    if (s === "large") {
      document.documentElement.setAttribute("data-scale", "large");
    } else {
      document.documentElement.removeAttribute("data-scale");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const next = await saveUserPreferences({
        theme,
        ui_scale: uiScale,
        language: prefLang,
        expected_revision: prefs.revision,
      });
      setPrefs(next);
      setLang(prefLang);
      applyDomTheme(theme, uiScale);
      setStatusMsg(lang === "es" ? "Preferencias guardadas." : "Preferences saved.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const next = await resetUserPreferences();
      setPrefs(next);
      setTheme(next.preferences.theme);
      setUiScale(next.preferences.ui_scale);
      setPrefLang(next.preferences.language ?? "es");
      setLang(next.preferences.language ?? "es");
      applyDomTheme(next.preferences.theme, next.preferences.ui_scale);
      setStatusMsg(lang === "es" ? "Preferencias restablecidas." : "Preferences reset.");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <form onSubmit={handleSave} className="work-card space-y-3 text-xs">
        <h3 className="text-sm font-bold">
          {lang === "es"
            ? "Preferencias Personales (PostgreSQL)"
            : "User Preferences (PostgreSQL)"}
        </h3>
        {statusMsg && (
          <p className="border border-emerald-500 bg-emerald-50 p-2 text-emerald-800">
            {statusMsg}
          </p>
        )}
        {error !== null && (
          <p role="alert" className="border border-kmx-red bg-kmx-red-tint p-2 text-kmx-red">
            {tError(error)}
          </p>
        )}
        <label className="field">
          {lang === "es" ? "Tema" : "Theme"}
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as typeof theme)}
          >
            <option value="light">{lang === "es" ? "Claro" : "Light"}</option>
            <option value="dark">{lang === "es" ? "Oscuro" : "Dark"}</option>
            <option value="system">{lang === "es" ? "Sistema" : "System"}</option>
          </select>
        </label>
        <label className="field">
          {lang === "es" ? "Escala de interfaz" : "UI Scale"}
          <select
            value={uiScale}
            onChange={(e) => setUiScale(e.target.value as typeof uiScale)}
          >
            <option value="standard">{lang === "es" ? "Estándar" : "Standard"}</option>
            <option value="large">{lang === "es" ? "Grande" : "Large"}</option>
          </select>
        </label>
        <label className="field">
          {lang === "es" ? "Idioma" : "Language"}
          <select
            value={prefLang}
            onChange={(e) => setPrefLang(e.target.value as "es" | "en")}
          >
            <option value="es">Español (ES)</option>
            <option value="en">English (EN)</option>
          </select>
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" disabled={busy} className="btn-primary">
            {lang === "es" ? "Guardar" : "Save"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleReset()}
            className="action"
          >
            {lang === "es" ? "Restablecer" : "Reset"}
          </button>
        </div>
      </form>

      <section className="work-card space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">
            {lang === "es" ? "Catálogos de Planta" : "Plant Catalogs"}
          </h3>
          <span className="border border-kmx-gray-300 bg-kmx-gray-50 px-2 py-0.5 font-semibold">
            {initialCatalogs.can_edit
              ? lang === "es"
                ? "Admin"
                : "Admin"
              : lang === "es"
                ? "Solo lectura"
                : "Read-only"}
          </span>
        </div>
        <div className="space-y-2">
          <div className="flex justify-between border border-kmx-gray-300 p-2">
            <span>{lang === "es" ? "Líneas" : "Lines"}</span>
            <span className="font-bold">{initialCatalogs.config.lines.length}</span>
          </div>
          <div className="flex justify-between border border-kmx-gray-300 p-2">
            <span>{lang === "es" ? "Máquinas / Estaciones" : "Machines / Stations"}</span>
            <span className="font-bold">{initialCatalogs.config.machines.length}</span>
          </div>
          <div className="flex justify-between border border-kmx-gray-300 p-2">
            <span>{lang === "es" ? "Tipos de falla" : "Failure types"}</span>
            <span className="font-bold">
              {initialCatalogs.config.failure_types.length}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

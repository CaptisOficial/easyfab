"use client";

import { useState, type FormEvent } from "react";
import { provisionInitialAdmin } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { initialAdminSchema } from "@/lib/schemas/auth";

interface InitialAdminFormProps {
  onReady: () => Promise<void>;
}

export function InitialAdminForm({ onReady }: InitialAdminFormProps) {
  const { t, tError } = useI18n();
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [temporary, setTemporary] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = initialAdminSchema.safeParse({ id, name });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Datos inválidos.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      setTemporary(await provisionInitialAdmin(parsed.data.id, parsed.data.name));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function proceed() {
    setBusy(true);
    setError(null);
    try {
      await onReady();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const errorText = error !== null && error !== "" ? tError(error) : "";

  return (
    <div className="space-y-3">
      <h3 className="font-bold">{t("auth.initialAdmin.title")}</h3>
      <p className="text-sm text-kmx-gray-600">{t("auth.initialAdmin.subtitle")}</p>
      {errorText ? (
        <p role="alert" className="text-sm text-kmx-red">
          {errorText}
        </p>
      ) : null}
      {temporary ? (
        <div role="status" className="space-y-3">
          <p className="text-sm">
            {t("auth.initialAdmin.created", { id: id.trim() })}
          </p>
          <output className="block rounded-sm border border-kmx-gray-300 bg-kmx-gray-50 p-2 font-mono text-sm">
            {temporary}
          </output>
          <p className="text-sm text-kmx-gray-600">
            {t("auth.initialAdmin.nextStep")}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={proceed}
            className="btn-primary"
          >
            {t("auth.initialAdmin.continue")}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="field">
            {t("auth.initialAdmin.userId")}
            <input
              required
              disabled={busy}
              maxLength={64}
              pattern="[A-Za-z0-9_-]+"
              value={id}
              onChange={(e) => setId(e.target.value)}
            />
          </label>
          <label className="field">
            {t("auth.fullName")}
            <input
              required
              disabled={busy}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? t("common.creating") : t("auth.initialAdmin.submit")}
          </button>
        </form>
      )}
    </div>
  );
}

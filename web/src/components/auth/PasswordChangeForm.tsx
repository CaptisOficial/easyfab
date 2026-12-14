"use client";

import { useState, type FormEvent } from "react";
import { changePassword } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { passwordChangeSchema } from "@/lib/schemas/auth";

type PasswordError =
  | { kind: "mismatch" }
  | { kind: "raw"; raw: unknown }
  | null;

interface PasswordChangeFormProps {
  onChanged: () => void;
}

export function PasswordChangeForm({ onChanged }: PasswordChangeFormProps) {
  const { t, tError } = useI18n();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PasswordError>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      setError({ kind: "mismatch" });
      return;
    }

    const parsed = passwordChangeSchema.safeParse({
      newPassword: password,
      confirmPassword: confirmation,
    });
    if (!parsed.success) {
      setError({
        kind: "raw",
        raw: parsed.error.issues[0]?.message ?? "Contraseña inválida.",
      });
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await changePassword(parsed.data.newPassword);
      onChanged();
    } catch (e) {
      setError({ kind: "raw", raw: e });
    } finally {
      setPassword("");
      setConfirmation("");
      setBusy(false);
    }
  }

  const errorText =
    error === null
      ? ""
      : error.kind === "mismatch"
        ? t("auth.passwordChange.mismatch")
        : tError(error.raw);

  return (
    <form onSubmit={submit} className="space-y-3">
      <p role="status" className="text-sm text-kmx-gray-600">
        {t("auth.passwordChange.prompt")}
      </p>
      {errorText ? (
        <p role="alert" className="text-sm text-kmx-red">
          {errorText}
        </p>
      ) : null}
      <label className="field">
        {t("auth.passwordChange.newLabel")}
        <input
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={8}
          required
          disabled={busy}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <label className="field">
        {t("auth.passwordChange.confirmLabel")}
        <input
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={8}
          required
          disabled={busy}
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
        />
      </label>
      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? t("common.saving") : t("auth.passwordChange.submit")}
      </button>
    </form>
  );
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { listLoginUsers, login } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import {
  loginSchema,
  type LoginChoice,
  type SessionUser,
} from "@/lib/schemas/auth";
import { InitialAdminForm } from "./auth/InitialAdminForm";
import { PasswordChangeForm } from "./auth/PasswordChangeForm";
import { KawasakiLogo } from "./branding/KawasakiLogo";

interface LoginProps {
  initialMode?: "normal" | "change-password";
  initialReason?: string | null;
  onAuthenticated?: (user: SessionUser) => void;
}

export function Login({
  initialMode = "normal",
  initialReason = null,
  onAuthenticated,
}: LoginProps) {
  const router = useRouter();
  const { lang, setLang, t, tError } = useI18n();
  const [requiresAdmin, setRequiresAdmin] = useState(false);
  const [users, setUsers] = useState<LoginChoice[]>([]);
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [restrictedUser, setRestrictedUser] = useState<SessionUser | null>(null);
  const [busy, setBusy] = useState(initialMode === "normal");
  const [error, setError] = useState<unknown>(null);
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  const showSessionChanged = initialReason === "session-changed";

  async function loadUsers() {
    setBusy(true);
    try {
      const items = await listLoginUsers();
      setUsers(items.users);
      setUserId(items.users[0]?.id ?? "");
      setRequiresAdmin(items.requires_admin);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initialMode === "change-password") {
      setBusy(false);
      return;
    }
    let active = true;
    listLoginUsers()
      .then((items) => {
        if (active) {
          setUsers(items.users);
          setUserId(items.users[0]?.id ?? "");
          setRequiresAdmin(items.requires_admin);
        }
      })
      .catch((e) => {
        if (active) setError(e);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [initialMode]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = loginSchema.safeParse({ userId, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Datos inválidos.");
      return;
    }

    setBusy(true);
    setError(null);
    setPasswordUpdated(false);
    try {
      const authenticated = await login(
        parsed.data.userId,
        parsed.data.password,
      );
      if (authenticated.must_change_password) {
        setRestrictedUser(authenticated);
      } else if (onAuthenticated) {
        onAuthenticated(authenticated);
      } else {
        router.push("/");
      }
    } catch (e) {
      setError(e);
    } finally {
      setPassword("");
      setBusy(false);
    }
  }

  const errorText = error !== null && error !== "" ? tError(error) : "";
  const inPasswordChange =
    initialMode === "change-password" || Boolean(restrictedUser?.must_change_password);

  return (
    <section
      aria-labelledby="login-title"
      className="mx-auto w-full max-w-md rounded-sm border border-kmx-gray-300 border-t-4 border-t-kmx-carbon bg-surface p-6 shadow-sm"
    >
      <div className="mb-5 flex items-center justify-between gap-2 border-b border-kmx-gray-300 pb-4">
        <div className="flex items-center gap-2.5">
          <KawasakiLogo className="h-7 w-auto text-kmx-carbon" />
          <div aria-hidden="true" className="h-5 w-px bg-kmx-gray-300" />
          <h2 id="login-title" className="text-base font-extrabold tracking-tight">
            {t("login.title")}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setLang(lang === "es" ? "en" : "es")}
          aria-label={t("prefs.language")}
          title={t("prefs.language")}
          className="rounded-sm border border-kmx-gray-300 px-2 py-1 text-xs font-bold uppercase text-kmx-carbon hover:border-kmx-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kmx-lime"
        >
          {lang === "es" ? "ES" : "EN"}
        </button>
      </div>

      {showSessionChanged ? (
        <p
          role="status"
          className="mb-4 rounded-sm border border-kmx-amber bg-kmx-amber-tint px-3 py-2 text-xs font-semibold text-kmx-carbon"
        >
          {t("login.sessionChangedNotice")}
        </p>
      ) : null}

      {passwordUpdated ? (
        <p
          role="status"
          className="mb-4 rounded-sm border border-kmx-lime bg-kmx-lime-tint px-3 py-2 text-xs font-semibold text-kmx-carbon"
        >
          {t("login.passwordUpdated")}
        </p>
      ) : null}

      {errorText ? (
        <p
          role="alert"
          className="mb-4 rounded-sm border border-kmx-red/40 bg-kmx-red-tint px-3 py-2 text-xs font-semibold text-kmx-red"
        >
          {errorText}
        </p>
      ) : null}

      {inPasswordChange ? (
        <div className="space-y-4">
          {restrictedUser ? (
            <p className="text-xs font-semibold text-kmx-gray-600">
              {t("login.sessionBanner", {
                name: restrictedUser.name,
                role: t(`role.${restrictedUser.role}` as const),
              })}
            </p>
          ) : null}
          <PasswordChangeForm
            onChanged={() => {
              setRestrictedUser(null);
              setPasswordUpdated(true);
              if (initialMode === "change-password") {
                router.replace("/login");
              } else {
                void loadUsers();
              }
            }}
          />
        </div>
      ) : !busy && requiresAdmin && !errorText ? (
        <InitialAdminForm onReady={loadUsers} />
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {busy ? (
            <p role="status" className="text-xs text-kmx-gray-600">
              {t("login.checking")}
            </p>
          ) : null}
          {!busy && !users.length && !requiresAdmin && !errorText ? (
            <p className="text-sm text-kmx-gray-600">
              {t("login.noEnabledUsers")}
            </p>
          ) : null}
          <label className="field">
            {t("login.userLabel")}
            <select
              value={userId}
              required
              onChange={(e) => setUserId(e.target.value)}
              disabled={busy || !users.length}
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.id}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t("login.pinLabel")}
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              minLength={8}
              maxLength={8}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy || !users.length}
              required
            />
          </label>
          <button
            type="submit"
            className="btn-primary w-full py-2"
            disabled={busy || !userId || !password}
          >
            {t("login.submit")}
          </button>
        </form>
      )}
    </section>
  );
}

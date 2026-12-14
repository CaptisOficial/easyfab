"use client";

import { useEffect, useState, type Ref } from "react";
import { LogOut, Menu } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { SessionUser } from "@/lib/schemas/auth";
import { KawasakiLogo } from "./branding/KawasakiLogo";

interface TopNavProps {
  user: SessionUser | null;
  pageTitle?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  logoutDisabled?: boolean;
  onLogout: () => void;
  onOpenMobileMenu?: () => void;
}

export function TopNav({
  user,
  pageTitle,
  headingRef,
  logoutDisabled = false,
  onLogout,
  onOpenMobileMenu,
}: TopNavProps) {
  const { lang, setLang, t, formatDate } = useI18n();
  const [today, setToday] = useState<Date | null>(null);

  useEffect(() => {
    setToday(new Date());
    const timer = window.setInterval(() => setToday(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const roleLabel = user ? t(`role.${user.role}` as const) : "";

  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-kmx-lime bg-kmx-carbon px-4 py-2 text-white">
      {onOpenMobileMenu ? (
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t("nav.openMenu")}
          className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-kmx-border-dark text-white hover:border-kmx-lime hover:text-kmx-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kmx-lime lg:hidden"
        >
          <Menu size={18} aria-hidden="true" />
        </button>
      ) : null}

      <div className="flex items-center gap-2.5">
        <KawasakiLogo className="h-7 w-auto" theme="dark" />
        <div aria-hidden="true" className="h-5 w-px bg-kmx-border-dark" />
        <h1 className="text-sm font-extrabold uppercase tracking-wider">
          Easy<span className="text-kmx-lime">FAB</span>
        </h1>
        {pageTitle ? (
          <h2
            ref={headingRef}
            tabIndex={-1}
            aria-live="polite"
            className="hidden min-w-0 border-l border-kmx-border-dark pl-3 text-xs font-semibold text-kmx-gray-300 outline-none sm:inline"
          >
            {pageTitle}
          </h2>
        ) : null}
      </div>

      <div className="ml-auto flex items-center gap-3">
        {today ? (
          <time
            dateTime={today.toISOString()}
            className="hidden whitespace-nowrap text-xs text-kmx-gray-300 md:inline"
          >
            {formatDate(today)}
          </time>
        ) : null}

        <button
          type="button"
          onClick={() => setLang(lang === "es" ? "en" : "es")}
          aria-label={t("prefs.language")}
          title={t("prefs.language")}
          className="rounded-sm border border-kmx-border-dark px-2 py-1 text-xs font-bold uppercase text-kmx-gray-300 hover:border-kmx-lime hover:text-kmx-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kmx-lime"
        >
          {lang === "es" ? "ES" : "EN"}
        </button>

        {user ? (
          <div className="flex min-w-0 items-center gap-3 border-l border-kmx-border-dark pl-3">
            <div className="min-w-0 text-right leading-tight">
              <p
                className="max-w-44 truncate text-xs font-bold text-white"
                title={user.name}
              >
                {user.name}
              </p>
              <p className="text-xs font-semibold uppercase tracking-wide text-kmx-lime">
                {roleLabel}
              </p>
            </div>
            <button
              type="button"
              title={t("nav.logoutTitle")}
              aria-label={t("nav.logoutTitle")}
              disabled={logoutDisabled}
              onClick={onLogout}
              className="flex h-9 items-center gap-1.5 rounded-sm border border-kmx-border-dark px-2.5 text-xs font-semibold text-white hover:border-kmx-lime hover:text-kmx-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kmx-lime disabled:opacity-50"
            >
              <LogOut size={16} aria-hidden="true" />
              <span className="hidden md:inline">{t("nav.logout")}</span>
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}

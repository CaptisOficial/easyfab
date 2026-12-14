"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CalendarRange,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { useI18n, type MessageKey } from "@/lib/i18n";
import type { UserRole } from "@/lib/schemas/auth";
import { RoleGate } from "./RoleGate";

interface NavItem {
  href: string;
  labelKey: MessageKey;
  icon: typeof BarChart3;
  roles?: readonly UserRole[];
  matchPrefix?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", labelKey: "nav.sidebar.weeklyReport", icon: BarChart3 },
  {
    href: "/projects",
    labelKey: "nav.sidebar.projectsGantt",
    icon: CalendarRange,
    matchPrefix: true,
  },
  {
    href: "/incidents",
    labelKey: "nav.sidebar.incidents",
    icon: AlertTriangle,
    matchPrefix: true,
  },
  {
    href: "/settings",
    labelKey: "nav.sidebar.settings",
    icon: Settings,
    matchPrefix: true,
  },
  {
    href: "/admin/users",
    labelKey: "nav.sidebar.adminUsers",
    icon: ShieldCheck,
    roles: ["admin"],
    matchPrefix: true,
  },
];

interface AppSidebarProps {
  role: UserRole;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.matchPrefix) {
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }
  return pathname === item.href;
}

function NavList({
  role,
  pathname,
  onNavigate,
}: {
  role: UserRole;
  pathname: string;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();

  return (
    <nav aria-label={t("nav.mainNav")} className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isRouteActive(pathname, item);
        const linkEl = (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-sm px-3 py-2 text-xs font-semibold transition-colors ${
              active
                ? "border-l-4 border-kmx-lime bg-kmx-lime-tint font-bold text-kmx-carbon"
                : "border-l-4 border-transparent text-kmx-gray-600 hover:bg-kmx-gray-100 hover:text-kmx-carbon"
            }`}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{t(item.labelKey)}</span>
          </Link>
        );

        if (item.roles) {
          return (
            <RoleGate key={item.href} role={role} allowedRoles={item.roles}>
              {linkEl}
            </RoleGate>
          );
        }

        return linkEl;
      })}
    </nav>
  );
}

export function AppSidebar({
  role,
  mobileOpen,
  onCloseMobile,
}: AppSidebarProps) {
  const { t } = useI18n();
  const pathname = usePathname() ?? "/";

  return (
    <>
      <aside className="hidden w-56 shrink-0 flex-col justify-between border-r border-kmx-gray-300 bg-surface p-3 lg:flex">
        <NavList role={role} pathname={pathname} />
        <div className="space-y-1 border-t border-kmx-gray-300 pt-3 text-xs text-kmx-gray-600">
          <div className="font-semibold text-kmx-carbon">
            {t("nav.sidebar.brandSub")}
          </div>
          <div>{t("nav.sidebar.webOnly")}</div>
        </div>
      </aside>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onCloseMobile}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("nav.menuTitle")}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-64 flex-col justify-between border-r border-kmx-gray-300 bg-surface p-4"
          >
            <div>
              <div className="mb-3 flex items-center justify-between border-b border-kmx-gray-300 pb-3">
                <span className="text-sm font-extrabold uppercase tracking-wider">
                  Easy<span className="text-kmx-lime">FAB</span>
                </span>
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label={t("nav.closeMenu")}
                  className="rounded-sm border border-kmx-gray-300 p-1 text-xs hover:border-kmx-lime"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <NavList
                role={role}
                pathname={pathname}
                onNavigate={onCloseMobile}
              />
            </div>
            <div className="space-y-1 border-t border-kmx-gray-300 pt-3 text-xs text-kmx-gray-600">
              <div className="font-semibold text-kmx-carbon">
                {t("nav.sidebar.brandSub")}
              </div>
              <div>{t("nav.sidebar.webOnly")}</div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

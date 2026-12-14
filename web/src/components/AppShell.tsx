"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { logout } from "@/lib/api";
import type { SessionUser } from "@/lib/schemas/auth";
import { AppSidebar } from "./AppSidebar";
import { TopNav } from "./TopNav";

interface AppShellProps {
  user: SessionUser;
  pageTitle?: string;
  children: ReactNode;
}

export function AppShell({ user, pageTitle, children }: AppShellProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Even if session already expired, navigate to /login
    } finally {
      setLoggingOut(false);
      router.push("/login");
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav
        user={user}
        pageTitle={pageTitle}
        logoutDisabled={loggingOut}
        onLogout={handleLogout}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />
      <div className="relative flex min-w-0 flex-1">
        <AppSidebar
          role={user.role}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
        <main
          id="mainContent"
          className="min-w-0 flex-1 overflow-x-auto p-4 md:p-6"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

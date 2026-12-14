import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { I18nProvider } from "@/lib/i18n";
import { DomainHttpError } from "@/server/http/errors";
import { requireSession } from "@/server/http/guard";

export default async function AppShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  let sessionUser;
  try {
    const res = await requireSession();
    sessionUser = res.user;
  } catch (err) {
    if (err instanceof DomainHttpError && err.status === 403) {
      redirect("/login?mode=change-password");
    }
    redirect("/login");
  }

  return (
    <I18nProvider>
      <AppShell user={sessionUser}>{children}</AppShell>
    </I18nProvider>
  );
}

import type { ReactNode } from "react";
import { I18nProvider } from "@/lib/i18n";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <div className="flex min-h-screen flex-col items-center justify-center bg-kmx-gray-50 p-4">
        <main className="w-full max-w-md">{children}</main>
      </div>
    </I18nProvider>
  );
}

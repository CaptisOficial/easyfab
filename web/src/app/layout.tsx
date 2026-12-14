import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "EasyFAB — 10.FAB Fabrication Engineering",
  description:
    "Sistema corporativo de proyectos, actividades, incidencias y reporte semanal de ingeniería 10.FAB.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

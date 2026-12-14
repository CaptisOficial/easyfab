import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { I18nProvider } from "../../src/lib/i18n";
import { WeeklyReportClient } from "../../src/features/home/WeeklyReportClient";
import { ProjectsClient } from "../../src/features/projects/ProjectsClient";
import { AdminUsersClient } from "../../src/features/admin/AdminUsersClient";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
}));

describe("S08 feature pages (AC-11, AC-12)", () => {
  const sampleOverview = {
    projects: [
      {
        id: "p1",
        wbs: "WBS-104",
        name: "Punch Press Die",
        process_area: "Stamping",
        engineer_ids: ["eng1"],
        start_date: "2026-12-01",
        target_date: "2026-12-20",
        priority: 1,
        status: "In Progress" as const,
      },
    ],
    leads: [{ id: "eng1", name: "Engineer Uno" }],
    can_create: true,
    write_message: "Supervisor",
  };

  it("WeeklyReportClient muestra botón Exportar .xlsx solo a supervisor/admin", () => {
    const emptyIncidents = {
      records: [],
      legacy: [],
      catalogs: { version: 1 as const, machines: [], lines: [], failure_types: [] },
    };

    const { rerender } = render(
      <I18nProvider>
        <WeeklyReportClient
          user={{ id: "sup1", name: "Sup", role: "supervisor", must_change_password: false }}
          initialProjects={sampleOverview}
          initialIncidents={emptyIncidents}
        />
      </I18nProvider>,
    );
    expect(screen.getByText(/Exportar \.xlsx/i)).toBeTruthy();

    rerender(
      <I18nProvider>
        <WeeklyReportClient
          user={{ id: "eng1", name: "Eng", role: "engineer", must_change_password: false }}
          initialProjects={sampleOverview}
          initialIncidents={emptyIncidents}
        />
      </I18nProvider>,
    );
    expect(screen.queryByText(/Exportar \.xlsx/i)).toBeNull();
  });

  it("ProjectsClient oculta creación cuando can_create=false", () => {
    render(
      <I18nProvider>
        <ProjectsClient
          user={{ id: "eng1", name: "Eng", role: "engineer", must_change_password: false }}
          initialOverview={{ ...sampleOverview, can_create: false }}
        />
      </I18nProvider>,
    );
    expect(screen.queryByText(/Nuevo Proyecto/i)).toBeNull();
    expect(screen.getByText(/Punch Press Die/i)).toBeTruthy();
  });

  it("AdminUsersClient protege cuenta admin y muestra acciones para otros roles", () => {
    render(
      <I18nProvider>
        <AdminUsersClient
          initialUsers={[
            { id: "admin1", name: "Admin", role: "admin", status: "active" },
            { id: "eng1", name: "Eng", role: "engineer", status: "active" },
          ]}
        />
      </I18nProvider>,
    );
    expect(screen.getByText("Protegido")).toBeTruthy();
    expect(screen.getByText("Emitir temporal")).toBeTruthy();
  });
});

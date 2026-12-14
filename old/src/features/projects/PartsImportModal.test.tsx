// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PartsImportModal } from "./PartsImportModal";
import * as api from "../../lib/results-api";
import { I18nProvider } from "../../lib/i18n";

vi.mock("../../lib/results-api", () => ({
  previewPartsScheduleImport: vi.fn(),
  applyPartsScheduleImport: vi.fn(),
}));

afterEach(() => {
  cleanup();
  window.localStorage.removeItem("easyfab.lang");
});

beforeEach(() => {
  vi.resetAllMocks();
});

function makePreview(overrides: Partial<api.OperationsPartsSchedulePreview> = {}): api.OperationsPartsSchedulePreview {
  return {
    project_id: "project_1",
    expected_revision: null,
    source: { file_name: "plan.json", sheet_name: "New", snapshot_date: "2026-11-25", profile: "standard" },
    total_parts: 48,
    parts_with_dates: 34,
    valid_dates: 234,
    parts_with_photos: 45,
    empty_date_cells: 100,
    added: 48,
    updated: 0,
    unchanged: 0,
    removed: 0,
    conflicts: [],
    changes: [
      { part_id: "PRT-1", part_number: "235-5619", name: "Crating BKT", source_row: 2, status: "added", changed_fields: ["created"] },
    ],
    warnings: [],
    can_apply: true,
    is_noop: false,
    ...overrides,
  };
}

it("muestra vista previa y bloquea aplicar cuando hay conflictos, permitiendo cancelar sin escribir", async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  const onApplied = vi.fn();
  vi.mocked(api.previewPartsScheduleImport).mockResolvedValue(
    makePreview({
      can_apply: false,
      conflicts: [
        { code: "duplicate_identity", source_row: 12, part_id: "PRT-1", part_number: "235-5619", message: "Identidad duplicada en fila 12" },
      ],
    }),
  );

  render(
    <I18nProvider>
      <PartsImportModal projectId="project_1" expectedRevision={null} onApplied={onApplied} onClose={onClose} />
    </I18nProvider>,
  );

  const file = new File(['{"parts":[]}'], "plan.json", { type: "application/json" });
  const input = screen.getByLabelText(/Archivo de paquete/i) as HTMLInputElement;
  await user.upload(input, file);

  const dialog = screen.getByRole("dialog", { name: "Importar cronograma de piezas" });
  await within(dialog).findByText(/Identidad duplicada en fila 12/);

  const applyBtn = within(dialog).getByRole("button", { name: "Aplicar importación" }) as HTMLButtonElement;
  expect(applyBtn.disabled).toBe(true);

  await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(api.applyPartsScheduleImport).not.toHaveBeenCalled();
});

it("aplica importación CSV cuando la vista previa no tiene conflictos y envía expected_revision", async () => {
  const user = userEvent.setup();
  const onApplied = vi.fn();
  const rev = "c".repeat(64);
  vi.mocked(api.previewPartsScheduleImport).mockResolvedValue(makePreview({ expected_revision: rev }));
  vi.mocked(api.applyPartsScheduleImport).mockResolvedValue({} as api.ResultsDetail);

  render(
    <I18nProvider>
      <PartsImportModal projectId="project_1" expectedRevision={rev} onApplied={onApplied} onClose={vi.fn()} />
    </I18nProvider>,
  );

  const csvFile = new File(["part_number,name\nP-1,Bracket\n"], "plantilla.csv", { type: "text/csv" });
  await user.upload(screen.getByLabelText(/Archivo de paquete/i), csvFile);

  await screen.findByText("234");
  expect(api.previewPartsScheduleImport).toHaveBeenCalledWith(
    expect.objectContaining({ project_id: "project_1", expected_revision: rev, format: "csv", file_name: "plantilla.csv" }),
  );

  await user.type(screen.getByLabelText("Nota de importación (opcional)"), "Carga piloto");
  const applyBtn = screen.getByRole("button", { name: "Aplicar importación" });
  await user.click(applyBtn);

  await waitFor(() => {
    expect(api.applyPartsScheduleImport).toHaveBeenCalledWith(
      expect.objectContaining({
        project_id: "project_1",
        expected_revision: rev,
        format: "csv",
        file_name: "plantilla.csv",
        comment: "Carga piloto",
      }),
    );
    expect(onApplied).toHaveBeenCalledTimes(1);
  });
});

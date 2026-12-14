// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsGantt } from "./ResultsWorkGantt";
import { ProjectTimeline } from "./ProjectTimeline";
import { clearPartPhotoCache } from "./partPhotoCache";
import * as resultsApi from "../../lib/results-api";
import type { OperationsActivityEntry, OperationsPartsScheduleEntry, ResultsDeliverable } from "../../lib/results-api";
import type { ProjectsOverview } from "../../lib/api";
import { I18nProvider } from "../../lib/i18n";

vi.mock("../../lib/results-api", () => ({
  readPartPhoto: vi.fn(),
  exportPartsSchedule: vi.fn(),
  downloadPartsScheduleTemplate: vi.fn(),
}));

afterEach(() => {
  cleanup();
  clearPartPhotoCache();
  window.localStorage.removeItem("easyfab.lang");
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(resultsApi.readPartPhoto).mockResolvedValue([137, 80, 78, 71]);
  vi.mocked(resultsApi.downloadPartsScheduleTemplate).mockResolvedValue({
    file_name: "template.csv",
    format: "csv",
    content: "part_number,name\n",
  });
  vi.mocked(resultsApi.exportPartsSchedule).mockResolvedValue({
    file_name: "export.csv",
    format: "csv",
    content: "part_number,name\nP-100,Frame\n",
  });
});

const deliverable: ResultsDeliverable = {
  id: "deliv_1",
  title: "Estación validada",
  due_date: "2026-11-30",
  criteria: [{ id: "crit_1", description: "Capacidad verificada", evidence_required: true }],
};

const activityEntry: OperationsActivityEntry = {
  revision: "a".repeat(64),
  created_by: "eng",
  edited_by: "eng",
  recorded_at: "2026-10-30T12:00:00Z",
  activity: {
    id: "act_1",
    deliverable_id: "deliv_1",
    title: "Instalar prensa hidráulica",
    responsible_id: "Juan Pérez",
    forecast_start: "2026-11-02",
    forecast_due: "2026-11-12",
    dependency_ids: [],
    status: "in_progress",
    progress: 50,
    at_risk: true,
    hours_spent: null,
    note: null,
  },
  evidence: [],
};

describe("ResultsWorkGantt", () => {
  it("muestra fechas exactas de inicio, fin y duración al hacer hover o focus en la barra de actividad", () => {
    render(
      <ResultsGantt
        entries={[activityEntry]}
        deliverables={[deliverable]}
        projectStart="2026-11-01"
        projectTarget="2026-11-30"
        canPlan
        onUpdateActivity={vi.fn()}
      />
    );

    const bar = screen.getByRole("button", {
      name: /Instalar prensa hidráulica, del 2026-11-02 al 2026-11-12, avance 50%/,
    });

    fireEvent.mouseEnter(bar);
    const tooltip = screen.getByRole("tooltip");
    expect(within(tooltip).getByText("Instalar prensa hidráulica")).toBeTruthy();
    expect(within(tooltip).getByText("2026-11-02")).toBeTruthy();
    expect(within(tooltip).getByText("2026-11-12")).toBeTruthy();
    expect(within(tooltip).getByText("11 días")).toBeTruthy();
    expect(within(tooltip).getByText("En riesgo")).toBeTruthy();

    fireEvent.mouseLeave(bar);
    expect(screen.queryByRole("tooltip")).toBeNull();

    fireEvent.focus(bar);
    expect(screen.getByRole("tooltip")).toBeTruthy();
  });

  it("permite expandir/contraer el entregable independientemente y activar actividad con teclado", () => {
    const onUpdate = vi.fn();
    render(
      <ResultsGantt
        entries={[activityEntry]}
        deliverables={[deliverable]}
        projectStart="2026-11-01"
        projectTarget="2026-11-30"
        canPlan
        onUpdateActivity={onUpdate}
      />
    );

    const bar = screen.getByRole("button", { name: /Instalar prensa hidráulica/ });
    fireEvent.keyDown(bar, { key: "Enter" });
    expect(onUpdate).toHaveBeenCalledTimes(1);

    const toggleBtn = screen.getByRole("button", { name: "Contraer Estación validada" });
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggleBtn);
    expect(screen.getByRole("button", { name: "Expandir Estación validada" }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Instalar prensa hidráulica")).toBeNull();
  });

  it("integra piezas materializadas como entregables y actividades editables sobre eje semanal ISO (2026-W53 a 2027-W01)", async () => {
    const user = userEvent.setup();
    const onUpdateActivity = vi.fn();
    const partDeliverable: ResultsDeliverable = {
      id: "PRT-001",
      title: "P-100 · Soporte principal | Main Bracket",
      due_date: "2027-01-06",
      criteria: [{ id: "crit_PRT-001", description: "Validación de pieza", evidence_required: false }],
    };
    const partActivity: OperationsActivityEntry = {
      revision: "c".repeat(64),
      created_by: "supervisor",
      edited_by: "supervisor",
      recorded_at: "2026-11-25T10:00:00Z",
      activity: {
        id: "PRT-001_os",
        deliverable_id: "PRT-001",
        title: "OS and jig preparation",
        responsible_id: "Antonio",
        forecast_start: "2026-12-29",
        forecast_due: "2027-01-05",
        dependency_ids: [],
        status: "not_started",
        progress: 0,
        at_risk: false,
        hours_spent: null,
        note: null,
      },
      evidence: [],
    };
    const partsEntry: OperationsPartsScheduleEntry = {
      revision: "a".repeat(64),
      edited_by: "supervisor",
      recorded_at: "2026-11-25T10:00:00Z",
      schedule: {
        source: { file_name: "generic-plan.json", sheet_name: "Plan", snapshot_date: "2026-11-25", profile: "standard" },
        stage_definitions: [
          { key: "os_start", label: "Preparación OS | OS prep", kind: "range_start", range_group: "os", order: 1 },
          { key: "os_finish", label: "Fin OS | OS finish", kind: "range_end", range_group: "os", order: 2 },
        ],
        attribute_definitions: [
          { key: "raw_material", label: "Material | Raw material", group: "spec", order: 1 },
          { key: "remark", label: "Observaciones | Remark", group: "notes", order: 2 },
        ],
        parts: [
          {
            id: "PRT-001",
            part_number: "P-100",
            name: "Soporte principal | Main Bracket",
            model: "MOD-A\nMOD-B",
            source_row: 2,
            attributes: [
              { key: "raw_material", value: "Steel 11GA" },
              { key: "remark", value: "Revisar doblez\nLínea 2" },
            ],
            milestones: [
              { stage_key: "os_start", date: "2026-12-29" },
              { stage_key: "os_finish", date: "2027-01-05" },
            ],
            photo: { sha256: "b".repeat(64), ext: "png", size: 4, original_name: "p100.png" },
          },
        ],
      },
    };

    render(
      <I18nProvider>
        <ResultsGantt
          projectId="project_1"
          entries={[activityEntry, partActivity]}
          deliverables={[deliverable, partDeliverable]}
          projectStart="2026-12-28"
          projectTarget="2027-01-10"
          canPlan
          partsSchedule={partsEntry}
          canManageParts={false}
          onUpdateActivity={onUpdateActivity}
        />
      </I18nProvider>,
    );

    // Mismo eje semanal ISO incluye 2026-W53 y 2027-W01 sin sección separada "Planeación por pieza"
    expect(screen.getByText("2026-W53")).toBeTruthy();
    expect(screen.getByText("2027-W01")).toBeTruthy();
    expect(screen.queryByText(/Planeación por pieza/)).toBeNull();
    expect(screen.getByText("Estación validada")).toBeTruthy();
    expect(screen.getByText("P-100 · Soporte principal")).toBeTruthy();
    expect(screen.getByText("MOD-A / MOD-B")).toBeTruthy();

    // Hito de pieza es una Activity real editable: clic abre onUpdateActivity
    const osBar = screen.getByRole("button", { name: /OS and jig preparation, del 2026-12-29 al 2027-01-05/ });
    await user.click(osBar);
    expect(onUpdateActivity).toHaveBeenCalledWith(partActivity);

    // Engineer / Admin sin canManageParts no ven Importar piezas, pero sí Plantilla CSV y Exportar
    expect(screen.queryByRole("button", { name: "Importar piezas" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Plantilla CSV" }));
    expect(resultsApi.downloadPartsScheduleTemplate).toHaveBeenCalledWith("project_1");
    await user.click(screen.getByRole("button", { name: "Exportar CSV" }));
    expect(resultsApi.exportPartsSchedule).toHaveBeenCalledWith("project_1", "csv", false);
    await user.click(screen.getByRole("button", { name: "Exportar JSON" }));
    expect(resultsApi.exportPartsSchedule).toHaveBeenCalledWith("project_1", "json", true);

    // Búsqueda filtra entregables por modelo de pieza
    await user.type(screen.getByLabelText("Buscar entregable o pieza"), "MOD-B");
    expect(screen.getByText("P-100 · Soporte principal")).toBeTruthy();
    expect(screen.queryByText("Estación validada")).toBeNull();

    // Clic en miniatura/ficha abre PartDetailModal con foto bajo demanda y atributos
    await user.click(screen.getByRole("button", { name: "Ver ficha de pieza P-100 · Soporte principal" }));
    const dialog = await screen.findByRole("dialog", { name: "Soporte principal" });
    expect(within(dialog).getByText("Steel 11GA")).toBeTruthy();
    expect(within(dialog).getByText(/Revisar doblez/)).toBeTruthy();
    expect(within(dialog).getByText("OS and jig preparation")).toBeTruthy();
    await waitFor(() => {
      expect(resultsApi.readPartPhoto).toHaveBeenCalledWith("project_1", "b".repeat(64));
    });
  });
});

describe("ProjectTimeline compacto y tooltip", () => {
  it("compacta múltiples responsables en iniciales apiladas con +N y muestra fechas exactas en hover", () => {
    const data: ProjectsOverview = {
      can_create: false,
      write_message: "Solo lectura",
      leads: [
        { id: "eng1", name: "Juan Pérez" },
        { id: "eng2", name: "Ana López" },
        { id: "eng3", name: "Carlos Ruiz" },
      ],
      projects: [
        {
          id: "PRJ-1",
          wbs: "FAB-10",
          name: "Línea Soldadura",
          process_area: "Soldadura de Cuadros",
          engineer_ids: ["eng1", "eng2", "eng3"],
          start_date: "2026-11-01",
          target_date: "2026-11-20",
          status: "In Progress",
        },
      ],
    };

    render(<ProjectTimeline data={data} onOpen={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Fecha de referencia"), { target: { value: "2026-11-05" } });

    const respCell = screen.getByRole("cell", { name: "Juan Pérez, Ana López, Carlos Ruiz" });
    expect(within(respCell).getByText("JP")).toBeTruthy();
    expect(within(respCell).getByText("AL")).toBeTruthy();
    expect(within(respCell).getByText("+1")).toBeTruthy();

    const bars = screen.getAllByLabelText("Línea Soldadura: 2026-11-01 a 2026-11-20");
    fireEvent.mouseEnter(bars[0]);
    const tooltip = screen.getByRole("tooltip");
    expect(within(tooltip).getByText("2026-11-01")).toBeTruthy();
    expect(within(tooltip).getByText("2026-11-20")).toBeTruthy();
    expect(within(tooltip).getByText("20 días")).toBeTruthy();
  });

  it("en inglés aplica pick() en Gantt y Timeline para entregables, actividades, proyectos y áreas", () => {
    window.localStorage.setItem("easyfab.lang", "en");
    const biDeliv: ResultsDeliverable = {
      ...deliverable,
      title: "Estación validada | Validated station",
    };
    const biEntry: OperationsActivityEntry = {
      ...activityEntry,
      activity: {
        ...activityEntry.activity,
        title: "Instalar prensa | Install press",
      },
    };
    const biOverview: ProjectsOverview = {
      can_create: false,
      write_message: "Solo lectura",
      leads: [{ id: "eng1", name: "Juan Pérez" }],
      projects: [
        {
          id: "PRJ-1",
          wbs: "FAB-10",
          name: "Línea Soldadura | Welding Line",
          process_area: "Soldadura de Cuadros | Frame Welding",
          engineer_ids: ["eng1"],
          start_date: "2026-11-01",
          target_date: "2026-11-20",
          status: "In Progress",
        },
      ],
    };

    render(
      <I18nProvider>
        <ResultsGantt
          entries={[biEntry]}
          deliverables={[biDeliv]}
          projectStart="2026-11-01"
          projectTarget="2026-11-30"
          canPlan
          onUpdateActivity={vi.fn()}
        />
        <ProjectTimeline data={biOverview} onOpen={vi.fn()} />
      </I18nProvider>,
    );

    expect(screen.getByRole("region", { name: "Activity Gantt" })).toBeTruthy();
    expect(screen.getByText("Validated station")).toBeTruthy();
    expect(screen.getByText("Install press")).toBeTruthy();
    const actBar = screen.getByRole("button", {
      name: /Install press, from 2026-11-02 to 2026-11-12, progress 50%, at risk/,
    });
    fireEvent.mouseEnter(actBar);
    const ganttTip = screen.getByRole("tooltip");
    expect(within(ganttTip).getByText("11 days")).toBeTruthy();
    expect(within(ganttTip).getByText("At risk")).toBeTruthy();
    fireEvent.mouseLeave(actBar);

    fireEvent.change(screen.getByLabelText("Reference date"), { target: { value: "2026-11-05" } });
    expect(screen.getByRole("button", { name: "FAB-10 · Welding Line" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Frame Welding" })).toBeTruthy();
  });

  it("muestra la referencia visual de símbolos de estado en un tooltip sobre el encabezado de estado", () => {
    const data: ProjectsOverview = {
      can_create: false,
      write_message: "Solo lectura",
      leads: [{ id: "eng1", name: "Juan Pérez" }],
      projects: [
        {
          id: "PRJ-1",
          wbs: "FAB-10",
          name: "Línea Soldadura",
          process_area: "Soldadura",
          engineer_ids: ["eng1"],
          start_date: "2026-11-01",
          target_date: "2026-11-20",
          status: "In Progress",
        },
      ],
    };

    render(<ProjectTimeline data={data} onOpen={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Fecha de referencia"), { target: { value: "2026-11-05" } });

    expect(screen.queryByRole("tooltip")).toBeNull();
    const statusTrigger = screen.getByRole("button", { name: "Estado" });
    fireEvent.focus(statusTrigger);
    const tip = screen.getByRole("tooltip");
    expect(within(tip).getByText("Sin iniciar")).toBeTruthy();
    expect(within(tip).getByText("En curso")).toBeTruthy();
    expect(within(tip).getByText("Completado")).toBeTruthy();
    expect(within(tip).getByText("En pausa")).toBeTruthy();

    fireEvent.blur(statusTrigger);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("muestra el tooltip de ayuda para cambiar prioridad en el encabezado # cuando el usuario puede reordenar", () => {
    const data: ProjectsOverview = {
      can_create: true,
      write_message: "",
      leads: [{ id: "eng1", name: "Juan Pérez" }],
      projects: [
        {
          id: "PRJ-1",
          wbs: "FAB-10",
          name: "Línea Soldadura",
          process_area: "Soldadura",
          engineer_ids: ["eng1"],
          start_date: "2026-11-01",
          target_date: "2026-11-20",
          status: "In Progress",
        },
        {
          id: "PRJ-2",
          wbs: "FAB-11",
          name: "Línea Pintura",
          process_area: "Pintura",
          engineer_ids: ["eng1"],
          start_date: "2026-11-01",
          target_date: "2026-11-20",
          status: "Not Started",
        },
      ],
    };

    render(<ProjectTimeline data={data} onOpen={vi.fn()} onReorder={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Fecha de referencia"), { target: { value: "2026-11-05" } });

    const priorityTrigger = screen.getByRole("button", { name: "Prioridad" });
    fireEvent.focus(priorityTrigger);
    const tip = screen.getByRole("tooltip");
    expect(within(tip).getByText("Clic derecho en # para cambiar la prioridad.")).toBeTruthy();

    fireEvent.blur(priorityTrigger);
    expect(screen.queryByRole("tooltip")).toBeNull();

    const ownersTrigger = screen.getByRole("button", { name: "Responsable" });
    fireEvent.focus(ownersTrigger);
    const ownersTip = screen.getByRole("tooltip");
    expect(within(ownersTip).getByText("JP")).toBeTruthy();
    expect(within(ownersTip).getByText("Juan Pérez")).toBeTruthy();
    fireEvent.blur(ownersTrigger);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

import { createHash } from "node:crypto";
import path from "node:path";
import ExcelJS from "exceljs";
import { Role } from "@/server/db/types";
import { pickBilingual } from "@/lib/bilingual";
import {
  getIncidentsOverview,
  type IncidentEventView,
  type IncidentsOverviewView,
} from "@/server/domain/incidents/incidents";
import {
  getProjectDetail,
  getProjectsOverview,
  type ProjectView,
} from "@/server/domain/projects/service";
import { DomainHttpError } from "@/server/http/errors";

export interface WeeklyProjectDetail {
  project: ProjectView;
  entries: Awaited<ReturnType<typeof getProjectDetail>>["entries"];
  declared_progress: number | null;
}

export interface WeeklySnapshot {
  generated_at: string;
  reporting_date: string;
  prepared_by: string;
  projects: WeeklyProjectDetail[];
  incidents: IncidentsOverviewView;
}

function parseIsoDateUtc(dateStr: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) {
    throw new DomainHttpError(400, "Formato de fecha inválido.");
  }
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== dateStr) {
    throw new DomainHttpError(400, "Fecha inválida.");
  }
  return d;
}

function weekBoundsMondayToSunday(dateStr: string): {
  start: string;
  end: string;
} {
  const selected = parseIsoDateUtc(dateStr);
  const day = selected.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(selected.getTime() - diffToMonday * 86400_000);
  const sunday = new Date(monday.getTime() + 6 * 86400_000);
  return {
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10),
  };
}

export async function getWeeklySnapshot(
  userId: string,
  userName: string,
  role: Role,
  reportingDate: string,
): Promise<WeeklySnapshot> {
  if (role !== Role.admin && role !== Role.supervisor) {
    throw new DomainHttpError(
      403,
      "El reporte del área corresponde a Supervisor o Admin.",
    );
  }

  const { start, end } = weekBoundsMondayToSunday(reportingDate);
  const overview = await getProjectsOverview(role);
  const details: WeeklyProjectDetail[] = [];

  for (const project of overview.projects) {
    const detail = await getProjectDetail(project.id, userId, role);
    const filteredEntries = detail.entries.filter(
      (entry) =>
        entry.activity.start_date <= end && entry.activity.due_date >= start,
    );
    const projectInWeek =
      project.start_date <= end && project.target_date >= start;
    if (filteredEntries.length > 0 || projectInWeek) {
      details.push({
        project: detail.project,
        entries: filteredEntries,
        declared_progress: detail.declared_progress,
      });
    }
  }

  const incidents = await getIncidentsOverview(userId, role);
  if (incidents.records.some((r) => r.leaves.length !== 1)) {
    throw new DomainHttpError(
      409,
      "Integra las versiones concurrentes de incidencias antes de exportar.",
    );
  }
  incidents.records = incidents.records.filter((r) =>
    r.leaves.some(
      (ev) =>
        ev.issue.occurrence_date <= end &&
        (ev.issue.status !== "Resolved" || ev.issue.occurrence_date >= start),
    ),
  );

  return {
    generated_at: new Date().toISOString(),
    reporting_date: reportingDate,
    prepared_by: userName,
    projects: details,
    incidents,
  };
}

function translateWorkStatus(status: string, lang: "es" | "en"): string {
  const raw = status.trim();
  if (lang === "es") {
    switch (raw) {
      case "Not Started":
        return "Sin iniciar";
      case "In Progress":
        return "En curso";
      case "At Risk":
        return "En riesgo";
      case "Completed":
        return "Completado";
      case "On Hold":
        return "En pausa";
      case "Pending review":
        return "Pendiente de revisión";
      default:
        return pickBilingual(raw, "es");
    }
  }
  return pickBilingual(raw, "en");
}

function translateIncidentStatus(status: string, lang: "es" | "en"): string {
  const raw = status.trim();
  if (lang === "es") {
    switch (raw) {
      case "Open":
        return "Abierta";
      case "In Progress":
        return "En atención";
      case "Contained":
        return "Contenida";
      case "Resolved":
        return "Resuelta";
      default:
        return pickBilingual(raw, "es");
    }
  }
  return pickBilingual(raw, "en");
}

function copyRowStyle(ws: ExcelJS.Worksheet, srcRowIdx: number, dstRowIdx: number, maxCol: number) {
  const src = ws.getRow(srcRowIdx);
  const dst = ws.getRow(dstRowIdx);
  dst.height = src.height;
  for (let c = 1; c <= maxCol; c++) {
    const sCell = src.getCell(c);
    const dCell = dst.getCell(c);
    dCell.style = { ...sCell.style };
  }
}

function formatTaskRemarks(
  entry: WeeklyProjectDetail["entries"][number],
  lang: "es" | "en",
): string {
  const a = entry.activity;
  let remarks = "";
  if (entry.decision && !entry.decision.accepted) {
    remarks = pickBilingual(entry.decision.comment, lang);
  } else if (a.milestone_gate === 100 && !a.supervisor_approved) {
    remarks =
      lang === "es"
        ? "Cierre solicitado; aprobación del Supervisor pendiente"
        : "Closure requested; Supervisor approval pending";
  }
  if (a.hours_spent !== null && a.hours_spent !== undefined) {
    const unit = lang === "es" ? " h invertidas. " : " h invested. ";
    remarks = `${a.hours_spent}${unit}${remarks}`;
  }
  return remarks;
}

const SHEET_SPECS: Array<{
  lang: "es" | "en";
  sheetName: string;
}> = [
  { lang: "es", sheetName: "Reporte Semanal (ES)" },
  { lang: "en", sheetName: "Weekly Report (EN)" },
];

export async function exportWeeklyXlsx(
  userId: string,
  userName: string,
  role: Role,
  reportingDate: string,
  templatePath = path.resolve(process.cwd(), "resources/weekly-template.xlsx"),
): Promise<{ buffer: Buffer; filename: string; sha256: string }> {
  const snapshot = await getWeeklySnapshot(
    userId,
    userName,
    role,
    reportingDate,
  );
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(templatePath);

  const events: IncidentEventView[] = snapshot.incidents.records.flatMap(
    (r) => r.leaves,
  );
  const allTasks = snapshot.projects.flatMap((p) =>
    p.entries.map((entry) => ({
      projectName: p.project.name,
      entry,
    })),
  );
  const machineNameById = new Map(
    snapshot.incidents.catalogs.machines.map((m) => [m.id, m.name]),
  );

  for (const spec of SHEET_SPECS) {
    const ws = wb.getWorksheet(spec.sheetName);
    if (!ws) {
      throw new DomainHttpError(
        500,
        `La plantilla no contiene la hoja ${spec.sheetName}.`,
      );
    }
    const { lang } = spec;

    // Se puebla de abajo hacia arriba para mantener fijas las filas base (33, 27, 18, 10, 5)
    // 1. Sección 4: Incidencias (base header row 32, data row 33)
    const issueStart = 33;
    if (events.length > 1) {
      ws.spliceRows(issueStart + 1, 0, ...Array(events.length - 1).fill([]));
      for (let i = 1; i < events.length; i++) {
        copyRowStyle(ws, issueStart, issueStart + i, 13);
      }
    }
    if (events.length === 0) {
      for (let c = 2; c <= 13; c++) ws.getRow(issueStart).getCell(c).value = null;
    } else {
      events.forEach((ev, idx) => {
        const row = ws.getRow(issueStart + idx);
        const a = ev.issue;
        const machineRaw = machineNameById.get(a.machine_station) ?? a.machine_station;
        row.getCell(2).value = ev.issue_id;
        row.getCell(3).value = pickBilingual(a.part_number, lang);
        row.getCell(4).value = pickBilingual(a.description, lang);
        row.getCell(5).value = parseIsoDateUtc(a.occurrence_date);
        row.getCell(6).value = a.target_due_date
          ? parseIsoDateUtc(a.target_due_date)
          : null;
        row.getCell(7).value = a.downtime_hours;
        row.getCell(8).value = a.scrap_pieces;
        row.getCell(9).value = pickBilingual(machineRaw, lang);
        row.getCell(10).value = pickBilingual(a.impact_level, lang);
        row.getCell(11).value = translateIncidentStatus(a.status, lang);
        row.getCell(12).value = pickBilingual(a.root_cause_containment, lang);
        row.getCell(13).value = pickBilingual(ev.reported_by, lang);
      });
    }

    // 2. Sección 3: Subactividades (base header row 26, data row 27)
    const subStart = 27;
    if (allTasks.length > 1) {
      ws.spliceRows(subStart + 1, 0, ...Array(allTasks.length - 1).fill([]));
      for (let i = 1; i < allTasks.length; i++) {
        copyRowStyle(ws, subStart, subStart + i, 12);
      }
    }
    if (allTasks.length === 0) {
      for (let c = 2; c <= 12; c++) ws.getRow(subStart).getCell(c).value = null;
    } else {
      allTasks.forEach((t, idx) => {
        const row = ws.getRow(subStart + idx);
        const a = t.entry.activity;
        const rawState = a.supervisor_approved
          ? "Completed"
          : a.milestone_gate === 100
            ? "Pending review"
            : a.status;
        row.getCell(2).value = a.wbs;
        row.getCell(3).value = pickBilingual(t.projectName, lang);
        row.getCell(4).value = pickBilingual(a.task_title, lang);
        row.getCell(5).value = pickBilingual(t.entry.owner_name, lang);
        row.getCell(6).value = parseIsoDateUtc(a.start_date);
        row.getCell(7).value = parseIsoDateUtc(a.due_date);
        row.getCell(8).value = null;
        row.getCell(9).value = a.milestone_gate / 100;
        row.getCell(10).value = translateWorkStatus(rawState, lang);
        row.getCell(11).value = a.evidence.map((e) => e.name).join("; ");
        row.getCell(12).value = formatTaskRemarks(t.entry, lang);
      });
    }

    // 3. Sección 2: Resumen incidencias activas (base rows 18..22)
    const summaryIssueStart = 18;
    const extraIssues = Math.max(0, events.length - 5);
    if (extraIssues > 0) {
      ws.spliceRows(23, 0, ...Array(extraIssues).fill([]));
      for (let i = 0; i < extraIssues; i++) {
        copyRowStyle(ws, 22, 23 + i, 12);
      }
    }
    const issueSummarySlots = Math.max(5, events.length);
    for (let i = 0; i < issueSummarySlots; i++) {
      const row = ws.getRow(summaryIssueStart + i);
      const ev = events[i];
      if (ev) {
        row.getCell(2).value = ev.issue_id;
        row.getCell(3).value = pickBilingual(ev.issue.part_number, lang);
        row.getCell(4).value = pickBilingual(ev.issue.description, lang);
        row.getCell(5).value = ev.issue.downtime_hours;
        row.getCell(6).value = ev.issue.scrap_pieces;
        row.getCell(7).value = parseIsoDateUtc(ev.issue.occurrence_date);
        row.getCell(8).value = ev.issue.target_due_date
          ? parseIsoDateUtc(ev.issue.target_due_date)
          : null;
        row.getCell(9).value = translateIncidentStatus(ev.issue.status, lang);
      } else {
        for (let c = 2; c <= 9; c++) row.getCell(c).value = null;
      }
    }

    // 4. Sección 1: Proyectos (base rows 10..14)
    const extraProjects = Math.max(0, snapshot.projects.length - 5);
    if (extraProjects > 0) {
      ws.spliceRows(15, 0, ...Array(extraProjects).fill([]));
      for (let i = 0; i < extraProjects; i++) {
        copyRowStyle(ws, 14, 15 + i, 12);
      }
    }
    const projectSlots = Math.max(5, snapshot.projects.length);
    for (let i = 0; i < projectSlots; i++) {
      const row = ws.getRow(10 + i);
      const item = snapshot.projects[i];
      if (item) {
        row.getCell(2).value = item.project.wbs;
        row.getCell(3).value = pickBilingual(item.project.name, lang);
        row.getCell(4).value = pickBilingual(item.project.process_area, lang);
        row.getCell(7).value =
          item.declared_progress !== null ? item.declared_progress / 100 : null;
        row.getCell(8).value = translateWorkStatus(item.project.status, lang);
        row.getCell(9).value = item.project.engineer_ids.join(", ");
      } else {
        for (const c of [2, 3, 4, 7, 8, 9]) row.getCell(c).value = null;
      }
    }

    // 5. Header metadata (fila 5)
    ws.getRow(5).getCell(3).value = pickBilingual(snapshot.prepared_by, lang);
    ws.getRow(5).getCell(9).value = parseIsoDateUtc(snapshot.reporting_date);
  }

  const rawBuffer = await wb.xlsx.writeBuffer();
  const buffer = Buffer.from(rawBuffer);
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const filename = `KMX-FW-${reportingDate}-${sha256.slice(0, 8)}.xlsx`;
  return { buffer, filename, sha256 };
}

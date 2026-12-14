// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import ExcelJS from "exceljs";
import { prisma } from "../../src/server/db/prisma";
import { Role } from "../../src/server/db/types";
import {
  createDirectoryUser,
  provisionInitialAdmin,
} from "../../src/server/domain/auth/service";
import { saveIncident } from "../../src/server/domain/incidents/incidents";
import {
  createProject,
  saveActivity,
} from "../../src/server/domain/projects/service";
import {
  exportWeeklyXlsx,
  getWeeklySnapshot,
} from "../../src/server/reporting/weekly";

async function cleanReportingDb() {
  await prisma.attachment.deleteMany({});
  await prisma.activityReview.deleteMany({});
  await prisma.activity.deleteMany({});
  await prisma.projectEngineer.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.incidentSupersedes.deleteMany({});
  await prisma.incidentEvent.deleteMany({});
  await prisma.loginAttempt.deleteMany({});
  await prisma.user.deleteMany({});
}

describe("reporting/weekly (AC-05 sin Excel COM)", () => {
  beforeEach(async () => {
    await cleanReportingDb();
    await provisionInitialAdmin({ id: "admin1", name: "Admin" });
    await createDirectoryUser({
      id: "sup1",
      name: "Supervisor Uno",
      role: "supervisor",
    });
    await createDirectoryUser({
      id: "eng1",
      name: "Engineer Uno",
      role: "engineer",
    });
  });

  afterAll(async () => {
    await cleanReportingDb();
    await prisma.$disconnect();
  });

  it("AC-05: genera .xlsx bilingüe válido desde PostgreSQL sin procesos del SO y bloquea a engineer", async () => {
    await expect(
      getWeeklySnapshot("eng1", "Engineer Uno", Role.engineer, "2026-12-12"),
    ).rejects.toMatchObject({ status: 403 });

    const proj = await createProject(Role.supervisor, {
      wbs: "WBS-500",
      name: "Troquel Nuevo | New Die",
      process_area: "Estampado | Stamping",
      engineer_ids: ["eng1"],
      start_date: "2026-12-07",
      target_date: "2026-12-20",
    });

    await saveActivity("eng1", Role.engineer, {
      id: null,
      expected_revision: null,
      project_id: proj.id,
      wbs: "",
      task_title: "Diseño CAD | CAD Design",
      start_date: "2026-12-08",
      due_date: "2026-12-11",
      milestone_gate: 100,
      at_risk: false,
      hours_spent: 8,
    });

    await saveIncident("sup1", "Supervisor Uno", Role.supervisor, {
      request_id: randomBytes(32).toString("hex"),
      issue_id: null,
      supersedes: [],
      issue: {
        part_number: "PN-900",
        description: "Falla sensor | Sensor failure",
        machine_station: "Prensa 1 | Press 1",
        occurrence_date: "2026-12-09",
        target_due_date: "2026-12-12",
        downtime_hours: 2.5,
        scrap_pieces: 3,
        impact_level: "High",
        status: "Open",
        root_cause_containment: "Ajuste | Adjustment",
        failure_type_id: null,
      },
    });

    const exported = await exportWeeklyXlsx(
      "sup1",
      "Supervisor Uno",
      Role.supervisor,
      "2026-12-12",
    );
    expect(exported.filename).toMatch(/^KMX-FW-2026-12-12-[0-9a-f]{8}\.xlsx$/);
    expect(exported.buffer.byteLength).toBeGreaterThan(5000);

    // Verificar abriendo el buffer generado con ExcelJS
    const verifyWb = new ExcelJS.Workbook();
    await verifyWb.xlsx.load(exported.buffer as unknown as Parameters<typeof verifyWb.xlsx.load>[0]);
    expect(verifyWb.worksheets.map((w) => w.name)).toEqual([
      "Reporte Semanal (ES)",
      "Weekly Report (EN)",
    ]);

    const esSheet = verifyWb.getWorksheet("Reporte Semanal (ES)")!;
    expect(esSheet.getRow(5).getCell(3).value).toBe("Supervisor Uno");
    expect(esSheet.getRow(10).getCell(2).value).toBe("WBS-500");
    expect(esSheet.getRow(10).getCell(3).value).toBe("Troquel Nuevo");
    expect(esSheet.getRow(10).getCell(8).value).toBe("En curso");
    expect(esSheet.getRow(27).getCell(4).value).toBe("Diseño CAD");
    expect(esSheet.getRow(33).getCell(4).value).toBe("Falla sensor");

    const enSheet = verifyWb.getWorksheet("Weekly Report (EN)")!;
    expect(enSheet.getRow(10).getCell(3).value).toBe("New Die");
    expect(enSheet.getRow(10).getCell(8).value).toBe("In Progress");
    expect(enSheet.getRow(27).getCell(4).value).toBe("CAD Design");
    expect(enSheet.getRow(33).getCell(4).value).toBe("Sensor failure");
  });
});

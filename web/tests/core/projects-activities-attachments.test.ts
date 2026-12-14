// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { prisma } from "../../src/server/db/prisma";
import { Role } from "../../src/server/db/types";
import { resetServerConfigCache } from "../../src/server/config";
import {
  createDirectoryUser,
  provisionInitialAdmin,
} from "../../src/server/domain/auth/service";
import {
  attachActivityEvidence,
  createProject,
  deleteProject,
  getProjectDetail,
  getProjectsOverview,
  reorderProjects,
  reviewActivity,
  saveActivity,
  setProjectTarget,
} from "../../src/server/domain/projects/service";
import {
  MAX_EVIDENCE_BYTES,
  readAttachmentBytes,
} from "../../src/server/storage/attachments";

let tempAttachmentsDir = "";

async function cleanAll() {
  await prisma.attachment.deleteMany({});
  await prisma.activityReview.deleteMany({});
  await prisma.activity.deleteMany({});
  await prisma.projectEngineer.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.loginAttempt.deleteMany({});
  await prisma.user.deleteMany({});
}

describe("core/projects, activities & attachments (AC-04, AC-07)", () => {
  beforeEach(async () => {
    await cleanAll();
    tempAttachmentsDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "easyfab-att-"),
    );
    process.env.EASYFAB_ATTACHMENTS_DIR = tempAttachmentsDir;
    process.env.AUTH_SECRET = "s".repeat(32);
    process.env.EASYFAB_ALLOWED_ORIGIN = "http://localhost:3000";
    resetServerConfigCache();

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
    await cleanAll();
    if (tempAttachmentsDir) {
      await fs.rm(tempAttachmentsDir, { recursive: true, force: true });
    }
    await prisma.$disconnect();
  });

  it("RBAC proyectos, inicio automático, concurrencia 409 (AC-07) y revisión", async () => {
    await expect(
      createProject(Role.engineer, {
        wbs: "WBS-1",
        name: "No permitido",
        process_area: "Welding",
        engineer_ids: ["eng1"],
        start_date: "2026-12-01",
        target_date: "2026-12-20",
      }),
    ).rejects.toMatchObject({ status: 403 });

    const p1 = await createProject(Role.supervisor, {
      wbs: "WBS-101",
      name: "Die Upgrade",
      process_area: "Stamping",
      engineer_ids: ["eng1"],
      start_date: "2026-12-01",
      target_date: "2026-12-20",
    });
    expect(p1.status).toBe("Not Started");

    const p1Target = await setProjectTarget(Role.supervisor, p1.id, 40, null);
    expect(p1Target.target_hours).toBe(40);
    await expect(
      setProjectTarget(Role.supervisor, p1.id, 50, null),
    ).rejects.toMatchObject({ status: 409 });

    // Guardar actividad con gate=50 inicia automáticamente el proyecto
    const d1 = await saveActivity("eng1", Role.engineer, {
      id: null,
      expected_revision: null,
      project_id: p1.id,
      wbs: "",
      task_title: "Machining",
      start_date: "2026-12-02",
      due_date: "2026-12-10",
      milestone_gate: 50,
      at_risk: false,
      hours_spent: 6.5,
    });
    expect(d1.project.status).toBe("In Progress");
    expect(d1.entries).toHaveLength(1);
    const entry = d1.entries[0]!;

    // AC-07: actualización concurrente con revisión vieja devuelve 409
    const d2 = await saveActivity("eng1", Role.engineer, {
      id: entry.activity.id,
      expected_revision: entry.revision,
      project_id: p1.id,
      wbs: "",
      task_title: "Machining + Finish",
      start_date: "2026-12-02",
      due_date: "2026-12-10",
      milestone_gate: 100,
      at_risk: false,
      hours_spent: 10,
    });
    await expect(
      saveActivity("eng1", Role.engineer, {
        id: entry.activity.id,
        expected_revision: entry.revision, // obsoleta
        project_id: p1.id,
        wbs: "",
        task_title: "Stale write",
        start_date: "2026-12-02",
        due_date: "2026-12-10",
        milestone_gate: 100,
        at_risk: false,
        hours_spent: 11,
      }),
    ).rejects.toMatchObject({ status: 409 });

    // Revisión Supervisor
    const revEntry = d2.entries[0]!;
    const d3 = await reviewActivity("sup1", Role.supervisor, {
      project_id: p1.id,
      owner_id: "eng1",
      activity_id: revEntry.activity.id,
      revision: revEntry.revision,
      accepted: true,
      comment: "OK",
    });
    expect(d3.entries[0]?.activity.supervisor_approved).toBe(true);
    expect(d3.hours_spent).toBe(10);

    // Reordenar y borrar
    const p2 = await createProject(Role.supervisor, {
      wbs: "WBS-102",
      name: "Second",
      process_area: "Cutting",
      engineer_ids: ["eng1"],
      start_date: "2026-12-01",
      target_date: "2026-12-20",
    });
    const reordered = await reorderProjects(Role.supervisor, [p2.id, p1.id]);
    expect(reordered.projects[0]?.id).toBe(p2.id);

    const afterDelete = await deleteProject(Role.supervisor, p2.id);
    expect(afterDelete.projects).toHaveLength(1);
    const ov = await getProjectsOverview(Role.engineer);
    expect(ov.can_create).toBe(false);
  });

  it("AC-04: almacena y lee evidencias verificando SHA-256 y bloquea formatos/tamaños inválidos", async () => {
    const p = await createProject(Role.supervisor, {
      wbs: "WBS-200",
      name: "Evidence Test",
      process_area: "Welding",
      engineer_ids: ["eng1"],
      start_date: "2026-12-01",
      target_date: "2026-12-20",
    });
    const detail = await saveActivity("eng1", Role.engineer, {
      id: null,
      expected_revision: null,
      project_id: p.id,
      wbs: "",
      task_title: "Inspection",
      start_date: "2026-12-02",
      due_date: "2026-12-08",
      milestone_gate: 100,
      at_risk: false,
      hours_spent: 2,
    });
    const entry = detail.entries[0]!;
    const pdfBytes = Buffer.from("%PDF-1.4\nhello easyfab\n");
    const expectedSha = createHash("sha256").update(pdfBytes).digest("hex");

    await expect(
      attachActivityEvidence({
        userId: "eng1",
        role: Role.engineer,
        projectId: p.id,
        activityId: entry.activity.id,
        expectedRevision: entry.revision,
        fileName: "malware.exe",
        bytes: pdfBytes,
      }),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      attachActivityEvidence({
        userId: "eng1",
        role: Role.engineer,
        projectId: p.id,
        activityId: entry.activity.id,
        expectedRevision: entry.revision,
        fileName: "huge.pdf",
        bytes: new Uint8Array(MAX_EVIDENCE_BYTES + 1),
      }),
    ).rejects.toMatchObject({ status: 400 });

    const withEv = await attachActivityEvidence({
      userId: "eng1",
      role: Role.engineer,
      projectId: p.id,
      activityId: entry.activity.id,
      expectedRevision: entry.revision,
      fileName: "../../reporte final.pdf",
      bytes: pdfBytes,
    });

    const att = withEv.entries[0]!.activity.evidence[0]!;
    expect(att.sha256).toBe(expectedSha);
    expect(att.name).toBe("reporte_final.pdf");

    const readBack = await readAttachmentBytes(att.id);
    expect(readBack.sha256).toBe(expectedSha);
    expect(readBack.bytes.equals(pdfBytes)).toBe(true);

    const loaded = await getProjectDetail(p.id, "eng1", Role.engineer);
    expect(loaded.entries[0]?.activity.evidence).toHaveLength(1);
  });
});

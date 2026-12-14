// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prisma } from "../../src/server/db/prisma";
import { AttachmentScope, Role } from "../../src/server/db/types";
import { authenticateCredentials } from "../../src/server/domain/auth/service";
import { storeAttachment } from "../../src/server/storage/attachments";
import { exportWeeklyXlsx } from "../../src/server/reporting/weekly";

const mockAuth = vi.fn();
vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import {
  changePasswordAction,
  createUserAction,
  provisionInitialAdminAction,
  setUserActiveAction,
} from "../../src/app/actions/auth";
import {
  createProjectAction,
  saveActivityAction,
} from "../../src/app/actions/projects";
import {
  saveIncidentAction,
  weeklySnapshotAction,
} from "../../src/app/actions/operations";

let tempAttachDir: string;

async function resetAll() {
  await prisma.partsScheduleItem.deleteMany({});
  await prisma.partsScheduleSnapshot.deleteMany({});
  await prisma.resultsClosure.deleteMany({});
  await prisma.resultsReview.deleteMany({});
  await prisma.resultsBlocker.deleteMany({});
  await prisma.resultsActivityRevision.deleteMany({});
  await prisma.resultsCommitment.deleteMany({});
  await prisma.resultsRevisionParent.deleteMany({});
  await prisma.resultsProject.deleteMany({});
  await prisma.attachment.deleteMany({});
  await prisma.activityReview.deleteMany({});
  await prisma.activity.deleteMany({});
  await prisma.projectEngineer.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.incidentSupersedes.deleteMany({});
  await prisma.incidentEvent.deleteMany({});
  await prisma.plantLine.deleteMany({});
  await prisma.plantMachine.deleteMany({});
  await prisma.plantFailureType.deleteMany({});
  await prisma.plantConfigMeta.deleteMany({});
  await prisma.userPreference.deleteMany({});
  await prisma.loginAttempt.deleteMany({});
  await prisma.user.deleteMany({});
}

describe("Gate 0 E2E Security & Server Actions (AC-01 .. AC-07)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue(null);
    await resetAll();
    tempAttachDir = await mkdtemp(path.join(os.tmpdir(), "easyfab-gate0-"));
    process.env.EASYFAB_ATTACHMENTS_DIR = tempAttachDir;
  });

  afterAll(async () => {
    await resetAll();
    if (tempAttachDir) {
      await rm(tempAttachDir, { recursive: true, force: true });
    }
    await prisma.$disconnect();
  });

  it("ejecuta flujo multi-usuario completo cubriendo AC-01..AC-07", async () => {
    // AC-01: sin sesión -> 401
    const unauth = await createProjectAction({
      wbs: "WBS-00",
      name: "NoAuth",
      process_area: "Fab",
      engineer_ids: [],
      start_date: "2026-12-01",
      target_date: "2026-12-20",
    });
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) expect(unauth.status).toBe(401);

    // AC-03: alta inicial Admin + cambio obligatorio de contraseña temporal
    const adminProvision = await provisionInitialAdminAction({
      id: "adm-g0",
      name: "Admin Gate0",
    });
    expect(adminProvision.ok).toBe(true);
    if (!adminProvision.ok) return;

    const adminAuthTemp = await authenticateCredentials(
      "adm-g0",
      adminProvision.data,
      "127.0.0.1",
    );
    mockAuth.mockResolvedValue({
      user: {
        ...adminAuthTemp.user,
        credentialRevision: adminAuthTemp.credentialRevision,
      },
    });

    const blockedBeforePw = await createProjectAction({
      wbs: "WBS-01",
      name: "Blocked",
      process_area: "Fab",
      engineer_ids: [],
      start_date: "2026-12-01",
      target_date: "2026-12-20",
    });
    expect(blockedBeforePw.ok).toBe(false);
    if (!blockedBeforePw.ok) expect(blockedBeforePw.status).toBe(403);

    const changed = await changePasswordAction("Adm#2026");
    expect(changed.ok).toBe(true);

    const adminAuth = await authenticateCredentials(
      "adm-g0",
      "Adm#2026",
      "127.0.0.1",
    );
    mockAuth.mockResolvedValue({
      user: {
        ...adminAuth.user,
        credentialRevision: adminAuth.credentialRevision,
      },
    });

    // Crear supervisor y engineer, y cambiar sus contraseñas
    const supProvision = await createUserAction({
      id: "sup-g0",
      name: "Supervisor Gate0",
      role: "supervisor",
    });
    expect(supProvision.ok).toBe(true);
    if (!supProvision.ok) return;

    const supTempAuth = await authenticateCredentials(
      "sup-g0",
      supProvision.data,
      "127.0.0.3",
    );
    mockAuth.mockResolvedValue({
      user: {
        ...supTempAuth.user,
        credentialRevision: supTempAuth.credentialRevision,
      },
    });
    expect((await changePasswordAction("Sup#2026")).ok).toBe(true);
    const supAuth = await authenticateCredentials(
      "sup-g0",
      "Sup#2026",
      "127.0.0.3",
    );

    mockAuth.mockResolvedValue({
      user: {
        ...adminAuth.user,
        credentialRevision: adminAuth.credentialRevision,
      },
    });
    const engProvision = await createUserAction({
      id: "eng-g0",
      name: "Engineer Gate0",
      role: "engineer",
    });
    expect(engProvision.ok).toBe(true);
    if (!engProvision.ok) return;

    const engTempAuth = await authenticateCredentials(
      "eng-g0",
      engProvision.data,
      "127.0.0.2",
    );
    mockAuth.mockResolvedValue({
      user: {
        ...engTempAuth.user,
        credentialRevision: engTempAuth.credentialRevision,
      },
    });
    expect((await changePasswordAction("Eng#2026")).ok).toBe(true);
    const engAuth = await authenticateCredentials(
      "eng-g0",
      "Eng#2026",
      "127.0.0.2",
    );

    // Admin no puede crear proyectos (solo Supervisor); Supervisor crea proyecto e incidente
    mockAuth.mockResolvedValue({
      user: {
        ...adminAuth.user,
        credentialRevision: adminAuth.credentialRevision,
      },
    });
    const adminCreateProj = await createProjectAction({
      wbs: "WBS-ADM",
      name: "Denied For Admin",
      process_area: "Soldadura",
      engineer_ids: ["eng-g0"],
      start_date: "2026-12-01",
      target_date: "2026-12-20",
    });
    expect(adminCreateProj.ok).toBe(false);
    if (!adminCreateProj.ok) expect(adminCreateProj.status).toBe(403);

    mockAuth.mockResolvedValue({
      user: {
        ...supAuth.user,
        credentialRevision: supAuth.credentialRevision,
      },
    });
    const createdProj = await createProjectAction({
      wbs: "WBS-G0",
      name: "Gate0 Fixture",
      process_area: "Soldadura",
      engineer_ids: ["eng-g0"],
      start_date: "2026-12-01",
      target_date: "2026-12-20",
    });
    expect(createdProj.ok).toBe(true);
    if (!createdProj.ok) return;

    const incRes = await saveIncidentAction({
      request_id: randomBytes(32).toString("hex"),
      issue_id: null,
      supersedes: [],
      issue: {
        part_number: "PN-G0",
        description: "Ajuste inicial | Initial tuning",
        machine_station: "Prensa 1 | Press 1",
        occurrence_date: "2026-12-14",
        target_due_date: "2026-12-18",
        downtime_hours: 1.5,
        scrap_pieces: 0,
        impact_level: "Medium",
        status: "Open",
        root_cause_containment: "Calibración | Calibration",
        failure_type_id: null,
      },
    });
    expect(incRes.ok).toBe(true);

    // AC-07: concurrencia optimista (activity) como Engineer asignado
    mockAuth.mockResolvedValue({
      user: {
        ...engAuth.user,
        credentialRevision: engAuth.credentialRevision,
      },
    });
    const act1 = await saveActivityAction({
      id: null,
      expected_revision: null,
      project_id: createdProj.data.id,
      wbs: "WBS-G0.1",
      task_title: "Corte base",
      start_date: "2026-12-02",
      due_date: "2026-12-14",
      milestone_gate: 50,
      at_risk: false,
      hours_spent: 2,
    });
    expect(act1.ok).toBe(true);
    if (!act1.ok) return;

    const entry = act1.data.entries[0];
    expect(entry).toBeDefined();
    if (!entry) return;

    // AC-04: adjuntar evidencia SHA-256 ligada a la actividad
    const stored = await storeAttachment({
      fileName: "evidencia.png",
      bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      scopeType: AttachmentScope.activity,
      scopeId: entry.activity.id,
      createdById: "eng-g0",
    });
    expect(stored.sha256).toMatch(/^[a-f0-9]{64}$/);

    // Guardar edición válida y luego probar 409 con revisión obsoleta
    const act2 = await saveActivityAction({
      id: entry.activity.id,
      expected_revision: entry.revision,
      project_id: createdProj.data.id,
      wbs: "WBS-G0.1",
      task_title: "Corte base + acabado",
      start_date: "2026-12-02",
      due_date: "2026-12-14",
      milestone_gate: 100,
      at_risk: false,
      hours_spent: 4,
    });
    expect(act2.ok).toBe(true);

    const staleEdit = await saveActivityAction({
      id: entry.activity.id,
      expected_revision: entry.revision,
      project_id: createdProj.data.id,
      wbs: "WBS-G0.1",
      task_title: "Edición obsoleta",
      start_date: "2026-12-02",
      due_date: "2026-12-14",
      milestone_gate: 100,
      at_risk: false,
      hours_spent: 5,
    });
    expect(staleEdit.ok).toBe(false);
    if (!staleEdit.ok) expect(staleEdit.status).toBe(409);

    // AC-05: snapshot & export XLSX permitido para Supervisor/Admin, bloqueado (403) para Engineer
    mockAuth.mockResolvedValue({
      user: {
        ...supAuth.user,
        credentialRevision: supAuth.credentialRevision,
      },
    });
    const snap = await weeklySnapshotAction("2026-12-14");
    expect(snap.ok).toBe(true);
    const xlsx = await exportWeeklyXlsx(
      "adm-g0",
      "Admin Gate0",
      Role.admin,
      "2026-12-14",
    );
    expect(xlsx.buffer.byteLength).toBeGreaterThan(1000);

    mockAuth.mockResolvedValue({
      user: {
        ...engAuth.user,
        credentialRevision: engAuth.credentialRevision,
      },
    });
    const engWeekly = await weeklySnapshotAction("2026-12-14");
    expect(engWeekly.ok).toBe(false);
    if (!engWeekly.ok) expect(engWeekly.status).toBe(403);

    // AC-02: Admin desactiva a Engineer -> sesión existente queda revocada inmediatamente (401)
    mockAuth.mockResolvedValue({
      user: {
        ...adminAuth.user,
        credentialRevision: adminAuth.credentialRevision,
      },
    });
    const deactivated = await setUserActiveAction("eng-g0", false);
    expect(deactivated.ok).toBe(true);

    mockAuth.mockResolvedValue({
      user: {
        ...engAuth.user,
        credentialRevision: engAuth.credentialRevision,
      },
    });
    const revokedAction = await saveIncidentAction({
      request_id: randomBytes(32).toString("hex"),
      issue_id: null,
      supersedes: [],
      issue: {
        part_number: "PN-REV",
        description: "Debe fallar 401 | Should fail 401",
        machine_station: "Prensa 1 | Press 1",
        occurrence_date: "2026-12-14",
        target_due_date: "2026-12-18",
        downtime_hours: 1,
        scrap_pieces: 0,
        impact_level: "Low",
        status: "Open",
        root_cause_containment: "N/A",
        failure_type_id: null,
      },
    });
    expect(revokedAction.ok).toBe(false);
    if (!revokedAction.ok) expect(revokedAction.status).toBe(401);
  });
});

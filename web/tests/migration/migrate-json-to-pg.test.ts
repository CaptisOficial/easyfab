// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { prisma } from "../../src/server/db/prisma";
import { hashPassword } from "../../src/server/domain/auth/crypto";
import { authenticateCredentials } from "../../src/server/domain/auth/service";
import { migrateJsonToPostgres } from "../../scripts/migrate/migrate-json-to-pg";

let tempSource = "";
let tempAttDest = "";

async function cleanMigrationDb() {
  await prisma.incidentSupersedes.deleteMany({});
  await prisma.incidentEvent.deleteMany({});
  await prisma.attachment.deleteMany({});
  await prisma.activityReview.deleteMany({});
  await prisma.activity.deleteMany({});
  await prisma.projectEngineer.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.plantLine.deleteMany({});
  await prisma.plantMachine.deleteMany({});
  await prisma.plantFailureType.deleteMany({});
  await prisma.plantConfigMeta.deleteMany({});
  await prisma.loginAttempt.deleteMany({});
  await prisma.user.deleteMany({});
}

function signRole(id: string, role: string, status: string, key: Buffer): string {
  return createHmac("sha256", key).update(`${id}:${role}:${status}`).digest("hex");
}

describe("migration/migrate-json-to-pg (AC-08)", () => {
  beforeEach(async () => {
    await cleanMigrationDb();
    tempSource = await fs.mkdtemp(path.join(os.tmpdir(), "easyfab-src-"));
    tempAttDest = await fs.mkdtemp(path.join(os.tmpdir(), "easyfab-att-dest-"));
  });

  afterAll(async () => {
    await cleanMigrationDb();
    for (const d of [tempSource, tempAttDest]) {
      if (d) await fs.rm(d, { recursive: true, force: true });
    }
    await prisma.$disconnect();
  });

  it("AC-08: migra layout 2 verificando HMAC/SHA-256, permite login con contraseña original y es idempotente", async () => {
    const key = randomBytes(32);
    const keyPath = path.join(tempSource, "master.key");
    await fs.writeFile(keyPath, key);

    const dataDir = path.join(tempSource, "data");
    await fs.mkdir(path.join(dataDir, "engineers", "eng1", "evidence"), {
      recursive: true,
    });
    await fs.mkdir(path.join(dataDir, "issue_events", "eng1"), {
      recursive: true,
    });

    const revEng = randomBytes(32).toString("hex");
    const revSup = randomBytes(32).toString("hex");
    const engPinHash = await hashPassword("Kmx12345");
    const supTempHash = await hashPassword("ABCD2345");

    await fs.writeFile(
      path.join(dataDir, "team.json"),
      JSON.stringify({
        version: 1,
        updated_at: "2026-12-01T00:00:00Z",
        members: [
          {
            id: "sup1",
            name: "Supervisor",
            role: "supervisor",
            area: "10.FAB",
            password_hash: supTempHash,
            role_signature: signRole("sup1", "supervisor", "active", key),
            status: "active",
            credential_revision: revSup,
            temporary_expires_at: "2027-01-01T00:00:00Z",
          },
          {
            id: "eng1",
            name: "Engineer",
            role: "engineer",
            area: "10.FAB",
            password_hash: supTempHash,
            role_signature: signRole("eng1", "engineer", "active", key),
            status: "active",
            credential_revision: revEng,
            temporary_expires_at: "2027-01-01T00:00:00Z",
          },
        ],
      }),
    );

    const pdfBytes = Buffer.from("%PDF-1.4\nevidence-migrated");
    const pdfSha = createHash("sha256").update(pdfBytes).digest("hex");
    await fs.writeFile(
      path.join(dataDir, "engineers", "eng1", "evidence", `${pdfSha}.pdf`),
      pdfBytes,
    );

    await fs.writeFile(
      path.join(dataDir, "engineers", "eng1", "profile.json"),
      JSON.stringify({
        engineer_id: "eng1",
        started_projects: ["prj_leg_1"],
        credential: {
          revision: revEng,
          password_hash: engPinHash,
        },
        subactivities: [
          {
            id: "act_leg_1",
            project_id: "prj_leg_1",
            wbs: "WBS-1.1",
            task_title: "Migrated task",
            start_date: "2026-12-01",
            due_date: "2026-12-05",
            milestone_gate: 100,
            status: "Completed",
            supervisor_approved: true,
            hours_spent: 4,
            evidence: [
              {
                id: pdfSha,
                name: "migrated.pdf",
                relative_path: `evidence/${pdfSha}.pdf`,
                sha256: pdfSha,
                size: pdfBytes.byteLength,
              },
            ],
          },
        ],
      }),
    );

    await fs.writeFile(
      path.join(dataDir, "config_plant.json"),
      JSON.stringify({
        version: 1,
        lines: [{ id: "L1", name: "Line 1", active: true }],
        machines: [{ id: "M1", name: "Press 1", active: true, line_id: "L1" }],
        failure_types: [{ id: "F1", name: "Mechanical", active: true }],
      }),
    );

    await fs.writeFile(
      path.join(dataDir, "projects.json"),
      JSON.stringify({
        version: 1,
        projects: [
          {
            id: "prj_leg_1",
            wbs: "WBS-1",
            name: "Legacy Project",
            process_area: "Stamping",
            start_date: "2026-12-01",
            target_date: "2026-12-15",
            status: "In Progress",
            lead_engineer_id: "eng1",
          },
        ],
      }),
    );

    await fs.writeFile(
      path.join(dataDir, "issue_events", "eng1", "evt_1.json"),
      JSON.stringify({
        id: "evt_1",
        issue_id: "iss_1",
        supersedes: [],
        reported_by: "Engineer",
        author_id: "eng1",
        recorded_at: "2026-12-02T10:00:00Z",
        issue: {
          part_number: "PN-1",
          description: "Stop",
          machine_station: "M1",
          occurrence_date: "2026-12-02",
          target_due_date: "2026-12-04",
          downtime_hours: 1,
          scrap_pieces: 0,
          impact_level: "Low",
          status: "Open",
          root_cause_containment: "Adjusted",
          failure_type_id: "F1",
        },
      }),
    );

    // Dry-run primero
    const dryReport = await migrateJsonToPostgres({
      sourceDir: dataDir,
      attachmentsDir: tempAttDest,
      masterKeyPath: keyPath,
      dryRun: true,
    });
    expect(dryReport.users).toBe(2);
    expect(await prisma.user.count()).toBe(0);

    // Primera corrida real
    const run1 = await migrateJsonToPostgres({
      sourceDir: dataDir,
      attachmentsDir: tempAttDest,
      masterKeyPath: keyPath,
    });
    expect(run1.users).toBe(2);
    expect(run1.projects).toBe(1);
    expect(run1.activities).toBe(1);
    expect(run1.attachments).toBe(1);
    expect(run1.incidents).toBe(1);
    expect(run1.verifiedHashes).toEqual([pdfSha]);

    // Autenticación con la contraseña Argon2id original migrada
    const authRes = await authenticateCredentials("eng1", "Kmx12345", "10.0.0.5");
    expect(authRes.user.must_change_password).toBe(false);

    // Segunda corrida real: idempotente sin duplicados
    await migrateJsonToPostgres({
      sourceDir: dataDir,
      attachmentsDir: tempAttDest,
      masterKeyPath: keyPath,
    });
    expect(await prisma.user.count()).toBe(2);
    expect(await prisma.project.count()).toBe(1);
    expect(await prisma.activity.count()).toBe(1);
    expect(await prisma.attachment.count()).toBe(1);
    expect(await prisma.incidentEvent.count()).toBe(1);
  });
});

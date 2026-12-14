// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { prisma } from "../../src/server/db/prisma";
import {
  LanguagePreference,
  Role,
  ThemePreference,
  UiScale,
} from "../../src/server/db/types";
import { provisionInitialAdmin } from "../../src/server/domain/auth/service";
import {
  getPlantCatalogs,
  savePlantCatalogs,
} from "../../src/server/domain/plant/catalogs";
import {
  getUserPreferences,
  resetUserPreferences,
  saveUserPreferences,
} from "../../src/server/domain/preferences/preferences";
import {
  getIncidentsOverview,
  saveIncident,
} from "../../src/server/domain/incidents/incidents";

async function resetDb() {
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

describe("core/plant, preferences & incidents (PostgreSQL)", () => {
  beforeEach(async () => {
    await resetDb();
    await provisionInitialAdmin({ id: "admin1", name: "Admin" });
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it("plant: solo Admin edita, valida referencias y detecta 409 por revisión", async () => {
    const view = await getPlantCatalogs(Role.admin);
    expect(view.can_edit).toBe(true);

    await expect(
      savePlantCatalogs(Role.engineer, {
        config: view.config,
        expected_revision: view.revision,
      }),
    ).rejects.toMatchObject({ status: 403 });

    const saved = await savePlantCatalogs(Role.admin, {
      expected_revision: view.revision,
      config: {
        version: 1,
        lines: [{ id: "L1", name: "Press Line 1", active: true }],
        machines: [
          { id: "M1", name: "Punch 200T", active: true, line_id: "L1" },
        ],
        failure_types: [{ id: "F1", name: "Die Wear", active: true }],
      },
    });
    expect(saved.config.machines).toHaveLength(1);

    await expect(
      savePlantCatalogs(Role.admin, {
        expected_revision: view.revision,
        config: saved.config,
      }),
    ).rejects.toMatchObject({ status: 409 });

    await expect(
      savePlantCatalogs(Role.admin, {
        expected_revision: saved.revision,
        config: { ...saved.config, machines: [] },
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("preferences: guarda, detecta conflicto 409 y restablece defaults", async () => {
    const initial = await getUserPreferences("admin1");
    expect(initial.preferences.theme).toBe(ThemePreference.light);

    const saved = await saveUserPreferences("admin1", {
      theme: ThemePreference.dark,
      ui_scale: UiScale.large,
      language: LanguagePreference.en,
      expected_revision: null,
    });
    expect(saved.preferences.theme).toBe(ThemePreference.dark);

    await expect(
      saveUserPreferences("admin1", {
        theme: ThemePreference.light,
        ui_scale: UiScale.standard,
        language: LanguagePreference.es,
        expected_revision: "1999-01-01T00:00:00.000Z",
      }),
    ).rejects.toMatchObject({ status: 409 });

    const reset = await resetUserPreferences("admin1");
    expect(reset.preferences.theme).toBe(ThemePreference.light);
    expect(reset.revision).toBeNull();
  });

  it("incidents: append-only, idempotencia por request_id y supersedes en leaves", async () => {
    const req1 = randomBytes(32).toString("hex");
    const issuePayload = {
      part_number: "PN-100",
      description: "Sensor fault",
      machine_station: "Press #1",
      occurrence_date: "2026-12-10",
      target_due_date: "2026-12-12",
      downtime_hours: 1.5,
      scrap_pieces: 2,
      impact_level: "High",
      status: "Open" as const,
      root_cause_containment: "Replaced bracket",
      failure_type_id: null,
    };

    const ov1 = await saveIncident("admin1", "Admin", Role.admin, {
      request_id: req1,
      issue_id: null,
      supersedes: [],
      issue: issuePayload,
    });
    expect(ov1.records).toHaveLength(1);

    // Mismo request_id es idempotente
    const ovDup = await saveIncident("admin1", "Admin", Role.admin, {
      request_id: req1,
      issue_id: null,
      supersedes: [],
      issue: issuePayload,
    });
    expect(ovDup.records[0]?.history).toHaveLength(1);

    const firstEvt = ov1.records[0]!.leaves[0]!;
    const ov2 = await saveIncident("admin1", "Admin", Role.admin, {
      request_id: randomBytes(32).toString("hex"),
      issue_id: firstEvt.issue_id,
      supersedes: [firstEvt.id],
      issue: { ...issuePayload, status: "Resolved" },
    });
    expect(ov2.records[0]?.history).toHaveLength(2);
    expect(ov2.records[0]?.leaves).toHaveLength(1);
    expect(ov2.records[0]?.leaves[0]?.issue.status).toBe("Resolved");

    const check = await getIncidentsOverview("admin1", Role.admin);
    expect(check.records).toHaveLength(1);
  });
});

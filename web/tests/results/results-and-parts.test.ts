// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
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
import { createProject } from "../../src/server/domain/projects/service";
import {
  attachResultsEvidence,
  getResultsDetail,
  requestActivityRevision,
  reviewResultsDeliverable,
  saveResultsActivity,
  saveResultsBlocker,
  saveResultsCommitment,
  setResultsClosure,
} from "../../src/server/domain/results/store";
import {
  applyPartsScheduleImport,
  exportPartsSchedule,
  getPartsScheduleTemplate,
  previewPartsScheduleImport,
} from "../../src/server/domain/parts/schedule";

let tempAttDir = "";

async function cleanResultsDb() {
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
  await prisma.projectEngineer.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.loginAttempt.deleteMany({});
  await prisma.user.deleteMany({});
}

describe("results DoD & parts_schedule (PostgreSQL)", () => {
  beforeEach(async () => {
    await cleanResultsDb();
    tempAttDir = await fs.mkdtemp(path.join(os.tmpdir(), "easyfab-res-"));
    process.env.EASYFAB_ATTACHMENTS_DIR = tempAttDir;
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
    await cleanResultsDb();
    if (tempAttDir) {
      await fs.rm(tempAttDir, { recursive: true, force: true });
    }
    await prisma.$disconnect();
  });

  it("ejecuta ciclo completo DoD: compromiso, actividades, evidencias, revisión, bloqueador, cierre y parts_schedule", async () => {
    const proj = await createProject(Role.supervisor, {
      wbs: "WBS-700",
      name: "Automated Press Line",
      process_area: "Stamping",
      engineer_ids: ["eng1"],
      start_date: "2026-12-01",
      target_date: "2026-12-30",
    });

    await expect(
      saveResultsCommitment("eng1", Role.engineer, {
        project_id: proj.id,
        expected_revision: null,
        change_reason: "Init",
        legacy_deliverable_id: null,
        commitment: {
          final_outcome: "Line ready",
          scope: "Press 1",
          start_date: "2026-12-01",
          target_date: "2026-12-30",
          engineer_ids: ["eng1"],
          deliverables: [
            {
              id: "deliv_1",
              title: "Die Set",
              due_date: "2026-12-20",
              criteria: [
                { id: "crit_1", description: "Tryout OK", evidence_required: true },
              ],
            },
          ],
        },
      }),
    ).rejects.toMatchObject({ status: 403 });

    const d1 = await saveResultsCommitment("sup1", Role.supervisor, {
      project_id: proj.id,
      expected_revision: null,
      change_reason: "Activación DoD",
      legacy_deliverable_id: null,
      commitment: {
        final_outcome: "Line ready",
        scope: "Press 1",
        start_date: "2026-12-01",
        target_date: "2026-12-30",
        engineer_ids: ["eng1"],
        deliverables: [
          {
            id: "deliv_1",
            title: "Die Set",
            due_date: "2026-12-20",
            criteria: [
              { id: "crit_1", description: "Tryout OK", evidence_required: true },
            ],
          },
        ],
      },
    });
    expect(d1.capabilities.can_plan_activities).toBe(true);
    expect(d1.commitment?.deliverables).toHaveLength(1);

    const d2 = await saveResultsActivity("eng1", Role.engineer, {
      project_id: proj.id,
      expected_revision: null,
      activity: {
        id: "act_1",
        deliverable_id: "deliv_1",
        title: "Design",
        responsible_id: "eng1",
        forecast_start: "2026-12-02",
        forecast_due: "2026-12-08",
        dependency_ids: [],
        status: "done",
        progress: 100,
        at_risk: false,
        hours_spent: 5,
        note: null,
      },
    });
    const act1 = d2.activities[0]!;

    const d3 = await attachResultsEvidence({
      userId: "eng1",
      role: Role.engineer,
      projectId: proj.id,
      activityId: "act_1",
      expectedRevision: act1.revision,
      fileName: "tryout.pdf",
      bytes: Buffer.from("%PDF-1.4\ntryout"),
    });
    const evId = d3.activities[0]!.evidence[0]!.id;

    await expect(
      saveResultsActivity("eng1", Role.engineer, {
        project_id: proj.id,
        expected_revision: act1.revision,
        activity: { ...act1.activity, title: "Stale" },
      }),
    ).rejects.toMatchObject({ status: 409 });

    const d4 = await requestActivityRevision("sup1", Role.supervisor, {
      project_id: proj.id,
      activity_id: "act_1",
      expected_revision: d3.activities[0]!.revision,
      comment: "Falta firma de calidad",
    });
    expect(d4.activities[0]?.activity.progress).toBe(75);
    expect(d4.activities[0]?.activity.status).toBe("in_progress");

    const d5 = await saveResultsBlocker("eng1", Role.engineer, {
      project_id: proj.id,
      blocker_id: null,
      expected_revision: null,
      activity_id: "act_1",
      reason: "Falta acero D2",
      help_needed: "Compra urgente",
      action: "report",
      comment: "",
    });
    const blk = d5.blockers[0]!;
    const d6 = await saveResultsBlocker("sup1", Role.supervisor, {
      project_id: proj.id,
      blocker_id: blk.blocker.id,
      expected_revision: blk.revision,
      activity_id: "act_1",
      reason: blk.blocker.reason,
      help_needed: blk.blocker.help_needed,
      action: "resolve",
      comment: "Material entregado",
    });
    expect(d6.blockers[0]?.blocker.resolved_at).not.toBeNull();

    const d7 = await reviewResultsDeliverable("eng1", Role.engineer, {
      project_id: proj.id,
      deliverable_id: "deliv_1",
      expected_revision: null,
      action: "submit",
      criteria: [{ criterion_id: "crit_1", fulfilled: true, evidence_ids: [evId] }],
      comment: "Listo para revisión",
    });
    const rev1 = d7.reviews[0]!;
    const d8 = await reviewResultsDeliverable("sup1", Role.supervisor, {
      project_id: proj.id,
      deliverable_id: "deliv_1",
      expected_revision: rev1.revision,
      action: "accept",
      criteria: [],
      comment: "Aceptado",
    });
    expect(d8.reviews[0]?.status).toBe("accepted");

    await expect(
      setResultsClosure("eng1", Role.engineer, {
        project_id: proj.id,
        expected_revision: null,
        closed: true,
        confirm_final_outcome: true,
        comment: "Cerrado",
      }),
    ).rejects.toMatchObject({ status: 403 });

    const d9 = await setResultsClosure("sup1", Role.supervisor, {
      project_id: proj.id,
      expected_revision: null,
      closed: true,
      confirm_final_outcome: true,
      comment: "Proyecto cerrado conforme DoD",
    });
    expect(d9.closure?.closed).toBe(true);
    expect(d9.project.status).toBe("Completed");

    const tpl = getPartsScheduleTemplate(proj.id);
    const preview = await previewPartsScheduleImport("eng1", Role.engineer, {
      project_id: proj.id,
      expected_revision: null,
      file_name: tpl.file_name,
      format: "csv",
      content: tpl.content,
      comment: "Import inicial",
    });
    expect(preview.added).toBe(1);

    const d10 = await applyPartsScheduleImport("eng1", Role.engineer, {
      project_id: proj.id,
      expected_revision: null,
      file_name: tpl.file_name,
      format: "csv",
      content: tpl.content,
      comment: "Import inicial",
    });
    expect(d10.parts_schedule?.schedule.parts).toHaveLength(1);

    const exported = await exportPartsSchedule(
      proj.id,
      "eng1",
      Role.engineer,
      "csv",
    );
    expect(exported.content).toContain("KMX-1001");
    const finalDetail = await getResultsDetail(proj.id, "sup1", Role.supervisor);
    expect(finalDetail.history.length).toBeGreaterThanOrEqual(6);
  });
});

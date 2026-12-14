import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { prisma } from "../../src/server/db/prisma";
import {
  ActivityStatus,
  AttachmentScope,
  IncidentKind,
  ProjectStatus,
  Role,
  UserStatus,
} from "../../src/server/db/types";

export interface MigrationReport {
  dryRun: boolean;
  sourceDir: string;
  users: number;
  plantLines: number;
  plantMachines: number;
  plantFailureTypes: number;
  projects: number;
  activities: number;
  resultsProjects: number;
  incidents: number;
  attachments: number;
  verifiedHashes: string[];
}

export interface MigrateOptions {
  sourceDir: string;
  attachmentsDir: string;
  masterKeyPath?: string;
  dryRun?: boolean;
  skipSignatureCheck?: boolean;
}

function verifyRoleHmac(
  id: string,
  role: string,
  status: string,
  signature: string,
  key: Buffer,
): boolean {
  if (!/^[0-9a-f]{64}$/.test(signature) || id.includes(":")) return false;
  const expected = createHmac("sha256", key)
    .update(`${id}:${role}:${status}`)
    .digest();
  const actual = Buffer.from(signature, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function readJsonIfExists<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw.replace(/^\uFEFF/, "")) as T;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return null;
    throw err;
  }
}

function mapProjectStatus(status: string): ProjectStatus {
  switch (status) {
    case "In Progress":
      return ProjectStatus.InProgress;
    case "Completed":
      return ProjectStatus.Completed;
    case "On Hold":
      return ProjectStatus.OnHold;
    default:
      return ProjectStatus.NotStarted;
  }
}

function mapActivityStatus(status: string): ActivityStatus {
  switch (status) {
    case "In Progress":
      return ActivityStatus.InProgress;
    case "Completed":
      return ActivityStatus.Completed;
    case "At Risk":
      return ActivityStatus.AtRisk;
    default:
      return ActivityStatus.NotStarted;
  }
}

async function copyVerifiedAttachment(params: {
  sourceFile: string;
  expectedSha256: string;
  originalName: string;
  attachmentsDir: string;
  dryRun: boolean;
}): Promise<{ sha256: string; sizeBytes: number; storageKey: string; mimeType: string }> {
  const bytes = await fs.readFile(params.sourceFile);
  const actualSha = createHash("sha256").update(bytes).digest("hex");
  if (actualSha !== params.expectedSha256) {
    throw new Error(
      `SHA-256 mismatch en ${params.sourceFile}: esperado ${params.expectedSha256}, actual ${actualSha}`,
    );
  }
  const ext = path.extname(params.sourceFile).toLowerCase() || ".bin";
  const storageKey = `${actualSha}${ext}`;
  const mimeType =
    ext === ".pdf"
      ? "application/pdf"
      : ext === ".png"
        ? "image/png"
        : "image/jpeg";

  if (!params.dryRun) {
    await fs.mkdir(params.attachmentsDir, { recursive: true });
    const dest = path.join(params.attachmentsDir, storageKey);
    try {
      await fs.access(dest);
    } catch {
      const tmp = path.join(params.attachmentsDir, `.tmp-${storageKey}`);
      await fs.writeFile(tmp, bytes);
      await fs.rename(tmp, dest);
    }
  }

  return { sha256: actualSha, sizeBytes: bytes.byteLength, storageKey, mimeType };
}

export async function migrateJsonToPostgres(
  opts: MigrateOptions,
): Promise<MigrationReport> {
  const dryRun = Boolean(opts.dryRun);
  const sourceDir = path.resolve(opts.sourceDir);
  const key = opts.masterKeyPath
    ? await fs.readFile(opts.masterKeyPath)
    : null;

  const report: MigrationReport = {
    dryRun,
    sourceDir,
    users: 0,
    plantLines: 0,
    plantMachines: 0,
    plantFailureTypes: 0,
    projects: 0,
    activities: 0,
    resultsProjects: 0,
    incidents: 0,
    attachments: 0,
    verifiedHashes: [],
  };

  // 1. Usuarios (team.json + engineers/<id>/profile.json)
  const team = await readJsonIfExists<{
    members: Array<{
      id: string;
      name: string;
      role: Role;
      area?: string;
      password_hash: string;
      role_signature: string;
      status: UserStatus;
      credential_revision: string;
      temporary_expires_at: string;
    }>;
  }>(path.join(sourceDir, "team.json"));

  const engineerProfiles = new Map<
    string,
    {
      credential?: { revision: string; password_hash: string };
      started_projects?: string[];
      subactivities?: Array<{
        id: string;
        project_id: string;
        wbs: string;
        task_title: string;
        start_date: string;
        due_date: string;
        milestone_gate: number;
        status: string;
        supervisor_approved: boolean;
        hours_spent?: number | null;
        evidence?: Array<{
          id: string;
          name: string;
          relative_path: string;
          sha256: string;
          size: number;
        }>;
      }>;
    }
  >();

  for (const m of team?.members ?? []) {
    if (key && !opts.skipSignatureCheck) {
      if (!verifyRoleHmac(m.id, m.role, m.status, m.role_signature, key)) {
        throw new Error(`Firma de rol inválida para usuario ${m.id}`);
      }
    }
    const profilePath = path.join(sourceDir, "engineers", m.id, "profile.json");
    const profile = await readJsonIfExists<
      NonNullable<ReturnType<typeof engineerProfiles.get>>
    >(profilePath);
    if (profile) {
      engineerProfiles.set(m.id, profile);
    }

    const hasDefinitive =
      profile?.credential &&
      profile.credential.revision === m.credential_revision;

    if (!dryRun) {
      await prisma.user.upsert({
        where: { id: m.id },
        create: {
          id: m.id,
          idLower: m.id.toLowerCase(),
          name: m.name,
          role: m.role,
          area: m.area ?? "10.FAB",
          status: m.status,
          passwordHash: hasDefinitive
            ? profile!.credential!.password_hash
            : m.password_hash,
          mustChangePassword: !hasDefinitive,
          credentialRevision: m.credential_revision,
          temporaryExpiresAt: hasDefinitive
            ? null
            : new Date(m.temporary_expires_at),
        },
        update: {
          name: m.name,
          role: m.role,
          status: m.status,
          passwordHash: hasDefinitive
            ? profile!.credential!.password_hash
            : m.password_hash,
          mustChangePassword: !hasDefinitive,
          credentialRevision: m.credential_revision,
        },
      });
    }
    report.users++;
  }

  // 2. Catálogos de planta
  const plant = await readJsonIfExists<{
    lines: Array<{ id: string; name: string; active: boolean }>;
    machines: Array<{ id: string; name: string; active: boolean; line_id?: string }>;
    failure_types: Array<{ id: string; name: string; active: boolean }>;
  }>(path.join(sourceDir, "config_plant.json"));

  if (plant) {
    if (!dryRun) {
      await prisma.plantConfigMeta.upsert({
        where: { id: "singleton" },
        create: {
          id: "singleton",
          version: 1,
          revision: createHash("sha256").update(JSON.stringify(plant)).digest("hex"),
        },
        update: {},
      });
      for (const [idx, l] of plant.lines.entries()) {
        await prisma.plantLine.upsert({
          where: { id: l.id },
          create: { id: l.id, name: l.name, active: l.active, sortOrder: idx },
          update: { name: l.name, active: l.active, sortOrder: idx },
        });
      }
      for (const [idx, m] of plant.machines.entries()) {
        await prisma.plantMachine.upsert({
          where: { id: m.id },
          create: {
            id: m.id,
            name: m.name,
            lineId: m.line_id ?? null,
            active: m.active,
            sortOrder: idx,
          },
          update: {
            name: m.name,
            lineId: m.line_id ?? null,
            active: m.active,
            sortOrder: idx,
          },
        });
      }
      for (const [idx, f] of plant.failure_types.entries()) {
        await prisma.plantFailureType.upsert({
          where: { id: f.id },
          create: { id: f.id, name: f.name, active: f.active, sortOrder: idx },
          update: { name: f.name, active: f.active, sortOrder: idx },
        });
      }
    }
    report.plantLines = plant.lines.length;
    report.plantMachines = plant.machines.length;
    report.plantFailureTypes = plant.failure_types.length;
  }

  // 3. Proyectos
  const projectsDoc = await readJsonIfExists<{
    projects: Array<{
      id: string;
      wbs: string;
      name: string;
      process_area: string;
      start_date: string;
      target_date: string;
      status: string;
      priority?: number;
      target_hours?: number;
      engineer_ids?: string[];
      lead_engineer_id?: string;
    }>;
  }>(path.join(sourceDir, "projects.json"));

  for (const [idx, p] of (projectsDoc?.projects ?? []).entries()) {
    const engineerIds = p.engineer_ids?.length
      ? p.engineer_ids
      : p.lead_engineer_id
        ? [p.lead_engineer_id]
        : [];
    if (!dryRun) {
      await prisma.project.upsert({
        where: { id: p.id },
        create: {
          id: p.id,
          wbs: p.wbs,
          name: p.name,
          processArea: p.process_area,
          startDate: new Date(`${p.start_date}T00:00:00.000Z`),
          targetDate: new Date(`${p.target_date}T00:00:00.000Z`),
          status: mapProjectStatus(p.status),
          priority: p.priority ?? idx + 1,
          targetHours: p.target_hours ?? null,
          revision: createHash("sha256").update(JSON.stringify(p)).digest("hex"),
        },
        update: {},
      });
      for (const eid of engineerIds) {
        const started =
          engineerProfiles.get(eid)?.started_projects?.includes(p.id) ?? false;
        await prisma.projectEngineer.upsert({
          where: { projectId_userId: { projectId: p.id, userId: eid } },
          create: { projectId: p.id, userId: eid, started },
          update: {},
        });
      }
    }
    report.projects++;
  }

  // 4. Actividades y evidencias de perfiles
  for (const [ownerId, prof] of engineerProfiles.entries()) {
    for (const act of prof.subactivities ?? []) {
      if (!dryRun) {
        await prisma.activity.upsert({
          where: { id: act.id },
          create: {
            id: act.id,
            projectId: act.project_id,
            ownerId,
            wbs: act.wbs,
            taskTitle: act.task_title,
            startDate: new Date(`${act.start_date}T00:00:00.000Z`),
            dueDate: new Date(`${act.due_date}T00:00:00.000Z`),
            milestoneGate: act.milestone_gate,
            status: mapActivityStatus(act.status),
            supervisorApproved: act.supervisor_approved,
            hoursSpent: act.hours_spent ?? null,
            revision: createHash("sha256").update(JSON.stringify(act)).digest("hex"),
          },
          update: {},
        });
      }
      report.activities++;

      for (const ev of act.evidence ?? []) {
        const srcFile = path.join(sourceDir, "engineers", ownerId, ev.relative_path);
        const copied = await copyVerifiedAttachment({
          sourceFile: srcFile,
          expectedSha256: ev.sha256,
          originalName: ev.name,
          attachmentsDir: opts.attachmentsDir,
          dryRun,
        });
        report.verifiedHashes.push(copied.sha256);
        if (!dryRun) {
          const existingAtt = await prisma.attachment.findFirst({
            where: {
              sha256: copied.sha256,
              scopeType: AttachmentScope.activity,
              scopeId: act.id,
            },
          });
          if (!existingAtt) {
            await prisma.attachment.create({
              data: {
                sha256: copied.sha256,
                originalName: ev.name,
                mimeType: copied.mimeType,
                sizeBytes: copied.sizeBytes,
                storageKey: copied.storageKey,
                scopeType: AttachmentScope.activity,
                scopeId: act.id,
                createdById: ownerId,
              },
            });
          }
        }
        report.attachments++;
      }
    }
  }

  // 5. Incidencias (issue_events/)
  const issueEventsRoot = path.join(sourceDir, "issue_events");
  try {
    const authors = await fs.readdir(issueEventsRoot);
    const pendingSupersedes: Array<{ eventId: string; supId: string }> = [];
    for (const authorFolder of authors) {
      const folderPath = path.join(issueEventsRoot, authorFolder);
      const stat = await fs.stat(folderPath);
      if (!stat.isDirectory()) continue;
      const files = await fs.readdir(folderPath);
      for (const f of files) {
        if (!f.endsWith(".json")) continue;
        const ev = await readJsonIfExists<{
          id: string;
          issue_id: string;
          supersedes: string[];
          reported_by: string;
          author_id: string;
          recorded_at: string;
          issue: Record<string, unknown>;
        }>(path.join(folderPath, f));
        if (!ev) continue;
        if (!dryRun) {
          await prisma.incidentEvent.upsert({
            where: { id: ev.id },
            create: {
              id: ev.id,
              requestId: createHash("sha256").update(`migrated:${ev.id}`).digest("hex"),
              issueId: ev.issue_id,
              kind: IncidentKind.general_issue,
              authorId: ev.author_id,
              reportedBy: ev.reported_by,
              recordedAt: new Date(ev.recorded_at),
              payload: ev.issue as never,
            },
            update: {},
          });
        }
        for (const supId of ev.supersedes ?? []) {
          pendingSupersedes.push({ eventId: ev.id, supId });
        }
        report.incidents++;
      }
    }
    if (!dryRun && pendingSupersedes.length > 0) {
      await prisma.incidentSupersedes.createMany({
        data: pendingSupersedes.map((s) => ({
          eventId: s.eventId,
          supersededEventId: s.supId,
        })),
        skipDuplicates: true,
      });
    }
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") throw err;
  }

  return report;
}

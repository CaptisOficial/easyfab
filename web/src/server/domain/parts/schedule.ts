import { createHash } from "node:crypto";
import { prisma } from "@/server/db/prisma";
import { Role } from "@/server/db/types";
import type {
  ResultsPartAttributeDefinition,
  ResultsPartMilestone,
  ResultsPartScheduleItem,
  ResultsPartStageDefinition,
  ResultsPartsSchedule,
} from "@/lib/project-results.generated";
import type {
  OperationsPartsScheduleExport,
  OperationsPartsScheduleImportInput,
  OperationsPartsSchedulePreview,
  OperationsPartsSchedulePreviewChange,
} from "@/lib/project-results-operations.generated";
import { DomainHttpError } from "@/server/http/errors";
import { getResultsDetail } from "@/server/domain/results/store";

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseScheduleContent(
  input: OperationsPartsScheduleImportInput,
): {
  schedule: ResultsPartsSchedule;
  warnings: string[];
  emptyDateCells: number;
} {
  const warnings: string[] = [];
  let emptyDateCells = 0;

  if (input.format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(input.content);
    } catch {
      throw new DomainHttpError(400, "Archivo JSON de partes inválido.");
    }
    const obj = parsed as Partial<ResultsPartsSchedule>;
    if (!obj || !Array.isArray(obj.parts)) {
      throw new DomainHttpError(
        400,
        "El JSON debe contener el arreglo 'parts'.",
      );
    }
    return {
      schedule: {
        source: obj.source ?? {
          file_name: input.file_name,
          sheet_name: null,
          snapshot_date: null,
          profile: "default",
        },
        stage_definitions: obj.stage_definitions ?? [],
        attribute_definitions: obj.attribute_definitions ?? [],
        parts: obj.parts,
      },
      warnings,
      emptyDateCells: 0,
    };
  }

  const lines = input.content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new DomainHttpError(
      400,
      "El CSV debe incluir encabezados y al menos una fila de parte.",
    );
  }
  const headers = parseCsvLine(lines[0]!);
  const pnIdx = headers.findIndex((h) =>
    ["part_number", "part #", "parte", "no_parte"].includes(h.toLowerCase()),
  );
  const nameIdx = headers.findIndex((h) =>
    ["name", "nombre", "descripcion", "description"].includes(h.toLowerCase()),
  );
  const modelIdx = headers.findIndex((h) =>
    ["model", "modelo"].includes(h.toLowerCase()),
  );
  if (pnIdx < 0 || nameIdx < 0) {
    throw new DomainHttpError(
      400,
      "El CSV requiere columnas 'part_number' y 'name'.",
    );
  }

  const stageDefs: ResultsPartStageDefinition[] = headers
    .map((h, idx) => ({ h, idx }))
    .filter(
      ({ idx }) => idx !== pnIdx && idx !== nameIdx && idx !== modelIdx,
    )
    .map(({ h }, order) => ({
      key: h.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
      label: h,
      kind: "date" as const,
      range_group: null,
      order: order + 1,
    }));

  const parts: ResultsPartScheduleItem[] = [];
  const seenIds = new Set<string>();
  for (let r = 1; r < lines.length; r++) {
    const cols = parseCsvLine(lines[r]!);
    const pn = cols[pnIdx] ?? "";
    const name = cols[nameIdx] ?? "";
    const model = modelIdx >= 0 ? cols[modelIdx] ?? "" : "";
    if (!pn || !name) {
      warnings.push(`Fila ${r + 1} omitida por faltar part_number o name.`);
      continue;
    }
    const id = pn.replace(/[^A-Za-z0-9_-]/g, "_");
    if (seenIds.has(id)) {
      warnings.push(`Parte duplicada omitida en fila ${r + 1}: ${pn}.`);
      continue;
    }
    seenIds.add(id);

    const milestones: ResultsPartMilestone[] = [];
    for (const st of stageDefs) {
      const colIdx = headers.findIndex((h) => h === st.label);
      const rawVal = colIdx >= 0 ? cols[colIdx] ?? "" : "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(rawVal)) {
        milestones.push({ stage_key: st.key, date: rawVal });
      } else {
        emptyDateCells++;
      }
    }

    parts.push({
      id,
      part_number: pn,
      name,
      model,
      source_row: r + 1,
      attributes: [],
      milestones,
      photo: null,
    });
  }

  if (parts.length === 0) {
    throw new DomainHttpError(
      400,
      "No se encontraron partes válidas en el archivo CSV.",
    );
  }

  return {
    schedule: {
      source: {
        file_name: input.file_name,
        sheet_name: null,
        snapshot_date: null,
        profile: "default",
      },
      stage_definitions: stageDefs,
      attribute_definitions: [] as ResultsPartAttributeDefinition[],
      parts,
    },
    warnings,
    emptyDateCells,
  };
}

export async function previewPartsScheduleImport(
  userId: string,
  role: Role,
  input: OperationsPartsScheduleImportInput,
): Promise<OperationsPartsSchedulePreview> {
  const detail = await getResultsDetail(input.project_id, userId, role);
  if (!detail.commitment) {
    throw new DomainHttpError(400, "El proyecto no está activado en modo DoD.");
  }
  const { schedule, warnings, emptyDateCells } = parseScheduleContent(input);
  const existingMap = new Map(
    (detail.parts_schedule?.schedule.parts ?? []).map((p) => [p.id, p]),
  );

  let added = 0;
  let updated = 0;
  let unchanged = 0;
  const changes: OperationsPartsSchedulePreviewChange[] = [];

  for (const part of schedule.parts) {
    const prev = existingMap.get(part.id);
    if (!prev) {
      added++;
      changes.push({
        part_id: part.id,
        part_number: part.part_number,
        name: part.name,
        source_row: part.source_row,
        status: "added",
        changed_fields: ["all"],
      });
    } else if (JSON.stringify(prev) !== JSON.stringify(part)) {
      updated++;
      changes.push({
        part_id: part.id,
        part_number: part.part_number,
        name: part.name,
        source_row: part.source_row,
        status: "updated",
        changed_fields: ["milestones"],
      });
    } else {
      unchanged++;
    }
  }
  const nextIds = new Set(schedule.parts.map((p) => p.id));
  let removed = 0;
  for (const [id, prev] of existingMap.entries()) {
    if (!nextIds.has(id)) {
      removed++;
      changes.push({
        part_id: id,
        part_number: prev.part_number,
        name: prev.name,
        source_row: prev.source_row,
        status: "removed",
        changed_fields: [],
      });
    }
  }

  const validDates = schedule.parts.reduce(
    (acc, p) => acc + p.milestones.length,
    0,
  );
  const partsWithDates = schedule.parts.filter(
    (p) => p.milestones.length > 0,
  ).length;
  const partsWithPhotos = schedule.parts.filter((p) => p.photo !== null).length;

  return {
    project_id: input.project_id,
    expected_revision: input.expected_revision,
    source: schedule.source,
    total_parts: schedule.parts.length,
    parts_with_dates: partsWithDates,
    valid_dates: validDates,
    parts_with_photos: partsWithPhotos,
    empty_date_cells: emptyDateCells,
    added,
    updated,
    unchanged,
    removed,
    conflicts: [],
    changes,
    warnings,
    can_apply: detail.capabilities.can_manage_parts_schedule,
    is_noop: added === 0 && updated === 0 && removed === 0,
  };
}

export async function applyPartsScheduleImport(
  userId: string,
  role: Role,
  input: OperationsPartsScheduleImportInput,
) {
  const detail = await getResultsDetail(input.project_id, userId, role);
  if (!detail.capabilities.can_manage_parts_schedule) {
    throw new DomainHttpError(
      403,
      "No tienes permisos para importar el programa de partes.",
    );
  }
  const currentRev = detail.parts_schedule?.revision ?? null;
  if (input.expected_revision !== currentRev) {
    throw new DomainHttpError(
      409,
      "El programa de partes cambió concurrentemente. Recarga antes de aplicar.",
    );
  }

  const { schedule } = parseScheduleContent(input);
  const revision = createHash("sha256")
    .update(JSON.stringify({ projectId: input.project_id, schedule, ts: Date.now() }))
    .digest("hex");

  await prisma.$transaction(async (tx) => {
    await tx.partsScheduleSnapshot.create({
      data: {
        revision,
        projectId: input.project_id,
        editedById: userId,
        sourceFileName: schedule.source.file_name,
        sourceSheetName: schedule.source.sheet_name,
        sourceSnapshotDate: schedule.source.snapshot_date
          ? new Date(`${schedule.source.snapshot_date}T00:00:00.000Z`)
          : null,
        sourceProfile: schedule.source.profile,
        stageDefinitions: schedule.stage_definitions as never,
        attributeDefinitions: schedule.attribute_definitions as never,
        baseCommitment: detail.commitment?.revision ?? null,
        comment: input.comment.trim(),
        items: {
          create: schedule.parts.map((p) => ({
            projectId: input.project_id,
            partId: p.id,
            partNumber: p.part_number,
            name: p.name,
            model: p.model,
            sourceRow: p.source_row,
            attributes: p.attributes as never,
            milestones: p.milestones as never,
            photo: p.photo as never,
          })),
        },
      },
    });
    if (currentRev) {
      await tx.resultsRevisionParent.create({
        data: {
          revision,
          parentRevision: currentRev,
          projectId: input.project_id,
          stream: "parts_schedule",
        },
      });
    }
    await tx.resultsProject.update({
      where: { projectId: input.project_id },
      data: { currentPartsScheduleRevision: revision },
    });
  });

  return getResultsDetail(input.project_id, userId, role);
}

export async function exportPartsSchedule(
  projectId: string,
  userId: string,
  role: Role,
  format: "json" | "csv",
): Promise<OperationsPartsScheduleExport> {
  const detail = await getResultsDetail(projectId, userId, role);
  const schedule = detail.parts_schedule?.schedule ?? {
    source: {
      file_name: `${projectId}-parts.${format}`,
      sheet_name: null,
      snapshot_date: null,
      profile: "default",
    },
    stage_definitions: [],
    attribute_definitions: [],
    parts: [],
  };

  if (format === "json") {
    return {
      file_name: `${projectId}-parts-schedule.json`,
      format: "json",
      content: JSON.stringify(schedule, null, 2),
    };
  }

  const stageLabels = schedule.stage_definitions.map((s) => s.label);
  const header = ["part_number", "name", "model", ...stageLabels];
  const rows = [header.join(",")];
  for (const p of schedule.parts) {
    const byKey = new Map(p.milestones.map((m) => [m.stage_key, m]));
    const vals = [
      p.part_number,
      p.name,
      p.model,
      ...schedule.stage_definitions.map((s) => byKey.get(s.key)?.date ?? ""),
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
    rows.push(vals.join(","));
  }

  return {
    file_name: `${projectId}-parts-schedule.csv`,
    format: "csv",
    content: rows.join("\n"),
  };
}

export function getPartsScheduleTemplate(
  projectId: string,
): OperationsPartsScheduleExport {
  return {
    file_name: `${projectId}-parts-template.csv`,
    format: "csv",
    content: [
      "part_number,name,model,Design,Machining,Tryout",
      "KMX-1001,Upper Die Insert,KX250,2026-12-10,2026-12-18,2026-12-24",
    ].join("\n"),
  };
}

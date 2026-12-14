import { prisma } from "@/server/db/prisma";
import { Role } from "@/server/db/types";
import type {
  CatalogItemInput,
  PlantConfigInput,
  SavePlantCatalogsInput,
} from "@/lib/schemas/core";
import { generateRevision } from "@/server/domain/auth/crypto";
import { DomainHttpError } from "@/server/http/errors";

export interface PlantCatalogsView {
  config: PlantConfigInput;
  revision: string;
  can_edit: boolean;
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

export function validatePlantConfig(config: PlantConfigInput): void {
  if (config.version !== 1) {
    throw new DomainHttpError(400, "Versión de catálogos incompatible.");
  }

  for (const list of [config.lines, config.machines, config.failure_types]) {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const item of list) {
      const trimmedName = item.name.trim();
      if (
        !item.id ||
        !trimmedName ||
        hasControlChars(item.name) ||
        ids.has(item.id) ||
        names.has(trimmedName.toLowerCase())
      ) {
        throw new DomainHttpError(400, "Catálogo con nombres vacíos o duplicados.");
      }
      ids.add(item.id);
      names.add(trimmedName.toLowerCase());
    }
  }

  if (
    config.lines.some((i) => i.line_id !== undefined) ||
    config.failure_types.some((i) => i.line_id !== undefined)
  ) {
    throw new DomainHttpError(
      400,
      "Solo los equipos tienen una referencia de línea.",
    );
  }

  const lineById = new Map(config.lines.map((l) => [l.id, l]));
  for (const machine of config.machines) {
    if (machine.line_id) {
      const line = lineById.get(machine.line_id);
      if (!line || (machine.active && !line.active)) {
        throw new DomainHttpError(
          400,
          "Un equipo activo requiere una línea activa y existente.",
        );
      }
    }
  }
}

async function readPlantFromDb(): Promise<{
  config: PlantConfigInput;
  revision: string;
}> {
  const [meta, lines, machines, failureTypes] = await Promise.all([
    prisma.plantConfigMeta.findUnique({ where: { id: "singleton" } }),
    prisma.plantLine.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.plantMachine.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.plantFailureType.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
  ]);

  const revision =
    meta?.revision ??
    (await prisma.plantConfigMeta.create({
      data: { id: "singleton", version: 1, revision: generateRevision() },
    })).revision;

  return {
    config: {
      version: 1,
      lines: lines.map((l) => ({ id: l.id, name: l.name, active: l.active })),
      machines: machines.map((m) => ({
        id: m.id,
        name: m.name,
        active: m.active,
        ...(m.lineId ? { line_id: m.lineId } : {}),
      })),
      failure_types: failureTypes.map((f) => ({
        id: f.id,
        name: f.name,
        active: f.active,
      })),
    },
    revision,
  };
}

export async function getPlantCatalogs(
  role: Role,
): Promise<PlantCatalogsView> {
  const { config, revision } = await readPlantFromDb();
  return {
    config,
    revision,
    can_edit: role === Role.admin,
  };
}

function assertNoDeletedIds(
  previous: CatalogItemInput[],
  next: CatalogItemInput[],
): void {
  const nextIds = new Set(next.map((i) => i.id));
  if (previous.some((item) => !nextIds.has(item.id))) {
    throw new DomainHttpError(
      400,
      "No se eliminan entradas: desactívalas para conservar referencias.",
    );
  }
}

export async function savePlantCatalogs(
  role: Role,
  input: SavePlantCatalogsInput,
): Promise<PlantCatalogsView> {
  if (role !== Role.admin) {
    throw new DomainHttpError(403, "Solo Admin mantiene los catálogos.");
  }
  validatePlantConfig(input.config);

  const nextRevision = generateRevision();

  await prisma.$transaction(async (tx) => {
    const meta = await tx.plantConfigMeta.findUnique({
      where: { id: "singleton" },
    });
    if (!meta || meta.revision !== input.expected_revision) {
      throw new DomainHttpError(
        409,
        "El catálogo cambió. Actualiza antes de guardar.",
      );
    }

    const [prevLines, prevMachines, prevFailures] = await Promise.all([
      tx.plantLine.findMany(),
      tx.plantMachine.findMany(),
      tx.plantFailureType.findMany(),
    ]);

    assertNoDeletedIds(
      prevLines.map((l) => ({ id: l.id, name: l.name, active: l.active })),
      input.config.lines,
    );
    assertNoDeletedIds(
      prevMachines.map((m) => ({
        id: m.id,
        name: m.name,
        active: m.active,
        ...(m.lineId ? { line_id: m.lineId } : {}),
      })),
      input.config.machines,
    );
    assertNoDeletedIds(
      prevFailures.map((f) => ({ id: f.id, name: f.name, active: f.active })),
      input.config.failure_types,
    );

    const updatedMeta = await tx.plantConfigMeta.updateMany({
      where: { id: "singleton", revision: input.expected_revision },
      data: { revision: nextRevision },
    });
    if (updatedMeta.count !== 1) {
      throw new DomainHttpError(
        409,
        "El catálogo cambió. Actualiza antes de guardar.",
      );
    }

    for (const [idx, item] of input.config.lines.entries()) {
      await tx.plantLine.upsert({
        where: { id: item.id },
        create: { id: item.id, name: item.name.trim(), active: item.active, sortOrder: idx },
        update: { name: item.name.trim(), active: item.active, sortOrder: idx },
      });
    }
    for (const [idx, item] of input.config.machines.entries()) {
      await tx.plantMachine.upsert({
        where: { id: item.id },
        create: {
          id: item.id,
          name: item.name.trim(),
          lineId: item.line_id ?? null,
          active: item.active,
          sortOrder: idx,
        },
        update: {
          name: item.name.trim(),
          lineId: item.line_id ?? null,
          active: item.active,
          sortOrder: idx,
        },
      });
    }
    for (const [idx, item] of input.config.failure_types.entries()) {
      await tx.plantFailureType.upsert({
        where: { id: item.id },
        create: { id: item.id, name: item.name.trim(), active: item.active, sortOrder: idx },
        update: { name: item.name.trim(), active: item.active, sortOrder: idx },
      });
    }
  });

  return {
    config: input.config,
    revision: nextRevision,
    can_edit: true,
  };
}

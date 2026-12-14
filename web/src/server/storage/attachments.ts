import { createHash, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { prisma } from "@/server/db/prisma";
import { AttachmentScope } from "@/server/db/types";
import { getServerConfig } from "@/server/config";
import { DomainHttpError } from "@/server/http/errors";

export const MAX_EVIDENCE_BYTES = 20 * 1024 * 1024;
export const MAX_PART_PHOTO_BYTES = 10 * 1024 * 1024;

const EVIDENCE_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

const PHOTO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

export function sanitizeFilename(name: string, fallbackExt = "bin"): string {
  const base = path.basename(name || "evidencia");
  const cleaned = base.replace(/[^A-Za-z0-9._-]/g, "_").replace(/^[._]+|[._]+$/g, "");
  if (!cleaned) return `evidencia.${fallbackExt}`;
  if (!path.extname(cleaned)) return `${cleaned}.${fallbackExt}`;
  return cleaned;
}

export function validateAttachmentFile(
  fileName: string,
  bytes: Uint8Array,
  scope: AttachmentScope,
): { safeName: string; ext: string; mimeType: string } {
  const maxBytes =
    scope === AttachmentScope.part_photo
      ? MAX_PART_PHOTO_BYTES
      : MAX_EVIDENCE_BYTES;
  if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
    throw new DomainHttpError(
      400,
      `El archivo debe pesar entre 1 byte y ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    );
  }
  const ext = path.extname(fileName).toLowerCase();
  const allowed =
    scope === AttachmentScope.part_photo ? PHOTO_MIME : EVIDENCE_MIME;
  const mimeType = allowed[ext];
  if (!mimeType) {
    throw new DomainHttpError(400, "Formato de archivo no permitido.");
  }
  return {
    safeName: sanitizeFilename(fileName, ext.slice(1)),
    ext: ext === ".jpeg" ? ".jpg" : ext,
    mimeType,
  };
}

function resolveStoragePath(attachmentsDir: string, storageKey: string): string {
  const base = path.resolve(attachmentsDir);
  const resolved = path.resolve(base, storageKey);
  if (!resolved.startsWith(base + path.sep)) {
    throw new DomainHttpError(400, "Ruta de adjunto inválida.");
  }
  return resolved;
}

/**
 * Almacena un archivo de forma atómica (temporal -> sha256 -> rename) en
 * EASYFAB_ATTACHMENTS_DIR y registra sus metadatos en PostgreSQL.
 */
export async function storeAttachment(params: {
  fileName: string;
  bytes: Uint8Array;
  scopeType: AttachmentScope;
  scopeId: string;
  createdById: string;
}): Promise<{
  id: string;
  sha256: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}> {
  const { safeName, ext, mimeType } = validateAttachmentFile(
    params.fileName,
    params.bytes,
    params.scopeType,
  );
  const sha256 = createHash("sha256").update(params.bytes).digest("hex");
  const storageKey = `${sha256}${ext}`;
  const rootDir = getServerConfig().EASYFAB_ATTACHMENTS_DIR;
  await fs.mkdir(rootDir, { recursive: true });

  const finalPath = resolveStoragePath(rootDir, storageKey);
  try {
    await fs.access(finalPath);
  } catch {
    const tmpPath = path.join(
      rootDir,
      `.tmp-${sha256}-${randomBytes(6).toString("hex")}`,
    );
    await fs.writeFile(tmpPath, params.bytes);
    await fs.rename(tmpPath, finalPath);
  }

  const created = await prisma.attachment.create({
    data: {
      sha256,
      originalName: safeName,
      mimeType,
      sizeBytes: params.bytes.byteLength,
      storageKey,
      scopeType: params.scopeType,
      scopeId: params.scopeId,
      createdById: params.createdById,
    },
  });

  return {
    id: created.id,
    sha256,
    originalName: safeName,
    mimeType,
    sizeBytes: params.bytes.byteLength,
    storageKey,
  };
}

export async function readAttachmentBytes(attachmentId: string): Promise<{
  bytes: Buffer;
  originalName: string;
  mimeType: string;
  sha256: string;
  scopeType: AttachmentScope;
  scopeId: string;
}> {
  const record = await prisma.attachment.findUnique({
    where: { id: attachmentId },
  });
  if (!record) {
    throw new DomainHttpError(404, "Evidencia no encontrada.");
  }
  const rootDir = getServerConfig().EASYFAB_ATTACHMENTS_DIR;
  const fullPath = resolveStoragePath(rootDir, record.storageKey);
  let bytes: Buffer;
  try {
    bytes = await fs.readFile(fullPath);
  } catch {
    throw new DomainHttpError(404, "Archivo de evidencia no disponible.");
  }
  const actualHash = createHash("sha256").update(bytes).digest("hex");
  if (actualHash !== record.sha256 || bytes.byteLength !== record.sizeBytes) {
    throw new DomainHttpError(500, "Integridad de evidencia comprometida.");
  }
  return {
    bytes,
    originalName: record.originalName,
    mimeType: record.mimeType,
    sha256: record.sha256,
    scopeType: record.scopeType,
    scopeId: record.scopeId,
  };
}

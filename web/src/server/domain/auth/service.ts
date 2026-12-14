import { prisma } from "@/server/db/prisma";
import { Role, UserStatus } from "@/server/db/types";
import type {
  DirectoryUser,
  InitialAdminInput,
  LoginDirectory,
  NewUser,
  SessionUser,
} from "@/lib/schemas/auth";
import { DomainHttpError } from "@/server/http/errors";
import {
  generateRevision,
  generateTemporaryPassword,
  hashPassword,
  TEMP_PASSWORD_TTL_MS,
  verifyPassword,
} from "./crypto";

const RATE_LIMIT_MAX_FAILURES = 5;
const RATE_LIMIT_WINDOW_MS = 30 * 1000;

export interface AuthenticatedPrincipal {
  user: SessionUser;
  credentialRevision: string;
}

export async function listLoginUsers(): Promise<LoginDirectory> {
  const users = await prisma.user.findMany({
    where: { status: UserStatus.active },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const totalCount = await prisma.user.count();
  return {
    users,
    requires_admin: totalCount === 0,
  };
}

export async function provisionInitialAdmin(
  input: InitialAdminInput,
): Promise<string> {
  const temporary = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporary);
  const expiresAt = new Date(Date.now() + TEMP_PASSWORD_TTL_MS);
  const revision = generateRevision();
  const id = input.id.trim();
  const name = input.name.trim();

  await prisma.$transaction(async (tx) => {
    const count = await tx.user.count();
    if (count > 0) {
      throw new DomainHttpError(
        409,
        "El administrador inicial ya existe. Ingresa o solicita recuperación.",
      );
    }
    await tx.user.create({
      data: {
        id,
        idLower: id.toLowerCase(),
        name,
        role: Role.admin,
        area: "10.FAB",
        status: UserStatus.active,
        passwordHash,
        mustChangePassword: true,
        credentialRevision: revision,
        temporaryExpiresAt: expiresAt,
      },
    });
  });

  return temporary;
}

async function checkRateLimit(userKey: string, ip: string): Promise<void> {
  const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
  const recent = await prisma.loginAttempt.findMany({
    where: {
      userKey,
      ip,
      createdAt: { gte: windowStart },
    },
    orderBy: { createdAt: "desc" },
    take: RATE_LIMIT_MAX_FAILURES,
    select: { success: true },
  });

  let consecutiveFailures = 0;
  for (const item of recent) {
    if (item.success) break;
    consecutiveFailures++;
  }

  if (consecutiveFailures >= RATE_LIMIT_MAX_FAILURES) {
    throw new DomainHttpError(
      429,
      "Espera 30 segundos antes de intentar de nuevo.",
    );
  }
}

async function recordAttempt(
  userKey: string,
  ip: string,
  success: boolean,
): Promise<void> {
  await prisma.loginAttempt.create({
    data: { userKey, ip, success },
  });
}

export async function authenticateCredentials(
  userId: string,
  password: string,
  ip: string,
): Promise<AuthenticatedPrincipal> {
  const userKey = userId.trim().toLowerCase();
  await checkRateLimit(userKey, ip);

  const user = await prisma.user.findUnique({
    where: { idLower: userKey },
  });

  if (!user || user.status !== UserStatus.active) {
    await recordAttempt(userKey, ip, false);
    throw new DomainHttpError(401, "Acceso rechazado.");
  }

  if (user.mustChangePassword) {
    if (!user.temporaryExpiresAt || user.temporaryExpiresAt <= new Date()) {
      await recordAttempt(userKey, ip, false);
      throw new DomainHttpError(
        401,
        "Contraseña temporal vencida. Solicita otra al administrador.",
      );
    }
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    await recordAttempt(userKey, ip, false);
    throw new DomainHttpError(401, "Acceso rechazado.");
  }

  await recordAttempt(userKey, ip, true);

  return {
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      must_change_password: user.mustChangePassword,
    },
    credentialRevision: user.credentialRevision,
  };
}

export async function changePassword(
  userId: string,
  expectedRevision: string,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });
  if (
    !user ||
    user.status !== UserStatus.active ||
    user.credentialRevision !== expectedRevision
  ) {
    throw new DomainHttpError(401, "Sesión revocada. Ingresa otra vez.");
  }
  if (
    user.mustChangePassword &&
    (!user.temporaryExpiresAt || user.temporaryExpiresAt <= new Date())
  ) {
    throw new DomainHttpError(
      401,
      "Contraseña temporal vencida. Solicita otra al administrador.",
    );
  }
  const sameAsCurrent = await verifyPassword(newPassword, user.passwordHash);
  if (sameAsCurrent) {
    throw new DomainHttpError(
      400,
      "Elige una contraseña diferente a la anterior.",
    );
  }

  const nextHash = await hashPassword(newPassword);
  const nextRevision = generateRevision();

  const updated = await prisma.user.updateMany({
    where: {
      id: user.id,
      credentialRevision: expectedRevision,
      status: UserStatus.active,
    },
    data: {
      passwordHash: nextHash,
      mustChangePassword: false,
      temporaryExpiresAt: null,
      credentialRevision: nextRevision,
    },
  });

  if (updated.count !== 1) {
    throw new DomainHttpError(409, "La credencial cambió; vuelve a ingresar.");
  }
}

export async function listDirectoryUsers(): Promise<DirectoryUser[]> {
  const rows = await prisma.user.findMany({
    select: { id: true, name: true, role: true, status: true },
    orderBy: { name: "asc" },
  });
  return rows;
}

export async function createDirectoryUser(input: NewUser): Promise<string> {
  const id = input.id.trim();
  const idLower = id.toLowerCase();
  const name = input.name.trim();
  const temporary = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporary);
  const expiresAt = new Date(Date.now() + TEMP_PASSWORD_TTL_MS);
  const revision = generateRevision();

  const existing = await prisma.user.findUnique({ where: { idLower } });
  if (existing) {
    throw new DomainHttpError(
      409,
      "El ID ya está registrado, incluso en cuentas inactivas.",
    );
  }

  await prisma.user.create({
    data: {
      id,
      idLower,
      name,
      role: input.role,
      area: "10.FAB",
      status: UserStatus.active,
      passwordHash,
      mustChangePassword: true,
      credentialRevision: revision,
      temporaryExpiresAt: expiresAt,
    },
  });

  return temporary;
}

export async function setUserActive(
  targetId: string,
  active: boolean,
): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { id: targetId } });
  if (!user) {
    throw new DomainHttpError(404, "Usuario no encontrado.");
  }
  if (user.role === Role.admin) {
    throw new DomainHttpError(
      403,
      "El administrador no se modifica desde este directorio.",
    );
  }
  const nextStatus = active ? UserStatus.active : UserStatus.inactive;
  if (user.status === nextStatus) {
    throw new DomainHttpError(400, "La cuenta ya tiene ese estado.");
  }

  const nextRevision = generateRevision();
  if (active) {
    const temporary = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporary);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        status: UserStatus.active,
        passwordHash,
        mustChangePassword: true,
        temporaryExpiresAt: new Date(Date.now() + TEMP_PASSWORD_TTL_MS),
        credentialRevision: nextRevision,
      },
    });
    return temporary;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      status: UserStatus.inactive,
      credentialRevision: nextRevision,
    },
  });
  return null;
}

export async function resetUserPassword(targetId: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: targetId } });
  if (!user) {
    throw new DomainHttpError(404, "Usuario no encontrado.");
  }
  if (user.status !== UserStatus.active) {
    throw new DomainHttpError(
      400,
      "Solo se puede recuperar el acceso de cuentas activas.",
    );
  }

  const temporary = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporary);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      mustChangePassword: true,
      temporaryExpiresAt: new Date(Date.now() + TEMP_PASSWORD_TTL_MS),
      credentialRevision: generateRevision(),
    },
  });
  return temporary;
}

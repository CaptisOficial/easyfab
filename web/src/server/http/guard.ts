import { auth } from "@/auth";
import { prisma } from "@/server/db/prisma";
import { Role, UserStatus } from "@/server/db/types";
import type { SessionUser } from "@/lib/schemas/auth";
import { DomainHttpError } from "./errors";

export interface RequireSessionOptions {
  roles?: Role[];
  allowRestricted?: boolean;
}

export interface RevalidatedSession {
  user: SessionUser;
  credentialRevision: string;
}

/**
 * Revalida la sesión NextAuth contra PostgreSQL en cada petición protegida:
 * - 401 si no hay sesión, usuario no existe/inactivo o cambió credentialRevision.
 * - 403 si must_change_password=true (salvo allowRestricted) o el rol no coincide.
 */
export async function requireSession(
  opts: RequireSessionOptions = {},
): Promise<RevalidatedSession> {
  const session = await auth();
  const tokenUser = session?.user;
  if (!tokenUser?.id || !tokenUser.credentialRevision) {
    throw new DomainHttpError(401, "Ingresa primero.");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: tokenUser.id },
    select: {
      id: true,
      name: true,
      role: true,
      status: true,
      mustChangePassword: true,
      credentialRevision: true,
    },
  });

  if (
    !dbUser ||
    dbUser.status !== UserStatus.active ||
    dbUser.credentialRevision !== tokenUser.credentialRevision
  ) {
    throw new DomainHttpError(401, "Sesión revocada. Ingresa otra vez.");
  }

  if (dbUser.mustChangePassword && !opts.allowRestricted) {
    throw new DomainHttpError(
      403,
      "Debes cambiar tu contraseña temporal antes de continuar.",
    );
  }

  if (opts.roles && !opts.roles.includes(dbUser.role)) {
    throw new DomainHttpError(
      403,
      "No tienes permisos para realizar esta operación.",
    );
  }

  return {
    user: {
      id: dbUser.id,
      name: dbUser.name,
      role: dbUser.role,
      must_change_password: dbUser.mustChangePassword,
    },
    credentialRevision: dbUser.credentialRevision,
  };
}

// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../src/server/db/prisma";
import { Role } from "../../src/server/db/types";
import {
  authenticateCredentials,
  createDirectoryUser,
  provisionInitialAdmin,
  resetUserPassword,
} from "../../src/server/domain/auth/service";

const mockAuth = vi.fn();
vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import { requireSession } from "../../src/server/http/guard";

describe("http/guard (AC-01, AC-02, AC-03)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await prisma.loginAttempt.deleteMany({});
    await prisma.user.deleteMany({});
  });

  afterAll(async () => {
    await prisma.loginAttempt.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.$disconnect();
  });

  it("AC-03: rechaza 403 si must_change_password=true salvo allowRestricted", async () => {
    const temp = await provisionInitialAdmin({ id: "admin1", name: "Admin" });
    const session = await authenticateCredentials("admin1", temp, "10.0.0.1");
    mockAuth.mockResolvedValue({ user: { ...session.user, credentialRevision: session.credentialRevision } });

    await expect(requireSession()).rejects.toMatchObject({ status: 403 });
    const allowed = await requireSession({ allowRestricted: true });
    expect(allowed.user.id).toBe("admin1");
  });

  it("AC-01 y AC-02: aplica RBAC y revoca inmediatamente (401) al rotar credentialRevision", async () => {
    await provisionInitialAdmin({ id: "admin1", name: "Admin" });
    const engTemp = await createDirectoryUser({
      id: "eng1",
      name: "Eng",
      role: "engineer",
    });
    // Simulamos contraseña definitiva en BD para probar sesión normal
    const authRes = await authenticateCredentials("eng1", engTemp, "10.0.0.2");
    await prisma.user.update({
      where: { id: "eng1" },
      data: { mustChangePassword: false },
    });

    mockAuth.mockResolvedValue({
      user: {
        ...authRes.user,
        must_change_password: false,
        credentialRevision: authRes.credentialRevision,
      },
    });

    // AC-01: Engineer rechazado en ruta exclusiva de supervisor
    await expect(
      requireSession({ roles: [Role.supervisor] }),
    ).rejects.toMatchObject({ status: 403 });

    const ok = await requireSession({ roles: [Role.engineer] });
    expect(ok.user.id).toBe("eng1");

    // AC-02: Admin resetea contraseña -> siguiente request con token previo recibe 401
    await resetUserPassword("eng1");
    await expect(requireSession()).rejects.toMatchObject({ status: 401 });
  });
});

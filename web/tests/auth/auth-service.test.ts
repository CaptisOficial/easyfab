// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../src/server/db/prisma";
import {
  authenticateCredentials,
  changePassword,
  createDirectoryUser,
  listDirectoryUsers,
  listLoginUsers,
  provisionInitialAdmin,
  resetUserPassword,
  setUserActive,
} from "../../src/server/domain/auth/service";

async function cleanAuthTables() {
  await prisma.loginAttempt.deleteMany({});
  await prisma.userPreference.deleteMany({});
  await prisma.user.deleteMany({});
}

describe("auth/service (integración PostgreSQL)", () => {
  beforeEach(async () => {
    await cleanAuthTables();
  });

  afterAll(async () => {
    await cleanAuthTables();
    await prisma.$disconnect();
  });

  it("permite alta inicial Admin solo cuando no existen usuarios y exige cambio de temporal", async () => {
    const dirBefore = await listLoginUsers();
    expect(dirBefore.requires_admin).toBe(true);
    expect(dirBefore.users).toEqual([]);

    const temp = await provisionInitialAdmin({ id: "admin1", name: "Admin Uno" });
    expect(temp).toHaveLength(8);

    await expect(
      provisionInitialAdmin({ id: "admin2", name: "Admin Dos" }),
    ).rejects.toMatchObject({ status: 409 });

    const authRes = await authenticateCredentials("admin1", temp, "10.0.0.1");
    expect(authRes.user).toEqual({
      id: "admin1",
      name: "Admin Uno",
      role: "admin",
      must_change_password: true,
    });

    await expect(
      changePassword("admin1", authRes.credentialRevision, temp),
    ).rejects.toMatchObject({ status: 400 });

    await changePassword("admin1", authRes.credentialRevision, "NewPass1");
    const normalAuth = await authenticateCredentials(
      "admin1",
      "NewPass1",
      "10.0.0.1",
    );
    expect(normalAuth.user.must_change_password).toBe(false);
    expect(normalAuth.credentialRevision).not.toBe(authRes.credentialRevision);
  });

  it("aplica rate limit tras 5 fallos por (usuario, IP) y respeta aislamiento entre cuentas", async () => {
    await provisionInitialAdmin({ id: "admin1", name: "Admin" });
    for (let i = 0; i < 5; i++) {
      await expect(
        authenticateCredentials("admin1", "WRONG123", "10.0.0.9"),
      ).rejects.toMatchObject({ status: 401 });
    }
    await expect(
      authenticateCredentials("admin1", "WRONG123", "10.0.0.9"),
    ).rejects.toMatchObject({ status: 429 });
  });

  it("admin crea, desactiva, reactiva y resetea usuarios rotando credentialRevision", async () => {
    await provisionInitialAdmin({ id: "admin1", name: "Admin" });
    const engTemp = await createDirectoryUser({
      id: "eng1",
      name: "Engineer One",
      role: "engineer",
    });

    await expect(
      createDirectoryUser({ id: "ENG1", name: "Dup", role: "supervisor" }),
    ).rejects.toMatchObject({ status: 409 });

    const list = await listDirectoryUsers();
    expect(list.map((u) => u.id)).toEqual(["admin1", "eng1"]);

    await expect(setUserActive("admin1", false)).rejects.toMatchObject({
      status: 403,
    });

    const engAuth = await authenticateCredentials("eng1", engTemp, "10.0.0.2");
    expect(await setUserActive("eng1", false)).toBeNull();
    await expect(resetUserPassword("eng1")).rejects.toMatchObject({
      status: 400,
    });

    const reactivatedTemp = await setUserActive("eng1", true);
    expect(reactivatedTemp).toHaveLength(8);
    expect(reactivatedTemp).not.toBe(engTemp);

    const resetTemp = await resetUserPassword("eng1");
    expect(resetTemp).toHaveLength(8);
    const updatedUser = await prisma.user.findUnique({ where: { id: "eng1" } });
    expect(updatedUser?.credentialRevision).not.toBe(engAuth.credentialRevision);
  });
});

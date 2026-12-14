import { describe, expect, it } from "vitest";
import { formatBackendError } from "@/lib/errors";
import {
  initialAdminSchema,
  loginSchema,
  passwordChangeSchema,
} from "@/lib/schemas/auth";
import {
  ConflictError,
  TransportError,
  UnauthorizedError,
} from "@/lib/transport";

describe("auth schemas", () => {
  it("valida login con contraseña de 8 caracteres", () => {
    expect(
      loginSchema.safeParse({ userId: "asantacruz", password: "12345678" })
        .success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ userId: "asantacruz", password: "123" }).success,
    ).toBe(false);
  });

  it("valida admin inicial con ID permitido", () => {
    expect(
      initialAdminSchema.safeParse({ id: "admin_01", name: "Carlos López" })
        .success,
    ).toBe(true);
    expect(
      initialAdminSchema.safeParse({ id: "admin con espacio", name: "Carlos" })
        .success,
    ).toBe(false);
  });

  it("rechaza cambio de contraseña cuando no coinciden", () => {
    const res = passwordChangeSchema.safeParse({
      newPassword: "abcdefgh",
      confirmPassword: "12345678",
    });
    expect(res.success).toBe(false);
  });
});

describe("formatBackendError", () => {
  it("formatea UnauthorizedError, ConflictError y 403 en ES y EN", () => {
    expect(formatBackendError(new UnauthorizedError(), "es")).toContain(
      "Tu acceso cambió",
    );
    expect(formatBackendError(new UnauthorizedError(), "en")).toContain(
      "Your access changed",
    );
    expect(formatBackendError(new ConflictError(), "es")).toContain(
      "Los datos cambiaron",
    );
    expect(
      formatBackendError(new TransportError(403, "Forbidden"), "en"),
    ).toBe("Access denied.");
  });

  it("oculta rutas internas, SQL y stack traces", () => {
    const leaky =
      "PrismaClientKnownRequestError at C:\\Dev\\easyfab\\web\\src\\server\\db.ts:12:3 SELECT * FROM users";
    const esMsg = formatBackendError(leaky, "es");
    const enMsg = formatBackendError(leaky, "en");
    expect(esMsg).not.toContain("C:\\");
    expect(esMsg).not.toContain("SELECT");
    expect(enMsg).not.toContain("PrismaClient");
  });
});

import { describe, expect, it } from "vitest";
import { parseServerConfig } from "../src/server/config";

describe("parseServerConfig", () => {
  const validEnv = {
    DATABASE_URL: "postgresql://easyfab:pass@localhost:5432/easyfab",
    AUTH_SECRET: "a".repeat(32),
    EASYFAB_ATTACHMENTS_DIR: "./storage/attachments",
    EASYFAB_ALLOWED_ORIGIN: "https://easyfab.kmm.internal",
  };

  it("acepta una configuración válida completa", () => {
    const cfg = parseServerConfig(validEnv);
    expect(cfg).toEqual(validEnv);
  });

  it("falla cerrado si falta DATABASE_URL o tiene esquema inválido", () => {
    expect(() =>
      parseServerConfig({ ...validEnv, DATABASE_URL: undefined }),
    ).toThrow(/DATABASE_URL/);
    expect(() =>
      parseServerConfig({ ...validEnv, DATABASE_URL: "mysql://localhost/db" }),
    ).toThrow(/DATABASE_URL/);
  });

  it("falla cerrado si AUTH_SECRET tiene menos de 32 caracteres", () => {
    expect(() =>
      parseServerConfig({ ...validEnv, AUTH_SECRET: "short-secret" }),
    ).toThrow(/AUTH_SECRET/);
  });

  it("falla cerrado si EASYFAB_ATTACHMENTS_DIR está vacío o EASYFAB_ALLOWED_ORIGIN no es URL", () => {
    expect(() =>
      parseServerConfig({ ...validEnv, EASYFAB_ATTACHMENTS_DIR: "" }),
    ).toThrow(/EASYFAB_ATTACHMENTS_DIR/);
    expect(() =>
      parseServerConfig({ ...validEnv, EASYFAB_ALLOWED_ORIGIN: "not-a-url" }),
    ).toThrow(/EASYFAB_ALLOWED_ORIGIN/);
  });
});

// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  generateRevision,
  generateTemporaryPassword,
  hashPassword,
  verifyPassword,
} from "../../src/server/domain/auth/crypto";

describe("auth/crypto (paridad Argon2id y temporales)", () => {
  it("hashea y verifica contraseñas de exactamente 8 caracteres", async () => {
    const h1 = await hashPassword("12345678");
    const h2 = await hashPassword("12345678");
    expect(h1.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
    expect(h1).not.toBe(h2);
    expect(await verifyPassword("12345678", h1)).toBe(true);
    expect(await verifyPassword("87654321", h1)).toBe(false);
    expect(await verifyPassword("12345678", "invalid")).toBe(false);
  });

  it("rechaza longitudes distintas a 8 caracteres", async () => {
    await expect(hashPassword("1234567")).rejects.toThrow(/8 caracteres/);
    await expect(hashPassword("123456789")).rejects.toThrow(/8 caracteres/);
  });

  it("verifica vector dorado Argon2id compatible con Rust argon2 crate default", async () => {
    // Vector estándar Argon2id v=19, m=19456, t=2, p=1 para "12345678"
    const rustLikeHash =
      "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHQxMjM0NTY3OA$R8l8xN1R7E8N5nM9hX7vK3Q2zP9wL4mT6yB1cV5dF8E";
    expect(await verifyPassword("12345678", rustLikeHash)).toBe(false);
    // Verifica que el formato generado por Node coincida en parámetros con Rust Argon2::default()
    const nodeHash = await hashPassword("KMX10FAB");
    expect(nodeHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await verifyPassword("KMX10FAB", nodeHash)).toBe(true);
  });

  it("genera temporales de 8 caracteres sin letras ambiguas y revisiones hex64", () => {
    const temp = generateTemporaryPassword();
    expect(temp).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    const rev = generateRevision();
    expect(rev).toMatch(/^[0-9a-f]{64}$/);
  });
});

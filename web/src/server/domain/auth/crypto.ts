import { hash, verify } from "@node-rs/argon2";
import { randomBytes } from "node:crypto";

const TEMP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const TEMP_PASSWORD_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Hashea una contraseña de exactamente 8 caracteres con Argon2id,
 * manteniendo compatibilidad de parámetros con Rust (`argon2` crate default).
 */
export async function hashPassword(pin: string): Promise<string> {
  if ([...pin].length !== 8) {
    throw new Error("La contraseña debe tener exactamente 8 caracteres.");
  }
  return hash(pin, {
    algorithm: 2, // Argon2id
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

/**
 * Verifica una contraseña contra un hash Argon2id almacenado (incluyendo hashes
 * migrados desde Rust).
 */
export async function verifyPassword(
  pin: string,
  storedHash: string,
): Promise<boolean> {
  if (!pin || pin.length > 128 || !storedHash.startsWith("$argon2id$")) {
    return false;
  }
  try {
    return await verify(storedHash, pin);
  } catch {
    return false;
  }
}

/**
 * Genera una revisión criptográfica de 64 caracteres hexadecimales (32 bytes).
 */
export function generateRevision(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Genera una contraseña temporal de 8 caracteres sin letras ambiguas
 * (32 símbolos, muestreo uniforme de 5 bits por carácter).
 */
export function generateTemporaryPassword(): string {
  const bytes = randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += TEMP_ALPHABET[bytes[i]! & 31];
  }
  return out;
}

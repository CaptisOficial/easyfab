import { ZodError } from "zod";
import { DomainHttpError } from "./errors";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; code?: string };

/**
 * Ejecuta una Server Action capturando errores de dominio/Zod sin que Next.js
 * los oculte en producción, preservando status HTTP (401/403/409/400) y mensaje seguro.
 */
export async function runServerAction<T>(
  fn: () => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    if (err instanceof DomainHttpError) {
      return {
        ok: false,
        status: err.status,
        error: err.message,
        ...(err.code ? { code: err.code } : {}),
      };
    }
    if (err instanceof ZodError) {
      return {
        ok: false,
        status: 400,
        error: err.issues[0]?.message ?? "Datos inválidos.",
      };
    }
    return {
      ok: false,
      status: 500,
      error: "Ocurrió un error interno al procesar la solicitud.",
    };
  }
}

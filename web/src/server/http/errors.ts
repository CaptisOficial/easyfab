import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class DomainHttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "DomainHttpError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Convierte errores de dominio, Zod o inesperados en respuestas JSON seguras
 * sin filtrar stack traces, rutas del servidor ni detalles SQL.
 */
export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof DomainHttpError) {
    return NextResponse.json(
      { error: err.message, ...(err.code ? { code: err.code } : {}) },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    const first = err.issues[0]?.message ?? "Datos inválidos.";
    return NextResponse.json({ error: first }, { status: 400 });
  }
  return NextResponse.json(
    { error: "Ocurrió un error interno al procesar la solicitud." },
    { status: 500 },
  );
}

/**
 * Comprueba que el header Origin (cuando está presente en mutaciones) coincida
 * con EASYFAB_ALLOWED_ORIGIN para defensa CSRF adicional.
 */
export function assertAllowedOrigin(
  request: Request,
  allowedOrigin: string,
): void {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const expected = new URL(allowedOrigin).origin;
  if (origin !== expected) {
    throw new DomainHttpError(403, "Origen de solicitud no permitido.");
  }
}

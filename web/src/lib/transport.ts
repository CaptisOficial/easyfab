export interface ConflictDetails {
  code?: string;
  serverRevision?: string | null;
  expectedRevision?: string | null;
  stream?: string;
  conflicts?: unknown[];
  [key: string]: unknown;
}

export class TransportError extends Error {
  readonly status: number;
  readonly data?: unknown;

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = "TransportError";
    this.status = status;
    this.data = data;
  }
}

export class UnauthorizedError extends TransportError {
  constructor(message = "Tu acceso cambió; vuelve a ingresar.", data?: unknown) {
    super(401, message, data);
    this.name = "UnauthorizedError";
  }
}

export class ConflictError extends TransportError {
  readonly details: ConflictDetails;

  constructor(
    message = "Los datos cambiaron. Actualiza antes de reintentar.",
    details: ConflictDetails = {},
  ) {
    super(409, message, details);
    this.name = "ConflictError";
    this.details = details;
  }
}

export interface TransportOptions extends Omit<RequestInit, "body" | "credentials"> {
  /** Skip automatic /login redirect on 401 (e.g. during login form submission). */
  skipUnauthorizedRedirect?: boolean;
  /** Override navigation target for testing. */
  onUnauthorized?: (loginUrl: string) => void;
}

const LOGIN_REDIRECT_URL = "/login?reason=session-changed";

function ensureSameOriginPath(url: string): string {
  const trimmed = url.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    throw new TransportError(400, "Solo se permiten rutas same-origin.");
  }
  return trimmed;
}

async function parseBodySafe(res: Response): Promise<unknown> {
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      return await res.json();
    } catch {
      return null;
    }
  }
  try {
    const text = await res.text();
    return text ? { message: text } : null;
  } catch {
    return null;
  }
}

function extractMessageFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const rec = body as Record<string, unknown>;
    if (typeof rec.message === "string" && rec.message.trim()) {
      return rec.message.trim();
    }
    if (typeof rec.error === "string" && rec.error.trim()) {
      return rec.error.trim();
    }
  }
  return fallback;
}

function handleUnauthorized(
  body: unknown,
  options?: TransportOptions,
): never {
  const message = extractMessageFromBody(
    body,
    "Tu acceso cambió; vuelve a ingresar.",
  );
  if (!options?.skipUnauthorizedRedirect) {
    if (options?.onUnauthorized) {
      options.onUnauthorized(LOGIN_REDIRECT_URL);
    } else if (typeof window !== "undefined") {
      if (!window.location.pathname.startsWith("/login")) {
        window.location.assign(LOGIN_REDIRECT_URL);
      }
    }
  }
  throw new UnauthorizedError(message, body);
}

async function handleErrorResponse(
  res: Response,
  options?: TransportOptions,
): Promise<never> {
  const body = await parseBodySafe(res);
  if (res.status === 401) {
    handleUnauthorized(body, options);
  }
  if (res.status === 409) {
    const details: ConflictDetails =
      body && typeof body === "object" ? (body as ConflictDetails) : {};
    const message = extractMessageFromBody(
      body,
      "Los datos cambiaron. Actualiza antes de reintentar.",
    );
    throw new ConflictError(message, details);
  }
  if (res.status === 403) {
    const message = extractMessageFromBody(body, "Acceso rechazado.");
    throw new TransportError(403, message, body);
  }
  const message = extractMessageFromBody(
    body,
    res.statusText || `Error HTTP ${res.status}`,
  );
  throw new TransportError(res.status, message, body);
}

/**
 * Único punto de entrada `fetch` same-origin para peticiones JSON.
 */
export async function requestJson<T>(
  url: string,
  options: TransportOptions & { body?: unknown } = {},
): Promise<T> {
  const target = ensureSameOriginPath(url);
  const { body, headers, skipUnauthorizedRedirect, onUnauthorized, ...rest } =
    options;
  const resolvedHeaders = new Headers(headers);
  if (body !== undefined && !resolvedHeaders.has("Content-Type")) {
    resolvedHeaders.set("Content-Type", "application/json");
  }
  if (!resolvedHeaders.has("Accept")) {
    resolvedHeaders.set("Accept", "application/json");
  }

  const res = await fetch(target, {
    ...rest,
    credentials: "same-origin",
    headers: resolvedHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    await handleErrorResponse(res, { skipUnauthorizedRedirect, onUnauthorized });
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return (await res.json()) as T;
  }
  return undefined as T;
}

/**
 * Subida multipart/form-data same-origin (no fuerza Content-Type para conservar el boundary).
 */
export async function uploadMultipart<T>(
  url: string,
  formData: FormData,
  options: TransportOptions = {},
): Promise<T> {
  const target = ensureSameOriginPath(url);
  const { headers, skipUnauthorizedRedirect, onUnauthorized, ...rest } = options;
  const resolvedHeaders = new Headers(headers);
  resolvedHeaders.delete("Content-Type");

  const res = await fetch(target, {
    method: rest.method ?? "POST",
    ...rest,
    credentials: "same-origin",
    headers: resolvedHeaders,
    body: formData,
  });

  if (!res.ok) {
    await handleErrorResponse(res, { skipUnauthorizedRedirect, onUnauthorized });
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export interface BlobDownload {
  blob: Blob;
  filename: string | null;
  contentType: string | null;
}

function parseContentDispositionFilename(header: string | null): string | null {
  if (!header) return null;
  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const basicMatch = header.match(/filename="?([^";]+)"?/i);
  return basicMatch?.[1]?.trim() ?? null;
}

/**
 * Descarga binaria same-origin como Blob (evidencias, reportes .xlsx, fotos).
 */
export async function downloadBlob(
  url: string,
  options: TransportOptions & { body?: unknown } = {},
): Promise<BlobDownload> {
  const target = ensureSameOriginPath(url);
  const { body, headers, skipUnauthorizedRedirect, onUnauthorized, ...rest } =
    options;
  const resolvedHeaders = new Headers(headers);
  if (body !== undefined && !resolvedHeaders.has("Content-Type")) {
    resolvedHeaders.set("Content-Type", "application/json");
  }

  const res = await fetch(target, {
    ...rest,
    credentials: "same-origin",
    headers: resolvedHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    await handleErrorResponse(res, { skipUnauthorizedRedirect, onUnauthorized });
  }

  const blob = await res.blob();
  return {
    blob,
    filename: parseContentDispositionFilename(
      res.headers.get("content-disposition"),
    ),
    contentType: res.headers.get("content-type"),
  };
}

export type ServerActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; code?: string };

/**
 * Desenvuelve el resultado de una Server Action mapeando 401 -> redirección a /login
 * y 409 -> ConflictError para el banner de conflictos.
 */
export async function unwrapAction<T>(
  promise: Promise<ServerActionResult<T>>,
  options: Pick<TransportOptions, "skipUnauthorizedRedirect" | "onUnauthorized"> = {},
): Promise<T> {
  const res = await promise;
  if (res.ok) {
    return res.data;
  }
  if (res.status === 401) {
    handleUnauthorized({ error: res.error }, options);
  }
  if (res.status === 409) {
    throw new ConflictError(res.error, { ...(res.code ? { code: res.code } : {}) });
  }
  throw new TransportError(res.status, res.error, res);
}

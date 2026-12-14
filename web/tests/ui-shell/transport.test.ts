import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ConflictError,
  TransportError,
  UnauthorizedError,
  downloadBlob,
  requestJson,
  uploadMultipart,
} from "@/lib/transport";

describe("transport", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("rechaza URLs cross-origin y protocol-relative", async () => {
    await expect(requestJson("https://example.com/api")).rejects.toThrow(
      TransportError,
    );
    await expect(requestJson("//example.com/api")).rejects.toThrow(
      TransportError,
    );
  });

  it("envía credentials same-origin y parsea JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const res = await requestJson<{ ok: boolean }>("/api/v1/projects", {
      method: "POST",
      body: { name: "Proyecto" },
    });

    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/projects");
    expect(init.credentials).toBe("same-origin");
    expect(init.body).toBe(JSON.stringify({ name: "Proyecto" }));
  });

  it("redirige a /login y lanza UnauthorizedError en 401", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Sesión revocada." }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    const onUnauthorized = vi.fn();

    await expect(
      requestJson("/api/v1/projects", { onUnauthorized }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
    expect(onUnauthorized).toHaveBeenCalledWith("/login?reason=session-changed");
  });

  it("no redirige en 401 cuando skipUnauthorizedRedirect es true", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Credencial inválida." }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    const onUnauthorized = vi.fn();

    await expect(
      requestJson("/api/v1/auth/login", {
        skipUnauthorizedRedirect: true,
        onUnauthorized,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("lanza ConflictError estructurado en 409", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Los datos cambiaron. Actualiza antes de reintentar.",
          serverRevision: "rev-2",
        }),
        {
          status: 409,
          headers: { "content-type": "application/json" },
        },
      ),
    );

    try {
      await requestJson("/api/v1/projects/1", { method: "POST", body: {} });
      expect.unreachable("Debió lanzar ConflictError");
    } catch (err) {
      expect(err).toBeInstanceOf(ConflictError);
      expect((err as ConflictError).status).toBe(409);
      expect((err as ConflictError).details.serverRevision).toBe("rev-2");
    }
  });

  it("sube multipart sin forzar Content-Type", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ uploaded: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const form = new FormData();
    form.set("project_id", "p1");
    const result = await uploadMultipart<{ uploaded: boolean }>(
      "/api/v1/attachments/upload",
      form,
    );

    expect(result).toEqual({ uploaded: true });
    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Headers).has("Content-Type")).toBe(false);
    expect(init.body).toBe(form);
  });

  it("descarga Blob y extrae filename de Content-Disposition", async () => {
    const payload = new Blob(["xlsx-content"], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(payload, {
        status: 200,
        headers: {
          "content-type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": 'attachment; filename="reporte-semanal.xlsx"',
        },
      }),
    );

    const download = await downloadBlob("/api/v1/reports/weekly/export", {
      method: "POST",
      body: { reportingDate: "2026-12-12" },
    });

    expect(download.filename).toBe("reporte-semanal.xlsx");
    expect(download.blob.size).toBeGreaterThan(0);
  });
});

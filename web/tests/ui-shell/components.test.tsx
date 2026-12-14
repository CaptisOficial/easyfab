import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AppShell } from "@/components/AppShell";
import { ConflictBanner } from "@/components/ConflictBanner";
import { Login } from "@/components/Login";
import { ModalDialog } from "@/components/ModalDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { I18nProvider } from "@/lib/i18n";
import type { SessionUser } from "@/lib/schemas/auth";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
  }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AppShell, TopNav y AppSidebar", () => {
  const engineerUser: SessionUser = {
    id: "asantacruz",
    name: "A. Santacruz",
    role: "engineer",
    must_change_password: false,
  };

  const adminUser: SessionUser = {
    id: "clopez",
    name: "C. López",
    role: "admin",
    must_change_password: false,
  };

  it("muestra usuario, rol y oculta Directorio Admin para engineer", () => {
    render(
      <I18nProvider initialLang="es">
        <AppShell user={engineerUser} pageTitle="Reporte Semanal">
          <div>Contenido</div>
        </AppShell>
      </I18nProvider>,
    );

    expect(screen.getByText("A. Santacruz")).toBeTruthy();
    expect(screen.getByText("Ingeniero")).toBeTruthy();
    expect(screen.getByText("Proyectos & Gantt")).toBeTruthy();
    expect(screen.queryByText("Directorio Admin")).toBeNull();
  });

  it("muestra Directorio Admin para admin y cambia idioma ES/EN", () => {
    render(
      <I18nProvider initialLang="es">
        <AppShell user={adminUser}>
          <div>Contenido</div>
        </AppShell>
      </I18nProvider>,
    );

    expect(screen.getByText("Directorio Admin")).toBeTruthy();
    const langBtn = screen.getByRole("button", { name: "Idioma" });
    fireEvent.click(langBtn);
    expect(screen.getByText("Admin Directory")).toBeTruthy();
  });
});

describe("ConflictBanner, ModalDialog y StatusBadge", () => {
  it("ConflictBanner copia borrador y ejecuta recarga", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const onReload = vi.fn();

    render(
      <I18nProvider initialLang="es">
        <ConflictBanner draftText="texto en edición" onReload={onReload} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Copiar lo tecleado/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("texto en edición"));

    fireEvent.click(
      screen.getByRole("button", { name: /Recargar y revisar cambios/i }),
    );
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("ModalDialog usa <dialog> nativo y cierra al pulsar botón", () => {
    const onClose = vi.fn();
    render(
      <I18nProvider initialLang="es">
        <ModalDialog open={true} title="Detalle" onClose={onClose}>
          <p>Cuerpo modal</p>
        </ModalDialog>
      </I18nProvider>,
    );

    expect(screen.getByText("Cuerpo modal")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Cerrar Detalle/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("StatusBadge renderiza estado con texto legible", () => {
    render(<StatusBadge status="submitted">En revisión</StatusBadge>);
    expect(screen.getByText("En revisión")).toBeTruthy();
  });
});

describe("Login", () => {
  it("muestra aviso de sesión cambiada y usa etiqueta Contraseña", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          users: [{ id: "asantacruz", name: "A. Santacruz" }],
          requires_admin: false,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    render(
      <I18nProvider initialLang="es">
        <Login initialReason="session-changed" />
      </I18nProvider>,
    );

    expect(screen.getByText("Tu acceso cambió; vuelve a ingresar.")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByLabelText(/Contraseña \(8 caracteres\)/i)).toBeTruthy(),
    );
  });
});

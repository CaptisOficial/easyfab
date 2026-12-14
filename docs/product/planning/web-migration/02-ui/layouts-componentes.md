# Layouts, rutas e inventario de componentes

> Skills: `frontend-design`, `modern-web-guidance`. Referencia visual: [mockup interactivo](mockup/easyfab_web_mockup.html) (cambiar rol, ES/EN e **Inspector de Módulos**).

## 1. Jerarquía de layouts

```mermaid
flowchart TD
    Root["app/layout.tsx · RootLayout (globals.css, I18nProvider, tema, escala)"]
    Root --> Auth["app/(auth)/layout.tsx · AuthLayout (sin navegación)"]
    Root --> App["app/(app)/layout.tsx · AppShellLayout (auth() SSR + TopNav + AppSidebar)"]
    Auth --> L["/login"]
    App --> H["/ · Reporte semanal"]
    App --> P["/projects · Cronograma"]
    App --> PD["/projects/[id] · Trabajo DoD, partes, evidencias"]
    App --> I["/incidents"]
    App --> S["/settings"]
    App --> AU["/admin/users (solo admin)"]
```

| Layout | Responsabilidad | Guardia |
|---|---|---|
| `RootLayout` | Tokens Kawasaki (`--kmx-*`), tema claro/oscuro, escala estándar/grande, idioma | — |
| `AuthLayout` | Pantalla centrada de acceso | Si sesión normal → `/`; si restringida → modo cambio de contraseña |
| `AppShellLayout` | `TopNav` sticky (borde `#69be28`), `AppSidebar` por rol, área de contenido | `auth()` + revalidación; sin sesión → `/login`; restringida → `/login?mode=change-password` |

## 2. Rutas ↔ componentes ↔ API

| Ruta | Componentes | Endpoints |
|---|---|---|
| `/login` | `Login`, `InitialAdminForm`, `PasswordChangeForm` | `/api/auth/[...nextauth]`, `GET /api/v1/auth/login-users`, `POST /api/v1/auth/provision-admin`, `POST /api/v1/auth/change-password` |
| `/` | `WeeklyReport` | `GET /api/v1/reports/weekly/snapshot`, `POST /api/v1/reports/weekly/export` |
| `/projects` | `Projects`, `ProjectTimeline`, `GanttTooltip` | `GET/POST /api/v1/projects`, `PATCH /api/v1/projects/reorder`, `DELETE /api/v1/projects/[id]` |
| `/projects/[id]` | `ProjectWork` (estándar) o `ResultsWork`, `ResultsWorkGantt`, `CommitmentEditor`, `ActivityGrid`, `EvidenceAttachment`, `PartsImportModal`, `PartDetailModal` | `/api/v1/projects/[id]/*`, `/api/v1/results/[id]/*`, `/api/v1/attachments/*` |
| `/incidents` | `Incidents` | `GET/POST /api/v1/incidents` |
| `/settings` | `Preferences`, `PlantCatalog` | `/api/v1/preferences`, `/api/v1/plant/catalogs` |
| `/admin/users` | `UserDirectory`, `NewUserForm`, `RecoveryForm` | `/api/v1/users/*` |

## 3. Inventario (origen `src/` actual → destino `web/src/`)

| Acción | Componentes | Sesión |
|---|---|---|
| 🟢 Reutilizar (añadir `"use client"` si usa estado) | `KawasakiLogo`, `ProjectTimeline`, `GanttTooltip`, `ActivityGrid`, `CommitmentEditor`, `ResultsWorkGantt`, `ResultsWorkModal`, `deliverableView`, `compactLabels`, `timeline`, `i18n`, `bilingual`, `results-metrics`, `*.generated.ts`, `UserDirectory`, `NewUserForm`, `RecoveryForm`, `PlantCatalog`, `Incidents` | S04 (lib/components), S08 (features) |
| 🟡 Adaptar | `TopNav` (Link/usePathname), `Login` (signIn + Zod), `WeeklyReport` (Blob .xlsx), `Projects`, `ProjectWork`, `ResultsWork`, `EvidenceAttachment` (multipart + enlace HTTP), `PartsImportModal`, `PartDetailModal`, `Preferences` (servidor), `api.ts` (tipos Prisma/Zod), `results-api.ts`, `errors.ts` (401/403/409) | S04, S08 |
| 🔵 Crear | `AppShell`, `AppSidebar`, `transport.ts`, `lib/schemas/*.ts` (Zod compartido + `z.infer`), `server/db/types.ts` (tipos `@prisma/client`), `ConflictBanner`, `ModalDialog` (`<dialog>` nativo), `StatusBadge`, `RoleGate` (solo presentación) | S02, S04 |
| 🗑️ Retirar | `WorkspaceSetup`, `WorkspaceMenu`, `App.tsx`, `main.tsx`, dependencias `@tauri-apps/*` | S11 |

## 4. Reglas de UI

- Los permisos visibles salen de `capabilities` del servidor; `RoleGate` solo oculta, nunca autoriza.
- Diálogos con `<dialog>` nativo y cierre visible; contenido desplazable (paridad con `.project-dialog`).
- Tablas anchas con `overflow-x: auto` y primera columna sticky (paridad con `.schedule-table`).
- Texto mínimo 12 px; foco visible; todos los controles operables por teclado.
- Mensajes de error al usuario sin rutas, SQL ni stack (revisión `captis-confidentiality-auditor` en S08).

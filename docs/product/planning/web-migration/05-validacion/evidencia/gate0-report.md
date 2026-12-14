# Gate 0 — Reporte de Validación Web EasyFAB

- **Fecha:** 2026-12-14
- **Alcance:** `c:\Dev\easyfab\web\` (S00–S10 + refactor a Server Actions + artefactos de deploy S11)
- **Entorno de pruebas:** PostgreSQL 16 (`easyfab-postgres-dev` en `127.0.0.1:5432`), Node.js / Next.js App Router (`output: "standalone"`), Vitest.

## 1. Controles Técnicos Ejecutados

| Control | Comando / Alcance | Resultado | Evidencia |
|---|---|---|---|
| Typegen & TypeScript | `npx.cmd next typegen` + `npm.cmd run typecheck` | **PASS** (0 errores) | `task-808` |
| Suite automatizada (`vitest run`) | `npm.cmd test` (`web/tests/**`) | **PASS** (**14 archivos, 43 pruebas**) | `task-808` |
| Build de producción | `npm.cmd run build` (`next build`) | **PASS** (exit 0) | `task-808` |
| Escaneo estático `AC-09` | Referencias desktop/OS en `web/` | **PASS** (`AC-09 CLEAN: 0 desktop/OS references in web/`) | `task-703` |

### Rutas compiladas en `next build`
- App Router: `/`, `/_not-found`, `/login`, `/projects`, `/projects/[id]`, `/incidents`, `/settings`, `/admin/users`
- Route Handlers retenidos (auth y binarios/descargas):
  - `/api/auth/[...nextauth]`
  - `/api/v1/attachments/upload`
  - `/api/v1/attachments/[id]`
  - `/api/v1/reports/weekly/export`
  - `/api/v1/results/[projectId]/evidence`
- Mutaciones y lecturas de negocio migradas a Server Actions (`web/src/app/actions/{auth.ts,operations.ts,projects.ts,results.ts}`).

## 2. Cobertura de Pruebas por Módulo (`14` archivos / `43` pruebas)

- `tests/e2e/gate0-security.test.ts` (1 prueba integral) — flujo multi-usuario Server Actions cubriendo `AC-01`..`AC-07` (401 sin sesión, cambio obligatorio de contraseña temporal, RBAC admin/supervisor/engineer, incidencia, concurrencia optimista 409, adjunto SHA-256, reporte semanal y revocación inmediata al desactivar usuario).

- `tests/config.test.ts` (4 pruebas) — configuración y entorno `web/`.
- `tests/auth/{crypto.test.ts,auth-service.test.ts,guard.test.ts}` (9 pruebas) — Argon2id, `credentialRevision`, sesión y guardias.
- `tests/ui-shell/*` (18 pruebas) — shell, navegación, `Login`, `ModalDialog`, `ConflictBanner`, `StatusBadge`, `RoleGate`, `transport.ts` y esquemas Zod.
- `tests/core/{plant-prefs-incidents.test.ts,projects-activities-attachments.test.ts}` (5 pruebas) — catálogos de planta, preferencias, incidencias, proyectos, actividades y adjuntos.
- `tests/results/results-and-parts.test.ts` (1 prueba integral) — dominio Results DoD, capacidades y `parts/schedule.ts`.
- `tests/reporting/weekly.test.ts` (1 prueba) — exportación `.xlsx` con `exceljs` sobre `web/resources/weekly-template.xlsx`.
- `tests/features/feature-pages.test.tsx` (3 pruebas) — páginas y clientes feature (`S08`).
- `tests/migration/migrate-json-to-pg.test.ts` (1 prueba) — migrador `web/scripts/migrate/migrate-json-to-pg.ts` (`S09`).

## 3. Estado de Criterios de Aceptación (`AC-*`) y Pendientes para `S11`

- **Verificados en pruebas automatizadas y compilación:**
  - Arquitectura Web-only sin dependencias desktop/OS en `web/` (`AC-09`).
  - Autenticación NextAuth v5 + Argon2id + revalidación por `credentialRevision` + aislamiento de rutas.
  - Persistencia PostgreSQL vía Prisma (`0001_init`) y validación Zod en Server Actions y Route Handlers retenidos.
  - Generación de reporte semanal `.xlsx` vía `exceljs` y migrador de datos `migrate-json-to-pg.ts`.
- **Pendientes de piloto en vivo y aprobación humana (`S11`):**
  - Ejecución en entorno productivo on-premise (Docker Compose en `web/deploy/docker-compose.yml` o Windows Server + IIS según `web/deploy/windows-iis-guide.md`).
  - Corrida real de migración sobre `easy-fab/data` en modo `--dry-run` y carga controlada.
  - Respaldo inicial (`web/deploy/backup-postgres.ps1`) y decisión explícita **Go/No-Go** antes de retirar `src-tauri/`.

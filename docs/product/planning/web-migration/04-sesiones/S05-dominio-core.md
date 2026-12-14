# S05 — Dominio Core y Almacenamiento de Adjuntos

- **LE ID:** `le_s05_core_domain` · **Skills:** `captis-architecture-auditor`, `captis-codex-security`
- **Depende de:** `S02`, `S03` · **Paralela con:** Ninguna
- **Req / Casos:** `REQ-05`, `REQ-07` → `AC-04`, `AC-07` (parte core)

## Entradas y escrituras
- **Leer:** `schema_contract`, `auth_contract`, `src-tauri/src/{plant.rs,preferences.rs,incidents.rs,activities.rs}`, `src-tauri/src/projects/*.rs`, `contracts/v1/{config_plant,user_preferences,issues,line_issues,projects,activity_operations}.schema.json`.
- **Escribir (`scope.writes`):** `web/src/server/domain/{plant,preferences,incidents,projects}/**`, `web/src/server/storage/**`, `web/src/app/api/v1/{plant,preferences,incidents,projects,attachments}/**`, `web/tests/core/**`.

## DoR
- `S02` y `S03` cerrados.

## Pasos
1. Implementar `web/src/server/storage/attachments.ts`: escritura temporal → `sha256` → rename atómico en `EASYFAB_ATTACHMENTS_DIR`; validación de tamaño, extensión y path traversal; lectura en streaming con `X-Content-Type-Options: nosniff`.
2. Portar `plant` (catálogos con revisión optimista), `preferences` (por usuario en PostgreSQL), `incidents` (append-only + `requestId` idempotente + `supersedes`).
3. Portar `projects` y `activities` (RBAC Supervisor para crear/reordenar/borrar/revisar; inicio automático `Not Started → In Progress` al registrar avance positivo; revisión optimista `409`).
4. Exponer los Route Handlers bajo `/api/v1/{plant,preferences,incidents,projects,attachments}/**`, todos protegidos por `requireSession`, validando cada entrada con esquemas **Zod** (`web/src/lib/schemas/{plant,preferences,incidents,projects}.ts`) y retornando payloads tipados desde `@prisma/client`.

## DoD y Handoff (`core_api_contract`)
- Suite `web/tests/core/**` verde contra PostgreSQL de pruebas cubriendo `AC-04` y `AC-07` (concurrencia `409`).
- Publicar `core_api_contract`.

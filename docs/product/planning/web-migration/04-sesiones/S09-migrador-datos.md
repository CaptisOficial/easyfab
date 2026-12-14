# S09 — Migrador `easy-fab/data` → PostgreSQL

- **LE ID:** `le_s09_migrator` · **Skills:** `captis-architecture-auditor`, `captis-codex-security`
- **Depende de:** `S02`, `S03`, `S06` · **Paralela con:** `S08`
- **Req / Casos:** `REQ-08` → `AC-08`

## Entradas y escrituras
- **Leer:** `schema_contract`, `auth_contract`, `results_api_contract`, [espacio-de-trabajo.md](../../../../architecture/espacio-de-trabajo.md), `contracts/v1/workspace.layout.json`.
- **Escribir (`scope.writes`):** `web/scripts/migrate/**`, `web/tests/migration/**`.

## DoR
- `S02`, `S03` y `S06` cerrados.

## Pasos
1. Implementar CLI `web/scripts/migrate/migrate-json-to-pg.ts` (`--source <easy-fab/data> --master-key <file> --dry-run`):
   - Abre `easy-fab/data` en modo **estrictamente solo lectura**.
   - Verifica versión de manifiesto (`workspace.json`), firmas HMAC de rol y de credencial antes de insertar (aborta ante firma alterada salvo bandera explícita documentada).
   - Normaliza `lead_engineer_id` legado → `ProjectEngineer`.
   - Migra usuarios (conservando `passwordHash` Argon2id y `credentialRevision`), catálogos, proyectos, actividades, revisiones DoD, partes, incidencias y copia adjuntos a `EASYFAB_ATTACHMENTS_DIR` verificando `sha256`.
   - Es **idempotente** (re-ejecución no duplica filas ni falla).
2. Emitir reporte JSON de paridad (conteos por entidad + lista de hashes verificados).

## DoD y Handoff (`migration_parity_report`)
- Prueba en `web/tests/migration/**` sobre fixture sintético completo (layout 2 + `project-results` + incidencias + adjuntos): ejecutado **2 veces** con paridad 100% y login exitoso con contraseña original (`AC-08`).
- Publicar `migration_parity_report`.

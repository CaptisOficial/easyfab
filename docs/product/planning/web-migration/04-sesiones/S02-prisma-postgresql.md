# S02 — Esquema Prisma y Migración PostgreSQL

- **LE ID:** `le_s02_data_model` · **Skills:** `captis-architecture-auditor`
- **Depende de:** `S01` · **Paralela con:** `S04`
- **Req / Casos:** `REQ-02`, `REQ-07` → prepara `AC-07`, `AC-08`

## Entradas y escrituras
- **Leer:** `scaffold_contract`, [modelo-datos.md](../01-arquitectura/modelo-datos.md), todos los esquemas de `contracts/v1/*.schema.json`.
- **Escribir (`scope.writes`):** `web/prisma/**`, `web/src/server/db/**`.

## DoR
- `S01` cerrado (`scaffold_contract`) y PostgreSQL de desarrollo disponible.

## Pasos
1. Modelar `web/prisma/schema.prisma` con cobertura 100% de `contracts/v1/` (incluyendo `User`, `LoginAttempt`, `UserPreference`, `Plant*`, `Project`, `ProjectEngineer`, `Activity`, `ActivityReview`, modelos `Results*`, `PartsScheduleItem`, `IncidentEvent`, `IncidentSupersedes`, `Attachment`).
2. Verificar fidelidad exacta de tipos: `credentialRevision` y `credentialSignature` (`VarChar(64)`), `idLower` único, `requestId` único en `IncidentEvent`, índices de búsqueda.
3. Generar migración inicial `web/prisma/migrations/0001_init/migration.sql` y aplicar sobre PostgreSQL de pruebas.
4. Ejecutar `npx.cmd prisma generate` y crear `web/src/server/db/prisma.ts` (singleton) + `web/src/server/db/types.ts` exportando tipos y `Prisma.*GetPayload` directamente desde `@prisma/client` (sin redeclarar interfaces manuales).

## DoD y Handoff (`schema_contract`)
- `npx.cmd prisma validate`, `npx.cmd prisma generate` y `npx.cmd prisma migrate deploy` verdes contra PostgreSQL de pruebas.
- Tabla de correspondencia verificada campo por campo contra `contracts/v1/` y tipos exportados en `web/src/server/db/types.ts`. Publicar `schema_contract`.

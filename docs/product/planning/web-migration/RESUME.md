# Guía de Reanudación — EasyFAB Web

Este archivo permite retomar el trabajo en **cualquier conversación nueva** sin perder contexto ni repetir preguntas.

## 1. Prompt listo para copiar y pegar al volver

> Retoma la migración Web de EasyFAB siguiendo `docs/product/planning/web-migration/README.md` y `RESUME.md`.  
> **S00–S10 ya están completadas** (incluyendo refactor a Server Actions, `.gitignore` y validación Gate 0). Continúa con **S11** (`04-sesiones/S11-corte-produccion.md`) para corte on-premise y aprobación **Go/No-Go**.

*(Tip: si quieres que avance varias sesiones seguidas de forma autónoma al volver, puedes anteponer `/goal` al prompt).*

## 2. Estado actual del tablero (`S00`–`S11`)

| Sesión | Estado | Siguiente acción |
|---|---|---|
| Planeación, mockup, DAG y `/grill-me` | ✅ Completado | Congelado en este directorio |
| **S00** — Gobernanza e invariantes Web-only | ✅ Completado | `ADR-001` y `docs/architecture/*.md` actualizados |
| **S01** — Base Next.js + Tailwind v4 + config | ✅ Completado | `web/` compilando (`next build` + `typecheck` + `tests/config.test.ts`) |
| **S02** — Esquema Prisma + PostgreSQL | ✅ Completado | `0001_init` aplicado en PostgreSQL y `types.ts` generado |
| **S04** — UI Shell + Transport + Zod | ✅ Completado | Layouts, `AppShell`, `Login`, `transport.ts`, Zod + 18 tests PASS |
| **S03** — NextAuth v5 + Argon2id + Guard | ✅ Completado | `auth.ts`, `guard.ts`, `/api/v1/{auth,users}/*` + 9 tests PostgreSQL PASS |
| **S05** — Dominio Core + Adjuntos | ✅ Completado | `attachments`, `plant`, `preferences`, `incidents`, `projects` + 5 tests PostgreSQL PASS |
| **S06** — Dominio Results DoD + Partes | ✅ Completado | `results/{validation,capabilities,store}`, `parts/schedule.ts` + test integral PASS |
| **S07** — Reporte `.xlsx` (`exceljs`) | ✅ Completado | `weekly.ts` (`exceljs`) + `/api/v1/reports/weekly/export` + `AC-05` PASS |
| **S08** — Páginas Feature | ✅ Completado | Páginas `(app)/*`, `features/*`, Server Actions `app/actions/*` + 3 tests PASS |
| **S09** — Migrador `easy-fab/data` → PostgreSQL | ✅ Completado | `scripts/migrate/migrate-json-to-pg.ts` + test de migración PASS |
| **S10** — Gate 0 + E2E + Seguridad (`ce_gate`) | ✅ Completado | `typecheck`, `vitest` (14 archivos / 43 tests), `next build`, `AC-09` PASS — ver [gate0-report.md](05-validacion/evidencia/gate0-report.md) |
| **S11** — Empaquetado on-premise y Corte | ⏳ Pendiente (requiere Go/No-Go humano) | Revisar `web/deploy/` y abrir [S11-corte-produccion.md](04-sesiones/S11-corte-produccion.md) |

## 3. Regla para el agente que retoma

1. **No volver a preguntar** las decisiones ya resueltas en [mission-brief.md](00-mision/mission-brief.md) (Next.js App Router + Tailwind v4 + TS, NextAuth v5, Prisma + PostgreSQL, tipos desde `@prisma/client`, validación con Zod, Web-only on-premise, `web/` en este repo).
2. Al cerrar cada sesión, actualizar esta tabla de estado y emitir el handoff mínimo según [handoffs.md](03-orquestacion/handoffs.md).
3. En `S11`, detenerse y pedir aprobación explícita Go/No-Go antes de cortar producción o retirar `src-tauri/`.

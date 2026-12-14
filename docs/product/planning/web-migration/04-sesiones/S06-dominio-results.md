# S06 — Dominio Results (DoD) y Parts Schedule

- **LE ID:** `le_s06_results_domain` · **Skills:** `captis-architecture-auditor`
- **Depende de:** `S05` · **Paralela con:** `S07`
- **Política obligatoria:** Dividir en **3 Continuation Epochs** (`state_checkpoint` en [handoffs.md](../03-orquestacion/handoffs.md)) para evitar saturación de contexto (~4,700 LOC entre `project_results.rs`, `results_store.rs` y `parts_schedule.rs`).

## Entradas y escrituras
- **Leer:** `core_api_contract`, `contracts/v1/project_results.md`, `contracts/v1/project_results*.schema.json`, `src-tauri/src/{project_results.rs,results_store.rs,parts_schedule.rs}`, `src-tauri/src/{results_store,project_results}/tests.rs`.
- **Escribir (`scope.writes`):** `web/src/server/domain/results/**`, `web/src/server/domain/parts/**`, `web/src/app/api/v1/results/**`, `web/tests/results/**`.

## DoR
- `S05` cerrado (`core_api_contract`).

## Epochs de ejecución
- **Epoch 1 (Capabilities + Compromiso + Actividades/Revisiones/Bloqueadores):** Portar `capabilities.ts`, `store.ts` (revisiones inmutables con `parents`) y traducir pruebas de `project_results/tests.rs` + mitad 1 de `results_store/tests.rs`. Emitir `state_checkpoint`.
- **Epoch 2 (Revisión, Conflictos concurrentes y Cierre Supervisor):** Portar `revisions.ts`, `closure.ts` (regla: cierre solo del conjunto aceptado + firma Supervisor, nunca promedio), `resolve` y traducir mitad 2 de `results_store/tests.rs`. Emitir `state_checkpoint`.
- **Epoch 3 (Parts Schedule + Route Handlers):** Portar `parts/{schedule,import,export}.ts`, fotos de partes vía `attachments`, definir esquemas **Zod** en `web/src/lib/schemas/{results,parts}.ts` y exponer `/api/v1/results/[projectId]/*` con tipos extraídos de Prisma.

## DoD y Handoff (`results_api_contract`)
- 100% de las pruebas de paridad traducidas de Rust pasando en `vitest` (`web/tests/results/**`), incluyendo concurrencia `409` (`AC-07`).
- Publicar `results_api_contract`.

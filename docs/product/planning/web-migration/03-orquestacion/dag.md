# DAG de Orquestación — `strat-easyfab-web-v1`

> Skill: `captis-dag-orchestration`. Contratos fuente: [easyfab-web.sizing.json](easyfab-web.sizing.json) y [easyfab-web.strategy.json](easyfab-web.strategy.json).

## 1. Resultado de dimensionamiento (`strategy-sizing-v1`)

- **Tier:** `complex_high_risk` (riesgo de seguridad en auth/HMAC, corte irreversible sin rollback explícito, saturación de contexto en `results_store.rs` y `parts_schedule.rs`).
- **Topología:** `dag_pipeline` (`max_concurrency: 2`).
- **Evaluación:** `independent` — todas las ramas terminales convergen en el único gate `ce_gate` (`S10`).

## 2. Grafo de dependencias

```mermaid
flowchart LR
    S00["S00 · Gobernanza e Invariantes"] --> S01["S01 · Base Next.js + Tailwind"]
    S01 --> S02["S02 · Esquema Prisma + PostgreSQL"]
    S01 --> S04["S04 · UI Shell + Transport"]
    S02 --> S03["S03 · Auth (NextAuth + Argon2/HMAC)"]
    S02 --> S05["S05 · Dominio Core + Adjuntos"]
    S03 --> S05
    S05 --> S06["S06 · Dominio Results DoD + Partes"]
    S05 --> S07["S07 · Reporting XLSX (exceljs)"]
    S02 --> S09["S09 · Migrador JSON -> PostgreSQL"]
    S03 --> S09
    S06 --> S09
    S04 --> S08["S08 · Páginas Feature"]
    S05 --> S08
    S06 --> S08
    S07 --> S08
    S08 --> S10["S10 · Gate 0 + Seguridad (ce_gate)"]
    S09 --> S10
    S10 --> S11["S11 · Empaquetado + Corte (Go/No-Go)"]
```

## 3. Ventanas de paralelismo seguro (escrituras disjuntas)

| Ola | Sesiones paralelas | Superficies de escritura (`scope.writes`) | Garantía |
|---|---|---|---|
| **Ola 1** | `S00` | `docs/architecture/**`, `07-gobernanza/adr/**` | Secuencial (congela invariantes) |
| **Ola 2** | `S01` | `web/package.json`, `web/next.config.ts`, `web/src/app/layout.tsx`, `web/src/app/globals.css`, `web/src/server/config.ts` | Secuencial (crea base `web/`) |
| **Ola 3** | `S02` ∥ `S04` | `S02`: `web/prisma/**`, `web/src/server/db/**`<br>`S04`: `web/src/app/(auth)/**`, `web/src/app/(app)/layout.tsx`, `web/src/components/**`, `web/src/lib/**` | **0 solapamiento** de archivos |
| **Ola 4** | `S03` | `web/src/auth.ts`, `web/middleware.ts`, `web/src/server/domain/auth/**`, `web/src/server/http/**`, `web/src/app/api/auth/**`, `web/src/app/api/v1/auth/**`, `web/src/app/api/v1/users/**` | Secuencial tras `S02` |
| **Ola 5** | `S05` | `web/src/server/domain/{plant,preferences,incidents,projects}/**`, `web/src/server/storage/**`, `web/src/app/api/v1/{plant,preferences,incidents,projects,attachments}/**` | Secuencial tras `S02` y `S03` |
| **Ola 6** | `S06` ∥ `S07` | `S06`: `web/src/server/domain/{results,parts}/**`, `web/src/app/api/v1/results/**`<br>`S07`: `web/src/server/reporting/**`, `web/src/app/api/v1/reports/**`, `web/resources/**` | **0 solapamiento** (`S06` usa epochs internos) |
| **Ola 7** | `S08` ∥ `S09` | `S08`: `web/src/app/(app)/{page,projects,incidents,settings,admin}/**`, `web/src/features/**`<br>`S09`: `web/scripts/migrate/**`, `web/tests/migration/**` | **0 solapamiento** (`S08` espera `S04..S07`, `S09` espera `S02,S03,S06`) |
| **Ola 8** | `S10` (`ce_gate`) | `web/tests/e2e/**`, `05-validacion/evidencia/**` | Evaluador independiente (modelo de alto razonamiento) |
| **Ola 9** | `S11` | `web/deploy/**`, `07-gobernanza/corte/**` | Requiere aprobación humana explícita |

## 4. Roster sugerido (distribución de cuota y modelos)

| Worker / Sesión | Rol | Perfil recomendado | Workspace | Escrituras asignadas |
|---|---|---|---|---|
| `le_s00_governance` | Architecture Governance Lead | Estándar / Pro | `inherit` | `docs/architecture/**`, `07-gobernanza/adr/**` |
| `le_s01_scaffold` | Next.js Platform Engineer | Rápido / Estándar | `inherit` | Base `web/` |
| `le_s02_data_model` | Database Architect | Estándar / Pro | `inherit` | `web/prisma/**`, `web/src/server/db/**` |
| `le_s04_ui_shell` | Frontend Engineer (Shell) | Rápido / Estándar | `inherit` | `web/src/components/**`, `web/src/lib/**`, layouts |
| `le_s03_auth` | Auth & Security Engineer | Pro / Alto razonamiento | `inherit` | `web/src/auth.ts`, `domain/auth/**`, `http/**` |
| `le_s05_core_domain` | Backend Domain Engineer | Estándar | `inherit` | `domain/{plant,preferences,incidents,projects}/**` |
| `le_s06_results_domain` | Backend Domain Engineer (DoD) | Pro (por epochs) | `inherit` | `domain/{results,parts}/**` |
| `le_s07_reporting` | Reporting Engineer | Rápido / Estándar | `inherit` | `server/reporting/**` |
| `le_s08_feature_pages` | Frontend Engineer (Features) | Estándar | `inherit` | `web/src/features/**`, páginas `(app)` |
| `le_s09_migrator` | Data Migration Engineer | Estándar / Pro | `inherit` | `web/scripts/migrate/**` |
| `le_s10_quality_gate` | Independent QA & Security Auditor | **Alto razonamiento (Opus / Pro)** | `inherit` | `web/tests/e2e/**`, `05-validacion/evidencia/**` |
| `le_s11_cutover` | Release & Cutover Manager | Estándar + Humano | `inherit` | `web/deploy/**`, `07-gobernanza/corte/**` |

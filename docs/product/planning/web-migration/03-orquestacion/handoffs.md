# Contrato de Handoffs y Checkpoints (`Zero Transitive Drag`)

> Skill: `captis-dag-orchestration`. Ninguna sesión pasa código fuente (>50 líneas), dumps SQL ni logs completos en memoria. Todo artefacto vive en disco bajo `scope.writes` y se entrega por referencia.

## 1. Formato obligatorio de Handoff entre sesiones

Al cerrar cualquier sesión `SXX`, publicar un resumen con esta estructura exacta (máximo ~200 tokens):

```json
{
  "handoff_id": "<output_name_del_contrato>",
  "producer_le": "le_sXX_...",
  "artifact_refs": [
    "ruta/relativa/al/archivo/creado"
  ],
  "interface_spec": {
    "types_or_schemas": [
      "Nombre del tipo, tabla Prisma o endpoint expuesto"
    ],
    "invariants": [
      "Regla verificable que el consumidor debe respetar"
    ]
  },
  "key_decisions": [
    "Decisión concreta tomada (máx. 3-5 puntos)"
  ],
  "checks_run": [
    "comando ejecutado -> resultado real"
  ]
}
```

## 2. Catálogo de salidas declaradas (`scope.outputs`)

| Productor | `handoff_id` | Qué referencia | Consumidores directos |
|---|---|---|---|
| `S00` | `approved_invariants` | `docs/architecture/*.md`, `ADR-001` | `S01` |
| `S01` | `scaffold_contract` | `web/package.json`, `web/src/server/config.ts`, `globals.css` | `S02`, `S04` |
| `S02` | `schema_contract` | `web/prisma/schema.prisma`, `web/src/server/db/prisma.ts` | `S03`, `S05`, `S09` |
| `S03` | `auth_contract` | `web/src/auth.ts`, `web/src/server/http/guard.ts`, rutas auth/users | `S05`, `S09` |
| `S04` | `ui_shell_contract` | `web/src/lib/transport.ts`, `AppShell.tsx`, `TopNav.tsx` | `S08` |
| `S05` | `core_api_contract` | Rutas `plant`, `preferences`, `incidents`, `projects`, `attachments` | `S06`, `S07`, `S08` |
| `S06` | `results_api_contract` | Rutas `results/[id]/*` y `parts/*` | `S08`, `S09` |
| `S07` | `reporting_contract` | `POST /api/v1/reports/weekly/export`, `GET /snapshot` | `S08` |
| `S08` | `feature_pages_evidence` | Páginas `(app)/*` y suite `web/tests/features/**` | `S10` |
| `S09` | `migration_parity_report` | `web/scripts/migrate/**` y reporte de paridad sintética | `S10` |
| `S10` | `gate0_evidence` | Matriz `AC-01..AC-12` con evidencia en `05-validacion/evidencia/` | `S11` |

## 3. Protocolo de Continuation Epochs (`state_checkpoint`) para S06 y S08

Cuando una sesión supere ~12 turnos de edición o tenga múltiples submódulos densos (obligatorio en **S06** por `results_store.rs` + `parts_schedule.rs`, y recomendado en **S08** por 6 pantallas), dividir en sub-épocas limpias usando este checkpoint mínimo en memoria:

```json
{
  "checkpoint_epoch": "s06_epoch_02",
  "mission_id": "easyfab-web-001",
  "completed_goals": [
    "Portado capabilities, commitment, blockers y revisiones inmutables",
    "Tests de paridad de revisiones pasando en vitest"
  ],
  "modified_artifacts": [
    "web/src/server/domain/results/capabilities.ts",
    "web/src/server/domain/results/store.ts",
    "web/tests/results/store.test.ts"
  ],
  "pending_goals": [
    "Portar closure, resolve y parts_schedule",
    "Exponer Route Handlers /api/v1/results/[projectId]/*"
  ],
  "known_invariants": [
    "Revisiones inmutables: nunca UPDATE sobre filas históricas",
    "Cierre autoritativo exclusivo de role=supervisor"
  ]
}
```

# EasyFAB Web — Paquete de planeación (migración Desktop → Web)

> **Estado:** Listo para ejecución por sesiones (preparación). No contiene código de producto.
> **Fecha:** 2026-12-12 · **Misión:** `easyfab-web-001` · **Estrategia:** `strat-easyfab-web-v1` (`captis-strategy-v2`)
> **Stack congelado:** Next.js (App Router, standalone) · React 19 · Tailwind CSS v4 · TypeScript · NextAuth.js (Auth.js v5) · Prisma ORM · PostgreSQL · on-premise intranet Kawasaki · Web-only (Tauri se retira tras el corte).

Este paquete es la entrada única para ejecutar la migración. Cada sesión de trabajo (humana o agente) abre **solo** su documento de sesión y las referencias que ese documento enlaza.

## Cómo usar este paquete

0. **Si estás retomando en una conversación nueva**, abre [RESUME.md](RESUME.md) (trae el prompt de arranque y el tablero de estado).
1. Lee el [brief de misión](00-mision/mission-brief.md) (requisitos, decisiones y supuestos).
2. Revisa el [DAG de ejecución](03-orquestacion/dag.md) para saber qué sesión está disponible.
3. Abre el documento de la sesión en [04-sesiones](04-sesiones/) y verifica su **DoR** antes de empezar.
4. Al terminar, registra el **handoff** (formato en [handoffs.md](03-orquestacion/handoffs.md)) y la evidencia de los casos de aceptación.
5. Solo `S10` (Gate de calidad) puede declarar los casos `AC-*` como aprobados; `S11` (corte) requiere aprobación humana explícita.

## Mapa de carpetas

| Carpeta | Contenido | Skill propietaria |
|---|---|---|
| [00-mision](00-mision/) | Brief, requisitos trazables, decisiones, supuestos | `captis-prompt-architect` |
| [01-arquitectura](01-arquitectura/) | Auditoría SSOT/HSS, arquitectura destino, modelo de datos Prisma, autenticación NextAuth | `captis-architecture-auditor` |
| [02-ui](02-ui/) | Mockup interactivo, layouts, inventario de componentes, revisión ergonómica | `frontend-design`, `captis-cognitive-ergonomics-auditor`, `modern-web-guidance` |
| [03-orquestacion](03-orquestacion/) | `sizing.json`, `.strategy.json` validado, diagrama DAG, roster y handoffs | `captis-dag-orchestration` |
| [04-sesiones](04-sesiones/) | Un documento por sesión (S00–S11): objetivo, entradas, escrituras, pasos, DoR/DoD, casos | `captis-dag-orchestration` + `captis-delivery-governance` |
| [05-validacion](05-validacion/) | Casos de aceptación, Gate 0, checklist de seguridad, paridad de migración | `captis-delivery-governance`, `captis-codex-security` |
| [06-flujos](06-flujos/) | Diagramas de secuencia y estados (login, revocación, evidencias, DoD, export, corte) | `captis-architecture-auditor` |
| [07-gobernanza](07-gobernanza/) | Riesgos, decisiones (ADR), Go/Iterate/No-Go, rollback | `captis-delivery-governance` |

## Skills involucradas y su papel

| Skill | Dónde interviene | Para qué |
|---|---|---|
| `captis-prompt-architect` | 00-mision, cada sesión | Requisitos con ID, supuestos, casos de aceptación antes de implementar |
| `captis-architecture-auditor` | 01, 06, S00, S02, S10 | SSOT (1 entidad = 1 autoridad), HSS, Zero-Legacy |
| `captis-dag-orchestration` | 03, 04 | Topología DAG, escrituras disjuntas, handoffs por referencia, gate único |
| `captis-delivery-governance` | 04, 05, 07 | DoR/DoD, Gate 0, Go/Iterate/No-Go, `CASE-XXX`/`IMP-XXX` |
| `captis-codex-security` | S03, S10 | Auditoría de autenticación, sesiones, adjuntos, rutas, secretos |
| `frontend-design` + `modern-web-guidance` | 02-ui, S04, S08 | Layouts, componentes y patrones web vigentes (dialog, forms, a11y) |
| `captis-cognitive-ergonomics-auditor` | 02-ui, S08 | Fricción cognitiva en tareas críticas (registro diario, revisión, cierre) |
| `captis-confidentiality-auditor` | S08 | Mensajes de error al usuario sin filtrar internos (rutas, SQL, stack) |
| `web3d-integration-workflow`, `rampa-colors`, `captis-brand` | No aplican | La marca vigente es Kawasaki (tokens `--kmx-*`), no Captis; no hay 3D |

## Restricciones que este paquete NO cambia por sí solo

- Las fuentes vigentes siguen siendo [invariantes](../../../architecture/invariantes-arquitectura.md), [espacio de trabajo](../../../architecture/espacio-de-trabajo.md) y [acceso](../../../architecture/auth.md) hasta que `S00` las actualice con la decisión aprobada.
- El estado de desarrollo se registra en el [plan maestro](../../plan-maestro.md); este paquete no es otro backlog.
- `src-tauri/` y los datos `easy-fab/data` no se modifican ni eliminan hasta `S11` con aprobación humana.

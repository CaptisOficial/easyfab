# S00 — Gobernanza e Invariantes Web-only

- **LE ID:** `le_s00_governance` · **Skills:** `captis-architecture-auditor`, `captis-delivery-governance`
- **Depende de:** Ninguna · **Paralela con:** Ninguna
- **Req / Casos:** `REQ-09` → `AC-10`

## Entradas y escrituras
- **Leer:** [mission-brief.md](../00-mision/mission-brief.md), [adr-001-web-only.md](../07-gobernanza/adr-001-web-only.md), [docs/indice.md](../../../../indice.md), [invariantes-arquitectura.md](../../../../architecture/invariantes-arquitectura.md), [espacio-de-trabajo.md](../../../../architecture/espacio-de-trabajo.md), [auth.md](../../../../architecture/auth.md).
- **Escribir (`scope.writes`):** `docs/architecture/**`, `docs/product/planning/web-migration/07-gobernanza/adr/**`.

## DoR (antes de iniciar)
- Decisiones D1–D5 confirmadas por el usuario (ya resueltas en `mission-brief.md`).

## Pasos
1. Formalizar `ADR-001` registrando el cambio de *local-first OneDrive/Tauri* a *Web-only Next.js + NextAuth v5 + Prisma + PostgreSQL on-premise* y la estrategia de transición sin doble escritor.
2. Actualizar `invariantes-arquitectura.md`, `espacio-de-trabajo.md` y `auth.md` (sección de arquitectura vigente + enlace a `ADR-001`), preservando el histórico de OneDrive como estado previo hasta el corte `S11`.
3. Verificar enlaces cruzados desde `docs/indice.md` sin romper documentación existente.

## DoD y Handoff (`approved_invariants`)
- Documentos fuente actualizados, sin contradicciones entre sí y con enlaces válidos (`AC-10`).
- Publicar handoff `approved_invariants` con rutas editadas y resumen de cambios.

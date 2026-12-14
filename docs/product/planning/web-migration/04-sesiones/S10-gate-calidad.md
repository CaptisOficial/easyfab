# S10 — Gate 0 Integral, E2E Multiusuario y Auditoría de Seguridad (`ce_gate`)

- **LE ID:** `le_s10_quality_gate` · **Skills:** `captis-codex-security`, `captis-delivery-governance`, `captis-architecture-auditor`
- **Depende de:** `S08`, `S09` · **Paralela con:** Ninguna (evaluador independiente)
- **Req / Casos:** Todos (`AC-01`..`AC-12`)

## Entradas y escrituras
- **Leer:** `feature_pages_evidence`, `migration_parity_report`, [casos-aceptacion.md](../05-validacion/casos-aceptacion.md), [gate0-y-seguridad.md](../05-validacion/gate0-y-seguridad.md).
- **Escribir (`scope.writes`):** `web/tests/e2e/**`, `docs/product/planning/web-migration/05-validacion/evidencia/**`.

## DoR
- `S08` y `S09` cerrados.

## Pasos
1. Ejecutar y capturar salida real de: `typecheck`, `vitest` completo (auth, core, results, reporting, features, migration), `next build`, `prisma validate`.
2. Escribir y correr suite E2E multiusuario (`web/tests/e2e/**`) cubriendo `AC-01`..`AC-07` contra PostgreSQL real.
3. Ejecutar auditoría de seguridad (`captis-codex-security`) sobre `web/src/auth.ts`, `guard.ts`, `attachments.ts`, `middleware.ts` y escaneo estático (`AC-09`: 0 `@tauri-apps/*`, `winreg`, `explorer.exe`, `powershell.exe`).
4. Revisar visualmente todas las rutas del navegador contra el mockup (`AC-11`, `AC-12`) y documentar `docs/architecture/**` (`AC-10`).
5. Emitir matriz de evidencia `05-validacion/evidencia/gate0-report.md` con estado PASS/FAIL por cada `AC-01`..`AC-12`. Si falla cualquier caso crítico (`AC-01`..`AC-09`), devolver a la sesión propietaria con `CASE-XXX`.

## DoD y Handoff (`gate0_evidence`)
- Todos los casos críticos `AC-01`..`AC-09` en `PASS` con evidencia fechada y trazable; `AC-10`..`AC-12` en `PASS` o con `IMP-XXX` aprobado.
- Publicar `gate0_evidence`.

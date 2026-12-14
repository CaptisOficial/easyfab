# S08 — Páginas Feature (Dashboard, Gantt, DoD, Incidencias, Admin)

- **LE ID:** `le_s08_feature_pages` · **Skills:** `frontend-design`, `modern-web-guidance`, `captis-cognitive-ergonomics-auditor`, `captis-confidentiality-auditor`
- **Depende de:** `S04`, `S05`, `S06`, `S07` · **Paralela con:** `S09`
- **Req / Casos:** `REQ-01`, `REQ-10` → `AC-11`, `AC-12`
- **Recomendación:** Ejecutar en 2 epochs (Epoch 1: `/`, `/projects`, `/projects/[id]`; Epoch 2: `/incidents`, `/settings`, `/admin/users` + revisión ergonómica y confidencialidad).

## Entradas y escrituras
- **Leer:** `ui_shell_contract`, `core_api_contract`, `results_api_contract`, `reporting_contract`, [mockup](../02-ui/mockup/easyfab_web_mockup.html), [revision-ergonomica.md](../02-ui/revision-ergonomica.md), `src/features/**`, `src/components/auth/{UserDirectory,NewUserForm,RecoveryForm}.tsx`.
- **Escribir (`scope.writes`):** `web/src/app/(app)/page.tsx`, `web/src/app/(app)/projects/**`, `web/src/app/(app)/incidents/**`, `web/src/app/(app)/settings/**`, `web/src/app/(app)/admin/**`, `web/src/features/**`, `web/tests/features/**`.

## DoR
- `S04`, `S05`, `S06` y `S07` cerrados.

## Pasos
1. Migrar y adaptar `WeeklyReport` (`/`), `Projects` + `ProjectTimeline` (`/projects`), `ProjectWork` + `ResultsWork` + `ResultsWorkGantt` + `PartsImportModal` + `PartDetailModal` + `EvidenceAttachment` (`/projects/[id]`).
2. Migrar `Incidents` (`/incidents`), `Preferences` + `PlantCatalog` (`/settings`), `UserDirectory` + `NewUserForm` + `RecoveryForm` (`/admin/users` con guardia SSR `role === "admin"`).
3. Aplicar todas las mitigaciones de [revision-ergonomica.md](../02-ui/revision-ergonomica.md): pestaña de actividades por defecto, adjuntar por actividad, pendientes primero en revisión, motivo explícito en cierre deshabilitado, `ConflictBanner` en 409, terminología única ("Contraseña"/"Password").
4. Auditar mensajes visibles con `captis-confidentiality-auditor` (cero rutas de servidor, SQL o stack).

## DoD y Handoff (`feature_pages_evidence`)
- Tests `web/tests/features/**` + `typecheck` + `next build` verdes; checklist ergonómico completo (`AC-11`, `AC-12`).
- Publicar `feature_pages_evidence`.

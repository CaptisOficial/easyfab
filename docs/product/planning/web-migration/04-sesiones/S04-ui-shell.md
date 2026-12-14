# S04 — UI Shell, Layouts, Login UI y Capa Transport

- **LE ID:** `le_s04_ui_shell` · **Skills:** `frontend-design`, `modern-web-guidance`, `captis-cognitive-ergonomics-auditor`
- **Depende de:** `S01` · **Paralela con:** `S02`
- **Req / Casos:** `REQ-01`, `REQ-10` → prepara `AC-09`, `AC-11`, `AC-12`

## Entradas y escrituras
- **Leer:** `scaffold_contract`, [mockup](../02-ui/mockup/easyfab_web_mockup.html), [layouts-componentes.md](../02-ui/layouts-componentes.md), [revision-ergonomica.md](../02-ui/revision-ergonomica.md), `src/components/{TopNav,Login,auth/*,branding/*}`, `src/lib/{i18n.tsx,errors.ts,bilingual.ts,api.ts,results-api.ts}`.
- **Escribir (`scope.writes`):** `web/src/app/(auth)/**`, `web/src/app/(app)/layout.tsx`, `web/src/components/**`, `web/src/lib/**`, `web/tests/ui-shell/**`.

## DoR
- `S01` cerrado (`scaffold_contract`).

## Pasos
1. Implementar `web/src/lib/transport.ts` (único `fetch` same-origin: manejo global de `401` → `/login` con aviso, `409` → error estructurado para `ConflictBanner`, subida `multipart`, descarga `Blob`), crear `web/src/lib/schemas/` con esquemas **Zod** compartidos (p. ej. `auth.ts` para login/cambio de contraseña de 8 chars) y migrar `api.ts` y `results-api.ts` usando tipos de Prisma/Zod sin `@tauri-apps/*`.
2. Migrar `i18n.tsx`, `bilingual.ts`, `errors.ts` (ampliado para HTTP 401/403/409 y mensajes limpios sin rutas internas) y `KawasakiLogo.tsx`.
3. Construir `AppShell.tsx`, `TopNav.tsx`, `AppSidebar.tsx`, `ModalDialog.tsx` (`<dialog>` nativo), `ConflictBanner.tsx`, `StatusBadge.tsx` y `RoleGate.tsx` (solo presentación).
4. Construir `app/(auth)/layout.tsx`, `app/(auth)/login/page.tsx` (`Login`, `InitialAdminForm`, `PasswordChangeForm` con etiqueta "Contraseña"/"Password" en UI) y `app/(app)/layout.tsx`.

## DoD y Handoff (`ui_shell_contract`)
- `vitest` en `web/tests/ui-shell/**` + `typecheck` verdes; paridad visual del shell con el mockup en ES/EN y móvil/escritorio.
- Publicar `ui_shell_contract`.

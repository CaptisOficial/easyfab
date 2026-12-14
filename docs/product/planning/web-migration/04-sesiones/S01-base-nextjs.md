# S01 — Base Next.js, Tailwind v4 y Configuración

- **LE ID:** `le_s01_scaffold` · **Skills:** `frontend-design`, `modern-web-guidance`, `captis-delivery-governance`
- **Depende de:** `S00` · **Paralela con:** Ninguna
- **Req / Casos:** `REQ-01`, `REQ-04` → prepara `AC-06`, `AC-09`

## Entradas y escrituras
- **Leer:** Handoff `approved_invariants`, [src/index.css](../../../../../src/index.css), [package.json](../../../../../package.json), [layouts-componentes.md](../02-ui/layouts-componentes.md).
- **Escribir (`scope.writes`):** `web/package.json`, `web/package-lock.json`, `web/next.config.ts`, `web/tsconfig.json`, `web/vitest.config.ts`, `web/postcss.config.mjs`, `web/.env.example`, `web/src/app/layout.tsx`, `web/src/app/globals.css`, `web/src/server/config.ts`, `web/docker/**`.

## DoR
- `S00` cerrado con `approved_invariants`.

## Pasos
1. Inicializar `web/` con Next.js (App Router, `output: "standalone"`), React 19, TypeScript estricto, Tailwind CSS v4, `lucide-react`, `reactflow`, `next-auth@beta`, `@prisma/client`, `prisma`, `@node-rs/argon2`, `exceljs`, `zod`, `vitest`.
2. Migrar tokens Kawasaki (`--kmx-lime`, `--kmx-carbon`, tema claro/oscuro, escala) y utilidades base a `web/src/app/globals.css` y configurar `RootLayout` (`web/src/app/layout.tsx`).
3. Crear `web/src/server/config.ts` validando con `zod` las variables de servidor (`DATABASE_URL`, `AUTH_SECRET`, `EASYFAB_ATTACHMENTS_DIR`, `EASYFAB_ALLOWED_ORIGIN`). Falla cerrado al arrancar si falta una obligatoria.
4. Crear `.env.example` y `web/docker/docker-compose.dev.yml` (PostgreSQL para desarrollo/tests).

## DoD y Handoff (`scaffold_contract`)
- `npm.cmd run typecheck` y `npm.cmd run build` verdes en `web/`; `config.ts` probado con unit tests en `vitest`.
- 0 dependencias de `@tauri-apps/*`. Publicar `scaffold_contract`.

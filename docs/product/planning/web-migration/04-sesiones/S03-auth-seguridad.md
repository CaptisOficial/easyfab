# S03 — Autenticación (NextAuth.js v5), Criptografía y RBAC

- **LE ID:** `le_s03_auth` · **Skills:** `captis-codex-security`, `captis-architecture-auditor`
- **Depende de:** `S02` · **Paralela con:** Ninguna (bloquea `S05` y `S09`)
- **Req / Casos:** `REQ-02`, `REQ-03` → `AC-01`, `AC-02`, `AC-03`

## Entradas y escrituras
- **Leer:** `schema_contract`, [auth-sesiones.md](../01-arquitectura/auth-sesiones.md), `src-tauri/src/auth/*.rs`, `src-tauri/src/auth_commands.rs`, `src-tauri/src/user_commands.rs`, `contracts/v1/auth.schema.json`, `contracts/v1/team.schema.json`.
- **Escribir (`scope.writes`):** `web/src/auth.ts`, `web/middleware.ts`, `web/src/server/domain/auth/**`, `web/src/server/http/**`, `web/src/app/api/auth/**`, `web/src/app/api/v1/auth/**`, `web/src/app/api/v1/users/**`, `web/tests/auth/**`.

## DoR
- `S02` cerrado (`schema_contract`).

## Pasos
1. Portar `crypto.ts` (Argon2id `@node-rs/argon2` y generador de temporal de 8 caracteres sin letras ambiguas) y validar con **vectores dorados** de `src-tauri/src/auth/crypto.rs` que los hashes Argon2id existentes verifican idéntico en Node.js. (La verificación HMAC queda encapsulada para uso exclusivo del migrador `S09`).
2. Portar `credentials.ts` y `users.ts` (login, rate-limit 5 fallos/30 s en `LoginAttempt`, alta inicial Admin solo si `User` vacío, cambio obligatorio de 8 chars, alta/baja/reactivación/reset por Admin).
3. Configurar `web/src/auth.ts` (NextAuth v5 `Credentials` + callbacks `jwt`/`session`) y `web/app/api/auth/[...nextauth]/route.ts`.
4. Implementar `web/src/server/http/guard.ts` (`requireSession` revalidando `User` en Prisma en cada petición: `401` si revocado o inactivo, `403` si rol no autorizado o `mustChangePassword=true`) y `response.ts` (mapeo seguro sin filtrar stack ni rutas).
5. Exponer `/api/v1/auth/{login-users,provision-admin,change-password}` y `/api/v1/users/*` validando payloads con **Zod** (`web/src/lib/schemas/auth.ts`) y retornando tipos derivados de Prisma (sin hashes ni firmas).

## DoD y Handoff (`auth_contract`)
- Suite `web/tests/auth/**` verde cubriendo `AC-01`, `AC-02`, `AC-03` y paridad de vectores dorados Argon2id/HMAC.
- Publicar `auth_contract`.

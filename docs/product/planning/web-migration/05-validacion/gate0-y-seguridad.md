# Gate 0 y Auditoría de Seguridad (S10)

> Skills: `captis-delivery-governance`, `captis-codex-security`.

## 1. Gate 0 obligatorio antes de S11

| Verificación | Comando en `web/` | Criterio |
|---|---|---|
| Esquema y tipos Prisma | `npx.cmd prisma validate && npx.cmd prisma generate` | 0 errores; modelos y enums importados desde `@prisma/client` |
| Tipos TypeScript | `npm.cmd run typecheck` | 0 errores (`strict: true`), sin interfaces manuales duplicando modelos Prisma |
| Validación Zod | Revisión / pruebas en `web/tests/` | Toda ruta mutadora `/api/v1/*` valida entrada con `web/src/lib/schemas/` (`z.infer`) |
| Pruebas unitarias + dominio + paridad | `npm.cmd test` (`vitest run`) | 100% PASS, 0 skipped en casos críticos |
| Pruebas E2E multiusuario + migración | `npm.cmd run test:e2e` | `AC-01`..`AC-08` PASS contra PostgreSQL |
| Build de producción | `npm.cmd run build` | `next build` limpio (`standalone`) |
| Cero acoplamiento escritorio | Escaneo estático en `web/` | 0 `@tauri-apps`, `winreg`, `explorer.exe`, `powershell.exe` |

## 2. Checklist de seguridad (`captis-codex-security`)

- **Sesión y revocación:** Cookie `HttpOnly; Secure; SameSite=Lax`; `requireSession()` consulta `User` en PostgreSQL y valida `status=active`, `credentialRevision` y firma HMAC de rol.
- **Cambio obligatorio:** `mustChangePassword=true` bloqueado en todo endpoint salvo `change-password` y `signOut`.
- **Rate limit:** `LoginAttempt` bloquea tras 5 fallos por `(userKey, ip)` durante 30 s.
- **CSRF:** NextAuth CSRF + validación de `Origin`/`Sec-Fetch-Site` en mutaciones `/api/v1/*`.
- **RBAC en servidor:** Ninguna ruta delega autorización a UI; `admin` no es desactivable; único `supervisor` escribe proyectos/compromisos/cierres.
- **Adjuntos:** Sin path traversal; nombre en disco por `sha256` (no por nombre del usuario); `X-Content-Type-Options: nosniff`; autorización validada contra el recurso padre en `GET`.
- **Secretos y confidencialidad:** `AUTH_SECRET`, `DATABASE_URL` y `EASYFAB_MASTER_KEY_FILE` solo en env/archivos del servidor; mensajes de error sin stack trace, rutas internas ni SQL (`captis-confidentiality-auditor`).

## 3. Manejo de hallazgos

- Defecto funcional o regresión → registrar `CASE-XXX` y devolver a la sesión propietaria.
- Mejora no bloqueante → registrar `IMP-XXX` para seguimiento posterior.

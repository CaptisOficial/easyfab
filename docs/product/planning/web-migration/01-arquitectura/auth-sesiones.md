# Autenticación y sesiones (NextAuth.js v5 + Prisma)

> Skills: `captis-architecture-auditor`, `captis-codex-security`. Conserva la política de [auth.md](../../../../architecture/auth.md); solo cambia el transporte de sesión.

## Decisiones

| Tema | Decisión | Motivo |
|---|---|---|
| Proveedor | `Credentials` (usuario EasyFAB + contraseña de 8 caracteres) | No hay SSO en v1; identidad independiente de Windows |
| Estrategia de sesión | JWT en cookie `HttpOnly; Secure; SameSite=Lax` (**TTL 10 h**, múltiples pestañas en el mismo equipo) | Requisito de NextAuth para `Credentials`; cubre turno laboral |
| Revocación inmediata | `requireSession()` consulta `User` por petición y compara `credentialRevision` y `status === "active"` | JWT por sí solo no se revoca; esto preserva la regla "la siguiente operación protegida rechaza" |
| Cambio obligatorio | JWT incluye `mustChangePassword`; el guard solo permite `change-password` y `signOut` | Paridad con estado `CambioObligatorio` |
| Rate limit | `LoginAttempt`: 5 fallos por `(userKey, ip)` → 30 s | Paridad con espera local actual, ahora por servidor |
| CSRF | Token CSRF integrado de NextAuth + comprobación `Origin` en mutaciones `/api/v1/*` | Defensa en profundidad |
| Secreto | `AUTH_SECRET` (firma JWT de NextAuth). En producción Web **no se usa `master.key` ni HMAC por fila**; `master.key` solo se lee en `S09` al migrar `easy-fab/data` | Simplificación HSS sin perder integridad en PostgreSQL |

## Contenido del token (mínimo)

```ts
type EasyfabJwt = {
  sub: string;                 // user id
  role: "admin" | "supervisor" | "engineer";
  credentialRevision: string;  // hex 64
  mustChangePassword: boolean;
};
```

Nunca: hashes, firmas, nombre de archivo de llave, ni datos de negocio.

## Guard canónico (contrato para S03)

```ts
// web/src/server/http/guard.ts
requireSession(opts?: { roles?: Role[]; allowRestricted?: boolean }): Promise<SessionUser>
// 401: sin sesión, usuario inexistente/inactivo, firma de rol inválida, credentialRevision distinta
// 403: rol no permitido o mustChangePassword=true sin allowRestricted
```

## Máquina de estados

```mermaid
stateDiagram-v2
    [*] --> Anonimo
    Anonimo --> Espera30s: 5 fallos (usuario, IP)
    Espera30s --> Anonimo: pasan 30 s
    Anonimo --> Restringida: temporal válida y rol firmado activo
    Anonimo --> Normal: contraseña definitiva válida
    Restringida --> Anonimo: guarda contraseña nueva (revisión nueva)
    Restringida --> Anonimo: temporal vencida o salir
    Normal --> Anonimo: salir o expiración
    Normal --> Anonimo: revisión, rol o estado cambian (siguiente petición)
```

## Alta inicial

`/login` muestra "Crear administrador inicial" solo si `User` está vacío y no hay sesión (paridad con `provision_initial_admin`). Genera temporal de 8 caracteres válida 24 h.

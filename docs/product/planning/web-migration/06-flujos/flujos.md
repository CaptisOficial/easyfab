# Flujos críticos

> Skill: `captis-architecture-auditor`. Cada flujo enlaza los casos que lo verifican.

## F1 — Inicio de sesión y cambio obligatorio (AC-01, AC-03)

```mermaid
sequenceDiagram
    participant U as Navegador
    participant NA as NextAuth (Credentials)
    participant D as domain/auth
    participant DB as PostgreSQL
    U->>NA: signIn(id, contraseña)
    NA->>D: authenticate(id, contraseña, ip)
    D->>DB: LoginAttempt (5 fallos / 30 s)
    D->>DB: User por idLower
    D->>D: Argon2id verify + HMAC rol + vencimiento temporal
    D-->>NA: {sub, role, credentialRevision, mustChangePassword}
    NA-->>U: Set-Cookie HttpOnly (JWT)
    alt mustChangePassword
        U->>U: redirect /login?mode=change-password
        U->>NA: POST /api/v1/auth/change-password
        NA->>DB: passwordHash nuevo + credentialRevision nueva
        NA-->>U: signOut → volver a ingresar
    else normal
        U->>U: redirect /
    end
```

## F2 — Revocación en la siguiente operación (AC-02)

```mermaid
sequenceDiagram
    participant A as Admin
    participant E as Engineer (sesión activa)
    participant API as /api/v1/*
    participant DB as PostgreSQL
    A->>API: POST /users/{id}/reset-password
    API->>DB: credentialRevision = nueva
    E->>API: POST /projects/{id}/activities (JWT anterior)
    API->>DB: requireSession() lee User
    API-->>E: 401 (revisión distinta)
    E->>E: transport → /login con aviso
```

## F3 — Evidencia: subida y descarga (AC-04)

```mermaid
sequenceDiagram
    participant U as Navegador
    participant API as /api/v1/attachments
    participant FS as EASYFAB_ATTACHMENTS_DIR
    participant DB as PostgreSQL
    U->>API: POST multipart (archivo, scope)
    API->>API: requireSession + permiso sobre el scope + límite de tamaño + tipo
    API->>API: SHA-256 en streaming
    API->>FS: escritura temporal → rename atómico (nombre = sha256)
    API->>DB: Attachment + vínculo a actividad/revisión ($transaction)
    U->>API: GET /attachments/{id}
    API->>API: requireSession + permiso del recurso padre
    API-->>U: stream, Content-Disposition, X-Content-Type-Options: nosniff
```

## F4 — Revisión y cierre DoD (AC-07)

```mermaid
stateDiagram-v2
    [*] --> Borrador: Engineer crea revisión
    Borrador --> EnRevision: solicita revisión
    EnRevision --> Aceptado: Supervisor acepta (revisión exacta)
    EnRevision --> CambiosSolicitados: Supervisor solicita cambios
    CambiosSolicitados --> Borrador: nueva revisión (padres = anterior)
    EnRevision --> Conflicto: dos revisiones concurrentes
    Conflicto --> EnRevision: Supervisor resuelve
    Aceptado --> Cerrado: todos los críticos aceptados + firma Supervisor
```

## F5 — Exportación semanal (AC-05)

`POST /api/v1/reports/weekly/export {reportingDate}` → `requireSession` → snapshot desde Prisma → `exceljs` llena `weekly-template.xlsx` en memoria → respuesta `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` con `Content-Disposition: attachment`.

## F6 — Corte operativo (AC-08, Go/No-Go)

```mermaid
flowchart LR
    A["Congelar easyfab.exe (aviso al equipo)"] --> B["Respaldo completo easy-fab/data + hash"]
    B --> C["migrate-json-to-pg --dry-run"]
    C --> D{"Paridad 100%?"}
    D -- No --> R["No-Go: corregir y repetir; desktop sigue activo"]
    D -- Sí --> E["Migración real + reporte firmado"]
    E --> F["Piloto: Admin, Supervisor, 2 Engineers"]
    F --> G{"Go?"}
    G -- No --> RB["Rollback: reactivar easyfab.exe sobre respaldo intacto"]
    G -- Sí --> H["Producción Web; easy-fab/data en solo lectura"]
```

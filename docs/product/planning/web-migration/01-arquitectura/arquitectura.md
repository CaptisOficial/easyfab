# Arquitectura destino y auditoría SSOT/HSS

> Skill: `captis-architecture-auditor`. Evidencia medida en el repositorio el 2026-12-12.

## 1. Línea base medida

| Capa | Hecho | Implicación |
|---|---|---|
| Frontend `src/` | Solo [api.ts](../../../../../src/lib/api.ts) y [results-api.ts](../../../../../src/lib/results-api.ts) importan `@tauri-apps/api` | La UI se porta casi intacta; el cambio se concentra en un transporte HTTP |
| Dominio Rust `src-tauri/src/` | ~7,500 LOC de negocio + ~3,500 LOC de pruebas; 0 `tauri::` en módulos de dominio | Las pruebas Rust son el **oráculo de paridad** del portado a TS |
| Acoplamiento SO | `AppState` de sesión única; `reporting.rs` usa PowerShell + Excel COM; `evidence_preview.rs` usa `explorer.exe`; `onedrive.rs` usa `winreg` | Se reemplazan, no se portan |
| Contratos y tipos | `contracts/v1/*.schema.json` → `web/prisma/schema.prisma` (tipos desde `@prisma/client`) + `web/src/lib/schemas/` (**Zod**) | **SSOT de tipos y validación:** entidades y enums se extraen directo de `@prisma/client` (`Prisma.*GetPayload`); inputs y formularios validan con **Zod** (`z.infer`) compartido entre cliente y API |

## 2. Matriz SSOT

| Entidad | Autoridad destino | Severidad actual → destino | Regla |
|---|---|---|---|
| Estructura de API/DTO | `contracts/v1/` → esquemas **Zod** (`web/src/lib/schemas/`) + tipos `@prisma/client` | 🟢 → 🟢 | Rutas y formularios validan con los mismos esquemas Zod; no redeclarar interfaces manuales que dupliquen modelos Prisma |
| Almacenamiento | `web/prisma/schema.prisma` | 🔴 (JSON + OneDrive) → 🟢 | Única fuente operativa tras el corte; `easy-fab/data` queda congelado como respaldo |
| Reglas de dominio | `web/src/server/domain/**` | 🟢 (Rust) → 🟢 (TS) | Rust se retira tras paridad; no conviven dos dominios activos en producción |
| Sesión | NextAuth JWT + revalidación Prisma | 🔴 (`AppState` único) → 🟢 | Cada request protegido revalida `status`, firma de rol y `credential_revision` |
| Autorización (RBAC) | `web/src/server/http/guard.ts` | 🟢 → 🟢 | React nunca decide permisos; solo oculta acciones según `capabilities` del servidor |
| Secreto de firma | `EASYFAB_MASTER_KEY_FILE` en servidor | 🟡 (distribuido por PC) → 🟢 | Nunca en cliente, repo ni logs |
| Adjuntos | `attachments` (Prisma) + `EASYFAB_ATTACHMENTS_DIR` | 🟡 → 🟢 | Inmutables por SHA-256 |
| Escritorio | `src-tauri/`, `WorkspaceSetup.tsx`, `onedrive.rs`, `evidence_preview.rs` | 🗑️ `DEAD_LEGACY` | Retiro en S11 con aprobación |

## 3. Arquitectura destino

```mermaid
flowchart LR
    B["Navegador Edge/Chrome"] -- HTTPS --> P["Reverse proxy TLS interno"]
    P --> N["Next.js standalone (Node.js)"]
    subgraph N2["web/ (Next.js)"]
      R["App Router: (auth) y (app)"] --> T["lib/transport.ts"]
      T --> A["Route Handlers /api/v1/*"]
      NA["NextAuth /api/auth/[...nextauth]"]
      A --> G["server/http/guard.ts"]
      G --> D["server/domain/*"]
      D --> PR["Prisma Client"]
      A --> X["server/reporting (exceljs)"]
      A --> S["server/storage/attachments"]
    end
    N --- N2
    PR --> DB[("PostgreSQL")]
    S --> FS["EASYFAB_ATTACHMENTS_DIR"]
    D --> K["EASYFAB_MASTER_KEY_FILE"]
```

## 4. Capas y responsabilidades (HSS: sin capas de un solo uso)

| Capa | Hace | No hace |
|---|---|---|
| `app/**/page.tsx` | Compone layout y features; lee sesión SSR | Acceso a BD directo fuera de server components dedicados |
| `features/**` | UI de dominio (cliente) | Decidir permisos |
| `lib/schemas/**` | Esquemas **Zod** compartidos + tipos `z.infer` para inputs y formularios | Reglas de negocio o consultas BD |
| `lib/transport.ts` | `fetch` same-origin, 401→login, 409→banner, multipart, Blob | Lógica de negocio |
| `app/api/v1/**/route.ts` | Parseo con **Zod**, `requireSession`, delega al dominio, mapea errores HTTP | Reglas de negocio |
| `server/domain/**` | Reglas puras + transacciones Prisma (retorna tipos extraídos de `@prisma/client`) | Conocer HTTP |
| `server/http/guard.ts` | Sesión, revalidación, RBAC, `must_change_password` | Persistencia de negocio |

## 5. Impacto medible esperado

- Archivos con dependencia Tauri en frontend: 2 → 0.
- Procesos de SO invocados en runtime: 3 (`powershell`, `explorer`, registro) → 0.
- Fuentes de verdad operativas: archivos JSON por partición + OneDrive → 1 base PostgreSQL.

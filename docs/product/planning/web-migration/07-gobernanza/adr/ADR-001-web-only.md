# ADR-001: Transición a EasyFAB Web-Only (Next.js + NextAuth v5 + Prisma + PostgreSQL)

- **Estado:** Aprobado (2026-12-12)
- **Misión:** `easyfab-web-001` · **Sesión:** `S00`

## Contexto

EasyFAB nació como aplicación de escritorio Tauri v2 + Rust + React 19 local-first sobre carpeta compartida OneDrive. Ese modelo requiere distribuir `easyfab.exe` y `master.key` en cada equipo, depende de sincronización eventual de OneDrive (sin exclusión distribuida) y utiliza Excel COM vía PowerShell para exportar el reporte semanal.

## Decisión

1. Migrar a arquitectura **Web-only on-premise** en la intranet de Kawasaki usando **Next.js (App Router, `output: "standalone"`) + Tailwind CSS v4 + TypeScript** (100% full-stack TypeScript).
2. Usar **NextAuth.js v5** (`Credentials`, JWT `HttpOnly` con TTL de 10 h) con revalidación en BD por petición (`credentialRevision` y `status === "active"`), eliminando `master.key` y firmas HMAC por fila en producción Web.
3. Usar **Prisma ORM + PostgreSQL** como única fuente de verdad operativa (`SSOT` de tipos desde `@prisma/client`) y **Zod** (`web/src/lib/schemas/`) para validación compartida cliente/API.
4. Almacenar adjuntos binarios (máx. 20 MB evidencias, 10 MB fotos) en `EASYFAB_ATTACHMENTS_DIR` por `sha256`, servidos por streaming HTTP con `X-Content-Type-Options: nosniff`.
5. Sustituir Excel COM por generación `.xlsx` nativa con `exceljs` sobre `weekly-template.xlsx`.
6. Durante `S00`–`S10`, la app de escritorio (`src-tauri/` y `easy-fab/data`) permanece intacta; el corte a producción (`S11`) congela `easyfab.exe`, migra `easy-fab/data` en modo solo lectura verificando HMAC de origen y retira `src-tauri/` tras aprobación humana Go/No-Go.

## Consecuencias

- **Invariantes actualizados:** [invariantes-arquitectura.md](../../../../architecture/invariantes-arquitectura.md), [espacio-de-trabajo.md](../../../../architecture/espacio-de-trabajo.md) y [auth.md](../../../../architecture/auth.md).
- **Plan maestro de ejecución:** [web-migration/README.md](../../README.md).

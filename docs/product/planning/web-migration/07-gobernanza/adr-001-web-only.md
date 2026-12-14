# ADR-001 (Borrador para S00): Transición a EasyFAB Web-Only (Next.js + NextAuth + Prisma + PostgreSQL)

- **Estado:** Borrador pendiente de formalización en `S00`.
- **Fecha:** 2026-12-12.

## Contexto

EasyFAB opera como aplicación de escritorio Tauri v2 + Rust + React 19 local-first sobre carpeta compartida OneDrive. Ese modelo requiere distribuir `easyfab.exe` y `master.key` en cada equipo, sufre sincronización eventual de OneDrive (sin exclusión distribuida) y depende de Excel COM en Windows para exportar reportes.

## Decisión

1. Migrar a arquitectura **Web-only on-premise** en la intranet de Kawasaki usando **Next.js (App Router, standalone) + Tailwind CSS v4 + TypeScript**, **NextAuth.js v5** (`Credentials` + revalidación de `credentialRevision` en BD) y **Prisma ORM + PostgreSQL**.
2. Portar las reglas de dominio de `src-tauri/src/` a `web/src/server/domain/` conservando contratos v1, Argon2id, HMAC-SHA256 y RBAC.
3. Sustituir Excel COM por `exceljs` sobre `weekly-template.xlsx` y `explorer.exe` por streaming HTTP seguro con `nosniff`.
4. Migrar `easy-fab/data` mediante herramienta idempotente en solo lectura y retirar `src-tauri/` tras confirmar estabilidad en producción.

## Consecuencias

- **Positivas:** Cero distribución de ejecutables y llaves por PC; transacciones ACID; revocación inmediata de sesiones; operación multiplataforma en red interna.
- **Costos / compromisos:** Requiere portar y validar ~7,500 LOC de dominio Rust contra sus ~3,500 LOC de pruebas; requiere administrar PostgreSQL y respaldos en el servidor interno.
- **Invariantes que cambian en S00:** `invariantes-arquitectura.md`, `espacio-de-trabajo.md` y `auth.md` dejan de exigir carpeta OneDrive y `%LOCALAPPDATA%/EasyFAB` para la versión Web.

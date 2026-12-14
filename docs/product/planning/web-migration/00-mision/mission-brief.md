# Brief de misión — `easyfab-web-001`

> Skill: `captis-prompt-architect` (Modo Plan, etapas A–H). **Estado: Listo** (decisiones críticas resueltas; supuestos reversibles declarados).

## Objetivo

Convertir EasyFAB (Tauri v2 + Rust + React 19, local-first sobre OneDrive) en una aplicación **Web multiusuario on-premise** sobre Next.js + NextAuth.js + Prisma + PostgreSQL, preservando reglas de negocio, RBAC, contratos v1 y datos existentes, y retirando la app de escritorio tras un corte controlado.

## Decisiones congeladas

| ID | Decisión | Fuente |
|---|---|---|
| D1 | Alojamiento en servidor interno / intranet Kawasaki (Windows Server o Linux/Docker), TLS interno | Usuario, 2026-12-12 |
| D2 | Web-only: el servidor es el único escritor; Tauri se retira tras el corte | Usuario, 2026-12-12 |
| D3 | Base de datos relacional desde v1: **PostgreSQL** | Usuario, 2026-12-12 |
| D4 | Next.js App Router + Tailwind CSS v4 + TypeScript, **full-stack 100% TS** (se porta el dominio Rust) | Usuario, 2026-12-12 |
| D5 | **NextAuth.js (Auth.js v5)** para sesiones y **Prisma ORM** para persistencia | Usuario, 2026-12-12 |

## Requisitos trazables

| ID | Requisito | Procedencia | Criterio observable | Casos |
|---|---|---|---|---|
| REQ-01 | Operar EasyFAB desde navegador corporativo sin instalar ejecutable | Usuario | Todas las rutas del mockup funcionan vía URL interna | AC-09 |
| REQ-02 | Preservar contratos v1, RBAC, Argon2id y firmas HMAC sin duplicar autoridad | invariantes, auth.md | Paridad de dominio y vectores dorados | AC-02, AC-08 |
| REQ-03 | Multiusuario concurrente con sesiones aisladas y restricción de cambio obligatorio | auditoría `AppState` | Dos sesiones simultáneas sin mezcla; `must_change_password` bloquea | AC-01, AC-03 |
| REQ-04 | Datos y secretos solo en el servidor corporativo; el cliente nunca elige rutas | invariantes | No existe endpoint de rutas de servidor | AC-06 |
| REQ-05 | Carga/descarga segura de evidencias y fotos de partes | api.ts, results-api.ts | multipart + stream con `nosniff`, SHA-256 íntegro | AC-04 |
| REQ-06 | Reporte semanal `.xlsx` sin Excel/PowerShell | reporting.rs | Export válido en servidor sin Excel | AC-05 |
| REQ-07 | Escrituras concurrentes consistentes | espacio-de-trabajo.md | Transacción + revisión optimista → 409 limpio | AC-07 |
| REQ-08 | Migrar datos existentes con paridad verificable | D2, D3 | Conteos y hashes 100%; login con contraseña original | AC-08 |
| REQ-09 | Documentación fuente actualizada con la nueva decisión | AGENTS.md | invariantes/espacio/auth reflejan Web-only | AC-10 |
| REQ-10 | UI fiel al mockup aprobado (rutas, roles, ES/EN, tokens Kawasaki) | Usuario | Revisión visual por ruta y rol | AC-11 |

## Supuestos y decisiones consolidadas (`/grill-me`, 2026-12-12)

- **SUP-01 (Confirmado):** La app vive en `c:\Dev\easyfab\web\` (monorepo junto a `contracts/v1/` y `docs/`) hasta el retiro de Tauri en `S11`.
- **SUP-02 (Confirmado):** Adjuntos en disco del servidor (`EASYFAB_ATTACHMENTS_DIR`) con límites actuales del dominio (**20 MB** evidencias, **10 MB** fotos de partes); metadatos en PostgreSQL.
- **SUP-03 (Confirmado):** NextAuth usa estrategia JWT (`TTL 10 h`, renovación activa, múltiples pestañas permitidas) + revalidación en BD por petición (`credentialRevision`, `status`).
- **SUP-04:** Navegadores objetivo: Edge/Chrome corporativos actuales.
- **D6 (OPEN-01):** Preparar soporte dual en `S11` (**Docker Compose** + **guía de servicio Windows/IIS**) hasta que TI de Kawasaki confirme el host definitivo.
- **D7 (OPEN-02 y OPEN-04):** Incluir PostgreSQL propio con respaldo diario automatizado hacia carpeta corporativa, manteniendo `DATABASE_URL` configurable por si TI provee instancia centralizada.
- **D8 (OPEN-03):** En producción Web se **elimina `master.key` y las firmas HMAC por fila** (`Argon2id` + `credentialRevision` + control de acceso PostgreSQL); `master.key` se usa **únicamente** en `S09` (`migrate-json-to-pg`) para validar los JSON de origen antes de importar.

## Fuera de alcance

Nubes públicas, SSO corporativo (Azure AD) en v1, app móvil nativa, rediseño funcional de módulos, cambios a reglas de negocio de `project_results`.

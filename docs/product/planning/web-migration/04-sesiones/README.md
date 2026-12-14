# Sesiones de Ejecución (S00 – S11)

Cada sesión corresponde a un Living Expert (`le_sXX_*`) en [easyfab-web.strategy.json](../03-orquestacion/easyfab-web.strategy.json).

## Reglas comunes a todas las sesiones

1. **Un solo archivo de entrada:** Abre únicamente el archivo `SXX-*.md` de tu sesión y las fuentes que declara en *Entradas*.
2. **Escrituras estrictas:** Solo puedes crear o editar archivos dentro de tu `scope.writes`.
3. **Pruebas antes de cerrar:** Toda lógica nueva o portada incluye pruebas en `vitest` con datos sintéticos; las fallas esperadas de baseline se observan antes de implementar cuando aplique.
4. **Handoff mínimo:** Al terminar, emite el JSON de handoff descrito en [handoffs.md](../03-orquestacion/handoffs.md) y actualiza el estado en [plan-maestro.md](../../../plan-maestro.md).

## Índice de sesiones

| Sesión | Nombre | Depende de | Paralela con | Documento |
|---|---|---|---|---|
| **S00** | Gobernanza e invariantes Web-only | — | — | [S00-gobernanza.md](S00-gobernanza.md) |
| **S01** | Base Next.js, Tailwind v4 y configuración | S00 | — | [S01-base-nextjs.md](S01-base-nextjs.md) |
| **S02** | Esquema Prisma y migración PostgreSQL | S01 | S04 | [S02-prisma-postgresql.md](S02-prisma-postgresql.md) |
| **S03** | Auth (NextAuth v5 + Argon2id/HMAC + RBAC) | S02 | — | [S03-auth-seguridad.md](S03-auth-seguridad.md) |
| **S04** | UI Shell, Layouts, Login UI y Transport | S01 | S02 | [S04-ui-shell.md](S04-ui-shell.md) |
| **S05** | Dominio Core (Plant, Prefs, Incidents, Projects, Adjuntos) | S02, S03 | — | [S05-dominio-core.md](S05-dominio-core.md) |
| **S06** | Dominio Results (DoD) y Parts Schedule | S05 | S07 | [S06-dominio-results.md](S06-dominio-results.md) |
| **S07** | Reporte semanal `.xlsx` con `exceljs` | S05 | S06 | [S07-reporting-xlsx.md](S07-reporting-xlsx.md) |
| **S08** | Páginas Feature (Dashboard, Gantt, DoD, Incidencias, Admin) | S04, S05, S06, S07 | S09 | [S08-paginas-feature.md](S08-paginas-feature.md) |
| **S09** | Migrador `easy-fab/data` → PostgreSQL | S02, S03, S06 | S08 | [S09-migrador-datos.md](S09-migrador-datos.md) |
| **S10** | Gate 0 integral, E2E multiusuario y auditoría de seguridad | S08, S09 | — | [S10-gate-calidad.md](S10-gate-calidad.md) |
| **S11** | Empaquetado on-premise, corte y retiro de Tauri | S10 + aprobación | — | [S11-corte-produccion.md](S11-corte-produccion.md) |

# S07 — Reporte Semanal `.xlsx` (`exceljs`)

- **LE ID:** `le_s07_reporting` · **Skills:** `captis-architecture-auditor`
- **Depende de:** `S05` · **Paralela con:** `S06`
- **Req / Casos:** `REQ-06` → `AC-05`

## Entradas y escrituras
- **Leer:** `core_api_contract`, `contracts/v1/reporting.md`, `src-tauri/src/reporting.rs`, `src-tauri/resources/weekly-template.xlsx`.
- **Escribir (`scope.writes`):** `web/src/server/reporting/**`, `web/src/app/api/v1/reports/**`, `web/resources/**`, `web/tests/reporting/**`.

## DoR
- `S05` cerrado (`core_api_contract`).

## Pasos
1. Copiar `weekly-template.xlsx` a `web/resources/weekly-template.xlsx`.
2. Portar construcción de `weekly_snapshot` desde Prisma (proyectos activos, horas, avances, incidencias de la semana).
3. Implementar `web/src/server/reporting/weekly.ts` con `exceljs` cargando `weekly-template.xlsx`, poblando celdas/estilos en memoria y devolviendo `Buffer` (0 procesos hijos).
4. Exponer `GET /api/v1/reports/weekly/snapshot` y `POST /api/v1/reports/weekly/export` (`Content-Disposition: attachment`).

## DoD y Handoff (`reporting_contract`)
- Test en `web/tests/reporting/**` abre el `.xlsx` generado con `exceljs` y verifica hojas, encabezados y valores esperados sin Excel ni PowerShell (`AC-05`).
- Publicar `reporting_contract`.

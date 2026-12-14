# Casos de Aceptación (`AC-01`..`AC-12`)

> Skills: `captis-prompt-architect`, `captis-delivery-governance`. Espejo normativo de `evaluation_brief.checks` en [easyfab-web.strategy.json](../03-orquestacion/easyfab-web.strategy.json).

| ID | Req | Condición inicial | Acción | Resultado esperado | Sesión dueña → Gate |
|---|---|---|---|---|---|
| **AC-01** | REQ-03 | PostgreSQL con Supervisor y Engineer activos | Login simultáneo desde 2 clientes HTTP distintos; ambos consultan y ejecutan escritura | Sesiones aisladas; Engineer recibe `403` en `POST /api/v1/projects`, Supervisor `200` | S03/S05 → S10 |
| **AC-02** | REQ-02 | Engineer con cookie/JWT válida | Admin ejecuta `reset-password` o `active=false`; Engineer intenta guardar actividad | Siguiente petición protegida devuelve `401` al detectar `credentialRevision`/estado distinto | S03 → S10 |
| **AC-03** | REQ-03 | Usuario con `mustChangePassword=true` | Inicia sesión con temporal e intenta llamar `/api/v1/projects` | Rechazo `403`; solo `/api/v1/auth/change-password` y `signOut` permitidos | S03 → S10 |
| **AC-04** | REQ-05 | Actividad válida | Subir PDF/PNG por `multipart/form-data` y descargar por `/api/v1/attachments/[id]` | `sha256` íntegro, `X-Content-Type-Options: nosniff`, `401` sin sesión, `403` sin permiso del proyecto | S05 → S10 |
| **AC-05** | REQ-06 | Host sin Excel ni PowerShell | Solicitar `POST /api/v1/reports/weekly/export` | `200` con `.xlsx` válido legible por `exceljs` sin invocar procesos del SO | S07 → S10 |
| **AC-06** | REQ-04 | Servidor configurado por env vars | Intentar enviar rutas del filesystem o buscar endpoint de workspace | No existe endpoint de rutas (`404`/`403`); el cliente nunca controla paths del servidor | S01/S05 → S10 |
| **AC-07** | REQ-07 | Dos ingenieros sobre el mismo proyecto/revisión | Dos `POST`/`PUT` paralelos simultáneos con la misma `revision` | Transacción ACID: uno gana (`200`), el segundo recibe `409`; cero datos corruptos | S05/S06 → S10 |
| **AC-08** | REQ-08 | Fixture sintético completo de `easy-fab/data` (layout 2 + `project-results` + incidencias + adjuntos) | Correr `migrate-json-to-pg` **dos veces** y autenticar un usuario migrado con su contraseña original | 100% de conteos y hashes coinciden; login original funciona; segunda corrida idempotente sin duplicados | S09 → S10 |
| **AC-09** | REQ-01 | Build de producción (`next build`) | Escanear dependencias y fuentes de `web/` | 0 referencias a `@tauri-apps/*`, `winreg`, `explorer.exe` o `powershell.exe` | S04/S08 → S10 |
| **AC-10** | REQ-09 | Fuentes documentales en `docs/architecture/` | Revisar `invariantes`, `espacio-de-trabajo`, `auth` y `ADR-001` | Describen Web-only on-premise con enlaces coherentes | S00 → S10 |
| **AC-11** | REQ-10 | App ejecutándose por ruta | Revisar `/login`, `/`, `/projects`, `/projects/[id]`, `/incidents`, `/settings`, `/admin/users` por rol y ES/EN | Paridad visual y de roles con el mockup aprobado | S08 → S10 |
| **AC-12** | REQ-10 | Páginas completas | Verificar mitigaciones de [revision-ergonomica.md](../02-ui/revision-ergonomica.md) | `ConflictBanner` (409), aviso 401, motivo de cierre deshabilitado, operación por teclado | S08 → S10 |

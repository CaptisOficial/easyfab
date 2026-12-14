# Guía de Despliegue en Windows Server + IIS (On-Premise Kawasaki)

## Prerrequisitos
1. Node.js 22+ LTS instalado en el servidor.
2. PostgreSQL 16 (local o instancia corporativa TI) accesible vía `DATABASE_URL`.
3. IIS con módulos **URL Rewrite** y **Application Request Routing (ARR)** + certificado TLS interno.

## Pasos de instalación
1. Copiar el artefacto compilado `web/.next/standalone/`, `web/.next/static/`, `web/prisma/` y `web/resources/` en `C:\Services\EasyFAB\`.
2. Crear `C:\Services\EasyFAB\.env` con `DATABASE_URL`, `AUTH_SECRET`, `EASYFAB_ATTACHMENTS_DIR=D:\EasyFAB_Data\attachments` y `EASYFAB_ALLOWED_ORIGIN=https://easyfab.kmm.internal`.
3. Aplicar migraciones: `npx.cmd prisma migrate deploy`.
4. Registrar `node C:\Services\EasyFAB\server.js` (puerto `127.0.0.1:3000`) como servicio Windows (NSSM o `sc.exe`).
5. Configurar sitio IIS en puerto `443` (HTTPS) haciendo reverse proxy hacia `http://127.0.0.1:3000`, aumentando `maxAllowedContentLength` a `26214400` (25 MB) para permitir evidencias de hasta 20 MB.

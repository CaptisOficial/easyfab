# Despliegue On-Premise — EasyFAB Web (S11)

Soporte dual preparado para intranet Kawasaki (`OPEN-01` y `OPEN-02`):

## Opción A — Docker Compose (Linux o Windows Server con Docker)
1. Configurar `.env` junto a `docker-compose.yml` con `POSTGRES_PASSWORD`, `AUTH_SECRET` (>= 32 chars), `EASYFAB_ALLOWED_ORIGIN` y `EASYFAB_HOST_ATTACHMENTS_DIR`.
2. Levantar servicios: `docker compose -f deploy/docker-compose.yml up -d --build`.
3. Aplicar migraciones: `docker compose -f deploy/docker-compose.yml exec web npx prisma migrate deploy`.
4. Configurar reverse proxy TLS interno (Nginx/Caddy/IIS) apuntando a `127.0.0.1:3000`.
5. Programar respaldo diario con `deploy/backup-postgres.ps1` + copia de `EASYFAB_HOST_ATTACHMENTS_DIR`.

## Opción B — Windows Server nativo (Node.js + IIS ARR)
1. Instalar Node.js 22 LTS y PostgreSQL 16 (o apuntar `DATABASE_URL` al servidor PostgreSQL de TI).
2. En `web/`, ejecutar: `npm.cmd ci`, `npx.cmd prisma generate`, `npx.cmd prisma migrate deploy`, `npm.cmd run build`.
3. Ejecutar `.next/standalone/server.js` como servicio Windows (NSSM o Task Scheduler al arranque) con las variables de `.env`.
4. Configurar sitio IIS con URL Rewrite / Application Request Routing hacia `http://127.0.0.1:3000` y certificado TLS interno.

## Corte controlado desde `easyfab.exe`
1. Avisar al equipo 10.FAB y congelar `easyfab.exe`.
2. Respaldar `easy-fab/data` completo y verificar su hash.
3. Correr `migrate-json-to-pg` primero en modo `--dry-run` y luego en real.
4. Validar piloto con Admin, Supervisor y 2 Engineers.
5. **Rollback:** si falla el piloto, detener el servidor Web y reactivar `easyfab.exe` sobre el respaldo intacto.
6. Solo tras Go confirmado por el usuario, archivar `easy-fab/data` en solo lectura y retirar `src-tauri/`.

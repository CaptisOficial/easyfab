# S11 — Empaquetado On-Premise, Corte y Retiro de Tauri

- **LE ID:** `le_s11_cutover` · **Skills:** `captis-delivery-governance`
- **Depende de:** `S10` + **resolución de `OPEN-01..04`** + **aprobación humana explícita Go/No-Go**
- **Req / Casos:** Cierre operativo y rollback

## Entradas y escrituras
- **Leer:** `gate0_evidence`, [flujos.md](../06-flujos/flujos.md) (F6), [riesgos-y-go-nogo.md](../07-gobernanza/riesgos-y-go-nogo.md).
- **Escribir (`scope.writes`):** `web/deploy/**`, `docs/product/planning/web-migration/07-gobernanza/corte/**`. *(Retirar `src-tauri/` y `src/` legacy solo en un commit separado tras confirmar piloto estable y autorización humana).*

## DoR
- `S10` en `PASS` (`gate0_evidence`), `OPEN-01..04` resueltas, respaldo verificado de `easy-fab/data`.

## Pasos
1. Preparar paquete de despliegue on-premise en `web/deploy/` (`Dockerfile` multi-stage con `output: "standalone"`, `docker-compose.yml` o guía de servicio Windows + reverse proxy TLS, script de respaldo `pg_dump` + adjuntos).
2. Congelar `easyfab.exe`, respaldar `easy-fab/data` con hash de verificación.
3. Correr `migrate-json-to-pg --dry-run`, validar conteos y ejecutar migración real.
4. Piloto controlado en red interna con Admin, Supervisor y 2 Engineers.
5. **Decisión Go/No-Go:** si hay fallo bloqueante, rollback inmediato reactivando `easyfab.exe` sobre el respaldo intacto. Con Go confirmado, archivar `easy-fab/data` en solo lectura y retirar `src-tauri/` (`DEAD_LEGACY`).

## DoD (`cutover_record`)
- Acta de corte firmada en `07-gobernanza/corte/acta-corte.md` y estado final registrado en [plan-maestro.md](../../../plan-maestro.md).

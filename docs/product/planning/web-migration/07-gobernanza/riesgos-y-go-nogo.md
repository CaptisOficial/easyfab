# Riesgos, Criterios Go/No-Go y Rollback

> Skill: `captis-delivery-governance`.

## 1. Matriz de riesgos

| ID | Riesgo | Impacto | Prob. | Mitigación | Dueño |
|---|---|---|---|---|---|
| R-01 | Deriva al portar `results_store.rs` (2,552 LOC) o `parts_schedule.rs` (1,558 LOC) | Alto | Media | Traducir la batería de pruebas Rust (1,964 LOC) como oráculo en S06 + 3 continuation epochs | S06 |
| R-02 | Incompatibilidad de hashes Argon2id / HMAC al migrar usuarios existentes | Alto | Baja | Vectores dorados de `auth/crypto.rs` en S03 + prueba `AC-08` con login real en S09 | S03, S09 |
| R-03 | Sesión JWT no revocada al instante tras reset/baja | Crítico | Media | Revalidación obligatoria de `credentialRevision` en `requireSession()` (`AC-02`) | S03 |
| R-04 | Doble escritura desktop + web durante la transición | Crítico | Media | Congelar `easyfab.exe` antes de correr la migración final; `easy-fab/data` queda solo lectura | S11 |
| R-05 | Diferencias visuales/celdas en `.xlsx` generado con `exceljs` | Medio | Media | Comparar salida contra `weekly-template.xlsx` y validar apertura en Excel real en piloto | S07, S11 |
| R-06 | Pérdida de contexto en sesiones largas (S06/S08) | Medio | Alta | Continuation epochs obligatorios con `state_checkpoint` | S06, S08 |

## 2. Criterios Go / Iterate / No-Go (antes de S11)

| Decisión | Condición |
|---|---|
| **Go** | `AC-01`..`AC-09` en `PASS` (`S10`), `OPEN-01..04` resueltas, respaldo verificado de `easy-fab/data`, piloto aceptado por Admin + Supervisor + Engineers |
| **Iterate** | Fallo solo en `AC-11`/`AC-12` no bloqueante → registrar `IMP-XXX` y corregir antes o con fecha comprometida |
| **No-Go** | Cualquier fallo en `AC-01`..`AC-09`, diferencia en `migrate-json-to-pg`, o error de respaldo |

## 3. Plan de Rollback (corte S11)

- Durante S00–S10: la app de escritorio y `easy-fab/data` no se tocan; rollback = no desplegar.
- Durante S11 (si el piloto falla):
  1. Detener el servidor Web (`easyfab-web`).
  2. Verificar que `easy-fab/data` conserva el hash previo al corte (el migrador es solo lectura).
  3. Reactivar `easyfab.exe` para el equipo 10.FAB.
  4. Registrar `CASE-XXX` con causa raíz antes de reintentar.
- El retiro físico de `src-tauri/` se ejecuta **solo después** de confirmar estabilidad en producción con aprobación humana.

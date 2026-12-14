# Revisión ergonómica del mockup (pre-código)

> Skill: `captis-cognitive-ergonomics-auditor`. Alcance acotado a las 4 tareas críticas del recorrido objetivo. Se revisa en S04 (shell) y se cierra en S08 (páginas reales).

| Tarea crítica | Usuario | Siguiente acción debe ser evidente | Riesgo detectado en mockup | Mitigación requerida |
|---|---|---|---|---|
| Registrar trabajo diario | Engineer | "Guardar actividad" en `/projects/[id]` | Pestañas DoD/Partes/Evidencias pueden ocultar el formulario de actividad | Abrir por defecto la pestaña de actividades propias; contador de pendientes en la pestaña |
| Adjuntar evidencia | Engineer | "Adjuntar evidencia" junto a la actividad | El botón global no indica a qué actividad se adjunta | Botón por actividad; mostrar nombre, tamaño y SHA corto tras subir |
| Revisar entregable | Supervisor | "Revisar" en filas "En revisión" | Filas aceptadas y pendientes con el mismo peso visual | Orden por estado (pendientes primero) y badge ámbar |
| Cerrar proyecto DoD | Supervisor | "Validar cierre" | Botón visible aunque falten entregables | Deshabilitar con motivo explícito ("Faltan 2 entregables críticos") |
| Conflicto de edición (409) | Todos | "Recargar y revisar cambios" | No representado en el mockup | `ConflictBanner` con acción única de recarga, sin perder lo tecleado (copiar al portapapeles) |
| Sesión revocada (401) | Todos | Volver a iniciar sesión | No representado | Redirigir a `/login` con aviso "Tu acceso cambió; vuelve a ingresar" |

## Terminología única (ES/EN)

| Concepto | ES | EN | Evitar |
|---|---|---|---|
| Contraseña de 8 caracteres | Contraseña | Password | "PIN" en UI nueva (el código actual usa `pin` internamente) |
| Revisión inmutable | Revisión | Revision | "Versión" |
| Cierre firmado | Cierre validado | Validated closure | "Terminado" |
| Incidencia | Incidencia de línea | Line incident | "Problema" |

## Criterio de cierre

Cada mitigación tiene un caso en [casos de aceptación](../05-validacion/casos-aceptacion.md) (`AC-11`, `AC-12`) y se verifica en S08/S10.

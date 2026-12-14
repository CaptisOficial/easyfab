import type {
  ResultsActivity,
  ResultsCommitment,
} from "@/lib/project-results.generated";
import type { OperationsCommitmentDraft } from "@/lib/project-results-operations.generated";
import { DomainHttpError } from "@/server/http/errors";

export function validateCommitmentDraft(
  draft: OperationsCommitmentDraft,
): void {
  if (draft.target_date < draft.start_date) {
    throw new DomainHttpError(
      400,
      "La fecha objetivo del compromiso no puede ser anterior al inicio.",
    );
  }
  const uniqueEngs = new Set(draft.engineer_ids);
  if (uniqueEngs.size !== draft.engineer_ids.length) {
    throw new DomainHttpError(400, "No dupliques ingenieros en el compromiso.");
  }

  const delivIds = new Set<string>();
  for (const d of draft.deliverables) {
    if (delivIds.has(d.id)) {
      throw new DomainHttpError(400, `Entregable duplicado: ${d.id}.`);
    }
    delivIds.add(d.id);
    if (d.due_date < draft.start_date || d.due_date > draft.target_date) {
      throw new DomainHttpError(
        400,
        `La fecha del entregable ${d.id} debe estar entre el inicio y el objetivo del proyecto.`,
      );
    }
    const critIds = new Set<string>();
    for (const c of d.criteria) {
      if (critIds.has(c.id)) {
        throw new DomainHttpError(
          400,
          `Criterio duplicado ${c.id} en entregable ${d.id}.`,
        );
      }
      critIds.add(c.id);
    }
  }
}

export function validateActivityState(
  activity: ResultsActivity,
  commitment: ResultsCommitment,
): void {
  if (activity.forecast_due < activity.forecast_start) {
    throw new DomainHttpError(
      400,
      "La fecha fin prevista no puede ser anterior al inicio previsto.",
    );
  }
  const deliverableExists = commitment.deliverables.some(
    (d) => d.id === activity.deliverable_id,
  );
  if (!deliverableExists) {
    throw new DomainHttpError(
      400,
      "La actividad debe pertenecer a un entregable del compromiso vigente.",
    );
  }
  if (!commitment.engineer_ids.includes(activity.responsible_id)) {
    throw new DomainHttpError(
      400,
      "El responsable debe estar asignado en el compromiso.",
    );
  }
  if (activity.status === "not_started") {
    if (activity.progress !== 0) {
      throw new DomainHttpError(400, "not_started exige avance 0.");
    }
    if (activity.hours_spent !== null && activity.hours_spent > 0) {
      throw new DomainHttpError(
        400,
        "not_started no permite horas invertidas mayores a cero.",
      );
    }
  } else if (activity.status === "done") {
    if (activity.progress !== 100) {
      throw new DomainHttpError(400, "done exige avance 100.");
    }
  } else if (activity.status === "in_progress") {
    if (activity.progress === 100) {
      throw new DomainHttpError(400, "in_progress no puede tener avance 100.");
    }
  }

  const depSet = new Set(activity.dependency_ids);
  if (depSet.size !== activity.dependency_ids.length) {
    throw new DomainHttpError(400, "Dependencias duplicadas en la actividad.");
  }
  if (depSet.has(activity.id)) {
    throw new DomainHttpError(400, "Una actividad no puede depender de sí misma.");
  }
}

/**
 * Valida dependencias fin-inicio y ausencia de ciclos en el grafo de actividades.
 * Devuelve `plan_issues` para inconsistencias de fechas (consultables sin bloquear guardado)
 * y lanza 400 si hay referencias inexistentes o ciclos.
 */
export function validateDependencyGraph(
  activities: ResultsActivity[],
): string[] {
  const byId = new Map(activities.map((a) => [a.id, a]));
  const issues: string[] = [];

  for (const act of activities) {
    for (const depId of act.dependency_ids) {
      const pred = byId.get(depId);
      if (!pred) {
        throw new DomainHttpError(
          400,
          `La dependencia ${depId} de ${act.id} no existe.`,
        );
      }
      if (act.forecast_start < pred.forecast_due) {
        issues.push(
          `${act.id}: inicio previsto (${act.forecast_start}) anterior al fin de ${pred.id} (${pred.forecast_due}).`,
        );
      }
    }
  }

  // DFS cycle detection
  const state = new Map<string, "visiting" | "done">();
  function dfs(id: string) {
    const cur = state.get(id);
    if (cur === "visiting") {
      throw new DomainHttpError(
        400,
        "Las dependencias forman un ciclo; corrige las predecesoras.",
      );
    }
    if (cur === "done") return;
    state.set(id, "visiting");
    const node = byId.get(id)!;
    for (const dep of node.dependency_ids) {
      dfs(dep);
    }
    state.set(id, "done");
  }

  for (const act of activities) {
    dfs(act.id);
  }

  return issues;
}

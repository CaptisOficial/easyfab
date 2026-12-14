"use client";

import { useState } from "react";
import Link from "next/link";
import { Paperclip, CheckCircle2, AlertTriangle, Package } from "lucide-react";
import {
  attachEvidence,
  projectDetail,
  reviewActivity,
  saveActivity,
  type ProjectDetail,
  type SessionUser,
} from "@/lib/api";
import {
  applyPartsScheduleImport,
  attachResultsEvidence,
  downloadPartsScheduleTemplate,
  exportPartsSchedule,
  resultsDetail,
  reviewResultsDeliverable,
  saveResultsActivity,
  saveResultsBlocker,
  saveResultsCommitment,
  setResultsClosure,
  type ResultsDetail,
} from "@/lib/results-api";
import { ConflictError } from "@/lib/transport";
import { ConflictBanner } from "@/components/ConflictBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { useI18n } from "@/lib/i18n";

interface Props {
  user: SessionUser;
  initialLegacy: ProjectDetail;
  initialResults: ResultsDetail;
}

export function ProjectDetailClient({
  user,
  initialLegacy,
  initialResults,
}: Props) {
  const { lang, tError } = useI18n();
  const [legacy, setLegacy] = useState<ProjectDetail>(initialLegacy);
  const [results, setResults] = useState<ResultsDetail>(initialResults);
  const [tab, setTab] = useState<"activities" | "deliverables" | "blockers" | "parts">("activities");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  // Campos rápidos para nueva actividad estándar o DoD
  const [taskTitle, setTaskTitle] = useState("");
  const [startDate, setStartDate] = useState(initialLegacy.project.start_date);
  const [dueDate, setDueDate] = useState(initialLegacy.project.target_date);
  const [gate, setGate] = useState<0 | 25 | 50 | 75 | 100>(0);
  const [hoursSpent, setHoursSpent] = useState<string>("");

  const isDod = Boolean(results.commitment);

  async function reloadAll() {
    setConflictMsg(null);
    setError(null);
    const [l, r] = await Promise.all([
      projectDetail(legacy.project.id),
      resultsDetail(legacy.project.id),
    ]);
    setLegacy(l);
    setResults(r);
  }

  function handleActionError(err: unknown) {
    if (err instanceof ConflictError) {
      setConflictMsg(err.message);
    } else {
      setError(err);
    }
  }

  async function handleSaveLegacyActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const next = await saveActivity({
        id: null,
        expected_revision: null,
        project_id: legacy.project.id,
        wbs: "",
        task_title: taskTitle.trim(),
        start_date: startDate,
        due_date: dueDate,
        milestone_gate: gate,
        at_risk: false,
        hours_spent: hoursSpent ? Number(hoursSpent) : null,
      });
      setLegacy(next);
      setTaskTitle("");
      setHoursSpent("");
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDodActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim() || !results.commitment) return;
    const firstDeliv = results.commitment.deliverables[0];
    if (!firstDeliv) return;
    setBusy(true);
    setError(null);
    try {
      const id = `act_${Date.now().toString(36)}`;
      const next = await saveResultsActivity({
        project_id: results.project.id,
        expected_revision: null,
        activity: {
          id,
          deliverable_id: firstDeliv.id,
          title: taskTitle.trim(),
          responsible_id: user.id,
          forecast_start: startDate,
          forecast_due: dueDate,
          dependency_ids: [],
          status: gate === 100 ? "done" : gate > 0 ? "in_progress" : "not_started",
          progress: gate,
          at_risk: false,
          hours_spent: hoursSpent ? Number(hoursSpent) : null,
          note: null,
        },
      });
      setResults(next);
      setTaskTitle("");
      setHoursSpent("");
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateDod() {
    setBusy(true);
    setError(null);
    try {
      const next = await saveResultsCommitment({
        project_id: legacy.project.id,
        expected_revision: null,
        change_reason: "Activación DoD desde Web",
        legacy_deliverable_id: null,
        commitment: {
          final_outcome: `${legacy.project.name} entregado y validado`,
          scope: `Área ${legacy.project.process_area}`,
          start_date: legacy.project.start_date,
          target_date: legacy.project.target_date,
          engineer_ids: legacy.project.engineer_ids,
          deliverables: [
            {
              id: "deliv_1",
              title: "Entregable principal",
              due_date: legacy.project.target_date,
              criteria: [
                {
                  id: "crit_1",
                  description: "Evidencia técnica y validación Supervisor",
                  evidence_required: true,
                },
              ],
            },
          ],
        },
      });
      setResults(next);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadLegacyEvidence(
    activityId: string,
    revision: string,
    file: File,
  ) {
    setBusy(true);
    setError(null);
    try {
      const next = await attachEvidence({
        project_id: legacy.project.id,
        activity_id: activityId,
        revision,
        file,
      });
      setLegacy(next);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadDodEvidence(
    activityId: string,
    revision: string,
    file: File,
  ) {
    setBusy(true);
    setError(null);
    try {
      const next = await attachResultsEvidence({
        project_id: results.project.id,
        activity_id: activityId,
        expected_revision: revision,
        file,
      });
      setResults(next);
    } catch (err) {
      handleActionError(err);
    } finally {
      setBusy(false);
    }
  }

  const pendingReviewsCount = isDod
    ? results.reviews.filter((r) => r.status === "submitted").length
    : legacy.entries.filter(
        (e) => e.activity.milestone_gate === 100 && !e.activity.supervisor_approved,
      ).length;

  const canCloseDod =
    Boolean(results.commitment) &&
    results.conflicts.length === 0 &&
    !results.closure?.closed;

  const closureDisabledReason = !results.commitment
    ? lang === "es"
      ? "Activa el compromiso DoD primero."
      : "Activate DoD commitment first."
    : results.conflicts.length > 0
      ? lang === "es"
        ? "Existen conflictos concurrentes sin resolver."
        : "Unresolved concurrent conflicts exist."
      : results.closure?.closed
        ? lang === "es"
          ? "El proyecto ya está cerrado."
          : "Project is already closed."
        : null;

  return (
    <div className="space-y-4">
      <div className="work-heading flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">
            <Link href="/projects" className="underline">
              {lang === "es" ? "Proyectos" : "Projects"}
            </Link>{" "}
            / {legacy.project.wbs} · {isDod ? "DoD v1" : "Standard"}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-xl font-extrabold">{legacy.project.name}</h3>
            <StatusBadge status={isDod ? results.project.status : legacy.project.status}>
              {isDod ? results.project.status : legacy.project.status}
            </StatusBadge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isDod && results.capabilities.can_change_commitment && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleActivateDod()}
              className="btn-primary"
            >
              {lang === "es" ? "Activar Modo DoD" : "Activate DoD Mode"}
            </button>
          )}
          {isDod && user.role === "supervisor" && (
            <button
              type="button"
              disabled={busy || !canCloseDod}
              title={closureDisabledReason ?? undefined}
              onClick={async () => {
                setBusy(true);
                try {
                  const next = await setResultsClosure({
                    project_id: results.project.id,
                    expected_revision: results.closure?.revision ?? null,
                    closed: true,
                    confirm_final_outcome: true,
                    comment: "Cierre validado por Supervisor",
                  });
                  setResults(next);
                } catch (err) {
                  handleActionError(err);
                } finally {
                  setBusy(false);
                }
              }}
              className="btn-primary flex items-center gap-1.5"
            >
              <CheckCircle2 size={15} aria-hidden="true" />
              {lang === "es" ? "Validar Cierre DoD" : "Validate DoD Closure"}
            </button>
          )}
        </div>
      </div>

      {closureDisabledReason && isDod && user.role === "supervisor" && (
        <p className="text-xs text-kmx-gray-600">{closureDisabledReason}</p>
      )}

      {conflictMsg && (
        <ConflictBanner
          message={conflictMsg}
          onReload={() => void reloadAll()}
        />
      )}

      {error !== null && (
        <p role="alert" className="border border-kmx-red bg-kmx-red-tint p-3 text-xs text-kmx-red">
          {tError(error)}
        </p>
      )}

      {/* Pestañas: Actividades por defecto para registro diario ágil */}
      <div className="flex gap-1 overflow-x-auto whitespace-nowrap border-b border-kmx-gray-300 text-xs">
        <button
          type="button"
          onClick={() => setTab("activities")}
          className={`border-b-2 px-3 py-2 font-bold ${
            tab === "activities"
              ? "border-kmx-lime text-kmx-carbon"
              : "border-transparent text-kmx-gray-600"
          }`}
        >
          {lang === "es" ? "Actividades" : "Activities"} (
          {isDod ? results.activities.length : legacy.entries.length})
        </button>
        {isDod && (
          <>
            <button
              type="button"
              onClick={() => setTab("deliverables")}
              className={`border-b-2 px-3 py-2 font-bold ${
                tab === "deliverables"
                  ? "border-kmx-lime text-kmx-carbon"
                  : "border-transparent text-kmx-gray-600"
              }`}
            >
              {lang === "es" ? "Entregables & Revisión" : "Deliverables & Review"}
              {pendingReviewsCount > 0 && (
                <span className="ml-1.5 rounded-full bg-kmx-amber-tint px-1.5 py-0.5 text-[10px] text-amber-800">
                  {pendingReviewsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab("blockers")}
              className={`border-b-2 px-3 py-2 font-bold ${
                tab === "blockers"
                  ? "border-kmx-lime text-kmx-carbon"
                  : "border-transparent text-kmx-gray-600"
              }`}
            >
              {lang === "es" ? "Bloqueadores" : "Blockers"} ({results.blockers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("parts")}
              className={`border-b-2 px-3 py-2 font-bold ${
                tab === "parts"
                  ? "border-kmx-lime text-kmx-carbon"
                  : "border-transparent text-kmx-gray-600"
              }`}
            >
              {lang === "es" ? "Programa de Partes" : "Parts Schedule"} (
              {results.parts_schedule?.schedule.parts.length ?? 0})
            </button>
          </>
        )}
      </div>

      {tab === "activities" && (
        <div className="work-grid">
          <section className="space-y-3">
            {isDod ? (
              results.activities.length === 0 ? (
                <div className="empty-state text-xs">
                  {lang === "es"
                    ? "No hay actividades compartidas en este proyecto DoD."
                    : "No shared activities yet."}
                </div>
              ) : (
                results.activities.map((entry) => (
                  <div
                    key={entry.activity.id}
                    className="work-card space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">{entry.activity.title}</span>
                      <span className="rounded-sm bg-kmx-gray-100 px-2 py-0.5 font-mono font-bold">
                        {entry.activity.progress}% · {entry.activity.status}
                      </span>
                    </div>
                    <p className="text-kmx-gray-600">
                      {entry.activity.responsible_id} · {entry.activity.forecast_start} →{" "}
                      {entry.activity.forecast_due}
                    </p>
                    {entry.evidence.length > 0 && (
                      <ul className="space-y-1">
                        {entry.evidence.map((ev) => (
                          <li key={ev.id}>
                            <a
                              href={`/api/v1/attachments/${ev.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold underline hover:text-kmx-lime-hover"
                            >
                              <Paperclip size={12} /> {ev.name} ({Math.ceil(ev.size / 1024)} KB)
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                    {results.capabilities.can_plan_activities && (
                      <label className="action inline-flex cursor-pointer items-center gap-1.5">
                        <Paperclip size={13} />
                        <span>{lang === "es" ? "Adjuntar evidencia" : "Attach evidence"}</span>
                        <input
                          type="file"
                          className="sr-only"
                          accept=".pdf,.png,.jpg,.jpeg"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              void handleUploadDodEvidence(
                                entry.activity.id,
                                entry.revision,
                                f,
                              );
                            }
                          }}
                        />
                      </label>
                    )}
                  </div>
                ))
              )
            ) : legacy.entries.length === 0 ? (
              <div className="empty-state text-xs">
                {lang === "es"
                  ? "No hay actividades registradas aún."
                  : "No activities recorded yet."}
              </div>
            ) : (
              legacy.entries.map((entry) => (
                <div
                  key={entry.activity.id}
                  className="work-card space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">
                      {entry.activity.wbs} · {entry.activity.task_title}
                    </span>
                    <span className="rounded-sm bg-kmx-gray-100 px-2 py-0.5 font-mono font-bold">
                      {entry.activity.milestone_gate}% ·{" "}
                      {entry.activity.supervisor_approved
                        ? lang === "es"
                          ? "Aprobada"
                          : "Approved"
                        : entry.activity.status}
                    </span>
                  </div>
                  <p className="text-kmx-gray-600">
                    {entry.owner_name} · {entry.activity.start_date} →{" "}
                    {entry.activity.due_date}
                  </p>
                  {entry.activity.evidence.length > 0 && (
                    <ul className="space-y-1">
                      {entry.activity.evidence.map((ev) => (
                        <li key={ev.id}>
                          <a
                            href={`/api/v1/attachments/${ev.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold underline hover:text-kmx-lime-hover"
                          >
                            <Paperclip size={12} /> {ev.name}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {legacy.can_edit && entry.owner_id === user.id && (
                      <label className="action inline-flex cursor-pointer items-center gap-1.5">
                        <Paperclip size={13} />
                        <span>{lang === "es" ? "Adjuntar evidencia" : "Attach evidence"}</span>
                        <input
                          type="file"
                          className="sr-only"
                          accept=".pdf,.png,.jpg,.jpeg"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              void handleUploadLegacyEvidence(
                                entry.activity.id,
                                entry.revision,
                                f,
                              );
                            }
                          }}
                        />
                      </label>
                    )}
                    {legacy.can_review &&
                      entry.activity.milestone_gate === 100 &&
                      !entry.activity.supervisor_approved && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const next = await reviewActivity({
                                project_id: legacy.project.id,
                                owner_id: entry.owner_id,
                                activity_id: entry.activity.id,
                                revision: entry.revision,
                                accepted: true,
                                comment: "Aprobado",
                              });
                              setLegacy(next);
                            } catch (err) {
                              handleActionError(err);
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="btn-primary"
                        >
                          {lang === "es" ? "Aprobar 100%" : "Approve 100%"}
                        </button>
                      )}
                  </div>
                </div>
              ))
            )}
          </section>

          {(isDod ? results.capabilities.can_plan_activities : legacy.can_edit) && (
            <form
              onSubmit={isDod ? handleSaveDodActivity : handleSaveLegacyActivity}
              className="work-card space-y-3"
            >
              <h4 className="text-sm font-bold">
                {lang === "es" ? "Registrar Actividad" : "Log Activity"}
              </h4>
              <label className="field">
                {lang === "es" ? "Título de actividad" : "Activity title"}
                <input
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="field">
                  {lang === "es" ? "Inicio" : "Start"}
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </label>
                <label className="field">
                  {lang === "es" ? "Fin" : "Due"}
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="field">
                  {lang === "es" ? "Avance (%)" : "Progress (%)"}
                  <select
                    value={gate}
                    onChange={(e) =>
                      setGate(Number(e.target.value) as 0 | 25 | 50 | 75 | 100)
                    }
                  >
                    <option value={0}>0%</option>
                    <option value={25}>25%</option>
                    <option value={50}>50%</option>
                    <option value={75}>75%</option>
                    <option value={100}>100%</option>
                  </select>
                </label>
                <label className="field">
                  {lang === "es" ? "Horas invertidas" : "Hours spent"}
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={hoursSpent}
                    onChange={(e) => setHoursSpent(e.target.value)}
                  />
                </label>
              </div>
              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy
                  ? lang === "es"
                    ? "Guardando..."
                    : "Saving..."
                  : lang === "es"
                    ? "Guardar actividad"
                    : "Save activity"}
              </button>
            </form>
          )}
        </div>
      )}

      {isDod && tab === "deliverables" && results.commitment && (
        <div className="space-y-3">
          {results.commitment.deliverables.map((deliv) => {
            const rev = results.reviews.find((r) => r.deliverable_id === deliv.id);
            return (
              <div key={deliv.id} className="work-card space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm">{deliv.title}</h4>
                  <span className="font-mono font-bold">
                    {rev?.status ?? "preparing"} · {deliv.due_date}
                  </span>
                </div>
                <ul className="list-disc pl-5 text-kmx-gray-600">
                  {deliv.criteria.map((c) => (
                    <li key={c.id}>{c.description}</li>
                  ))}
                </ul>
                {results.capabilities.can_review_deliverables &&
                  rev?.status === "submitted" && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const next = await reviewResultsDeliverable({
                              project_id: results.project.id,
                              deliverable_id: deliv.id,
                              expected_revision: rev.revision,
                              action: "accept",
                              criteria: [],
                              comment: "Aceptado",
                            });
                            setResults(next);
                          } catch (err) {
                            handleActionError(err);
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="btn-primary"
                      >
                        {lang === "es" ? "Aceptar entregable" : "Accept deliverable"}
                      </button>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}

      {isDod && tab === "blockers" && (
        <div className="space-y-3 text-xs">
          {results.blockers.length === 0 ? (
            <div className="empty-state">
              {lang === "es" ? "Sin bloqueadores reportados." : "No blockers reported."}
            </div>
          ) : (
            results.blockers.map((b) => (
              <div key={b.blocker.id} className="work-card flex items-center justify-between">
                <div>
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle size={14} className="text-kmx-amber" />
                    {b.blocker.reason}
                  </p>
                  <p className="text-kmx-gray-600">{b.blocker.help_needed}</p>
                </div>
                {b.blocker.resolved_at ? (
                  <span className="font-bold text-emerald-700">
                    {lang === "es" ? "Resuelto" : "Resolved"}
                  </span>
                ) : (
                  results.capabilities.can_resolve_blockers && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const next = await saveResultsBlocker({
                            project_id: results.project.id,
                            blocker_id: b.blocker.id,
                            expected_revision: b.revision,
                            activity_id: b.blocker.activity_id,
                            reason: b.blocker.reason,
                            help_needed: b.blocker.help_needed,
                            action: "resolve",
                            comment: "Resuelto",
                          });
                          setResults(next);
                        } catch (err) {
                          handleActionError(err);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="btn-primary"
                    >
                      {lang === "es" ? "Resolver" : "Resolve"}
                    </button>
                  )
                )}
              </div>
            ))
          )}
        </div>
      )}

      {isDod && tab === "parts" && (
        <div className="work-card space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-sm flex items-center gap-1.5">
              <Package size={15} /> {lang === "es" ? "Programa de Partes" : "Parts Schedule"}
            </h4>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="action"
                onClick={async () => {
                  const exp = await downloadPartsScheduleTemplate(results.project.id);
                  const blob = new Blob([exp.content], { type: "text/csv" });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = u;
                  a.download = exp.file_name;
                  a.click();
                  URL.revokeObjectURL(u);
                }}
              >
                {lang === "es" ? "Plantilla CSV" : "CSV Template"}
              </button>
              <button
                type="button"
                className="action"
                onClick={async () => {
                  const exp = await exportPartsSchedule(results.project.id, "csv");
                  const blob = new Blob([exp.content], { type: "text/csv" });
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = u;
                  a.download = exp.file_name;
                  a.click();
                  URL.revokeObjectURL(u);
                }}
              >
                {lang === "es" ? "Exportar CSV" : "Export CSV"}
              </button>
              {results.capabilities.can_manage_parts_schedule && (
                <label className="btn-primary cursor-pointer">
                  {lang === "es" ? "Importar CSV" : "Import CSV"}
                  <input
                    type="file"
                    accept=".csv"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setBusy(true);
                      try {
                        const content = await f.text();
                        const next = await applyPartsScheduleImport({
                          project_id: results.project.id,
                          expected_revision: results.parts_schedule?.revision ?? null,
                          file_name: f.name,
                          format: "csv",
                          content,
                          comment: "Importación CSV",
                        });
                        setResults(next);
                      } catch (err) {
                        handleActionError(err);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                </label>
              )}
            </div>
          </div>
          {results.parts_schedule && results.parts_schedule.schedule.parts.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-kmx-gray-300 bg-kmx-gray-50">
                  <tr>
                    <th className="p-2">Part #</th>
                    <th className="p-2">{lang === "es" ? "Nombre" : "Name"}</th>
                    <th className="p-2">{lang === "es" ? "Modelo" : "Model"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-kmx-gray-300">
                  {results.parts_schedule.schedule.parts.map((part) => (
                    <tr key={part.id}>
                      <td className="p-2 font-mono font-bold">{part.part_number}</td>
                      <td className="p-2">{part.name}</td>
                      <td className="p-2">{part.model}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-kmx-gray-600">
              {lang === "es"
                ? "Sin partes importadas todavía."
                : "No parts imported yet."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

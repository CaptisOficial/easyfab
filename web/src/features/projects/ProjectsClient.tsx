"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  createProject,
  deleteProject,
  projectsOverview,
  reorderProjects,
  type ProjectsOverview,
  type SessionUser,
} from "@/lib/api";
import { newProjectSchema } from "@/lib/schemas/core";
import { ConflictBanner } from "@/components/ConflictBanner";
import { ModalDialog } from "@/components/ModalDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { useI18n } from "@/lib/i18n";

interface Props {
  user: SessionUser;
  initialOverview: ProjectsOverview;
}

export function ProjectsClient({ user, initialOverview }: Props) {
  const { lang, tError } = useI18n();
  const [overview, setOverview] = useState<ProjectsOverview>(initialOverview);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [wbs, setWbs] = useState("");
  const [name, setName] = useState("");
  const [processArea, setProcessArea] = useState("");
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [targetDate, setTargetDate] = useState(() =>
    new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
  );
  const [selectedEngineers, setSelectedEngineers] = useState<string[]>([]);

  async function refresh() {
    setError(null);
    const next = await projectsOverview();
    setOverview(next);
  }

  function toggleEngineer(id: string) {
    setSelectedEngineers((prev) =>
      prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id],
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const parsed = newProjectSchema.safeParse({
      wbs,
      name,
      process_area: processArea,
      engineer_ids: selectedEngineers,
      start_date: startDate,
      target_date: targetDate,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Datos inválidos.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await createProject(parsed.data);
      setShowCreate(false);
      setWbs("");
      setName("");
      setProcessArea("");
      setSelectedEngineers([]);
      await refresh();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= overview.projects.length) return;
    const ids = overview.projects.map((p) => p.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved!);
    setBusy(true);
    setError(null);
    try {
      const next = await reorderProjects(ids);
      setOverview(next);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(projectId: string) {
    setBusy(true);
    setError(null);
    try {
      const next = await deleteProject(projectId);
      setOverview(next);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="work-heading flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">
            10.FAB · {lang === "es" ? "Cronograma Operativo" : "Operational Schedule"}
          </p>
          <h3 className="text-xl font-extrabold">
            {lang === "es" ? "Proyectos" : "Projects"}
          </h3>
        </div>
        {overview.can_create ? (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary flex items-center gap-1.5"
          >
            <Plus size={16} aria-hidden="true" />
            {lang === "es" ? "Nuevo Proyecto" : "New Project"}
          </button>
        ) : (
          <span className="border border-kmx-gray-300 bg-white px-3 py-1.5 text-xs text-kmx-gray-600">
            {overview.write_message}
          </span>
        )}
      </div>

      {error !== null && (
        <ConflictBanner
          message={tError(error)}
          onReload={() => void refresh()}
        />
      )}

      <div className="border border-kmx-gray-300 bg-white overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-kmx-gray-300 bg-kmx-carbon text-white">
            <tr>
              <th className="px-3 py-2.5">{lang === "es" ? "Prioridad" : "Priority"}</th>
              <th className="px-3 py-2.5">WBS</th>
              <th className="px-4 py-2.5">{lang === "es" ? "Proyecto" : "Project"}</th>
              <th className="px-3 py-2.5">{lang === "es" ? "Área" : "Area"}</th>
              <th className="px-3 py-2.5">{lang === "es" ? "Responsables" : "Engineers"}</th>
              <th className="px-3 py-2.5">{lang === "es" ? "Inicio / Meta" : "Start / Target"}</th>
              <th className="px-3 py-2.5">{lang === "es" ? "Estado" : "Status"}</th>
              <th className="px-3 py-2.5 text-right">{lang === "es" ? "Acciones" : "Actions"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-kmx-gray-300">
            {overview.projects.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-kmx-gray-600">
                  {lang === "es"
                    ? "No hay proyectos en el espacio."
                    : "No projects yet."}
                </td>
              </tr>
            ) : (
              overview.projects.map((p, idx) => (
                <tr key={p.id} className="hover:bg-kmx-gray-50">
                  <td className="px-3 py-2.5 font-bold tabular-nums">
                    #{p.priority ?? idx + 1}
                  </td>
                  <td className="px-3 py-2.5 font-mono">{p.wbs}</td>
                  <td className="px-4 py-2.5 font-semibold">
                    <Link
                      href={`/projects/${p.id}`}
                      className="underline hover:text-kmx-lime-hover"
                    >
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">{p.process_area}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {p.engineer_ids.map((eid) => (
                        <span
                          key={eid}
                          className="rounded-sm border border-kmx-gray-300 bg-kmx-gray-100 px-1.5 py-0.5 font-mono"
                        >
                          {eid}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 tabular-nums text-kmx-gray-600">
                    {p.start_date} → {p.target_date}
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={p.status}>{p.status}</StatusBadge>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/projects/${p.id}`}
                        className="action px-2 py-1 text-xs font-semibold"
                      >
                        {lang === "es" ? "Abrir" : "Open"}
                      </Link>
                      {user.role === "supervisor" && (
                        <>
                          <button
                            type="button"
                            disabled={busy || idx === 0}
                            onClick={() => void handleMove(idx, -1)}
                            title={lang === "es" ? "Subir prioridad" : "Move up"}
                            className="action p-1"
                          >
                            <ArrowUp size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || idx === overview.projects.length - 1}
                            onClick={() => void handleMove(idx, 1)}
                            title={lang === "es" ? "Bajar prioridad" : "Move down"}
                            className="action p-1"
                          >
                            <ArrowDown size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(p.id)}
                            title={lang === "es" ? "Eliminar proyecto" : "Delete project"}
                            className="action p-1 text-kmx-red"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ModalDialog
        open={showCreate}
        title={lang === "es" ? "Nuevo Proyecto" : "New Project"}
        onClose={() => setShowCreate(false)}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field">
              WBS
              <input
                required
                value={wbs}
                onChange={(e) => setWbs(e.target.value)}
                placeholder="WBS-120"
              />
            </label>
            <label className="field">
              {lang === "es" ? "Área de proceso" : "Process area"}
              <input
                required
                value={processArea}
                onChange={(e) => setProcessArea(e.target.value)}
                placeholder="Stamping / Welding"
              />
            </label>
            <label className="field sm:col-span-2">
              {lang === "es" ? "Nombre del proyecto" : "Project name"}
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="field">
              {lang === "es" ? "Fecha inicio" : "Start date"}
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>
            <label className="field">
              {lang === "es" ? "Fecha objetivo" : "Target date"}
              <input
                type="date"
                required
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </label>
          </div>
          <div className="space-y-1.5 text-xs">
            <span className="font-semibold block">
              {lang === "es" ? "Ingenieros responsables" : "Assigned engineers"}
            </span>
            <div className="flex flex-wrap gap-2">
              {overview.leads.map((lead) => (
                <label
                  key={lead.id}
                  className="flex items-center gap-1.5 border border-kmx-gray-300 px-2.5 py-1.5"
                >
                  <input
                    type="checkbox"
                    checked={selectedEngineers.includes(lead.id)}
                    onChange={() => toggleEngineer(lead.id)}
                  />
                  <span>
                    {lead.name} ({lead.id})
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="action"
            >
              {lang === "es" ? "Cancelar" : "Cancel"}
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy
                ? lang === "es"
                  ? "Guardando..."
                  : "Saving..."
                : lang === "es"
                  ? "Crear Proyecto"
                  : "Create Project"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

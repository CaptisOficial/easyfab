"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Calendar } from "lucide-react";
import {
  exportWeekly,
  incidentsOverview,
  projectsOverview,
  type IncidentsOverview,
  type ProjectsOverview,
  type SessionUser,
} from "@/lib/api";
import { ConflictBanner } from "@/components/ConflictBanner";
import { StatusBadge } from "@/components/StatusBadge";
import { useI18n } from "@/lib/i18n";

interface Props {
  user: SessionUser;
  initialProjects: ProjectsOverview;
  initialIncidents: IncidentsOverview;
}

export function WeeklyReportClient({
  user,
  initialProjects,
  initialIncidents,
}: Props) {
  const { lang, tError } = useI18n();
  const [reportingDate, setReportingDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [projects] = useState<ProjectsOverview>(initialProjects);
  const [incidents] = useState<IncidentsOverview>(initialIncidents);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    // Refresca si se requiere al cambiar fecha en futuras extensiones
  }, [reportingDate]);

  const canExport = user.role === "admin" || user.role === "supervisor";
  const activeProjects = projects.projects.filter(
    (p) => p.status === "In Progress" || p.status === "Not Started",
  ).length;
  const completedProjects = projects.projects.filter(
    (p) => p.status === "Completed",
  ).length;

  const openIncidents = incidents.records.filter((r) =>
    r.leaves.some((l) => l.issue.status !== "Resolved"),
  );
  const downtimeTotal = openIncidents.reduce(
    (sum, r) => sum + (r.leaves[0]?.issue.downtime_hours ?? 0),
    0,
  );

  async function handleExport() {
    setExporting(true);
    setError(null);
    try {
      const res = await exportWeekly(reportingDate);
      const url = URL.createObjectURL(res.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename ?? `KMX-FW-${reportingDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="work-heading flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">10.FAB · {lang === "es" ? "Consolidado Semanal" : "Weekly Rollup"}</p>
          <h3 className="text-xl font-extrabold">
            {lang === "es"
              ? "Reporte Semanal de Ingeniería"
              : "Engineering Weekly Report"}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-semibold">
            <Calendar size={14} aria-hidden="true" />
            <input
              type="date"
              value={reportingDate}
              onChange={(e) => setReportingDate(e.target.value)}
              className="rounded-sm border border-kmx-gray-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </label>
          {canExport && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="btn-primary flex items-center gap-2"
            >
              <Download size={15} aria-hidden="true" />
              {exporting
                ? lang === "es"
                  ? "Generando .xlsx..."
                  : "Generating .xlsx..."
                : lang === "es"
                  ? "Exportar .xlsx"
                  : "Export .xlsx"}
            </button>
          )}
        </div>
      </div>

      {error !== null && (
        <ConflictBanner
          message={tError(error)}
          onReload={() => window.location.reload()}
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="work-card">
          <p className="text-xs font-semibold text-kmx-gray-600">
            {lang === "es" ? "Proyectos Activos" : "Active Projects"}
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">
            {activeProjects}
          </p>
          <p className="mt-1 text-xs text-kmx-gray-600">
            {projects.projects.length}{" "}
            {lang === "es" ? "totales en cartera" : "total in portfolio"}
          </p>
        </div>
        <div className="work-card">
          <p className="text-xs font-semibold text-kmx-gray-600">
            {lang === "es" ? "Proyectos Completados" : "Completed Projects"}
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">
            {completedProjects}
          </p>
          <p className="mt-1 text-xs text-kmx-gray-600">
            {lang === "es" ? "Validados" : "Validated"}
          </p>
        </div>
        <div className="work-card">
          <p className="text-xs font-semibold text-kmx-gray-600">
            {lang === "es" ? "Incidencias Abiertas" : "Open Incidents"}
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-kmx-red">
            {openIncidents.length}
          </p>
          <p className="mt-1 text-xs text-kmx-gray-600">
            {downtimeTotal.toFixed(1)} h {lang === "es" ? "paro" : "downtime"}
          </p>
        </div>
        <div className="work-card">
          <p className="text-xs font-semibold text-kmx-gray-600">
            {lang === "es" ? "Ingenieros Activos" : "Active Engineers"}
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">
            {projects.leads.length}
          </p>
          <p className="mt-1 text-xs text-kmx-gray-600">10.FAB</p>
        </div>
      </div>

      <section className="border border-kmx-gray-300 bg-white">
        <div className="flex items-center justify-between border-b border-kmx-gray-300 px-4 py-3">
          <h4 className="text-sm font-bold">
            {lang === "es" ? "Resumen por Proyecto" : "Project Summary"}
          </h4>
          <Link
            href="/projects"
            className="text-xs font-bold text-kmx-lime-hover hover:underline"
          >
            {lang === "es" ? "Abrir Cronograma →" : "Open Schedule →"}
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-kmx-gray-300 bg-kmx-gray-50 text-kmx-gray-600">
              <tr>
                <th className="px-4 py-2.5">WBS / {lang === "es" ? "Proyecto" : "Project"}</th>
                <th className="px-3 py-2.5">{lang === "es" ? "Área" : "Area"}</th>
                <th className="px-3 py-2.5">{lang === "es" ? "Fechas" : "Dates"}</th>
                <th className="px-3 py-2.5">{lang === "es" ? "Estado" : "Status"}</th>
                <th className="px-3 py-2.5 text-right">{lang === "es" ? "Acción" : "Action"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kmx-gray-300">
              {projects.projects.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-kmx-gray-600">
                    {lang === "es"
                      ? "No hay proyectos registrados todavía."
                      : "No projects registered yet."}
                  </td>
                </tr>
              ) : (
                projects.projects.map((p) => (
                  <tr key={p.id} className="hover:bg-kmx-gray-50">
                    <td className="px-4 py-2.5 font-semibold">
                      {p.wbs} · {p.name}
                    </td>
                    <td className="px-3 py-2.5">{p.process_area}</td>
                    <td className="px-3 py-2.5 tabular-nums text-kmx-gray-600">
                      {p.start_date} → {p.target_date}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={p.status}>{p.status}</StatusBadge>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Link
                        href={`/projects/${p.id}`}
                        className="font-bold underline hover:text-kmx-lime-hover"
                      >
                        {lang === "es" ? "Abrir" : "Open"}
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

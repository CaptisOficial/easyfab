"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import {
  requestId,
  saveIncident,
  type IncidentsOverview,
} from "@/lib/api";
import { ModalDialog } from "@/components/ModalDialog";
import { StatusBadge } from "@/components/StatusBadge";
import { useI18n } from "@/lib/i18n";

interface Props {
  initialOverview: IncidentsOverview;
}

export function IncidentsClient({ initialOverview }: Props) {
  const { lang, tError } = useI18n();
  const [overview, setOverview] = useState<IncidentsOverview>(initialOverview);
  const [openModal, setOpenModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [partNumber, setPartNumber] = useState("");
  const [description, setDescription] = useState("");
  const [machineStation, setMachineStation] = useState("");
  const [occurrenceDate, setOccurrenceDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [targetDueDate, setTargetDueDate] = useState(() =>
    new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
  );
  const [downtimeHours, setDowntimeHours] = useState("0");
  const [scrapPieces, setScrapPieces] = useState("0");
  const [impactLevel, setImpactLevel] = useState("Medium");
  const [containment, setContainment] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const next = await saveIncident({
        request_id: requestId(),
        issue_id: null,
        supersedes: [],
        issue: {
          part_number: partNumber.trim(),
          description: description.trim(),
          machine_station: machineStation.trim(),
          occurrence_date: occurrenceDate,
          target_due_date: targetDueDate,
          downtime_hours: Number(downtimeHours) || 0,
          scrap_pieces: Math.max(0, Math.trunc(Number(scrapPieces) || 0)),
          impact_level: impactLevel,
          status: "Open",
          root_cause_containment: containment.trim(),
          failure_type_id: null,
        },
      });
      setOverview(next);
      setOpenModal(false);
      setPartNumber("");
      setDescription("");
      setMachineStation("");
      setContainment("");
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
          <p className="eyebrow">Append-Only · PostgreSQL</p>
          <h3 className="text-xl font-extrabold">
            {lang === "es" ? "Incidencias de Línea 10.FAB" : "10.FAB Line Incidents"}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setOpenModal(true)}
          className="btn-primary flex items-center gap-1.5"
        >
          <Plus size={15} aria-hidden="true" />
          {lang === "es" ? "Nueva Incidencia" : "New Incident"}
        </button>
      </div>

      {error !== null && (
        <p role="alert" className="border border-kmx-red bg-kmx-red-tint p-3 text-xs text-kmx-red">
          {tError(error)}
        </p>
      )}

      <div className="border border-kmx-gray-300 bg-white overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-kmx-gray-300 bg-kmx-gray-50 text-kmx-gray-600">
            <tr>
              <th className="p-3">Part #</th>
              <th className="p-3">{lang === "es" ? "Descripción" : "Description"}</th>
              <th className="p-3">{lang === "es" ? "Estación" : "Station"}</th>
              <th className="p-3">{lang === "es" ? "Paro (h)" : "Downtime"}</th>
              <th className="p-3">Scrap</th>
              <th className="p-3">{lang === "es" ? "Estado" : "Status"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-kmx-gray-300">
            {overview.records.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-kmx-gray-600">
                  {lang === "es"
                    ? "Sin incidencias registradas."
                    : "No incidents recorded."}
                </td>
              </tr>
            ) : (
              overview.records.map((rec) => {
                const leaf = rec.leaves[0];
                if (!leaf) return null;
                return (
                  <tr key={rec.issue_id} className="hover:bg-kmx-gray-50">
                    <td className="p-3 font-mono font-bold">{leaf.issue.part_number}</td>
                    <td className="p-3">{leaf.issue.description}</td>
                    <td className="p-3">{leaf.issue.machine_station}</td>
                    <td className="p-3 tabular-nums">{leaf.issue.downtime_hours}</td>
                    <td className="p-3 tabular-nums">{leaf.issue.scrap_pieces}</td>
                    <td className="p-3">
                      <StatusBadge status={leaf.issue.status}>{leaf.issue.status}</StatusBadge>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <ModalDialog
        open={openModal}
        title={lang === "es" ? "Registrar Incidencia" : "Log Incident"}
        onClose={() => setOpenModal(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field">
              Part #
              <input
                required
                value={partNumber}
                onChange={(e) => setPartNumber(e.target.value)}
              />
            </label>
            <label className="field">
              {lang === "es" ? "Estación / Máquina" : "Station / Machine"}
              <input
                required
                value={machineStation}
                onChange={(e) => setMachineStation(e.target.value)}
              />
            </label>
            <label className="field sm:col-span-2">
              {lang === "es" ? "Descripción" : "Description"}
              <input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <label className="field">
              {lang === "es" ? "Ocurrencia" : "Occurrence"}
              <input
                type="date"
                required
                value={occurrenceDate}
                onChange={(e) => setOccurrenceDate(e.target.value)}
              />
            </label>
            <label className="field">
              {lang === "es" ? "Compromiso" : "Target date"}
              <input
                type="date"
                value={targetDueDate}
                onChange={(e) => setTargetDueDate(e.target.value)}
              />
            </label>
            <label className="field">
              {lang === "es" ? "Horas paro" : "Downtime (h)"}
              <input
                type="number"
                min="0"
                step="0.5"
                value={downtimeHours}
                onChange={(e) => setDowntimeHours(e.target.value)}
              />
            </label>
            <label className="field">
              Scrap
              <input
                type="number"
                min="0"
                value={scrapPieces}
                onChange={(e) => setScrapPieces(e.target.value)}
              />
            </label>
            <label className="field">
              {lang === "es" ? "Impacto" : "Impact"}
              <select
                value={impactLevel}
                onChange={(e) => setImpactLevel(e.target.value)}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </label>
            <label className="field sm:col-span-2">
              {lang === "es" ? "Causa raíz / contención" : "Root cause / containment"}
              <textarea
                value={containment}
                onChange={(e) => setContainment(e.target.value)}
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpenModal(false)}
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
                  ? "Guardar Incidencia"
                  : "Save Incident"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

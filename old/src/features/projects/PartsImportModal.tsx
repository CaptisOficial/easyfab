import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  applyPartsScheduleImport,
  previewPartsScheduleImport,
  type OperationsPartsSchedulePreview,
  type ResultsDetail,
} from "../../lib/results-api";
import { useI18n } from "../../lib/i18n";
import { ResultsModal } from "./ResultsWorkModal";

function detectFormat(fileName: string): "json" | "csv" {
  return fileName.toLowerCase().endsWith(".csv") ? "csv" : "json";
}

export function PartsImportModal({
  projectId,
  expectedRevision,
  onApplied,
  onClose,
}: {
  projectId: string;
  expectedRevision: string | null;
  onApplied: (detail: ResultsDetail, wasNoop: boolean) => void;
  onClose: () => void;
}) {
  const { t, tError } = useI18n();
  const [fileName, setFileName] = useState("");
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [content, setContent] = useState("");
  const [comment, setComment] = useState("");
  const [preview, setPreview] = useState<OperationsPartsSchedulePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<"idle" | "previewing" | "applying">("idle");
  const [error, setError] = useState("");

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const nextFormat = detectFormat(file.name);
    setFileName(file.name);
    setFormat(nextFormat);
    setPreview(null);
    setError("");
    setBusy(true);
    setPhase("previewing");
    try {
      const text = await file.text();
      setContent(text);
      const result = await previewPartsScheduleImport({
        project_id: projectId,
        expected_revision: expectedRevision,
        file_name: file.name,
        format: nextFormat,
        content: text,
        comment: "",
      });
      setPreview(result);
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
      setPhase("idle");
    }
  }

  async function handleApply(event: FormEvent) {
    event.preventDefault();
    if (!preview || !preview.can_apply || preview.conflicts.length > 0 || preview.is_noop || busy) {
      return;
    }
    setBusy(true);
    setPhase("applying");
    setError("");
    try {
      const detail = await applyPartsScheduleImport({
        project_id: projectId,
        expected_revision: expectedRevision,
        file_name: fileName,
        format,
        content,
        comment: comment.trim(),
      });
      onApplied(detail, false);
    } catch (e) {
      setError(tError(e));
    } finally {
      setBusy(false);
      setPhase("idle");
    }
  }

  const hasConflicts = (preview?.conflicts.length ?? 0) > 0;
  const canApply = Boolean(preview && preview.can_apply && !hasConflicts && !preview.is_noop && !busy);
  const nonUnchanged = preview?.changes.filter(c => c.status !== "unchanged") ?? [];

  return (
    <ResultsModal title={t("parts.import.title")} busy={busy} wide onClose={onClose}>
      <form onSubmit={handleApply} className="space-y-4">
        {error && <p role="alert" className="results-error">{error}</p>}

        <label className="field">
          <span>{t("parts.import.fileLabel")}</span>
          <input
            type="file"
            accept=".json,.csv,application/json,text/csv"
            disabled={busy}
            onChange={e => void handleFileChange(e)}
          />
          <span className="results-help">{t("parts.import.fileHelp")}</span>
        </label>

        {phase === "previewing" && (
          <p role="status" className="results-help">{t("parts.import.analyzing")}</p>
        )}

        {preview && (
          <div className="space-y-3">
            <div className="results-metrics" aria-label={t("parts.import.title")}>
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.totalParts")}</span>
                <strong className="tabular-nums">{preview.total_parts}</strong>
              </div>
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.withDates")}</span>
                <strong className="tabular-nums">{preview.parts_with_dates}</strong>
              </div>
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.validDates")}</span>
                <strong className="tabular-nums">{preview.valid_dates}</strong>
              </div>
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.withPhotos")}</span>
                <strong className="tabular-nums">{preview.parts_with_photos}</strong>
              </div>
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.emptyCells")}</span>
                <strong className="tabular-nums">{preview.empty_date_cells}</strong>
              </div>
            </div>

            <div className="results-metrics">
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.added")}</span>
                <strong className="tabular-nums">{preview.added}</strong>
              </div>
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.updated")}</span>
                <strong className="tabular-nums">{preview.updated}</strong>
              </div>
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.unchanged")}</span>
                <strong className="tabular-nums">{preview.unchanged}</strong>
              </div>
              <div className="results-metric">
                <span className="results-eyebrow">{t("parts.import.removed")}</span>
                <strong className="tabular-nums">{preview.removed}</strong>
              </div>
              <div className={`results-metric ${hasConflicts ? "parts-metric-conflict" : ""}`}>
                <span className="results-eyebrow">{t("parts.import.conflicts")}</span>
                <strong className="tabular-nums">{preview.conflicts.length}</strong>
              </div>
            </div>

            {hasConflicts && (
              <div role="alert" className="results-warning parts-import-conflicts">
                <strong>{t("parts.import.conflictsBlocked")}</strong>
                <ul className="mt-2 space-y-1 list-disc pl-5 text-xs">
                  {preview.conflicts.map((conflict, idx) => (
                    <li key={idx}>
                      {conflict.source_row != null ? `[${t("parts.detail.sourceRow", { row: conflict.source_row })}] ` : ""}
                      {conflict.part_number ? `${conflict.part_number} · ` : ""}
                      {conflict.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.is_noop && !hasConflicts && (
              <p role="status" className="results-notice">{t("parts.import.noopNotice")}</p>
            )}

            {preview.warnings.length > 0 && (
              <details className="results-panel">
                <summary>{t("parts.import.warningsSummary", { count: preview.warnings.length })}</summary>
                <ul className="mt-2 space-y-1 list-disc pl-5 text-xs">
                  {preview.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </details>
            )}

            {nonUnchanged.length > 0 && (
              <details className="results-panel" open={nonUnchanged.length <= 10}>
                <summary>{t("parts.import.changesSummary", { count: nonUnchanged.length })}</summary>
                <div className="results-table-scroll mt-2">
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th>{t("common.status")}</th>
                        <th>{t("parts.detail.partNumber")}</th>
                        <th>{t("parts.detail.partName")}</th>
                        <th>{t("results.historyCol.detail")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nonUnchanged.map(change => (
                        <tr key={`${change.status}-${change.part_id}`}>
                          <td>
                            <span className={`results-state ${change.status === "removed" ? "is-risk" : change.status === "added" ? "is-done" : ""}`}>
                              {change.status === "added"
                                ? t("parts.import.statusAdded")
                                : change.status === "updated"
                                  ? t("parts.import.statusUpdated")
                                  : t("parts.import.statusRemoved")}
                            </span>
                          </td>
                          <td className="tabular-nums">{change.part_number || "—"}</td>
                          <td>{change.name || "—"}</td>
                          <td className="text-xs">{change.changed_fields.join(", ") || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}

            {!hasConflicts && !preview.is_noop && (
              <label className="field">
                <span>{t("parts.import.commentLabel")}</span>
                <input
                  type="text"
                  disabled={busy}
                  placeholder={t("parts.import.commentPlaceholder")}
                  value={comment}
                  onChange={e => setComment(e.target.value)}
                />
              </label>
            )}
          </div>
        )}

        <div className="results-modal-sticky-actions">
          <button type="button" className="action" disabled={busy} onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn-primary" disabled={!canApply}>
            {phase === "applying" ? t("parts.import.applying") : t("parts.import.applyBtn")}
          </button>
        </div>
      </form>
    </ResultsModal>
  );
}

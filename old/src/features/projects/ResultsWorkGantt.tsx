import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Info,
  Target,
  Upload,
} from "lucide-react";
import {
  downloadPartsScheduleTemplate,
  exportPartsSchedule,
  type OperationsActivityEntry,
  type OperationsPartsScheduleEntry,
  type OperationsReviewEntry,
  type ResultsDeliverable,
  type ResultsPartScheduleItem,
} from "../../lib/results-api";
import { toInitials } from "./compactLabels";
import { GanttTooltip, type GanttTooltipData } from "./GanttTooltip";
import { activitiesToPartEvents, PartDetailModal, PartThumbnail } from "./PartDetailModal";
import { clearPartPhotoCache } from "./partPhotoCache";
import { localeForLang, useI18n } from "../../lib/i18n";
import {
  DeliverableActions,
  getActivityStatusLabel,
  groupDeliverables,
} from "./deliverableView";
import {
  buildIsoWeekRange,
  isoWeekMonday,
  parseCivilDay,
  todayKey,
} from "./timeline";

export type GanttViewScope = "all" | "deliverables_only";

function triggerFileDownload(fileName: string, content: string, format: "json" | "csv"): void {
  const mime = format === "csv" ? "text/csv;charset=utf-8" : "application/json;charset=utf-8";
  const blob = new Blob([content], { type: mime });
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface ActiveTooltip {
  id: string;
  anchorLeftPct: number;
  placement: "top" | "bottom";
  data: GanttTooltipData;
}

export interface ResultsGanttProps {
  projectId?: string;
  entries: OperationsActivityEntry[];
  deliverables?: ResultsDeliverable[];
  reviews?: OperationsReviewEntry[];
  projectStart?: string;
  projectTarget?: string;
  canPlan?: boolean;
  partsSchedule?: OperationsPartsScheduleEntry | null;
  canManageParts?: boolean;
  closed?: boolean;
  hasPartsConflict?: boolean;
  busy?: boolean;
  onOpenPartsImport?: () => void;
  onUpdateActivity?: (entry: OperationsActivityEntry) => void;
  onRegisterDeliverableProgress?: (deliverable: ResultsDeliverable) => void;
}

export function ResultsGantt({
  projectId = "",
  entries,
  deliverables = [],
  reviews = [],
  projectStart = "",
  projectTarget = "",
  canPlan = false,
  partsSchedule = null,
  canManageParts = false,
  closed = false,
  hasPartsConflict = false,
  busy = false,
  onOpenPartsImport,
  onUpdateActivity,
  onRegisterDeliverableProgress,
}: ResultsGanttProps) {
  const { lang, t, pick, tError } = useI18n();
  const locale = localeForLang(lang);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [viewScope, setViewScope] = useState<GanttViewScope>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [tooltip, setTooltip] = useState<ActiveTooltip | null>(null);
  const [showLegend, setShowLegend] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [spanWeeks, setSpanWeeks] = useState<number>(13);
  const [startWeekIdx, setStartWeekIdx] = useState<number>(0);
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [selectedPart, setSelectedPart] = useState<{
    part: ResultsPartScheduleItem;
    activities: OperationsActivityEntry[];
  } | null>(null);

  useEffect(() => {
    if (!projectId) return;
    return () => clearPartPhotoCache(projectId);
  }, [projectId]);

  const schedule = partsSchedule?.schedule ?? null;
  const totalParts = schedule?.parts.length ?? 0;

  const partsById = useMemo(
    () => new Map((schedule?.parts ?? []).map(p => [p.id, p])),
    [schedule],
  );

  const allValidDays = useMemo(() => {
    const days: number[] = [];
    for (const e of entries) {
      const s = parseCivilDay(e.activity.forecast_start);
      const f = parseCivilDay(e.activity.forecast_due);
      if (s !== null) days.push(s);
      if (f !== null) days.push(f);
    }
    for (const d of deliverables) {
      const due = parseCivilDay(d.due_date);
      if (due !== null) days.push(due);
    }
    const ps = parseCivilDay(projectStart);
    const pt = parseCivilDay(projectTarget);
    if (ps !== null) days.push(ps);
    if (pt !== null) days.push(pt);
    return days;
  }, [entries, deliverables, projectStart, projectTarget]);

  const allWeeks = useMemo(() => {
    if (!allValidDays.length) return [];
    return buildIsoWeekRange(Math.min(...allValidDays), Math.max(...allValidDays), locale);
  }, [allValidDays, locale]);

  const todayIso = todayKey();
  const todayDay = parseCivilDay(todayIso);
  const currentWeekMonday = todayDay !== null ? isoWeekMonday(todayDay) : null;

  const defaultStartIdx = useMemo(() => {
    if (!allWeeks.length) return 0;
    if (allWeeks.length <= 13) return 0;
    if (currentWeekMonday !== null) {
      const idx = allWeeks.findIndex(w => w.mondayDay === currentWeekMonday);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [allWeeks, currentWeekMonday]);

  useEffect(() => {
    setStartWeekIdx(defaultStartIdx);
  }, [defaultStartIdx, partsSchedule?.revision]);

  const clampedStart = allWeeks.length ? Math.min(startWeekIdx, allWeeks.length - 1) : 0;
  const visibleWeeks = useMemo(() => {
    if (!allWeeks.length) return [];
    if (spanWeeks === 0 || allWeeks.length <= spanWeeks) return allWeeks;
    return allWeeks.slice(clampedStart, clampedStart + spanWeeks);
  }, [allWeeks, clampedStart, spanWeeks]);

  const winStart = visibleWeeks[0]?.mondayDay ?? 0;
  const winEnd = visibleWeeks.length ? visibleWeeks[visibleWeeks.length - 1].sundayDay : 0;
  const winDays = Math.max(1, visibleWeeks.length * 7);

  const todayLeftPct =
    todayDay !== null && visibleWeeks.length > 0 && todayDay >= winStart && todayDay <= winEnd
      ? ((todayDay - winStart + 0.5) / winDays) * 100
      : null;

  const deliverableGroups = useMemo(
    () => groupDeliverables(entries, deliverables, reviews, undefined, winStart, winEnd),
    [entries, deliverables, reviews, winStart, winEnd],
  );

  const filteredDeliverableGroups = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase();
    if (!q) return deliverableGroups;
    return deliverableGroups.filter(group => {
      const d = group.deliverable;
      const part = partsById.get(d.id);
      const haystack = [
        pick(d.title),
        part?.part_number ?? "",
        part ? pick(part.name) : "",
        part?.model ?? "",
        ...(part?.attributes.map(a => a.value) ?? []),
        ...group.activities.flatMap(e => [pick(e.activity.title), e.activity.responsible_id]),
      ]
        .join(" ")
        .toLocaleLowerCase();
      return haystack.includes(q);
    });
  }, [deliverableGroups, searchQuery, partsById, pick]);

  const knownDeliverableIds = useMemo(() => new Set(deliverables.map(d => d.id)), [deliverables]);
  const orphanActivities = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase();
    return entries.filter(e => {
      if (knownDeliverableIds.has(e.activity.deliverable_id)) return false;
      if (!q) return true;
      return `${pick(e.activity.title)} ${e.activity.responsible_id}`.toLocaleLowerCase().includes(q);
    });
  }, [entries, knownDeliverableIds, searchQuery, pick]);

  const showImportParts = Boolean(canManageParts && !closed && !hasPartsConflict && onOpenPartsImport);
  const collapsePartsByDefault = deliverables.length > 10;

  async function handleDownloadTemplate() {
    if (!projectId || exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const result = await downloadPartsScheduleTemplate(projectId);
      triggerFileDownload(result.file_name, result.content, result.format);
    } catch (e) {
      setExportError(tError(e));
    } finally {
      setExporting(false);
    }
  }

  async function handleExport(format: "csv" | "json") {
    if (!projectId || exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const result = await exportPartsSchedule(projectId, format, format === "json");
      triggerFileDownload(result.file_name, result.content, result.format);
    } catch (e) {
      setExportError(tError(e));
    } finally {
      setExporting(false);
    }
  }

  function isDeliverableCollapsed(id: string): boolean {
    if (viewScope !== "all") return true;
    const explicit = collapsed[id];
    if (explicit !== undefined) return explicit;
    return collapsePartsByDefault && partsById.has(id);
  }

  function toggleDeliverable(id: string) {
    setCollapsed(prev => {
      const current = prev[id] ?? (collapsePartsByDefault && partsById.has(id));
      return { ...prev, [id]: !current };
    });
  }

  function showTooltip(id: string, anchorLeftPct: number, placement: "top" | "bottom", data: GanttTooltipData) {
    setTooltip({ id, anchorLeftPct, placement, data });
  }

  function hideTooltip(id: string) {
    setTooltip(current => (current?.id === id ? null : current));
  }

  function handleBarKeyDown(e: KeyboardEvent<HTMLElement>, entry: OperationsActivityEntry) {
    if (!canPlan || !onUpdateActivity) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onUpdateActivity(entry);
    }
  }

  function spanBarPosition(barStart: number, barEnd: number): { left: number; width: number } | null {
    if (!visibleWeeks.length) return null;
    const normalizedEnd = Math.max(barStart, barEnd);
    if (normalizedEnd < winStart || barStart > winEnd) return null;
    const clippedStart = Math.max(barStart, winStart);
    const clippedEnd = Math.min(normalizedEnd, winEnd);
    const left = ((clippedStart - winStart) / winDays) * 100;
    const width = Math.max(2.2, ((clippedEnd - clippedStart + 1) / winDays) * 100);
    return { left, width: Math.min(100 - left, width) };
  }

  if (!entries.length && !deliverables.length) {
    return (
      <div className="space-y-2">
        <p className="results-help">{t("gantt.empty")}</p>
        {showImportParts && (
          <button type="button" className="btn-primary text-xs" disabled={busy} onClick={onOpenPartsImport}>
            {t("parts.importBtn")}
          </button>
        )}
      </div>
    );
  }

  function renderActivityRow(
    entry: OperationsActivityEntry,
    isNested: boolean,
    rowIndex: number,
    deliverableTitle?: string,
  ) {
    const a = entry.activity;
    const aStart = parseCivilDay(a.forecast_start);
    const aEnd = parseCivilDay(a.forecast_due);
    const isDone = a.status === "done" || a.progress === 100;
    const actTitle = pick(a.title);
    const delivPicked = deliverableTitle ? pick(deliverableTitle) : undefined;
    const matchesDeliverable = Boolean(
      isNested &&
        deliverableTitle &&
        (a.title.trim().toLowerCase() === deliverableTitle.trim().toLowerCase() ||
          (delivPicked && actTitle.trim().toLowerCase() === delivPicked.trim().toLowerCase())),
    );
    const statusText = getActivityStatusLabel(a.status, lang);
    const displayLabel = matchesDeliverable
      ? a.note?.trim()
        ? `${a.progress}% · ${pick(a.note.trim())}`
        : t("gantt.progressWithStatus", { progress: a.progress, status: statusText })
      : actTitle;
    const pos = aStart !== null && aEnd !== null ? spanBarPosition(aStart, aEnd) : null;
    const barCenter = pos ? pos.left + pos.width / 2 : 50;
    const interactive = Boolean(onUpdateActivity && canPlan);
    const placement: "top" | "bottom" = rowIndex === 0 ? "bottom" : "top";
    const tooltipData: GanttTooltipData = {
      kindLabel: t("gantt.activityKind"),
      title: actTitle,
      statusLabel: statusText,
      atRisk: a.at_risk,
      startDate: a.forecast_start,
      endDate: a.forecast_due,
      progress: a.progress,
      people: a.responsible_id ? [a.responsible_id] : [],
      actionHint: interactive ? t("gantt.activityActionHint") : undefined,
    };

    return (
      <div className="results-gantt-row results-gantt-row-activity" key={a.id}>
        <div className="results-gantt-rail">
          <div className="results-gantt-rail-col-expand">
            {isNested && (
              <span className="results-gantt-sub-indent" aria-hidden="true">
                └
              </span>
            )}
          </div>
          <div className="results-gantt-rail-col-text">
            <div className="results-gantt-rail-main">
              <span
                className={`results-gantt-title ${matchesDeliverable ? "text-kmx-gray-600 italic" : "font-medium"}`}
                title={displayLabel}
              >
                {displayLabel}
              </span>
              <span
                className="results-gantt-initials-badge"
                title={t("gantt.ownerTitle", { name: a.responsible_id })}
                aria-label={t("gantt.ownerAria", { name: a.responsible_id })}
              >
                {toInitials(a.responsible_id)}
              </span>
            </div>
          </div>
          <div className="results-gantt-rail-col-action" />
        </div>

        <div className="results-gantt-track-cell">
          <div className="results-gantt-track results-gantt-week-track">
            {todayLeftPct !== null && (
              <div className="results-gantt-today-line" style={{ left: `${todayLeftPct}%` }} aria-hidden="true" />
            )}
            {pos && (
              <div
                className={`results-gantt-bar results-gantt-activity-bar ${isDone ? "is-done" : ""} ${
                  a.at_risk ? "is-at-risk" : ""
                } ${interactive ? "is-interactive" : ""}`}
                style={{ left: `${pos.left}%`, width: `${pos.width}%` }}
                aria-label={t("gantt.activityBarAria", {
                  title: actTitle,
                  start: a.forecast_start,
                  end: a.forecast_due,
                  progress: a.progress,
                  risk: a.at_risk ? t("gantt.atRiskSuffix") : "",
                })}
                onClick={() => interactive && onUpdateActivity?.(entry)}
                onKeyDown={e => handleBarKeyDown(e, entry)}
                onMouseEnter={() => showTooltip(a.id, barCenter, placement, tooltipData)}
                onMouseLeave={() => hideTooltip(a.id)}
                onFocus={() => showTooltip(a.id, barCenter, placement, tooltipData)}
                onBlur={() => hideTooltip(a.id)}
                role={interactive ? "button" : undefined}
                tabIndex={0}
              >
                <span className="results-gantt-progress" style={{ width: `${a.progress}%` }} />
                <span className="tabular-nums">
                  {a.at_risk ? "! " : isDone ? "✓ " : ""}
                  {a.progress}%
                </span>
              </div>
            )}
            {tooltip?.id === a.id && (
              <GanttTooltip data={tooltip.data} anchorLeftPct={tooltip.anchorLeftPct} placement={tooltip.placement} />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="results-gantt-wrapper space-y-2.5">
      {/* Barra unificada del Gantt semanal ISO */}
      <div className="results-gantt-toolbar">
        <div className="flex items-center gap-2 flex-wrap">
          {deliverables.length > 0 && (
            <div className="results-plan-view-controls" role="group" aria-label={t("gantt.regionLabel")}>
              <button
                type="button"
                className={`results-plan-view-btn ${viewScope === "all" ? "is-active" : ""}`}
                onClick={() => setViewScope("all")}
                title={t("gantt.scopeAllTitle")}
              >
                {t("gantt.scopeAll", { count: entries.length })}
              </button>
              <button
                type="button"
                className={`results-plan-view-btn ${viewScope === "deliverables_only" ? "is-active" : ""}`}
                onClick={() => setViewScope("deliverables_only")}
                title={t("gantt.scopeDeliverablesTitle")}
              >
                {t("gantt.scopeDeliverables", { count: deliverables.length })}
              </button>
            </div>
          )}

          {(deliverables.length > 0 || totalParts > 0) && (
            <input
              type="search"
              className="gantt-search-input"
              aria-label={t("gantt.searchLabel")}
              placeholder={t("gantt.searchPlaceholder")}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          )}

          {allWeeks.length > 13 && (
            <div className="flex items-center gap-2 flex-wrap">
              <label className="gantt-inline-select">
                <span>{t("parts.startWeekLabel")}</span>
                <select
                  aria-label={t("parts.startWeekLabel")}
                  value={clampedStart}
                  onChange={e => {
                    setStartWeekIdx(Number(e.target.value));
                    if (scrollerRef.current) scrollerRef.current.scrollLeft = 0;
                  }}
                >
                  {allWeeks.map((week, idx) => (
                    <option key={week.key} value={idx}>
                      {week.key}
                    </option>
                  ))}
                </select>
              </label>

              <label className="gantt-inline-select">
                <span>{t("parts.spanLabel")}</span>
                <select
                  aria-label={t("parts.spanLabel")}
                  value={spanWeeks}
                  onChange={e => {
                    const next = Number(e.target.value);
                    setSpanWeeks(next);
                    if (next === 0) setStartWeekIdx(0);
                    if (scrollerRef.current) scrollerRef.current.scrollLeft = 0;
                  }}
                >
                  <option value={13}>13</option>
                  <option value={26}>26</option>
                  <option value={52}>52</option>
                  <option value={0}>{t("parts.fullSchedule")}</option>
                </select>
              </label>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap ml-auto">
          {projectId && (
            <button
              type="button"
              className="action text-xs inline-flex items-center gap-1"
              disabled={busy || exporting}
              onClick={() => void handleDownloadTemplate()}
            >
              <FileSpreadsheet size={13} aria-hidden="true" />
              <span>{t("parts.templateBtn")}</span>
            </button>
          )}
          {projectId && totalParts > 0 && (
            <>
              <button
                type="button"
                className="action text-xs inline-flex items-center gap-1"
                disabled={busy || exporting}
                onClick={() => void handleExport("csv")}
              >
                <Download size={13} aria-hidden="true" />
                <span>{t("parts.exportCsvBtn")}</span>
              </button>
              <button
                type="button"
                className="action text-xs inline-flex items-center gap-1"
                disabled={busy || exporting}
                onClick={() => void handleExport("json")}
              >
                <Download size={13} aria-hidden="true" />
                <span>{t("parts.exportJsonBtn")}</span>
              </button>
            </>
          )}
          {showImportParts && (
            <button
              type="button"
              className="btn-primary text-xs py-1 px-2.5 inline-flex items-center gap-1"
              disabled={busy}
              onClick={onOpenPartsImport}
            >
              <Upload size={13} aria-hidden="true" />
              <span>{t("parts.importBtn")}</span>
            </button>
          )}

          <div
            className="relative z-50"
            onMouseEnter={() => setShowLegend(true)}
            onMouseLeave={() => setShowLegend(false)}
          >
            <button
              type="button"
              className="action results-icon-btn"
              aria-label={t("gantt.regionLabel")}
              onFocus={() => setShowLegend(true)}
              onBlur={() => setShowLegend(false)}
              onClick={() => setShowLegend(open => !open)}
            >
              <HelpCircle size={14} aria-hidden="true" />
            </button>
            {showLegend && (
              <div className="schedule-status-tooltip is-right" role="tooltip">
                <ul className="schedule-status-tooltip-list">
                  <li><i className="results-legend-swatch is-deliverable" aria-hidden="true" /><span>{t("gantt.legendDeliverable")}</span></li>
                  <li><i className="results-legend-swatch is-activity" aria-hidden="true" /><span>{t(canPlan ? "gantt.legendActivityInteractive" : "gantt.legendActivity")}</span></li>
                  <li><i className="results-legend-swatch is-done" aria-hidden="true" /><span>{t("gantt.legendDone")}</span></li>
                  <li><i className="results-legend-swatch is-risk" aria-hidden="true" /><span>{t("gantt.legendRisk")}</span></li>
                  <li><strong className="results-gantt-due-flag" aria-hidden="true">◆</strong><span>{t("gantt.legendDod")}</span></li>
                  {todayLeftPct !== null && (
                    <li><i className="results-legend-swatch is-today" aria-hidden="true" /><span>{t("timeline.today")}</span></li>
                  )}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {exportError && <p role="alert" className="results-error">{exportError}</p>}

      {/* Región unificada del Gantt semanal ISO */}
      <div
        ref={scrollerRef}
        className="results-gantt-scroll"
        role="region"
        aria-label={t("gantt.regionLabel")}
        tabIndex={0}
      >
        <div
          className="results-gantt results-gantt-iso"
          style={{ ["--gantt-weeks" as string]: Math.max(1, visibleWeeks.length) }}
        >
          {/* Encabezado semanal ISO sincronizado */}
          <div className="results-gantt-header-row">
            <div className="results-gantt-rail results-gantt-rail-head">
              <span className="results-gantt-rail-col-expand" aria-hidden="true" />
              <span className="results-gantt-rail-col-text">
                {totalParts > 0 ? t("gantt.railHeader") : t("gantt.activityKind")}
              </span>
              <span className="results-gantt-rail-col-action" aria-hidden="true" />
            </div>
            <div className="results-gantt-track-cell results-gantt-week-head-cell">
              <div className="results-gantt-week-head">
                {visibleWeeks.map(week => (
                  <div
                    key={week.key}
                    className={`results-gantt-week-col tabular-nums ${week.mondayDay === currentWeekMonday ? "is-current" : ""}`}
                    title={`${week.startIso} → ${week.endIso}`}
                  >
                    <span>{week.key}</span>
                    <small>{week.shortLabel}</small>
                  </div>
                ))}
                {todayLeftPct !== null && (
                  <span
                    className="results-gantt-today-badge"
                    style={{ left: `${todayLeftPct}%` }}
                    title={t("gantt.todayTitle", { date: todayIso })}
                  >
                    {t("timeline.today")}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Entregables (incluyendo piezas materializadas como Deliverables editables) y sub-actividades */}
          {deliverables.length > 0 ? (
            filteredDeliverableGroups.map((group, groupIdx) => {
              const d = group.deliverable;
              const dTitle = pick(d.title);
              const part = partsById.get(d.id);
              const partModel = part?.model ? part.model.replace(/\r?\n+/g, " / ") : "";
              const isCollapsed = isDeliverableCollapsed(d.id);
              const delivPos = spanBarPosition(group.startDay, group.endDay);
              const dueMarkerLeft =
                group.dueDay > 0 && visibleWeeks.length > 0 && group.dueDay >= winStart && group.dueDay <= winEnd
                  ? ((group.dueDay - winStart + 0.5) / winDays) * 100
                  : null;
              const barCenter = delivPos ? delivPos.left + delivPos.width / 2 : 50;
              const placement: "top" | "bottom" = groupIdx === 0 ? "bottom" : "top";
              const delivTooltip: GanttTooltipData = {
                kindLabel: t("gantt.deliverableKind"),
                title: dTitle,
                statusLabel:
                  group.totalCount > 0 && group.doneCount === group.totalCount
                    ? t("gantt.deliverableDone")
                    : t("gantt.deliverableInProgress"),
                startDate: group.startIso,
                endDate: d.due_date || group.endIso,
                endLabel: t("results.commitmentLabel"),
                progress: group.progress,
                actionHint: t("gantt.deliverableProgressHint", { done: group.doneCount, total: group.totalCount }),
              };

              return (
                <div key={d.id} className="results-gantt-deliverable-block">
                  <div className="results-gantt-row results-gantt-row-deliverable">
                    <div className="results-gantt-rail">
                      <div className="results-gantt-rail-col-expand">
                        {viewScope === "all" && (
                          <button
                            type="button"
                            className="results-gantt-expand-btn"
                            aria-expanded={!isCollapsed}
                            aria-label={t(isCollapsed ? "gantt.expandDeliverable" : "gantt.collapseDeliverable", {
                              title: dTitle,
                            })}
                            onClick={() => toggleDeliverable(d.id)}
                          >
                            {isCollapsed ? (
                              <ChevronRight size={14} aria-hidden="true" />
                            ) : (
                              <ChevronDown size={14} aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>

                      <div className="results-gantt-rail-col-text">
                        <div className="results-gantt-rail-main">
                          {part ? (
                            <button
                              type="button"
                              className="gantt-part-trigger"
                              aria-label={t("parts.openDetailAria", { title: dTitle })}
                              title={t("parts.openDetailAria", { title: dTitle })}
                              onClick={() => setSelectedPart({ part, activities: group.activities })}
                            >
                              {part.photo && projectId ? (
                                <PartThumbnail projectId={projectId} photo={part.photo} />
                              ) : (
                                <Info size={14} className="results-gantt-icon-target" aria-hidden="true" />
                              )}
                            </button>
                          ) : (
                            <Target size={14} className="results-gantt-icon-target" aria-hidden="true" />
                          )}
                          <div className="min-w-0 flex-1">
                            <span className="results-gantt-title font-bold text-kmx-carbon" title={dTitle}>
                              {dTitle}
                            </span>
                            {partModel && (
                              <small className="block text-[0.68rem] opacity-70 truncate" title={partModel}>
                                {partModel}
                              </small>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="results-gantt-rail-col-action">
                        <DeliverableActions
                          deliverable={d}
                          canPlan={canPlan}
                          onAddActivity={onRegisterDeliverableProgress}
                        />
                      </div>
                    </div>

                    <div className="results-gantt-track-cell">
                      <div className="results-gantt-track results-gantt-week-track">
                        {todayLeftPct !== null && (
                          <div
                            className="results-gantt-today-line"
                            style={{ left: `${todayLeftPct}%` }}
                            aria-hidden="true"
                          />
                        )}
                        {delivPos && (
                          <div
                            className={`results-gantt-bar results-gantt-deliverable-bar ${
                              group.status === "accepted" ? "is-done" : ""
                            }`}
                            style={{ left: `${delivPos.left}%`, width: `${delivPos.width}%` }}
                            tabIndex={0}
                            aria-label={t("gantt.deliverableBarAria", {
                              title: dTitle,
                              start: group.startIso,
                              end: d.due_date,
                              progress: group.progress,
                            })}
                            onMouseEnter={() => showTooltip(d.id, barCenter, placement, delivTooltip)}
                            onMouseLeave={() => hideTooltip(d.id)}
                            onFocus={() => showTooltip(d.id, barCenter, placement, delivTooltip)}
                            onBlur={() => hideTooltip(d.id)}
                          >
                            <span className="results-gantt-progress" style={{ width: `${group.progress}%` }} />
                            <span className="tabular-nums">
                              {group.status === "accepted" ? "✓ " : ""}
                              {group.progress}%
                            </span>
                          </div>
                        )}
                        {dueMarkerLeft !== null && (
                          <div
                            className="results-gantt-due-marker"
                            style={{ left: `${dueMarkerLeft}%` }}
                            title={t("gantt.dodCommitmentTitle", { date: d.due_date })}
                            aria-label={t("gantt.commitmentDateAria", { date: d.due_date })}
                          >
                            <span className="results-gantt-due-flag" aria-hidden="true">
                              ◆
                            </span>
                          </div>
                        )}
                        {tooltip?.id === d.id && (
                          <GanttTooltip
                            data={tooltip.data}
                            anchorLeftPct={tooltip.anchorLeftPct}
                            placement={tooltip.placement}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {viewScope === "all" &&
                    !isCollapsed &&
                    group.activities.map((entry, idx) => renderActivityRow(entry, true, groupIdx + idx + 1, d.title))}
                </div>
              );
            })
          ) : (
            entries.map((entry, idx) => renderActivityRow(entry, false, idx))
          )}

          {orphanActivities.length > 0 && viewScope === "all" && (
            <div className="results-gantt-deliverable-block">
              <div className="results-gantt-row results-gantt-row-deliverable">
                <div className="results-gantt-rail">
                  <div className="results-gantt-rail-col-expand" />
                  <div className="results-gantt-rail-col-text">
                    <div className="results-gantt-rail-main">
                      <ClipboardList size={14} aria-hidden="true" />
                      <span className="results-gantt-title font-bold text-kmx-gray-600">
                        {t("gantt.orphanActivities")}
                      </span>
                    </div>
                  </div>
                  <div className="results-gantt-rail-col-action" />
                </div>
                <div className="results-gantt-track-cell">
                  <div className="results-gantt-track results-gantt-week-track" />
                </div>
              </div>
              {orphanActivities.map((entry, idx) => renderActivityRow(entry, true, idx + 1))}
            </div>
          )}
        </div>
      </div>

      {selectedPart && schedule && projectId && (
        <PartDetailModal
          projectId={projectId}
          part={selectedPart.part}
          attributeDefinitions={schedule.attribute_definitions}
          events={activitiesToPartEvents(selectedPart.activities, pick)}
          onClose={() => setSelectedPart(null)}
        />
      )}
    </div>
  );
}

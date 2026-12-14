import { useEffect, useRef, useState } from "react";
import type {
  OperationsActivityEntry,
  ResultsPartAttributeDefinition,
  ResultsPartPhoto,
  ResultsPartScheduleItem,
} from "../../lib/results-api";
import { localeForLang, useI18n } from "../../lib/i18n";
import { ResultsModal } from "./ResultsWorkModal";
import { useLazyPartPhoto } from "./partPhotoCache";
import { formatShortUtcDate, parseCivilDay } from "./timeline";

export interface ResolvedPartEvent {
  id: string;
  stageKey: string;
  code: string;
  label: string;
  color: string;
  startIso: string;
  endIso: string;
  startDay: number;
  endDay: number;
}

export function activitiesToPartEvents(
  activities: OperationsActivityEntry[],
  pick: (value: string) => string,
): ResolvedPartEvent[] {
  const events: ResolvedPartEvent[] = [];
  for (const entry of activities) {
    const a = entry.activity;
    const startDay = parseCivilDay(a.forecast_start);
    const endDay = parseCivilDay(a.forecast_due);
    if (startDay === null || endDay === null) continue;
    const isDone = a.status === "done" || a.progress === 100;
    events.push({
      id: a.id,
      stageKey: a.id,
      code: isDone ? "✓" : `${a.progress}%`,
      label: pick(a.title),
      color: isDone ? "#c9e5db" : a.at_risk ? "#f0d5df" : "#dcecc1",
      startIso: a.forecast_start,
      endIso: a.forecast_due,
      startDay,
      endDay,
    });
  }
  return events.sort((a, b) => a.startDay - b.startDay || a.endDay - b.endDay);
}

export function PartThumbnail({
  projectId,
  photo,
}: {
  projectId: string;
  photo: ResultsPartPhoto;
}) {
  const holderRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    if (visible || typeof IntersectionObserver === "undefined") return;
    const node = holderRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  const src = useLazyPartPhoto(projectId, photo, visible);

  return (
    <span ref={holderRef} className="parts-thumb-slot" aria-hidden="true">
      {src && <img className="parts-thumb" src={src} alt="" loading="lazy" decoding="async" />}
    </span>
  );
}

export function PartDetailModal({
  projectId,
  part,
  attributeDefinitions,
  events,
  focusedEvent,
  onClose,
}: {
  projectId: string;
  part: ResultsPartScheduleItem;
  attributeDefinitions: ResultsPartAttributeDefinition[];
  events: ResolvedPartEvent[];
  focusedEvent?: ResolvedPartEvent | null;
  onClose: () => void;
}) {
  const { lang, t, pick } = useI18n();
  const locale = localeForLang(lang);
  const [showAllDates, setShowAllDates] = useState(!focusedEvent);
  const photoUrl = useLazyPartPhoto(projectId, part.photo, Boolean(part.photo));

  const title = pick(part.name) || part.part_number || part.id;
  const attrMap = new Map(part.attributes.map(a => [a.key, a.value]));
  const sortedDefs = [...attributeDefinitions].sort((a, b) => a.order - b.order);
  const noteDefs = sortedDefs.filter(d => d.group === "notes");
  const fieldDefs = sortedDefs.filter(d => d.group !== "notes");
  const knownKeys = new Set(sortedDefs.map(d => d.key));
  const extraAttrs = part.attributes.filter(a => !knownKeys.has(a.key));

  const entries: Array<[string, string]> = [
    [t("parts.detail.partName"), pick(part.name) || "—"],
    [t("parts.detail.partNumber"), part.part_number || "—"],
    [t("parts.detail.model"), part.model || "—"],
    ...fieldDefs.map(def => [pick(def.label), attrMap.get(def.key)?.trim() || "—"] as [string, string]),
    ...extraAttrs.map(attr => [attr.key, attr.value.trim() || "—"] as [string, string]),
  ];

  const remarks = noteDefs
    .map(def => ({ label: pick(def.label), value: attrMap.get(def.key)?.trim() ?? "" }))
    .filter(item => item.value.length > 0);

  const visibleEvents = !showAllDates && focusedEvent ? [focusedEvent] : events;
  const metaParts = [
    part.model ? part.model.replace(/\r?\n+/g, " / ") : "",
    part.source_row != null ? t("parts.detail.sourceRow", { row: part.source_row }) : "",
  ].filter(Boolean);

  return (
    <ResultsModal title={title} busy={false} onClose={onClose}>
      <div className="part-detail-modal space-y-4">
        {metaParts.length > 0 && <p className="results-help">{metaParts.join(" · ")}</p>}

        <div className="part-detail-body">
          <section aria-label={t("parts.detail.attributesAria")} className="space-y-3">
            <dl className="part-detail-fields">
              {entries.map(([label, value], idx) => (
                <div key={`${label}-${idx}`} className="part-detail-field">
                  <dt>{label}</dt>
                  <dd className="whitespace-pre-wrap">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="space-y-1">
              <h5 className="text-xs font-bold uppercase tracking-wider text-kmx-gray-600">
                {t("parts.detail.remark")}
              </h5>
              {remarks.length > 0 ? (
                remarks.map((item, idx) => (
                  <p key={idx} className="part-detail-remark">
                    {remarks.length > 1 ? `${item.label}: ` : ""}
                    {item.value}
                  </p>
                ))
              ) : (
                <p className="results-help">—</p>
              )}
            </div>
          </section>

          <figure className="part-detail-figure">
            {part.photo ? (
              photoUrl ? (
                <img
                  src={photoUrl}
                  alt={t("parts.detail.photoAlt", { label: part.part_number || title })}
                />
              ) : (
                <div className="part-detail-photo-placeholder">{t("parts.detail.photoLoading")}</div>
              )
            ) : (
              <div className="part-detail-photo-placeholder">{t("parts.detail.noPhoto")}</div>
            )}
            <figcaption>
              {part.photo ? t("parts.detail.photoCaption") : t("parts.detail.noPhoto")}
            </figcaption>
          </figure>
        </div>

        <section className="space-y-2 pt-2 border-t border-kmx-gray-200">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h5 className="text-sm font-bold text-kmx-carbon">{t("parts.detail.plannedSchedule")}</h5>
            {!showAllDates && focusedEvent && events.length > 1 && (
              <button
                type="button"
                className="action text-xs"
                onClick={() => setShowAllDates(true)}
              >
                {t("parts.detail.allPlannedDates", { count: events.length })}
              </button>
            )}
          </div>
          {visibleEvents.length > 0 ? (
            <ul className="part-detail-dates">
              {visibleEvents.map(ev => (
                <li key={ev.id}>
                  <span
                    className="parts-stage-pill"
                    style={{ backgroundColor: ev.color }}
                  >
                    {ev.code}
                  </span>
                  <strong>{ev.label}</strong>
                  <span className="tabular-nums">
                    {ev.startIso === ev.endIso
                      ? formatShortUtcDate(ev.startIso, locale, true)
                      : t("parts.detail.dateRange", {
                          start: formatShortUtcDate(ev.startIso, locale, true),
                          end: formatShortUtcDate(ev.endIso, locale, true),
                        })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="results-help">{t("parts.noDatesRecorded")}</p>
          )}
        </section>
      </div>
    </ResultsModal>
  );
}

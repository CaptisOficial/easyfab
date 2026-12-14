export type Period = "week" | "month" | "year";
const day = 86400000;
export const dateKey = (date: Date) => date.toISOString().slice(0, 10);
export const todayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export function periodRange(anchor: string, period: Period, locale = "es-MX") {
  const start = new Date(`${anchor}T00:00:00Z`);
  if (period === "week") start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  else { start.setUTCDate(1); if (period === "year") start.setUTCMonth(0); }
  const end = new Date(start);
  if (period === "week") end.setUTCDate(end.getUTCDate() + 7);
  else if (period === "month") end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCFullYear(end.getUTCFullYear() + 1);
  const columns: { start: string; end: string; label: string; fullLabel: string; isWeekend: boolean }[] = [];
  for (let cursor = new Date(start); cursor < end;) {
    const next = new Date(cursor);
    if (period === "year") next.setUTCMonth(next.getUTCMonth() + 1);
    else next.setUTCDate(next.getUTCDate() + 1);
    const weekday = cursor.getUTCDay();
    const isWeekend = period !== "year" && (weekday === 0 || weekday === 6);
    const fullLabel = new Intl.DateTimeFormat(locale, period === "year" ? { month: "short", timeZone: "UTC" } : { weekday: "short", day: "2-digit", timeZone: "UTC" }).format(cursor);
    const label = period === "month" ? String(cursor.getUTCDate()) : fullLabel;
    columns.push({ start: dateKey(cursor), end: dateKey(new Date(next.getTime() - day)), label, fullLabel, isWeekend });
    cursor = next;
  }
  return { start: dateKey(start), end: dateKey(new Date(end.getTime() - day)), columns };
}
export function movePeriod(anchor: string, period: Period, direction: number) {
  const date = new Date(`${periodRange(anchor, period).start}T00:00:00Z`);
  if (period === "week") date.setUTCDate(date.getUTCDate() + 7 * direction);
  else if (period === "month") date.setUTCMonth(date.getUTCMonth() + direction);
  else date.setUTCFullYear(date.getUTCFullYear() + direction);
  return dateKey(date);
}
export const overlaps = (start: string, end: string, from: string, to: string) => start <= to && end >= from;

export function parseCivilDay(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const ts = Date.parse(`${iso}T00:00:00Z`);
  if (!Number.isFinite(ts) || new Date(ts).toISOString().slice(0, 10) !== iso) return null;
  return Math.round(ts / day);
}

export function dayToIso(dayNumber: number): string {
  return new Date(dayNumber * day).toISOString().slice(0, 10);
}

/** Returns the civil day number of the ISO Monday (Monday–Sunday) containing `dayNumber`. */
export function isoWeekMonday(dayNumber: number): number {
  const offset = (((dayNumber + 3) % 7) + 7) % 7;
  return dayNumber - offset;
}

/** Returns the ISO-8601 week key `YYYY-Www` (supports W53 and year boundaries). */
export function isoWeekKey(dayNumber: number): string {
  const monday = isoWeekMonday(dayNumber);
  const thursday = monday + 3;
  const isoYear = new Date(thursday * day).getUTCFullYear();
  const jan1Day = Math.round(Date.UTC(isoYear, 0, 1) / day);
  const weekNum = 1 + Math.floor((thursday - jan1Day) / 7);
  return `${isoYear}-W${String(weekNum).padStart(2, "0")}`;
}

export interface IsoWeekColumn {
  mondayDay: number;
  sundayDay: number;
  startIso: string;
  endIso: string;
  key: string;
  shortLabel: string;
}

export function buildIsoWeekRange(firstDay: number, lastDay: number, locale = "es-MX"): IsoWeekColumn[] {
  const startMonday = isoWeekMonday(Math.min(firstDay, lastDay));
  const endMonday = isoWeekMonday(Math.max(firstDay, lastDay));
  const fmt = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short", timeZone: "UTC" });
  const weeks: IsoWeekColumn[] = [];
  for (let m = startMonday; m <= endMonday; m += 7) {
    weeks.push({
      mondayDay: m,
      sundayDay: m + 6,
      startIso: dayToIso(m),
      endIso: dayToIso(m + 6),
      key: isoWeekKey(m),
      shortLabel: fmt.format(new Date(m * day)).replace(/\./g, ""),
    });
  }
  return weeks;
}

export function formatShortUtcDate(iso: string, locale = "es-MX", includeYear = false): string {
  const parsed = parseCivilDay(iso);
  if (parsed === null) return iso;
  return new Intl.DateTimeFormat(
    locale,
    includeYear
      ? { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }
      : { day: "2-digit", month: "short", timeZone: "UTC" },
  )
    .format(new Date(parsed * day))
    .replace(/\./g, "");
}

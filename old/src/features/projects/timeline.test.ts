import { expect, it } from "vitest";
import { buildIsoWeekRange, dayToIso, isoWeekKey, isoWeekMonday, movePeriod, overlaps, parseCivilDay, periodRange } from "./timeline";

it("encuadra semanas de lunes a domingo incluso entre años", () => {
  const range = periodRange("2027-01-01", "week");
  expect([range.start, range.end, range.columns.length]).toEqual(["2026-12-28", "2027-01-03", 7]);
});
it("incluye febrero bisiesto y los doce meses del año", () => {
  expect(periodRange("2028-02-29", "month").columns).toHaveLength(29);
  const range = periodRange("2028-02-29", "year");
  expect(range.columns).toHaveLength(12);
  expect(range.columns[1].end).toBe("2028-02-29");
  expect(range.end).toBe("2028-12-31");
});
it("navega meses sin saltar febrero desde el día 31", () => {
  expect(movePeriod("2026-01-31", "month", 1)).toBe("2026-02-01");
  expect(movePeriod("2026-12-31", "year", 1)).toBe("2027-01-01");
});
it("incluye extremos, proyectos de un día y planes que atraviesan el periodo", () => {
  expect(overlaps("2026-10-29", "2026-10-29", "2026-10-29", "2026-10-29")).toBe(true);
  expect(overlaps("2025-01-01", "2027-01-01", "2026-10-01", "2026-10-31")).toBe(true);
  expect(overlaps("2026-11-01", "2026-11-02", "2026-10-01", "2026-10-31")).toBe(false);
});
it("formatea etiquetas de columnas según el locale del idioma", () => {
  const esYear = periodRange("2026-01-15", "year", "es-MX");
  const enYear = periodRange("2026-01-15", "year", "en-US");
  expect(esYear.columns[0].label.toLowerCase()).toContain("ene");
  expect(enYear.columns[0].label.toLowerCase()).toContain("jan");
});
it("en vista mensual muestra solo el número de día y marca sábados y domingos como fin de semana", () => {
  const nov = periodRange("2026-11-15", "month", "es-MX");
  // 2026-11-01 es domingo, 2026-11-02 es lunes, 2026-11-07 es sábado
  expect(nov.columns[0].label).toBe("1");
  expect(nov.columns[0].isWeekend).toBe(true);
  expect(nov.columns[1].label).toBe("2");
  expect(nov.columns[1].isWeekend).toBe(false);
  expect(nov.columns[6].label).toBe("7");
  expect(nov.columns[6].isWeekend).toBe(true);
});

it("calcula semanas ISO lunes–domingo cruzando año incluyendo 2026-W53 y 2027-W01", () => {
  const dec28 = parseCivilDay("2026-12-28")!;
  const jan03 = parseCivilDay("2027-01-03")!;
  const jan04 = parseCivilDay("2027-01-04")!;
  expect(dayToIso(isoWeekMonday(jan03))).toBe("2026-12-28");
  expect(isoWeekKey(dec28)).toBe("2026-W53");
  expect(isoWeekKey(jan03)).toBe("2026-W53");
  expect(isoWeekKey(jan04)).toBe("2027-W01");

  const range = buildIsoWeekRange(parseCivilDay("2026-12-07")!, parseCivilDay("2027-12-07")!, "en-US");
  expect(range).toHaveLength(53);
  expect(range[0].key).toBe("2026-W50");
  expect(range.some(w => w.key === "2026-W53")).toBe(true);
  expect(range.some(w => w.key === "2027-W01")).toBe(true);
  expect(range[range.length - 1].key).toBe("2027-W49");
});

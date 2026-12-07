import type { PeriodMode } from "./types";

const eurFormatter = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const shortDayFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "numeric",
  month: "short",
});

const fullDayFormatter = new Intl.DateTimeFormat("it-IT", {
  weekday: "short",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const monthFormatter = new Intl.DateTimeFormat("it-IT", {
  month: "long",
  year: "numeric",
});

function parseISO(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatEUR(value: number): string {
  return eurFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatDateIT(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return dateFormatter.format(new Date(y, m - 1, d));
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  const label = monthFormatter.format(new Date(y, m - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getTodayISO(): string {
  return toISO(new Date());
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(y, m - 1 + deltaMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function getRecentMonthKeys(anchorMonth: string, count = 6): string[] {
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    result.push(shiftMonthKey(anchorMonth, -i));
  }
  return result;
}

/**
 * Calcola inizio/fine (YYYY-MM-DD) e label leggibile per Giorno, Settimana, Mese, Anno o Totale.
 */
export function getPeriodRange(
  mode: PeriodMode,
  anchorISO: string
): { start: string | null; end: string | null; label: string } {
  if (mode === "all") {
    return { start: null, end: null, label: "Tutto lo storico" };
  }

  const d = parseISO(anchorISO);

  if (mode === "day") {
    const label = fullDayFormatter.format(d);
    return {
      start: anchorISO,
      end: anchorISO,
      label: label.charAt(0).toUpperCase() + label.slice(1),
    };
  }

  if (mode === "week") {
    // Settimana ISO: Lunedi (0) -> Domenica (6)
    const dayIdx = (d.getDay() + 6) % 7;
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dayIdx);
    const end = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + 6
    );
    const label = `${shortDayFormatter.format(start)} – ${shortDayFormatter.format(end)} ${end.getFullYear()}`;
    return { start: toISO(start), end: toISO(end), label };
  }

  if (mode === "month") {
    const start = new Date(d.getFullYear(), d.getMonth(), 1);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const label = monthFormatter.format(start);
    return {
      start: toISO(start),
      end: toISO(end),
      label: label.charAt(0).toUpperCase() + label.slice(1),
    };
  }

  // year
  const y = d.getFullYear();
  return {
    start: `${y}-01-01`,
    end: `${y}-12-31`,
    label: `Anno ${y}`,
  };
}

export function shiftPeriodAnchor(
  mode: PeriodMode,
  anchorISO: string,
  delta: number
): string {
  const d = parseISO(anchorISO);
  if (mode === "day") {
    return toISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta));
  }
  if (mode === "week") {
    return toISO(
      new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta * 7)
    );
  }
  if (mode === "month") {
    return toISO(new Date(d.getFullYear(), d.getMonth() + delta, 1));
  }
  if (mode === "year") {
    return toISO(new Date(d.getFullYear() + delta, 0, 1));
  }
  return anchorISO;
}

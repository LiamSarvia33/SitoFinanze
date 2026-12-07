import type { SupabaseClient } from "@supabase/supabase-js";
import { getTodayISO } from "./format";
import type { RecurringFrequency } from "./types";

const MAX_CATCHUP_RUNS = 24;

export function computeNextRunDate(
  fromISO: string,
  frequency: RecurringFrequency,
  daySetting: number | null
): string {
  const [y, m, d] = fromISO.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));

  if (frequency === "weekly") {
    date.setUTCDate(date.getUTCDate() + 7);
    return date.toISOString().slice(0, 10);
  }

  if (frequency === "biweekly") {
    date.setUTCDate(date.getUTCDate() + 14);
    return date.toISOString().slice(0, 10);
  }

  if (frequency === "monthly") {
    const targetDay = daySetting && daySetting >= 1 && daySetting <= 31 ? daySetting : d;
    const nextMonth = new Date(Date.UTC(y, m, 1));
    const lastDay = new Date(
      Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, 0)
    ).getUTCDate();
    nextMonth.setUTCDate(Math.min(targetDay, lastDay));
    return nextMonth.toISOString().slice(0, 10);
  }

  // yearly
  const targetDay = daySetting && daySetting >= 1 && daySetting <= 31 ? daySetting : d;
  const nextYear = new Date(Date.UTC(y + 1, (m || 1) - 1, 1));
  const lastDay = new Date(
    Date.UTC(nextYear.getUTCFullYear(), nextYear.getUTCMonth() + 1, 0)
  ).getUTCDate();
  nextYear.setUTCDate(Math.min(targetDay, lastDay));
  return nextYear.toISOString().slice(0, 10);
}

/**
 * Calcola la prossima data a partire da oggi (o da domani se oggi e' passato)
 * dato un giorno della settimana (1=Lun..7=Dom) o del mese (1..31).
 */
export function computeUpcomingDateFromSchedule(
  frequency: RecurringFrequency,
  daySetting: number
): string {
  const todayISO = getTodayISO();
  const [y, m, d] = todayISO.split("-").map(Number);

  if (frequency === "weekly" || frequency === "biweekly") {
    const targetIsoDow = Math.min(7, Math.max(1, daySetting)); // 1=Lun .. 7=Dom
    const todayDate = new Date(Date.UTC(y, m - 1, d));
    const currentIsoDow = ((todayDate.getUTCDay() + 6) % 7) + 1;
    let delta = targetIsoDow - currentIsoDow;
    if (delta < 0) delta += 7;
    todayDate.setUTCDate(todayDate.getUTCDate() + delta);
    return todayDate.toISOString().slice(0, 10);
  }

  const targetDay = Math.min(31, Math.max(1, daySetting));
  const lastDayThisMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const clampedThisMonth = Math.min(targetDay, lastDayThisMonth);
  if (clampedThisMonth >= d) {
    return new Date(Date.UTC(y, m - 1, clampedThisMonth))
      .toISOString()
      .slice(0, 10);
  }

  const nextMonthDate = new Date(Date.UTC(y, m, 1));
  const lastDayNextMonth = new Date(
    Date.UTC(nextMonthDate.getUTCFullYear(), nextMonthDate.getUTCMonth() + 1, 0)
  ).getUTCDate();
  nextMonthDate.setUTCDate(Math.min(targetDay, lastDayNextMonth));
  return nextMonthDate.toISOString().slice(0, 10);
}

/**
 * Esegue automaticamente gli abbonamenti/investimenti ricorrenti attivi
 * la cui next_run_date e' arrivata (<= oggi), evitando duplicati con lock ottimistico.
 */
export async function processDueRecurring(
  supabase: SupabaseClient
): Promise<number> {
  const todayISO = getTodayISO();

  const { data: dueRules, error } = await supabase
    .from("recurring_rules")
    .select("*")
    .eq("active", true)
    .lte("next_run_date", todayISO);

  if (error || !dueRules || dueRules.length === 0) {
    return 0;
  }

  let executed = 0;

  for (const rule of dueRules) {
    const freq = rule.frequency as RecurringFrequency;
    const daySetting =
      rule.day_of_month !== null && rule.day_of_month !== undefined
        ? Number(rule.day_of_month)
        : null;
    const amount = Number(rule.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    let nextDate = String(rule.next_run_date);
    let runs = 0;
    const toInsert: Array<{
      date: string;
      type: string;
      amount: number;
      account_id: string | null;
      category_id: string | null;
      description: string;
      is_recurring: boolean;
    }> = [];

    while (nextDate <= todayISO && runs < MAX_CATCHUP_RUNS) {
      toInsert.push({
        date: nextDate,
        type: rule.type,
        amount: Math.round(amount * 100) / 100,
        account_id: rule.account_id,
        category_id: rule.category_id,
        description: rule.name,
        is_recurring: true,
      });
      nextDate = computeNextRunDate(nextDate, freq, daySetting);
      runs += 1;
    }

    if (toInsert.length === 0) continue;

    const { data: updated, error: updErr } = await supabase
      .from("recurring_rules")
      .update({ next_run_date: nextDate })
      .eq("id", rule.id)
      .eq("next_run_date", rule.next_run_date)
      .select("id");

    if (updErr || !updated || updated.length === 0) continue;

    await supabase.from("transactions").insert(toInsert);
    executed += toInsert.length;
  }

  return executed;
}

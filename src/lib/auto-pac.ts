import type { SupabaseClient } from "@supabase/supabase-js";
import { getTodayISO } from "./format";
import { advancePacDate, fetchMarketPrice } from "./market-prices";
import type { PacFrequency } from "./types";

const MAX_CATCHUP_RUNS = 24;

/**
 * Controlla se esistono PAC attivi con `pac_next_date <= oggi` e li esegue
 * automaticamente usando il prezzo di mercato live (o fallback manuale/PMC),
 * aggiornando quote, PMC ponderato, storico versamenti e prossima data PAC.
 */
export async function processDuePacs(supabase: SupabaseClient): Promise<number> {
  const todayISO = getTodayISO();

  const { data: duePositions, error } = await supabase
    .from("investment_positions")
    .select("*")
    .eq("has_pac", true)
    .not("pac_amount", "is", null)
    .not("pac_frequency", "is", null)
    .not("pac_next_date", "is", null)
    .lte("pac_next_date", todayISO);

  if (error || !duePositions || duePositions.length === 0) {
    return 0;
  }

  let executedCount = 0;

  for (const pos of duePositions) {
    const pacAmount = Number(pos.pac_amount ?? 0);
    const freq = pos.pac_frequency as PacFrequency | null;
    if (!Number.isFinite(pacAmount) || pacAmount <= 0 || !freq) continue;

    let currentShares = Number(pos.shares ?? 0);
    let currentAvg = Number(pos.avg_price ?? 0);
    const manualPrice =
      pos.manual_price !== null && pos.manual_price !== undefined
        ? Number(pos.manual_price)
        : null;

    const livePrice = pos.ticker
      ? await fetchMarketPrice(String(pos.ticker))
      : null;
    const execPrice =
      livePrice ?? (manualPrice && manualPrice > 0 ? manualPrice : currentAvg);

    if (!Number.isFinite(execPrice) || execPrice <= 0) continue;

    let nextDate = String(pos.pac_next_date);
    let runs = 0;
    const contributionsToInsert: Array<{
      position_id: string;
      date: string;
      amount: number;
      shares: number;
      price_per_share: number;
      notes: string;
    }> = [];

    while (nextDate <= todayISO && runs < MAX_CATCHUP_RUNS) {
      const addedShares =
        Math.round((pacAmount / execPrice) * 1_000_000) / 1_000_000;
      const newTotalShares =
        Math.round((currentShares + addedShares) * 1_000_000) / 1_000_000;
      const newAvg =
        newTotalShares > 0
          ? Math.round(
              ((currentShares * currentAvg + pacAmount) / newTotalShares) *
                10000
            ) / 10000
          : execPrice;

      contributionsToInsert.push({
        position_id: pos.id,
        date: nextDate,
        amount: Math.round(pacAmount * 100) / 100,
        shares: addedShares,
        price_per_share: Math.round(execPrice * 10000) / 10000,
        notes: "Esecuzione automatica PAC",
      });

      currentShares = newTotalShares;
      currentAvg = newAvg;
      nextDate = advancePacDate(nextDate, freq);
      runs += 1;
    }

    if (contributionsToInsert.length === 0) continue;

    // Aggiorna prima la posizione con blocco ottimistico sulla vecchia pac_next_date
    // per evitare doppie esecuzioni in caso di richieste concorrenti.
    const { data: updated, error: updErr } = await supabase
      .from("investment_positions")
      .update({
        shares: currentShares,
        avg_price: currentAvg,
        pac_next_date: nextDate,
        updated_at: new Date().toISOString(),
      })
      .eq("id", pos.id)
      .eq("pac_next_date", pos.pac_next_date)
      .select("id");

    if (updErr || !updated || updated.length === 0) continue;

    await supabase.from("investment_contributions").insert(contributionsToInsert);
    executedCount += contributionsToInsert.length;
  }

  return executedCount;
}

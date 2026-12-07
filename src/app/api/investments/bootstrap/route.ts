import { connection, NextResponse } from "next/server";
import { processDuePacs } from "@/lib/auto-pac";
import {
  fetchMarketPrice,
  getMonthlyPacEquivalent,
} from "@/lib/market-prices";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { EnrichedPosition, InvestmentPosition } from "@/lib/types";

export async function GET() {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      dbReady: false,
      positions: [],
      contributions: [],
      trCashBalance: 0,
      realizedPnl: 0,
      summary: {
        totalMarketValue: 0,
        totalInvested: 0,
        openProfitLoss: 0,
        totalProfitLoss: 0,
        totalProfitLossPct: 0,
        monthlyPacTotal: 0,
        activePacCount: 0,
      },
    });
  }

  try {
    const supabase = getSupabaseAdmin();
    await processDuePacs(supabase);

    const [posRes, contribRes, settingsRes] = await Promise.all([
      supabase
        .from("investment_positions")
        .select("*")
        .order("has_pac", { ascending: false })
        .order("name", { ascending: true }),
      supabase
        .from("investment_contributions")
        .select("*")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("app_settings")
        .select("key, value")
        .in("key", ["tr_cash_balance", "tr_realized_pnl"]),
    ]);

    if (posRes.error || contribRes.error) {
      return NextResponse.json(
        {
          error:
            posRes.error?.message ??
            contribRes.error?.message ??
            "Errore nel caricamento investimenti.",
        },
        { status: 500 }
      );
    }

    const rawPositions: InvestmentPosition[] = (posRes.data ?? []).map((p) => ({
      ...p,
      shares: Number(p.shares ?? 0),
      avg_price: Number(p.avg_price ?? 0),
      manual_price:
        p.manual_price !== null && p.manual_price !== undefined
          ? Number(p.manual_price)
          : null,
      pac_amount:
        p.pac_amount !== null && p.pac_amount !== undefined
          ? Number(p.pac_amount)
          : null,
    }));

    const livePrices = await Promise.all(
      rawPositions.map((p) =>
        p.ticker ? fetchMarketPrice(p.ticker) : Promise.resolve(null)
      )
    );

    const positions: EnrichedPosition[] = rawPositions.map((p, idx) => {
      const live = livePrices[idx];
      let currentPrice = p.avg_price;
      let priceSource: "live" | "manual" | "avg" = "avg";

      if (live !== null) {
        currentPrice = live;
        priceSource = "live";
      } else if (p.manual_price !== null && p.manual_price > 0) {
        currentPrice = p.manual_price;
        priceSource = "manual";
      }

      const investedValue = Math.round(p.shares * p.avg_price * 100) / 100;
      const marketValue = Math.round(p.shares * currentPrice * 100) / 100;
      const profitLoss = Math.round((marketValue - investedValue) * 100) / 100;
      const profitLossPct =
        investedValue > 0
          ? Math.round((profitLoss / investedValue) * 10000) / 100
          : 0;
      const monthlyPacEquivalent = p.has_pac
        ? getMonthlyPacEquivalent(p.pac_amount, p.pac_frequency)
        : 0;

      return {
        ...p,
        current_price: currentPrice,
        price_source: priceSource,
        invested_value: investedValue,
        market_value: marketValue,
        profit_loss: profitLoss,
        profit_loss_pct: profitLossPct,
        monthly_pac_equivalent: monthlyPacEquivalent,
      };
    });

    positions.sort((a, b) => b.market_value - a.market_value);

    let trCashBalance = 0;
    let realizedPnl = 0;
    for (const s of settingsRes.data ?? []) {
      const val = s.value as { amount?: unknown } | null;
      if (s.key === "tr_cash_balance" && typeof val?.amount === "number") {
        trCashBalance = val.amount;
      }
      if (s.key === "tr_realized_pnl" && typeof val?.amount === "number") {
        realizedPnl = val.amount;
      }
    }

    const totalMarketValue =
      Math.round(
        positions.reduce((sum, p) => sum + p.market_value, 0) * 100
      ) / 100;
    const totalInvested =
      Math.round(
        positions.reduce((sum, p) => sum + p.invested_value, 0) * 100
      ) / 100;
    const openProfitLoss =
      Math.round((totalMarketValue - totalInvested) * 100) / 100;
    const totalProfitLoss =
      Math.round((openProfitLoss + realizedPnl) * 100) / 100;
    const effectiveInvested = Math.max(0, totalInvested - realizedPnl);
    const totalProfitLossPct =
      effectiveInvested > 0
        ? Math.round((totalProfitLoss / effectiveInvested) * 10000) / 100
        : 0;
    const monthlyPacTotal =
      Math.round(
        positions.reduce((sum, p) => sum + p.monthly_pac_equivalent, 0) * 100
      ) / 100;
    const activePacCount = positions.filter((p) => p.has_pac).length;

    return NextResponse.json({
      dbReady: true,
      positions,
      contributions: (contribRes.data ?? []).map((c) => ({
        ...c,
        amount: Number(c.amount),
        shares: Number(c.shares),
        price_per_share: Number(c.price_per_share),
      })),
      trCashBalance,
      realizedPnl,
      summary: {
        totalMarketValue,
        totalInvested,
        openProfitLoss,
        totalProfitLoss,
        totalProfitLossPct,
        monthlyPacTotal,
        activePacCount,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Errore nel caricamento investimenti.",
      },
      { status: 500 }
    );
  }
}

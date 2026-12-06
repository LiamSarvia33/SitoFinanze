import { connection, NextResponse } from "next/server";
import { getCurrentMonthKey, getTodayISO } from "@/lib/format";
import {
  fetchMarketPrice,
  getMonthlyPacEquivalent,
} from "@/lib/market-prices";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { PacFrequency } from "@/lib/types";

export async function GET() {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ dbReady: false });
  }

  try {
    const supabase = getSupabaseAdmin();
    const monthKey = getCurrentMonthKey();
    const monthStart = `${monthKey}-01`;
    const todayISO = getTodayISO();

    const [txRes, catRes, posRes, settingsRes] = await Promise.all([
      supabase
        .from("transactions")
        .select("*")
        .gte("date", monthStart)
        .lte("date", todayISO)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("categories").select("id, name, color"),
      supabase.from("investment_positions").select("*"),
      supabase
        .from("app_settings")
        .select("key, value")
        .in("key", ["tr_cash_balance", "monthly_budget", "tr_realized_pnl"]),
    ]);

    if (txRes.error || catRes.error || posRes.error) {
      return NextResponse.json(
        {
          error:
            txRes.error?.message ??
            catRes.error?.message ??
            posRes.error?.message ??
            "Errore panoramica",
        },
        { status: 500 }
      );
    }

    const catById = new Map(
      (catRes.data ?? []).map((c) => [c.id, c])
    );

    let monthExpense = 0;
    let monthIncome = 0;
    const spendByCat = new Map<
      string,
      { name: string; color: string; total: number }
    >();

    const monthTx = (txRes.data ?? []).map((t) => ({
      ...t,
      amount: Number(t.amount),
    }));

    for (const tx of monthTx) {
      if (tx.type === "expense") {
        monthExpense += tx.amount;
        const cat = tx.category_id ? catById.get(tx.category_id) : null;
        const key = cat?.id ?? "none";
        const cur = spendByCat.get(key);
        if (cur) cur.total += tx.amount;
        else {
          spendByCat.set(key, {
            name: cat?.name ?? "Senza categoria",
            color: cat?.color ?? "#64748b",
            total: tx.amount,
          });
        }
      } else {
        monthIncome += tx.amount;
      }
    }

    const topCategories = Array.from(spendByCat.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 4);

    const rawPositions = posRes.data ?? [];
    const livePrices = await Promise.all(
      rawPositions.map((p) =>
        p.ticker ? fetchMarketPrice(String(p.ticker)) : Promise.resolve(null)
      )
    );

    let portfolioValue = 0;
    let portfolioInvested = 0;
    let monthlyPacTotal = 0;

    rawPositions.forEach((p, idx) => {
      const shares = Number(p.shares ?? 0);
      const avg = Number(p.avg_price ?? 0);
      const manual =
        p.manual_price !== null && p.manual_price !== undefined
          ? Number(p.manual_price)
          : null;
      const price = livePrices[idx] ?? (manual && manual > 0 ? manual : avg);

      portfolioInvested += shares * avg;
      portfolioValue += shares * price;

      if (p.has_pac) {
        monthlyPacTotal += getMonthlyPacEquivalent(
          p.pac_amount !== null ? Number(p.pac_amount) : null,
          (p.pac_frequency as PacFrequency) ?? null
        );
      }
    });

    let trCashBalance = 0;
    let monthlyBudget = 0;
    let realizedPnl = 0;
    for (const s of settingsRes.data ?? []) {
      const val = s.value as { amount?: unknown } | null;
      if (s.key === "tr_cash_balance" && typeof val?.amount === "number") {
        trCashBalance = val.amount;
      }
      if (s.key === "monthly_budget" && typeof val?.amount === "number") {
        monthlyBudget = val.amount;
      }
      if (s.key === "tr_realized_pnl" && typeof val?.amount === "number") {
        realizedPnl = val.amount;
      }
    }

    portfolioValue = Math.round(portfolioValue * 100) / 100;
    portfolioInvested = Math.round(portfolioInvested * 100) / 100;
    const portfolioPnL =
      Math.round((portfolioValue - portfolioInvested + realizedPnl) * 100) / 100;
    const effectiveInvested = Math.max(0, portfolioInvested - realizedPnl);
    const portfolioPnLPct =
      effectiveInvested > 0
        ? Math.round((portfolioPnL / effectiveInvested) * 10000) / 100
        : 0;

    const recentTransactions = monthTx.slice(0, 5).map((tx) => {
      const cat = tx.category_id ? catById.get(tx.category_id) : null;
      return {
        id: tx.id,
        date: tx.date,
        type: tx.type,
        amount: tx.amount,
        description: tx.description,
        categoryName: cat?.name ?? "Senza categoria",
        categoryColor: cat?.color ?? "#64748b",
      };
    });

    return NextResponse.json({
      dbReady: true,
      monthKey,
      expenses: {
        monthExpense: Math.round(monthExpense * 100) / 100,
        monthIncome: Math.round(monthIncome * 100) / 100,
        monthNet: Math.round((monthIncome - monthExpense) * 100) / 100,
        monthlyBudget,
        topCategories,
        recentTransactions,
      },
      investments: {
        portfolioValue,
        portfolioInvested,
        portfolioPnL,
        portfolioPnLPct,
        trCashBalance,
        monthlyPacTotal: Math.round(monthlyPacTotal * 100) / 100,
        positionsCount: rawPositions.length,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Errore nel caricamento della panoramica.",
      },
      { status: 500 }
    );
  }
}

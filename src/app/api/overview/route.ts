import { connection, NextResponse } from "next/server";
import { computeNextRunDate, processDueRecurring } from "@/lib/auto-recurring";
import {
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from "@/lib/format";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { RecurringFrequency } from "@/lib/types";

function toMonthlyEquivalent(
  amount: number,
  frequency: RecurringFrequency
): number {
  if (frequency === "weekly") return amount * 4.333;
  if (frequency === "biweekly") return amount * 2.167;
  if (frequency === "yearly") return amount / 12;
  return amount;
}

function getMonthEndISO(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${monthKey}-${String(lastDay).padStart(2, "0")}`;
}

export async function GET() {
  await connection();

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ dbReady: false });
  }

  try {
    const supabase = getSupabaseAdmin();
    await processDueRecurring(supabase);

    const monthKey = getCurrentMonthKey();
    const monthStart = `${monthKey}-01`;
    const monthEnd = getMonthEndISO(monthKey);
    const todayISO = getTodayISO();

    // Stesso intervallo di giorni del mese precedente (es. 1-9 Nov vs 1-9 Dic)
    const prevMonthKey = shiftMonthKey(monthKey, -1);
    const prevMonthStart = `${prevMonthKey}-01`;
    const todayDay = Number(todayISO.split("-")[2]) || 1;
    const prevLastDay = Number(getMonthEndISO(prevMonthKey).split("-")[2]) || 28;
    const prevMonthCutoff = `${prevMonthKey}-${String(
      Math.min(todayDay, prevLastDay)
    ).padStart(2, "0")}`;

    const [allTxRes, accRes, catRes, recRes, budgetRes] = await Promise.all([
      supabase
        .from("transactions")
        .select("id, date, type, amount, account_id, category_id, description")
        .lte("date", todayISO)
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(5000),
      supabase
        .from("accounts")
        .select("id, name, type, initial_balance, is_default")
        .order("is_default", { ascending: false })
        .order("name"),
      supabase.from("categories").select("id, name, color"),
      supabase
        .from("recurring_rules")
        .select("*")
        .eq("active", true)
        .order("next_run_date", { ascending: true }),
      supabase
        .from("app_settings")
        .select("value")
        .eq("key", "monthly_budget")
        .maybeSingle(),
    ]);

    if (allTxRes.error || accRes.error || catRes.error || recRes.error) {
      return NextResponse.json(
        {
          error:
            allTxRes.error?.message ??
            accRes.error?.message ??
            catRes.error?.message ??
            recRes.error?.message ??
            "Errore panoramica",
        },
        { status: 500 }
      );
    }

    const catById = new Map((catRes.data ?? []).map((c) => [c.id, c]));
    const transferCatIds = new Set(
      (catRes.data ?? [])
        .filter((c) => c.name.toLowerCase() === "trasferimento")
        .map((c) => c.id)
    );

    const balanceByAccount = new Map<string, number>();
    for (const acc of accRes.data ?? []) {
      balanceByAccount.set(acc.id, Number(acc.initial_balance ?? 0));
    }

    let monthExpense = 0;
    let monthIncome = 0;
    let prevMonthExpense = 0;
    const spendByCat = new Map<
      string,
      { name: string; color: string; total: number }
    >();
    const incomeByCat = new Map<
      string,
      { name: string; color: string; total: number }
    >();

    const allTx = (allTxRes.data ?? []).map((t) => ({
      ...t,
      amount: Number(t.amount),
    }));

    const monthTx: typeof allTx = [];

    for (const tx of allTx) {
      if (tx.account_id && balanceByAccount.has(tx.account_id)) {
        const cur = balanceByAccount.get(tx.account_id) ?? 0;
        balanceByAccount.set(
          tx.account_id,
          cur + (tx.type === "income" ? tx.amount : -tx.amount)
        );
      }

      const isTransfer = Boolean(
        tx.category_id && transferCatIds.has(tx.category_id)
      );

      // Confronto mese precedente (stesso intervallo giorni)
      if (
        !isTransfer &&
        tx.type === "expense" &&
        tx.date >= prevMonthStart &&
        tx.date <= prevMonthCutoff
      ) {
        prevMonthExpense += tx.amount;
      }

      if (tx.date >= monthStart) {
        monthTx.push(tx);
        if (isTransfer) continue;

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
          const cat = tx.category_id ? catById.get(tx.category_id) : null;
          const key = cat?.id ?? "none";
          const cur = incomeByCat.get(key);
          if (cur) cur.total += tx.amount;
          else {
            incomeByCat.set(key, {
              name: cat?.name ?? "Senza categoria",
              color: cat?.color ?? "#10b981",
              total: tx.amount,
            });
          }
        }
      }
    }

    const accountBalances = (accRes.data ?? []).map((acc) => ({
      id: acc.id,
      name: acc.name,
      type: acc.type,
      balance: Math.round((balanceByAccount.get(acc.id) ?? 0) * 100) / 100,
    }));

    const totalBalance =
      Math.round(
        accountBalances.reduce((sum, a) => sum + a.balance, 0) * 100
      ) / 100;

    const topCategories = Array.from(spendByCat.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 4);

    const topIncomeCategories = Array.from(incomeByCat.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 4);

    const budgetObj = budgetRes.data?.value as { amount?: unknown } | null;
    const monthlyBudget =
      typeof budgetObj?.amount === "number" ? budgetObj.amount : 0;

    // Calcola addebiti ricorrenti ancora in scadenza entro fine mese corrente
    let remainingThisMonth = 0;
    const activeRules = (recRes.data ?? []).map((r) => {
      const amt = Number(r.amount);
      const freq = r.frequency as RecurringFrequency;
      const daySetting =
        r.day_of_month !== null && r.day_of_month !== undefined
          ? Number(r.day_of_month)
          : null;

      let cursor = String(r.next_run_date);
      let guard = 0;
      while (cursor > todayISO && cursor <= monthEnd && guard < 10) {
        remainingThisMonth += amt;
        cursor = computeNextRunDate(cursor, freq, daySetting);
        guard += 1;
      }

      const cat = r.category_id ? catById.get(r.category_id) : null;
      const isInvestment =
        (cat?.name ?? "").toLowerCase().includes("investiment") ||
        String(r.name).toLowerCase().includes("trade republic");
      return {
        id: r.id,
        name: r.name,
        amount: amt,
        frequency: freq,
        next_run_date: r.next_run_date,
        section: isInvestment ? ("investment" as const) : ("subscription" as const),
      };
    });

    remainingThisMonth = Math.round(remainingThisMonth * 100) / 100;
    const projectedEndOfMonthBalance =
      Math.round((totalBalance - remainingThisMonth) * 100) / 100;

    const recurringMonthlyTotal =
      Math.round(
        activeRules.reduce(
          (sum, r) => sum + toMonthlyEquivalent(r.amount, r.frequency),
          0
        ) * 100
      ) / 100;

    const expenseDeltaPct =
      prevMonthExpense > 0
        ? Math.round(
            ((monthExpense - prevMonthExpense) / prevMonthExpense) * 100
          )
        : null;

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
      balances: {
        totalBalance,
        remainingThisMonth,
        projectedEndOfMonthBalance,
        accounts: accountBalances,
      },
      expenses: {
        monthExpense: Math.round(monthExpense * 100) / 100,
        monthIncome: Math.round(monthIncome * 100) / 100,
        monthNet: Math.round((monthIncome - monthExpense) * 100) / 100,
        prevMonthExpense: Math.round(prevMonthExpense * 100) / 100,
        expenseDeltaPct,
        monthlyBudget,
        topCategories,
        topIncomeCategories,
        recentTransactions,
      },
      recurring: {
        monthlyTotal: recurringMonthlyTotal,
        activeCount: activeRules.length,
        upcoming: activeRules.slice(0, 4),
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

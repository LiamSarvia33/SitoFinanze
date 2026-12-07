import { connection, NextResponse } from "next/server";
import { processDueRecurring } from "@/lib/auto-recurring";
import { getCurrentMonthKey, getTodayISO } from "@/lib/format";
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
    const todayISO = getTodayISO();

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
    const spendByCat = new Map<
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

      if (tx.date >= monthStart) {
        monthTx.push(tx);
        const isTransfer = Boolean(
          tx.category_id && transferCatIds.has(tx.category_id)
        );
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

    const budgetObj = budgetRes.data?.value as { amount?: unknown } | null;
    const monthlyBudget =
      typeof budgetObj?.amount === "number" ? budgetObj.amount : 0;

    const activeRules = (recRes.data ?? []).map((r) => {
      const cat = r.category_id ? catById.get(r.category_id) : null;
      const isInvestment =
        (cat?.name ?? "").toLowerCase().includes("investiment") ||
        String(r.name).toLowerCase().includes("trade republic");
      return {
        id: r.id,
        name: r.name,
        amount: Number(r.amount),
        frequency: r.frequency as RecurringFrequency,
        next_run_date: r.next_run_date,
        section: isInvestment ? ("investment" as const) : ("subscription" as const),
      };
    });

    const recurringMonthlyTotal =
      Math.round(
        activeRules.reduce(
          (sum, r) => sum + toMonthlyEquivalent(r.amount, r.frequency),
          0
        ) * 100
      ) / 100;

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
        accounts: accountBalances,
      },
      expenses: {
        monthExpense: Math.round(monthExpense * 100) / 100,
        monthIncome: Math.round(monthIncome * 100) / 100,
        monthNet: Math.round((monthIncome - monthExpense) * 100) / 100,
        monthlyBudget,
        topCategories,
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

import { connection, NextResponse } from "next/server";
import { processDueRecurring } from "@/lib/auto-recurring";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  await connection();
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      dbReady: false,
      accounts: [],
      categories: [],
      transactions: [],
      recurringRules: [],
      monthlyBudget: 0,
    });
  }

  try {
    const supabase = getSupabaseAdmin();
    await processDueRecurring(supabase);

    const [accountsRes, categoriesRes, txRes, recurringRes, settingRes] =
      await Promise.all([
        supabase.from("accounts").select("*").order("is_default", { ascending: false }).order("name"),
        supabase.from("categories").select("*").order("name"),
        supabase
          .from("transactions")
          .select("*")
          .order("date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(3000),
        supabase
          .from("recurring_rules")
          .select("*")
          .order("active", { ascending: false })
          .order("next_run_date", { ascending: true }),
        supabase
          .from("app_settings")
          .select("value")
          .eq("key", "monthly_budget")
          .maybeSingle(),
      ]);

    if (
      accountsRes.error ||
      categoriesRes.error ||
      txRes.error ||
      recurringRes.error
    ) {
      const msg =
        accountsRes.error?.message ??
        categoriesRes.error?.message ??
        txRes.error?.message ??
        recurringRes.error?.message ??
        "Errore database";
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    const budgetObj = settingRes.data?.value as { amount?: unknown } | null;
    const monthlyBudget =
      typeof budgetObj?.amount === "number" ? budgetObj.amount : 0;

    return NextResponse.json({
      dbReady: true,
      accounts: (accountsRes.data ?? []).map((a) => ({
        ...a,
        initial_balance: Number(a.initial_balance ?? 0),
      })),
      categories: (categoriesRes.data ?? []).map((c) => ({
        ...c,
        monthly_budget:
          c.monthly_budget !== null && c.monthly_budget !== undefined
            ? Number(c.monthly_budget)
            : null,
      })),
      transactions: (txRes.data ?? []).map((t) => ({
        ...t,
        amount: Number(t.amount),
      })),
      recurringRules: (recurringRes.data ?? []).map((r) => ({
        ...r,
        amount: Number(r.amount),
      })),
      monthlyBudget,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Errore nel caricamento delle spese.",
      },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export async function PATCH(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as { monthlyBudget?: unknown };
    const amount = Number(body.monthlyBudget);

    if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) {
      return NextResponse.json(
        { error: "Budget mensile non valido." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const rounded = Math.round(amount * 100) / 100;

    const { error } = await supabase.from("app_settings").upsert(
      {
        key: "monthly_budget",
        value: { amount: rounded },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ monthlyBudget: rounded });
  } catch {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
}

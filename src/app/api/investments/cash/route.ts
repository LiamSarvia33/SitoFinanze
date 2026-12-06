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
    const body = (await request.json()) as { amount?: unknown };
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) {
      return NextResponse.json({ error: "Importo non valido." }, { status: 400 });
    }

    const rounded = Math.round(amount * 100) / 100;
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("app_settings").upsert(
      {
        key: "tr_cash_balance",
        value: { amount: rounded, currency: "EUR" },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ trCashBalance: rounded });
  } catch {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
}

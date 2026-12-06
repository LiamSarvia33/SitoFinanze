import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getTodayISO } from "@/lib/format";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Aggiorna il saldo attuale di un conto calcolando automaticamente
 * il valore corretto di initial_balance rispetto ai movimenti fino ad oggi.
 */
export async function PATCH(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      id?: unknown;
      targetBalance?: unknown;
    };

    const id = typeof body.id === "string" ? body.id : "";
    const targetBalance = Number(body.targetBalance);

    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "ID conto non valido." }, { status: 400 });
    }
    if (!Number.isFinite(targetBalance) || Math.abs(targetBalance) > 10_000_000) {
      return NextResponse.json({ error: "Saldo non valido." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const todayISO = getTodayISO();

    const { data: txList, error: txErr } = await supabase
      .from("transactions")
      .select("type, amount")
      .eq("account_id", id)
      .lte("date", todayISO);

    if (txErr) {
      return NextResponse.json({ error: txErr.message }, { status: 500 });
    }

    let netTx = 0;
    for (const tx of txList ?? []) {
      const amt = Number(tx.amount);
      if (tx.type === "income") netTx += amt;
      else netTx -= amt;
    }

    const newInitial = Math.round((targetBalance - netTx) * 100) / 100;

    const { data: updated, error: updErr } = await supabase
      .from("accounts")
      .update({ initial_balance: newInitial })
      .eq("id", id)
      .select("*")
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({
      account: {
        ...updated,
        initial_balance: Number(updated.initial_balance),
      },
      balance: Math.round(targetBalance * 100) / 100,
    });
  } catch {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
}

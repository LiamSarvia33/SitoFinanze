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

/**
 * Elimina un conto spostando prima eventuali movimenti e ricorrenti
 * verso un altro conto rimasto (es. Conto) per non perdere storico.
 */
export async function DELETE(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "ID conto non valido." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { data: allAccounts, error: listErr } = await supabase
    .from("accounts")
    .select("id, name, is_default")
    .order("is_default", { ascending: false })
    .order("name");

  if (listErr || !allAccounts) {
    return NextResponse.json(
      { error: listErr?.message ?? "Errore caricamento conti." },
      { status: 500 }
    );
  }

  const remaining = allAccounts.filter((a) => a.id !== id);
  if (remaining.length === 0) {
    return NextResponse.json(
      { error: "Devi mantenere almeno un conto attivo." },
      { status: 400 }
    );
  }

  const fallback =
    remaining.find((a) => a.name.toLowerCase() === "conto") ??
    remaining.find((a) => a.is_default) ??
    remaining[0];

  await Promise.all([
    supabase
      .from("transactions")
      .update({ account_id: fallback.id })
      .eq("account_id", id),
    supabase
      .from("recurring_rules")
      .update({ account_id: fallback.id })
      .eq("account_id", id),
  ]);

  const { error: delErr } = await supabase
    .from("accounts")
    .delete()
    .eq("id", id);

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, reassignedTo: fallback.name });
}

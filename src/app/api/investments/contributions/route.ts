import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { advancePacDate } from "@/lib/market-prices";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { PacFrequency } from "@/lib/types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      position_id?: unknown;
      date?: unknown;
      amount?: unknown;
      price_per_share?: unknown;
      notes?: unknown;
      advance_pac?: unknown;
    };

    const positionId =
      typeof body.position_id === "string" ? body.position_id : "";
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const amount = Number(body.amount);
    const pricePerShare = Number(body.price_per_share);
    const notes =
      typeof body.notes === "string" ? body.notes.trim().slice(0, 200) : "";

    if (!UUID_RE.test(positionId)) {
      return NextResponse.json({ error: "Posizione non valida." }, { status: 400 });
    }
    if (!ISO_DATE_RE.test(date)) {
      return NextResponse.json({ error: "Data non valida." }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Importo non valido." }, { status: 400 });
    }
    if (!Number.isFinite(pricePerShare) || pricePerShare <= 0) {
      return NextResponse.json(
        { error: "Prezzo per quota non valido." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: pos, error: posErr } = await supabase
      .from("investment_positions")
      .select("*")
      .eq("id", positionId)
      .single();

    if (posErr || !pos) {
      return NextResponse.json(
        { error: "Posizione non trovata." },
        { status: 404 }
      );
    }

    const addedShares = Math.round((amount / pricePerShare) * 1_000_000) / 1_000_000;
    const oldShares = Number(pos.shares ?? 0);
    const oldAvg = Number(pos.avg_price ?? 0);
    const newShares = Math.round((oldShares + addedShares) * 1_000_000) / 1_000_000;
    const newAvg =
      newShares > 0
        ? Math.round(
            ((oldShares * oldAvg + amount) / newShares) * 10000
          ) / 10000
        : pricePerShare;

    const { data: contrib, error: contribErr } = await supabase
      .from("investment_contributions")
      .insert({
        position_id: positionId,
        date,
        amount: Math.round(amount * 100) / 100,
        shares: addedShares,
        price_per_share: Math.round(pricePerShare * 10000) / 10000,
        notes,
      })
      .select("*")
      .single();

    if (contribErr) {
      return NextResponse.json({ error: contribErr.message }, { status: 500 });
    }

    const updates: Record<string, unknown> = {
      shares: newShares,
      avg_price: newAvg,
      updated_at: new Date().toISOString(),
    };

    if (body.advance_pac && pos.has_pac && pos.pac_frequency) {
      const baseDate =
        typeof pos.pac_next_date === "string" && ISO_DATE_RE.test(pos.pac_next_date)
          ? pos.pac_next_date
          : date;
      updates.pac_next_date = advancePacDate(
        baseDate,
        pos.pac_frequency as PacFrequency
      );
    }

    const { error: updErr } = await supabase
      .from("investment_positions")
      .update(updates)
      .eq("id", positionId);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({ contribution: contrib }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
}

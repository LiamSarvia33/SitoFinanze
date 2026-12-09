import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "ID non valido." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as {
      date?: unknown;
      type?: unknown;
      amount?: unknown;
      account_id?: unknown;
      category_id?: unknown;
      description?: unknown;
    };

    const type =
      body.type === "income"
        ? "income"
        : body.type === "expense"
          ? "expense"
          : null;
    const amount = Number(body.amount);
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const description =
      typeof body.description === "string"
        ? body.description.trim().slice(0, 240)
        : "";

    if (!type) {
      return NextResponse.json({ error: "Tipo non valido." }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      return NextResponse.json(
        { error: "Inserisci un importo valido maggiore di 0." },
        { status: 400 }
      );
    }
    if (!ISO_DATE_RE.test(date)) {
      return NextResponse.json({ error: "Data non valida." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("transactions")
      .update({
        date,
        type,
        amount: Math.round(amount * 100) / 100,
        account_id:
          typeof body.account_id === "string" && UUID_RE.test(body.account_id)
            ? body.account_id
            : null,
        category_id:
          typeof body.category_id === "string" && UUID_RE.test(body.category_id)
            ? body.category_id
            : null,
        description,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      transaction: { ...data, amount: Number(data.amount) },
    });
  } catch {
    return NextResponse.json(
      { error: "Richiesta non valida." },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "ID non valido." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  const { data: tx } = await supabase
    .from("transactions")
    .select("id, date, type, amount, description, category_id, created_at")
    .eq("id", id)
    .maybeSingle();

  const idsToDelete: string[] = [id];

  // Se e' un trasferimento tra conti, elimina automaticamente anche la riga gemella
  if (
    tx &&
    typeof tx.description === "string" &&
    (tx.description.startsWith("Trasferimento →") ||
      tx.description.startsWith("Trasferimento ←"))
  ) {
    const oppositeType = tx.type === "expense" ? "income" : "expense";
    const oppositePrefix =
      tx.type === "expense" ? "Trasferimento ←%" : "Trasferimento →%";

    const { data: candidates } = await supabase
      .from("transactions")
      .select("id, created_at")
      .eq("date", tx.date)
      .eq("type", oppositeType)
      .eq("amount", tx.amount)
      .ilike("description", oppositePrefix)
      .neq("id", id)
      .limit(5);

    if (candidates && candidates.length > 0) {
      const targetTime = Date.parse(tx.created_at);
      let best = candidates[0];
      let bestDiff = Math.abs(Date.parse(best.created_at) - targetTime);
      for (const c of candidates.slice(1)) {
        const diff = Math.abs(Date.parse(c.created_at) - targetTime);
        if (diff < bestDiff) {
          best = c;
          bestDiff = diff;
        }
      }
      if (bestDiff <= 10_000) {
        idsToDelete.push(best.id);
      }
    }
  }

  const { error } = await supabase
    .from("transactions")
    .delete()
    .in("id", idsToDelete);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, deletedIds: idsToDelete });
}

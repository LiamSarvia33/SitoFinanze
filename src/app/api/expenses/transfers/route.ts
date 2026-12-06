import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getTodayISO } from "@/lib/format";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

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
      fromAccountId?: unknown;
      toAccountId?: unknown;
      amount?: unknown;
      date?: unknown;
      description?: unknown;
    };

    const fromAccountId =
      typeof body.fromAccountId === "string" ? body.fromAccountId : "";
    const toAccountId =
      typeof body.toAccountId === "string" ? body.toAccountId : "";
    const amount = Number(body.amount);
    const date =
      typeof body.date === "string" && ISO_DATE_RE.test(body.date.trim())
        ? body.date.trim()
        : getTodayISO();
    const note =
      typeof body.description === "string"
        ? body.description.trim().slice(0, 160)
        : "";

    if (!UUID_RE.test(fromAccountId) || !UUID_RE.test(toAccountId)) {
      return NextResponse.json(
        { error: "Seleziona entrambi i conti." },
        { status: 400 }
      );
    }
    if (fromAccountId === toAccountId) {
      return NextResponse.json(
        { error: "Il conto di partenza e quello di destinazione devono essere diversi." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      return NextResponse.json(
        { error: "Inserisci un importo valido maggiore di 0." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Carica i nomi dei due conti
    const { data: accounts, error: accErr } = await supabase
      .from("accounts")
      .select("id, name")
      .in("id", [fromAccountId, toAccountId]);

    if (accErr || !accounts || accounts.length < 2) {
      return NextResponse.json(
        { error: "Conti non trovati." },
        { status: 404 }
      );
    }

    const fromAcc = accounts.find((a) => a.id === fromAccountId);
    const toAcc = accounts.find((a) => a.id === toAccountId);
    if (!fromAcc || !toAcc) {
      return NextResponse.json({ error: "Conti non trovati." }, { status: 404 });
    }

    // Assicura l'esistenza delle categorie di sistema "Trasferimento"
    const { data: transferCats, error: catErr } = await supabase
      .from("categories")
      .upsert(
        [
          { name: "Trasferimento", type: "expense", color: "#64748b" },
          { name: "Trasferimento", type: "income", color: "#64748b" },
        ],
        { onConflict: "name,type" }
      )
      .select("id, type");

    if (catErr || !transferCats) {
      return NextResponse.json(
        { error: catErr?.message ?? "Errore categoria trasferimento." },
        { status: 500 }
      );
    }

    const outCatId =
      transferCats.find((c) => c.type === "expense")?.id ?? null;
    const inCatId =
      transferCats.find((c) => c.type === "income")?.id ?? null;

    const rounded = Math.round(amount * 100) / 100;
    const suffix = note ? ` · ${note}` : "";

    const { data: inserted, error: insErr } = await supabase
      .from("transactions")
      .insert([
        {
          date,
          type: "expense",
          amount: rounded,
          account_id: fromAccountId,
          category_id: outCatId,
          description: `Trasferimento → ${toAcc.name}${suffix}`,
          is_recurring: false,
        },
        {
          date,
          type: "income",
          amount: rounded,
          account_id: toAccountId,
          category_id: inCatId,
          description: `Trasferimento ← ${fromAcc.name}${suffix}`,
          is_recurring: false,
        },
      ])
      .select("*");

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        transactions: (inserted ?? []).map((t) => ({
          ...t,
          amount: Number(t.amount),
        })),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
}

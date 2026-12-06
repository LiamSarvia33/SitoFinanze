import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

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
      date?: unknown;
      type?: unknown;
      amount?: unknown;
      account_id?: unknown;
      category_id?: unknown;
      description?: unknown;
      is_recurring?: unknown;
    };

    const type = body.type === "income" ? "income" : body.type === "expense" ? "expense" : null;
    const amount = Number(body.amount);
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const description =
      typeof body.description === "string" ? body.description.trim().slice(0, 240) : "";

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
      .insert({
        date,
        type,
        amount: Math.round(amount * 100) / 100,
        account_id:
          typeof body.account_id === "string" && body.account_id
            ? body.account_id
            : null,
        category_id:
          typeof body.category_id === "string" && body.category_id
            ? body.category_id
            : null,
        description,
        is_recurring: Boolean(body.is_recurring),
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { transaction: { ...data, amount: Number(data.amount) } },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Richiesta non valida." },
      { status: 400 }
    );
  }
}

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { RecurringFrequency } from "@/lib/types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_FREQ = new Set<RecurringFrequency>([
  "weekly",
  "biweekly",
  "monthly",
  "yearly",
]);

function advanceDate(isoDate: string, frequency: RecurringFrequency): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (frequency === "weekly") date.setUTCDate(date.getUTCDate() + 7);
  else if (frequency === "biweekly") date.setUTCDate(date.getUTCDate() + 14);
  else if (frequency === "monthly") date.setUTCMonth(date.getUTCMonth() + 1);
  else if (frequency === "yearly") date.setUTCFullYear(date.getUTCFullYear() + 1);

  return date.toISOString().slice(0, 10);
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      name?: unknown;
      type?: unknown;
      amount?: unknown;
      account_id?: unknown;
      category_id?: unknown;
      frequency?: unknown;
      next_run_date?: unknown;
    };

    const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    const type = body.type === "income" ? "income" : "expense";
    const amount = Number(body.amount);
    const frequency =
      typeof body.frequency === "string" &&
      VALID_FREQ.has(body.frequency as RecurringFrequency)
        ? (body.frequency as RecurringFrequency)
        : "monthly";
    const nextRunDate =
      typeof body.next_run_date === "string" && ISO_DATE_RE.test(body.next_run_date)
        ? body.next_run_date
        : new Date().toISOString().slice(0, 10);

    if (!name || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Inserisci nome e importo valido." },
        { status: 400 }
      );
    }

    const dayOfMonth = Number(nextRunDate.split("-")[2]) || 1;
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("recurring_rules")
      .insert({
        name,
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
        frequency,
        day_of_month: dayOfMonth,
        next_run_date: nextRunDate,
        active: true,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { rule: { ...data, amount: Number(data.amount) } },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
}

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
      action?: unknown;
      active?: unknown;
    };

    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "ID non valido." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    // Registra la spesa ricorrente oggi e avanza next_run_date
    if (body.action === "log_now") {
      const { data: rule, error: fetchErr } = await supabase
        .from("recurring_rules")
        .select("*")
        .eq("id", id)
        .single();

      if (fetchErr || !rule) {
        return NextResponse.json({ error: "Regola non trovata." }, { status: 404 });
      }

      const txDate = new Date().toISOString().slice(0, 10);
      const { data: tx, error: txErr } = await supabase
        .from("transactions")
        .insert({
          date: txDate,
          type: rule.type,
          amount: Number(rule.amount),
          account_id: rule.account_id,
          category_id: rule.category_id,
          description: rule.name,
          is_recurring: true,
        })
        .select("*")
        .single();

      if (txErr) {
        return NextResponse.json({ error: txErr.message }, { status: 500 });
      }

      const nextDate = advanceDate(
        rule.next_run_date,
        rule.frequency as RecurringFrequency
      );
      const { data: updatedRule, error: updErr } = await supabase
        .from("recurring_rules")
        .update({ next_run_date: nextDate })
        .eq("id", id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      return NextResponse.json({
        transaction: { ...tx, amount: Number(tx.amount) },
        rule: { ...updatedRule, amount: Number(updatedRule.amount) },
      });
    }

    const { data, error } = await supabase
      .from("recurring_rules")
      .update({ active: Boolean(body.active) })
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      rule: { ...data, amount: Number(data.amount) },
    });
  } catch {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "ID non valido." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("recurring_rules").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

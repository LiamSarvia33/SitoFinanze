import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  computeNextRunDate,
  computeUpcomingDateFromSchedule,
} from "@/lib/auto-recurring";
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

async function resolveSectionCategoryId(
  section: "subscription" | "investment"
): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const catName = section === "investment" ? "Investimenti" : "Abbonamenti";
  const color = section === "investment" ? "#10b981" : "#6366f1";

  const { data } = await supabase
    .from("categories")
    .upsert({ name: catName, type: "expense", color }, { onConflict: "name,type" })
    .select("id")
    .single();

  return data?.id ?? null;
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
      amount?: unknown;
      account_id?: unknown;
      category_id?: unknown;
      section?: unknown;
      frequency?: unknown;
      day_of_month?: unknown;
      next_run_date?: unknown;
    };

    const name =
      typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
    const amount = Number(body.amount);
    const frequency: RecurringFrequency =
      typeof body.frequency === "string" &&
      VALID_FREQ.has(body.frequency as RecurringFrequency)
        ? (body.frequency as RecurringFrequency)
        : "monthly";

    const maxDay =
      frequency === "weekly" || frequency === "biweekly" ? 7 : 31;
    const rawDay = Number(body.day_of_month);
    const daySetting =
      Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= maxDay ? rawDay : 1;

    const nextRunDate =
      typeof body.next_run_date === "string" &&
      ISO_DATE_RE.test(body.next_run_date)
        ? body.next_run_date
        : computeUpcomingDateFromSchedule(frequency, daySetting);

    if (!name || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Inserisci nome e importo valido." },
        { status: 400 }
      );
    }

    let categoryId =
      typeof body.category_id === "string" && UUID_RE.test(body.category_id)
        ? body.category_id
        : null;

    if (body.section === "investment" || body.section === "subscription") {
      categoryId = await resolveSectionCategoryId(body.section);
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("recurring_rules")
      .insert({
        name,
        type: "expense",
        amount: Math.round(amount * 100) / 100,
        account_id:
          typeof body.account_id === "string" && UUID_RE.test(body.account_id)
            ? body.account_id
            : null,
        category_id: categoryId,
        frequency,
        day_of_month: daySetting,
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
      name?: unknown;
      amount?: unknown;
      account_id?: unknown;
      category_id?: unknown;
      section?: unknown;
      frequency?: unknown;
      day_of_month?: unknown;
      next_run_date?: unknown;
      active?: unknown;
    };

    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "ID non valido." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    // Azione 1-click: registra subito il movimento oggi e avanza next_run_date
    if (body.action === "log_now") {
      const { data: rule, error: fetchErr } = await supabase
        .from("recurring_rules")
        .select("*")
        .eq("id", id)
        .single();

      if (fetchErr || !rule) {
        return NextResponse.json(
          { error: "Abbonamento non trovato." },
          { status: 404 }
        );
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

      const nextDate = computeNextRunDate(
        rule.next_run_date,
        rule.frequency as RecurringFrequency,
        rule.day_of_month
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

    // Modifica completa di un abbonamento/investimento ricorrente
    const updates: Record<string, unknown> = {};

    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim().slice(0, 80);
    }
    if (body.amount !== undefined) {
      const amt = Number(body.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return NextResponse.json({ error: "Importo non valido." }, { status: 400 });
      }
      updates.amount = Math.round(amt * 100) / 100;
    }
    if (body.account_id !== undefined) {
      updates.account_id =
        typeof body.account_id === "string" && UUID_RE.test(body.account_id)
          ? body.account_id
          : null;
    }
    if (body.section === "investment" || body.section === "subscription") {
      updates.category_id = await resolveSectionCategoryId(body.section);
    } else if (
      typeof body.category_id === "string" &&
      UUID_RE.test(body.category_id)
    ) {
      updates.category_id = body.category_id;
    }

    let nextFreq: RecurringFrequency | null = null;
    if (
      typeof body.frequency === "string" &&
      VALID_FREQ.has(body.frequency as RecurringFrequency)
    ) {
      nextFreq = body.frequency as RecurringFrequency;
      updates.frequency = nextFreq;
    }

    if (body.day_of_month !== undefined) {
      const rawDay = Number(body.day_of_month);
      if (Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= 31) {
        updates.day_of_month = rawDay;
      }
    }

    if (
      typeof body.next_run_date === "string" &&
      ISO_DATE_RE.test(body.next_run_date)
    ) {
      updates.next_run_date = body.next_run_date;
    } else if (nextFreq && typeof updates.day_of_month === "number") {
      updates.next_run_date = computeUpcomingDateFromSchedule(
        nextFreq,
        updates.day_of_month
      );
    }

    if (typeof body.active === "boolean") {
      updates.active = body.active;
    }

    const { data, error } = await supabase
      .from("recurring_rules")
      .update(updates)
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

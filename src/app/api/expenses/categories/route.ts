import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
      color?: unknown;
      monthly_budget?: unknown;
    };

    const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
    const type = body.type === "income" ? "income" : body.type === "expense" ? "expense" : null;
    const color =
      typeof body.color === "string" && HEX_COLOR_RE.test(body.color)
        ? body.color
        : "#64748b";
    const rawBudget =
      body.monthly_budget === null || body.monthly_budget === "" || body.monthly_budget === undefined
        ? null
        : Number(body.monthly_budget);

    if (!name || !type) {
      return NextResponse.json(
        { error: "Nome e tipo categoria obbligatori." },
        { status: 400 }
      );
    }
    if (rawBudget !== null && (!Number.isFinite(rawBudget) || rawBudget < 0)) {
      return NextResponse.json(
        { error: "Budget mensile non valido." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("categories")
      .insert({
        name,
        type,
        color,
        monthly_budget:
          rawBudget && rawBudget > 0 ? Math.round(rawBudget * 100) / 100 : null,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json(
      {
        category: {
          ...data,
          monthly_budget:
            data.monthly_budget !== null ? Number(data.monthly_budget) : null,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Richiesta non valida." },
      { status: 400 }
    );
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
      name?: unknown;
      monthly_budget?: unknown;
      color?: unknown;
    };

    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "ID categoria non valido." }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.name === "string") {
      const trimmed = body.name.trim().slice(0, 60);
      if (!trimmed) {
        return NextResponse.json(
          { error: "Il nome categoria non puo' essere vuoto." },
          { status: 400 }
        );
      }
      updates.name = trimmed;
    }
    if (body.monthly_budget !== undefined) {
      if (body.monthly_budget === null || body.monthly_budget === "") {
        updates.monthly_budget = null;
      } else {
        const num = Number(body.monthly_budget);
        if (!Number.isFinite(num) || num < 0) {
          return NextResponse.json({ error: "Budget non valido." }, { status: 400 });
        }
        updates.monthly_budget = num > 0 ? Math.round(num * 100) / 100 : null;
      }
    }
    if (typeof body.color === "string" && HEX_COLOR_RE.test(body.color)) {
      updates.color = body.color;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("categories")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      category: {
        ...data,
        monthly_budget:
          data.monthly_budget !== null ? Number(data.monthly_budget) : null,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Richiesta non valida." },
      { status: 400 }
    );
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
  const { error } = await supabase.from("categories").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

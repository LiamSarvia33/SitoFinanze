import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { AssetType, PacFrequency } from "@/lib/types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_ASSETS = new Set<AssetType>(["etf", "stock", "bond", "crypto", "other"]);
const VALID_FREQ = new Set<PacFrequency>([
  "weekly",
  "twice_monthly",
  "monthly",
  "quarterly",
]);

function parsePositionPayload(body: Record<string, unknown>) {
  const name =
    typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  const ticker =
    typeof body.ticker === "string"
      ? body.ticker.trim().toUpperCase().slice(0, 20)
      : "";
  const isin =
    typeof body.isin === "string"
      ? body.isin.trim().toUpperCase().slice(0, 20)
      : "";
  const assetType =
    typeof body.asset_type === "string" &&
    VALID_ASSETS.has(body.asset_type as AssetType)
      ? (body.asset_type as AssetType)
      : "etf";
  const shares = Number(body.shares ?? 0);
  const avgPrice = Number(body.avg_price ?? 0);
  const manualPriceRaw =
    body.manual_price === "" ||
    body.manual_price === null ||
    body.manual_price === undefined
      ? null
      : Number(body.manual_price);
  const hasPac = Boolean(body.has_pac);
  const pacAmountRaw =
    hasPac &&
    body.pac_amount !== "" &&
    body.pac_amount !== null &&
    body.pac_amount !== undefined
      ? Number(body.pac_amount)
      : null;
  const pacFrequency =
    hasPac &&
    typeof body.pac_frequency === "string" &&
    VALID_FREQ.has(body.pac_frequency as PacFrequency)
      ? (body.pac_frequency as PacFrequency)
      : null;
  const pacNextDate =
    hasPac &&
    typeof body.pac_next_date === "string" &&
    ISO_DATE_RE.test(body.pac_next_date)
      ? body.pac_next_date
      : null;
  const color =
    typeof body.color === "string" && HEX_COLOR_RE.test(body.color)
      ? body.color
      : "#10b981";
  const notes =
    typeof body.notes === "string" ? body.notes.trim().slice(0, 240) : "";

  if (!name) {
    return { error: "Inserisci il nome dell'asset o ETF." };
  }
  if (!Number.isFinite(shares) || shares < 0) {
    return { error: "Numero di quote non valido." };
  }
  if (!Number.isFinite(avgPrice) || avgPrice < 0) {
    return { error: "Prezzo medio di carico (PMC) non valido." };
  }
  if (
    manualPriceRaw !== null &&
    (!Number.isFinite(manualPriceRaw) || manualPriceRaw < 0)
  ) {
    return { error: "Prezzo manuale non valido." };
  }
  if (
    hasPac &&
    (pacAmountRaw === null ||
      !Number.isFinite(pacAmountRaw) ||
      pacAmountRaw <= 0 ||
      !pacFrequency)
  ) {
    return { error: "Specifica importo e frequenza per il PAC attivo." };
  }

  return {
    record: {
      name,
      ticker,
      isin,
      asset_type: assetType,
      shares,
      avg_price: avgPrice,
      manual_price:
        manualPriceRaw && manualPriceRaw > 0 ? manualPriceRaw : null,
      has_pac: hasPac,
      pac_amount: pacAmountRaw ? Math.round(pacAmountRaw * 100) / 100 : null,
      pac_frequency: pacFrequency,
      pac_next_date: pacNextDate,
      color,
      notes,
      updated_at: new Date().toISOString(),
    },
  };
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const parsed = parsePositionPayload(body);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("investment_positions")
      .insert(parsed.record)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ position: data }, { status: 201 });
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
    const body = (await request.json()) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "ID posizione non valido." }, { status: 400 });
    }

    const parsed = parsePositionPayload(body);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("investment_positions")
      .update(parsed.record)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ position: data });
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
  const { error } = await supabase
    .from("investment_positions")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

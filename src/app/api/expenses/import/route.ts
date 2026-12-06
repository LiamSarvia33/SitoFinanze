import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { AccountType, TransactionType } from "@/lib/types";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PALETTE = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#ef4444",
  "#14b8a6",
  "#6366f1",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#06b6d4",
  "#64748b",
];

interface IncomingRow {
  date: string;
  accountName: string;
  categoryName: string;
  type: TransactionType;
  amount: number;
  description: string;
}

function inferAccountType(name: string): AccountType {
  const lower = name.toLowerCase();
  if (lower.includes("contant") || lower.includes("cash")) return "cash";
  if (lower.includes("carta") || lower.includes("card")) return "card";
  return "bank";
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase non configurato." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as { rows?: unknown };
    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      return NextResponse.json(
        { error: "Nessuna transazione da importare." },
        { status: 400 }
      );
    }

    if (body.rows.length > 5000) {
      return NextResponse.json(
        { error: "Limite massimo: 5000 righe per importazione." },
        { status: 400 }
      );
    }

    const validRows: IncomingRow[] = [];
    for (const item of body.rows) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const date = typeof r.date === "string" ? r.date.trim() : "";
      const type = r.type === "income" ? "income" : r.type === "expense" ? "expense" : null;
      const amount = Number(r.amount);
      if (!ISO_DATE_RE.test(date) || !type || !Number.isFinite(amount) || amount <= 0) {
        continue;
      }
      validRows.push({
        date,
        type,
        amount: Math.round(amount * 100) / 100,
        accountName:
          typeof r.accountName === "string" && r.accountName.trim()
            ? r.accountName.trim().slice(0, 60)
            : "Conto bancario",
        categoryName:
          typeof r.categoryName === "string" && r.categoryName.trim()
            ? r.categoryName.trim().slice(0, 60)
            : "Altro",
        description:
          typeof r.description === "string" ? r.description.trim().slice(0, 240) : "",
      });
    }

    if (validRows.length === 0) {
      return NextResponse.json(
        { error: "Nessuna riga valida trovata nel file CSV." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // 1. Carica conti e categorie esistenti
    const [accRes, catRes] = await Promise.all([
      supabase.from("accounts").select("id, name"),
      supabase.from("categories").select("id, name, type"),
    ]);

    if (accRes.error || catRes.error) {
      return NextResponse.json(
        { error: accRes.error?.message ?? catRes.error?.message ?? "Errore DB" },
        { status: 500 }
      );
    }

    const accountMap = new Map<string, string>();
    for (const a of accRes.data ?? []) {
      accountMap.set(a.name.toLowerCase(), a.id);
    }

    const categoryMap = new Map<string, string>();
    for (const c of catRes.data ?? []) {
      categoryMap.set(`${c.type}:${c.name.toLowerCase()}`, c.id);
    }

    // 2. Crea conti mancanti
    const missingAccounts = new Map<string, AccountType>();
    for (const row of validRows) {
      const key = row.accountName.toLowerCase();
      if (!accountMap.has(key) && !missingAccounts.has(key)) {
        missingAccounts.set(row.accountName, inferAccountType(row.accountName));
      }
    }

    if (missingAccounts.size > 0) {
      const toInsert = Array.from(missingAccounts.entries()).map(([name, type]) => ({
        name,
        type,
      }));
      const { data: createdAcc, error: accErr } = await supabase
        .from("accounts")
        .upsert(toInsert, { onConflict: "name" })
        .select("id, name");

      if (accErr) {
        return NextResponse.json({ error: accErr.message }, { status: 500 });
      }
      for (const a of createdAcc ?? []) {
        accountMap.set(a.name.toLowerCase(), a.id);
      }
    }

    // 3. Crea categorie mancanti
    const missingCats = new Map<string, { name: string; type: TransactionType }>();
    for (const row of validRows) {
      const key = `${row.type}:${row.categoryName.toLowerCase()}`;
      if (!categoryMap.has(key) && !missingCats.has(key)) {
        missingCats.set(key, { name: row.categoryName, type: row.type });
      }
    }

    if (missingCats.size > 0) {
      let colorIdx = (catRes.data ?? []).length;
      const toInsert = Array.from(missingCats.values()).map((c) => ({
        name: c.name,
        type: c.type,
        color: PALETTE[colorIdx++ % PALETTE.length],
      }));
      const { data: createdCat, error: catErr } = await supabase
        .from("categories")
        .upsert(toInsert, { onConflict: "name,type" })
        .select("id, name, type");

      if (catErr) {
        return NextResponse.json({ error: catErr.message }, { status: 500 });
      }
      for (const c of createdCat ?? []) {
        categoryMap.set(`${c.type}:${c.name.toLowerCase()}`, c.id);
      }
    }

    // 4. Inserisci transazioni a blocchi da 250
    const records = validRows.map((row) => ({
      date: row.date,
      type: row.type,
      amount: row.amount,
      account_id: accountMap.get(row.accountName.toLowerCase()) ?? null,
      category_id:
        categoryMap.get(`${row.type}:${row.categoryName.toLowerCase()}`) ?? null,
      description: row.description,
      is_recurring: false,
    }));

    const BATCH_SIZE = 250;
    for (let i = 0; i < records.length; i += BATCH_SIZE) {
      const batch = records.slice(i, i + BATCH_SIZE);
      const { error: insErr } = await supabase.from("transactions").insert(batch);
      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      imported: records.length,
      accountsCreated: missingAccounts.size,
      categoriesCreated: missingCats.size,
    });
  } catch {
    return NextResponse.json(
      { error: "Errore durante l'importazione CSV." },
      { status: 400 }
    );
  }
}

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getTodayISO } from "@/lib/format";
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

function txSignature(
  date: string,
  type: string,
  amount: number,
  description: string
): string {
  return `${date}|${type}|${amount.toFixed(2)}|${description.trim().toLowerCase()}`;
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

    const todayISO = getTodayISO();
    const validRows: IncomingRow[] = [];
    let skippedFuture = 0;

    for (const item of body.rows) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const date = typeof r.date === "string" ? r.date.trim() : "";
      const type =
        r.type === "income"
          ? "income"
          : r.type === "expense"
            ? "expense"
            : null;
      const amount = Number(r.amount);
      if (
        !ISO_DATE_RE.test(date) ||
        !type ||
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        continue;
      }
      // Ignora movimenti futuri programmati (es. ricorrenti Monefy 2027)
      if (date > todayISO) {
        skippedFuture += 1;
        continue;
      }
      validRows.push({
        date,
        type,
        amount: Math.round(amount * 100) / 100,
        accountName:
          typeof r.accountName === "string" && r.accountName.trim()
            ? r.accountName.trim().slice(0, 60)
            : "Conto",
        categoryName:
          typeof r.categoryName === "string" && r.categoryName.trim()
            ? r.categoryName.trim().slice(0, 60)
            : "Altro",
        description:
          typeof r.description === "string"
            ? r.description.trim().slice(0, 240)
            : "",
      });
    }

    if (validRows.length === 0) {
      return NextResponse.json(
        { error: "Nessuna riga valida trovata nel file CSV." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const dates = validRows.map((r) => r.date).sort();
    const minDate = dates[0];
    const maxDate = dates[dates.length - 1];

    // 1. Carica conti, categorie e transazioni esistenti nell'intervallo per deduplicare
    const [accRes, catRes, existingTxRes] = await Promise.all([
      supabase.from("accounts").select("id, name, is_default"),
      supabase.from("categories").select("id, name, type"),
      supabase
        .from("transactions")
        .select("date, type, amount, description")
        .gte("date", minDate)
        .lte("date", maxDate)
        .limit(10000),
    ]);

    if (accRes.error || catRes.error || existingTxRes.error) {
      return NextResponse.json(
        {
          error:
            accRes.error?.message ??
            catRes.error?.message ??
            existingTxRes.error?.message ??
            "Errore DB",
        },
        { status: 500 }
      );
    }

    // Multiset delle transazioni gia' esistenti: evita duplicati preservando eventuali
    // movimenti legittimamente identici nello stesso giorno
    const existingCounts = new Map<string, number>();
    for (const tx of existingTxRes.data ?? []) {
      const sig = txSignature(
        tx.date,
        tx.type,
        Number(tx.amount),
        tx.description ?? ""
      );
      existingCounts.set(sig, (existingCounts.get(sig) ?? 0) + 1);
    }

    const newRows: IncomingRow[] = [];
    let skippedDuplicates = 0;

    for (const row of validRows) {
      const sig = txSignature(
        row.date,
        row.type,
        row.amount,
        row.description
      );
      const count = existingCounts.get(sig) ?? 0;
      if (count > 0) {
        existingCounts.set(sig, count - 1);
        skippedDuplicates += 1;
      } else {
        newRows.push(row);
      }
    }

    if (newRows.length === 0) {
      return NextResponse.json({
        imported: 0,
        skippedDuplicates,
        skippedFuture,
        accountsCreated: 0,
        categoriesCreated: 0,
      });
    }

    const accountMap = new Map<string, string>();
    let defaultBankAccountId: string | null = null;
    for (const a of accRes.data ?? []) {
      const key = a.name.toLowerCase();
      accountMap.set(key, a.id);
      if (key === "conto" || a.is_default) {
        defaultBankAccountId = a.id;
      }
    }

    // Mappa eventuali nomi legacy ("Carta", "Conto bancario") su "Conto" se gia' presente
    const resolveAccountId = (rawName: string): string | null => {
      const key = rawName.toLowerCase();
      if (accountMap.has(key)) return accountMap.get(key) ?? null;
      if (
        defaultBankAccountId &&
        (key === "carta" || key === "conto bancario" || key === "card")
      ) {
        return defaultBankAccountId;
      }
      return null;
    };

    // 2. Crea solo eventuali conti realmente nuovi (non legacy)
    const missingAccounts = new Map<string, AccountType>();
    for (const row of newRows) {
      if (!resolveAccountId(row.accountName)) {
        const key = row.accountName.toLowerCase();
        if (!missingAccounts.has(key)) {
          missingAccounts.set(row.accountName, inferAccountType(row.accountName));
        }
      }
    }

    if (missingAccounts.size > 0) {
      const toInsert = Array.from(missingAccounts.entries()).map(
        ([name, type]) => ({ name, type })
      );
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

    // 3. Mappa categorie esistenti (crea solo quelle mancanti per le righe nuove)
    const categoryMap = new Map<string, string>();
    for (const c of catRes.data ?? []) {
      categoryMap.set(`${c.type}:${c.name.toLowerCase()}`, c.id);
    }

    const missingCats = new Map<
      string,
      { name: string; type: TransactionType }
    >();
    for (const row of newRows) {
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

    // 4. Inserisci SOLO le nuove transazioni a blocchi da 250
    const records = newRows.map((row) => ({
      date: row.date,
      type: row.type,
      amount: row.amount,
      account_id: resolveAccountId(row.accountName),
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
      skippedDuplicates,
      skippedFuture,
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

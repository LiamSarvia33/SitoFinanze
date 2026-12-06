import type { Account, Category, Transaction, TransactionType } from "./types";

export interface ParsedCsvTransaction {
  date: string; // YYYY-MM-DD
  accountName: string;
  categoryName: string;
  type: TransactionType;
  amount: number; // sempre positivo
  description: string;
}

export interface CsvParseResult {
  rows: ParsedCsvTransaction[];
  skipped: number;
  accounts: string[];
  categories: { name: string; type: TransactionType }[];
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseFlexibleDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  // Monefy format: DD/MM/YYYY or D/M/YYYY
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return null;
}

function parseFlexibleAmount(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, "").replace(/€/g, "").trim();
  if (!cleaned) return null;

  // Gestisce formati tipo "1,234.56" (Monefy) oppure "1.234,56" (IT)
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  let normalized = cleaned;

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = cleaned.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = cleaned.replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) && num !== 0 ? num : null;
}

/**
 * Analizza sia il CSV esportato da Monefy
 * (date,account,category,amount,currency,converted amount,currency,description)
 * sia il CSV esportato da SitoFinanze (date,type,account,category,amount,description).
 */
export function parseFinanceCsv(text: string): CsvParseResult {
  const cleanText = text.replace(/^\uFEFF/, "");
  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return { rows: [], skipped: 0, accounts: [], categories: [] };
  }

  const headerLine = lines[0];
  const delimiter =
    headerLine.split(";").length > headerLine.split(",").length ? ";" : ",";
  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().trim()
  );

  const dateIdx = headers.findIndex((h) => h === "date" || h === "data");
  const accountIdx = headers.findIndex((h) => h === "account" || h === "conto");
  const categoryIdx = headers.findIndex(
    (h) => h === "category" || h === "categoria"
  );
  const amountIdx = headers.findIndex(
    (h) => h === "amount" || h === "importo"
  );
  const typeIdx = headers.findIndex((h) => h === "type" || h === "tipo");
  const descIdx = headers.findIndex(
    (h) => h === "description" || h === "descrizione" || h === "note"
  );

  if (dateIdx === -1 || amountIdx === -1) {
    return { rows: [], skipped: lines.length - 1, accounts: [], categories: [] };
  }

  const rows: ParsedCsvTransaction[] = [];
  const accountSet = new Set<string>();
  const categoryMap = new Map<string, { name: string; type: TransactionType }>();
  let skipped = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const date = parseFlexibleDate(cols[dateIdx] ?? "");
    const rawAmount = parseFlexibleAmount(cols[amountIdx] ?? "");

    if (!date || rawAmount === null) {
      skipped++;
      continue;
    }

    let type: TransactionType;
    if (typeIdx !== -1 && cols[typeIdx]) {
      const t = cols[typeIdx].toLowerCase();
      type =
        t === "income" || t === "entrata"
          ? "income"
          : t === "expense" || t === "uscita"
            ? "expense"
            : rawAmount > 0
              ? "income"
              : "expense";
    } else {
      // In Monefy: importo negativo = uscita, positivo = entrata
      type = rawAmount > 0 ? "income" : "expense";
    }

    const accountName =
      (accountIdx !== -1 ? cols[accountIdx] : "")?.trim() || "Conto bancario";
    const categoryName =
      (categoryIdx !== -1 ? cols[categoryIdx] : "")?.trim() || "Altro";
    const description =
      (descIdx !== -1 ? cols[descIdx] : "")?.trim() ?? "";

    const amount = Math.round(Math.abs(rawAmount) * 100) / 100;
    if (amount <= 0) {
      skipped++;
      continue;
    }

    rows.push({
      date,
      accountName,
      categoryName,
      type,
      amount,
      description,
    });

    accountSet.add(accountName);
    categoryMap.set(`${type}:${categoryName.toLowerCase()}`, {
      name: categoryName,
      type,
    });
  }

  return {
    rows,
    skipped,
    accounts: Array.from(accountSet),
    categories: Array.from(categoryMap.values()),
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r;]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportTransactionsToCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): string {
  const accountById = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryById = new Map(categories.map((c) => [c.id, c.name]));

  const header = "date,type,account,category,amount,description";
  const lines = transactions.map((tx) => {
    const signedAmount = tx.type === "expense" ? -tx.amount : tx.amount;
    return [
      tx.date,
      tx.type,
      escapeCsvCell(tx.account_id ? (accountById.get(tx.account_id) ?? "") : ""),
      escapeCsvCell(
        tx.category_id ? (categoryById.get(tx.category_id) ?? "") : ""
      ),
      signedAmount.toFixed(2),
      escapeCsvCell(tx.description ?? ""),
    ].join(",");
  });

  return "\uFEFF" + [header, ...lines].join("\n");
}

import type { PacFrequency } from "./types";

interface CachedPrice {
  price: number;
  fetchedAt: number;
}

const CACHE_TTL_MS = 60 * 1000; // 1 minuto per prezzi in tempo reale
const priceCache = new Map<string, CachedPrice>();

/**
 * Recupera il prezzo di mercato aggiornato da Yahoo Finance (endpoint pubblico chart).
 * Usa una cache in memoria di 15 minuti e restituisce null in caso di errore/timeout.
 */
export async function fetchMarketPrice(ticker: string): Promise<number | null> {
  const symbol = ticker.trim().toUpperCase();
  if (!symbol || !/^[A-Z0-9._^-]{1,20}$/.test(symbol)) {
    return null;
  }

  const now = Date.now();
  const cached = priceCache.get(symbol);
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.price;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?range=5d&interval=1d`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0",
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) return null;

    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
          };
        }>;
      };
    };

    const meta = json.chart?.result?.[0]?.meta;
    const price = meta?.regularMarketPrice ?? meta?.chartPreviousClose;
    if (typeof price === "number" && Number.isFinite(price) && price > 0) {
      priceCache.set(symbol, { price, fetchedAt: now });
      return price;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function getMonthlyPacEquivalent(
  amount: number | null,
  frequency: PacFrequency | null
): number {
  if (!amount || amount <= 0 || !frequency) return 0;
  if (frequency === "weekly") return Math.round(amount * 4.333 * 100) / 100;
  if (frequency === "twice_monthly") return Math.round(amount * 2 * 100) / 100;
  if (frequency === "monthly") return Math.round(amount * 100) / 100;
  if (frequency === "quarterly") return Math.round((amount / 3) * 100) / 100;
  return 0;
}

export function advancePacDate(
  isoDate: string,
  frequency: PacFrequency
): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (frequency === "weekly") date.setUTCDate(date.getUTCDate() + 7);
  else if (frequency === "twice_monthly") date.setUTCDate(date.getUTCDate() + 14);
  else if (frequency === "monthly") date.setUTCMonth(date.getUTCMonth() + 1);
  else if (frequency === "quarterly") date.setUTCMonth(date.getUTCMonth() + 3);
  return date.toISOString().slice(0, 10);
}

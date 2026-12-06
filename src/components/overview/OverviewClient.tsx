"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Plus,
  Receipt,
  TrendingUp,
} from "lucide-react";
import { formatDateIT, formatEUR, formatMonthLabel } from "@/lib/format";

interface OverviewResponse {
  dbReady: boolean;
  monthKey?: string;
  expenses?: {
    monthExpense: number;
    monthIncome: number;
    monthNet: number;
    monthlyBudget: number;
    topCategories: { name: string; color: string; total: number }[];
    recentTransactions: {
      id: string;
      date: string;
      type: "expense" | "income";
      amount: number;
      description: string;
      categoryName: string;
      categoryColor: string;
    }[];
  };
  investments?: {
    portfolioValue: number;
    portfolioInvested: number;
    portfolioPnL: number;
    portfolioPnLPct: number;
    trCashBalance: number;
    monthlyPacTotal: number;
    positionsCount: number;
  };
}

export function OverviewClient() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OverviewResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/overview", { cache: "no-store" })
      .then((res) => res.json())
      .then((json: OverviewResponse) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) setData({ dbReady: false });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dbReady = data?.dbReady ?? true;
  const exp = data?.expenses;
  const inv = data?.investments;
  const pnlPositive = (inv?.portfolioPnL ?? 0) >= 0;

  return (
    <div className="stack-lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Panoramica</h1>
          <p className="page-subtitle">
            {data?.monthKey
              ? `${formatMonthLabel(data.monthKey)} · Spese e portafoglio PAC`
              : "Riepilogo mensile di spese, entrate e investimenti."}
          </p>
        </div>

        <Link href="/spese?new=1" className="btn btn-primary">
          <Plus size={16} />
          <span>Nuova spesa</span>
        </Link>
      </header>

      {!loading && !dbReady ? (
        <div className="banner banner-warning" role="status">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Database Supabase non ancora collegato.</strong> Imposta{" "}
            <code>SUPABASE_URL</code> e <code>SUPABASE_SERVICE_ROLE_KEY</code>{" "}
            nelle variabili d&apos;ambiente di Vercel ed esegui{" "}
            <code>supabase/schema.sql</code>.
          </div>
        </div>
      ) : null}

      <section className="grid-3" aria-label="Indicatori principali">
        <article className="card">
          <p className="card-label">Spese del mese</p>
          <p className="card-value num">
            {loading ? "—" : formatEUR(exp?.monthExpense ?? 0)}
          </p>
          {exp && exp.monthlyBudget > 0 ? (
            <p className="budget-hint num">
              Budget: {formatEUR(exp.monthlyBudget)}
            </p>
          ) : null}
        </article>

        <article className="card">
          <p className="card-label">Entrate del mese</p>
          <p className="card-value num" style={{ color: "var(--positive)" }}>
            {loading ? "—" : formatEUR(exp?.monthIncome ?? 0)}
          </p>
          {exp ? (
            <p className="budget-hint num">
              Saldo mese: {exp.monthNet >= 0 ? "+" : ""}
              {formatEUR(exp.monthNet)}
            </p>
          ) : null}
        </article>

        <article className="card">
          <p className="card-label">Portafoglio PAC (Trade Republic)</p>
          <p className="card-value num">
            {loading ? "—" : formatEUR(inv?.portfolioValue ?? 0)}
          </p>
          {inv && inv.positionsCount > 0 ? (
            <p
              className="budget-hint num"
              style={{
                color: pnlPositive ? "var(--positive)" : "var(--negative)",
                fontWeight: 600,
              }}
            >
              {pnlPositive ? "+" : ""}
              {formatEUR(inv.portfolioPnL)} ({pnlPositive ? "+" : ""}
              {inv.portfolioPnLPct.toFixed(2)}%)
            </p>
          ) : (
            <p className="budget-hint">Nessun ETF ancora inserito</p>
          )}
        </article>
      </section>

      <section className="grid-2">
        <div className="card">
          <div className="section-head">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Receipt size={17} />
              <h2 className="section-title">Top spese del mese</h2>
            </div>
            <Link href="/spese" className="chip">
              Apri Spese <ArrowRight size={13} />
            </Link>
          </div>

          {!exp || exp.topCategories.length === 0 ? (
            <p className="empty-state">
              Nessuna spesa registrata questo mese.
            </p>
          ) : (
            <ul className="category-bars">
              {exp.topCategories.map((cat) => {
                const pct =
                  exp.monthExpense > 0
                    ? Math.round((cat.total / exp.monthExpense) * 100)
                    : 0;
                return (
                  <li key={cat.name} className="category-bar-item">
                    <div className="category-bar-head">
                      <span className="category-bar-name">
                        <span
                          className="dot"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </span>
                      <span className="num">
                        <strong>{formatEUR(cat.total)}</strong>
                        <span className="text-muted"> · {pct}%</span>
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: cat.color,
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="section-head">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <TrendingUp size={17} />
              <h2 className="section-title">Ultimi movimenti</h2>
            </div>
            <Link href="/investimenti" className="chip">
              Investimenti <ArrowRight size={13} />
            </Link>
          </div>

          {!exp || exp.recentTransactions.length === 0 ? (
            <p className="empty-state">
              Registra una spesa o importa il CSV di Monefy dalla sezione Spese.
            </p>
          ) : (
            <ul className="tx-list">
              {exp.recentTransactions.map((tx) => (
                <li key={tx.id} className="tx-row">
                  <div className="tx-left">
                    <span
                      className="tx-dot"
                      style={{ backgroundColor: tx.categoryColor }}
                    />
                    <div className="tx-info">
                      <div className="tx-title">
                        <span>{tx.categoryName}</span>
                        {tx.description ? (
                          <span className="tx-desc">· {tx.description}</span>
                        ) : null}
                      </div>
                      <div className="tx-meta">{formatDateIT(tx.date)}</div>
                    </div>
                  </div>
                  <strong
                    className="num"
                    style={{
                      color:
                        tx.type === "income"
                          ? "var(--positive)"
                          : "var(--text)",
                    }}
                  >
                    {tx.type === "income" ? "+" : "-"}
                    {formatEUR(tx.amount)}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

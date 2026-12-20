"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Trash2,
  Wallet,
} from "lucide-react";
import { CategoryIcon } from "@/components/CategoryIcon";
import { TransferModal } from "@/components/expenses/TransferModal";
import { formatDateIT, formatEUR, formatMonthLabel } from "@/lib/format";

interface AccountBalance {
  id: string;
  name: string;
  type: string;
  balance: number;
}

interface OverviewResponse {
  dbReady: boolean;
  monthKey?: string;
  balances?: {
    totalBalance: number;
    remainingThisMonth: number;
    projectedEndOfMonthBalance: number;
    accounts: AccountBalance[];
  };
  expenses?: {
    monthExpense: number;
    monthIncome: number;
    monthNet: number;
    prevMonthExpense: number;
    expenseDeltaPct: number | null;
    monthlyBudget: number;
    topCategories: { name: string; color: string; total: number }[];
    topIncomeCategories: { name: string; color: string; total: number }[];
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
  recurring?: {
    monthlyTotal: number;
    activeCount: number;
    upcoming: {
      id: string;
      name: string;
      amount: number;
      next_run_date: string;
      section: "subscription" | "investment";
    }[];
  };
}

export function OverviewClient() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);

  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [savingAcc, setSavingAcc] = useState(false);

  const refreshOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/overview", { cache: "no-store" });
      const json = (await res.json()) as OverviewResponse;
      setData(json);
    } catch {
      // ignore transient error
    }
  }, []);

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

  const handleSaveAccountBalance = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingAccId || savingAcc) return;
    const numeric = Number(editingValue.replace(",", "."));
    if (!Number.isFinite(numeric)) return;

    setSavingAcc(true);
    try {
      const res = await fetch("/api/expenses/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingAccId, targetBalance: numeric }),
      });
      if (res.ok) {
        setEditingAccId(null);
        await refreshOverview();
      }
    } finally {
      setSavingAcc(false);
    }
  };

  const handleDeleteAccount = async (acc: AccountBalance) => {
    if (
      !window.confirm(
        `Eliminare il conto "${acc.name}"? Eventuali movimenti collegati verranno spostati sul conto principale.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/expenses/accounts?id=${acc.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshOverview();
    }
  };

  const dbReady = data?.dbReady ?? true;
  const bal = data?.balances;
  const exp = data?.expenses;
  const rec = data?.recurring;
  const accountsList = bal?.accounts ?? [];

  return (
    <div className="stack-lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Panoramica</h1>
          <p className="page-subtitle">
            {data?.monthKey
              ? `${formatMonthLabel(data.monthKey)} · Saldo, spese e abbonamenti`
              : "Riepilogo di saldo, spese e abbonamenti."}
          </p>
        </div>

        <div className="header-actions">
          {accountsList.length >= 2 ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowTransfer(true)}
              id="overview-transfer-btn"
            >
              <ArrowLeftRight size={15} />
              <span>Trasferisci</span>
            </button>
          ) : null}

          <Link href="/spese?new=1" className="btn btn-primary">
            <Plus size={16} />
            <span>Nuova spesa</span>
          </Link>
        </div>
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

      {/* Saldo disponibile per conto */}
      <section className="card" aria-label="Saldo disponibile">
        <div className="section-head" style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Wallet size={17} />
            <div>
              <p className="card-label">Saldo liquido totale</p>
              <p className="card-value num" style={{ marginTop: 2 }}>
                {loading ? "—" : formatEUR(bal?.totalBalance ?? 0)}
              </p>
              {!loading && bal && bal.remainingThisMonth > 0 ? (
                <p className="budget-hint num">
                  Fine mese stimato (dopo -{formatEUR(bal.remainingThisMonth)}{" "}
                  di ricorrenti):{" "}
                  <strong style={{ color: "var(--text)" }}>
                    {formatEUR(bal.projectedEndOfMonthBalance)}
                  </strong>
                </p>
              ) : null}
            </div>
          </div>

          {accountsList.length >= 2 ? (
            <button
              type="button"
              className="chip"
              onClick={() => setShowTransfer(true)}
            >
              <ArrowLeftRight size={13} /> Conto ↔ Contanti
            </button>
          ) : null}
        </div>

        {accountsList.length > 0 ? (
          <div className="grid-2">
            {accountsList.map((acc) => {
              const isEditing = editingAccId === acc.id;
              return (
                <div
                  key={acc.id}
                  style={{
                    padding: "12px 14px",
                    borderRadius: "var(--radius-md)",
                    background: "var(--surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p className="card-label">{acc.name}</p>
                    {isEditing ? (
                      <form
                        onSubmit={handleSaveAccountBalance}
                        style={{ display: "flex", gap: 6, marginTop: 6 }}
                      >
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          className="input num"
                          style={{
                            height: 32,
                            padding: "0 8px",
                            fontSize: "0.85rem",
                          }}
                          autoFocus
                        />
                        <button
                          type="submit"
                          disabled={savingAcc}
                          className="icon-btn icon-btn-sm"
                          aria-label="Salva saldo"
                        >
                          <Check size={14} />
                        </button>
                      </form>
                    ) : (
                      <strong className="num" style={{ fontSize: "1.05rem" }}>
                        {formatEUR(acc.balance)}
                      </strong>
                    )}
                  </div>

                  {!isEditing ? (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => {
                          setEditingAccId(acc.id);
                          setEditingValue(String(acc.balance));
                        }}
                        title={`Riallinea saldo ${acc.name}`}
                        aria-label={`Riallinea saldo ${acc.name}`}
                      >
                        <Pencil size={13} />
                      </button>
                      {accountsList.length > 1 ? (
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          onClick={() => void handleDeleteAccount(acc)}
                          title={`Elimina conto ${acc.name}`}
                          aria-label={`Elimina conto ${acc.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="grid-3" aria-label="Indicatori del mese">
        <article className="card">
          <p className="card-label">Spese del mese</p>
          <p className="card-value num" style={{ color: "var(--negative)" }}>
            {loading ? "—" : formatEUR(exp?.monthExpense ?? 0)}
          </p>
          {!loading &&
          exp &&
          exp.expenseDeltaPct !== null &&
          exp.expenseDeltaPct !== undefined ? (
            <p
              className="budget-hint num"
              style={{
                color:
                  exp.expenseDeltaPct <= 0
                    ? "var(--positive)"
                    : "var(--negative)",
              }}
            >
              {exp.expenseDeltaPct > 0 ? "+" : ""}
              {exp.expenseDeltaPct}% vs stesso periodo mese scorso
            </p>
          ) : null}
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

        <Link href="/abbonamenti" className="card" style={{ display: "block" }}>
          <p className="card-label">Abbonamenti &amp; Ricorrenti / mese</p>
          <p className="card-value num">
            {loading ? "—" : formatEUR(rec?.monthlyTotal ?? 0)}
          </p>
          <p className="budget-hint">
            {rec?.activeCount ?? 0} addebiti attivi → Gestisci
          </p>
        </Link>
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
                        <CategoryIcon
                          name={cat.name}
                          color={cat.color}
                          size={24}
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
              <Receipt size={17} style={{ color: "var(--positive)" }} />
              <h2 className="section-title">Top entrate del mese</h2>
            </div>
            <Link href="/spese" className="chip">
              Apri Spese <ArrowRight size={13} />
            </Link>
          </div>

          {!exp ||
          !exp.topIncomeCategories ||
          exp.topIncomeCategories.length === 0 ? (
            <p className="empty-state">
              Nessuna entrata registrata questo mese.
            </p>
          ) : (
            <ul className="category-bars">
              {exp.topIncomeCategories.map((cat) => {
                const pct =
                  exp.monthIncome > 0
                    ? Math.round((cat.total / exp.monthIncome) * 100)
                    : 0;
                return (
                  <li key={cat.name} className="category-bar-item">
                    <div className="category-bar-head">
                      <span className="category-bar-name">
                        <CategoryIcon
                          name={cat.name}
                          color={cat.color}
                          size={24}
                        />
                        {cat.name}
                      </span>
                      <span className="num">
                        <strong style={{ color: "var(--positive)" }}>
                          {formatEUR(cat.total)}
                        </strong>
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
      </section>

      <section className="card">
        <div className="section-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Repeat size={17} />
            <h2 className="section-title">Ultimi movimenti</h2>
          </div>
          <Link href="/abbonamenti" className="chip">
            Abbonamenti <ArrowRight size={13} />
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
                  <CategoryIcon
                    name={tx.categoryName}
                    color={tx.categoryColor}
                    size={30}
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
      </section>

      {showTransfer ? (
        <TransferModal
          accounts={accountsList}
          onClose={() => setShowTransfer(false)}
          onCompleted={() => void refreshOverview()}
        />
      ) : null}
    </div>
  );
}

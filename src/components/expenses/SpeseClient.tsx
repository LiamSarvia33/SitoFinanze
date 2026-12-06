"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Play,
  Plus,
  Repeat,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import {
  CategoryBreakdownChart,
  type CategoryBreakdownItem,
} from "@/components/expenses/CategoryBreakdownChart";
import { CsvImportModal } from "@/components/expenses/CsvImportModal";
import {
  MonthlyTrendChart,
  type MonthlyTrendPoint,
} from "@/components/expenses/MonthlyTrendChart";
import { QuickAddModal } from "@/components/expenses/QuickAddModal";
import { exportTransactionsToCsv } from "@/lib/csv-monefy";
import {
  formatDateIT,
  formatEUR,
  formatMonthLabel,
  getCurrentMonthKey,
  getRecentMonthKeys,
  getTodayISO,
  shiftMonthKey,
} from "@/lib/format";
import type {
  Account,
  Category,
  ExpensesBootstrapResponse,
  RecurringFrequency,
  RecurringRule,
  Transaction,
  TransactionType,
} from "@/lib/types";

type ActiveTab = "transactions" | "recurring" | "categories";

const FREQ_LABELS: Record<RecurringFrequency, string> = {
  weekly: "Settimanale",
  biweekly: "Ogni 2 settimane",
  monthly: "Mensile",
  yearly: "Annuale",
};

const COLOR_SWATCHES = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#ef4444",
  "#14b8a6",
  "#6366f1",
  "#ec4899",
  "#f97316",
  "#64748b",
];

export function SpeseClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [dbReady, setDbReady] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);

  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey());
  const [showAllTime, setShowAllTime] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("transactions");

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);

  // Form states for new category
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<TransactionType>("expense");
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[0]);
  const [newCatBudget, setNewCatBudget] = useState("");

  // Form state for global monthly budget
  const [budgetInput, setBudgetInput] = useState("");
  const [budgetSaved, setBudgetSaved] = useState(false);

  // Form states for new recurring rule
  const [recName, setRecName] = useState("");
  const [recAmount, setRecAmount] = useState("");
  const [recFreq, setRecFreq] = useState<RecurringFrequency>("monthly");
  const [recAccountId, setRecAccountId] = useState("");
  const [recCategoryId, setRecCategoryId] = useState("");
  const [recNextDate, setRecNextDate] = useState(getTodayISO());

  const applyBootstrapData = useCallback((data: ExpensesBootstrapResponse) => {
    setDbReady(data.dbReady);
    setAccounts(data.accounts);
    setCategories(data.categories);
    setTransactions(data.transactions);
    setRecurringRules(data.recurringRules);
    setMonthlyBudget(data.monthlyBudget);
    setBudgetInput(data.monthlyBudget > 0 ? String(data.monthlyBudget) : "");

    if (data.accounts.length > 0) {
      setRecAccountId(
        (prev) =>
          prev ||
          data.accounts.find((a) => a.is_default)?.id ||
          data.accounts[0].id
      );
    }
    if (data.categories.length > 0) {
      const expCat = data.categories.find((c) => c.type === "expense");
      if (expCat) {
        setRecCategoryId((prev) => prev || expCat.id);
      }
    }
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/expenses/bootstrap", { cache: "no-store" });
      const data = (await res.json()) as ExpensesBootstrapResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Errore nel caricamento.");
        return;
      }
      applyBootstrapData(data);
    } catch {
      setError("Errore di rete nel caricamento dei dati.");
    } finally {
      setLoading(false);
    }
  }, [applyBootstrapData]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/expenses/bootstrap", { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as ExpensesBootstrapResponse & {
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error ?? "Errore nel caricamento.");
          return;
        }
        applyBootstrapData(data);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Errore di rete nel caricamento dei dati.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [applyBootstrapData]);

  const isQuickAddOpen = showQuickAdd || searchParams.get("new") === "1";

  const closeQuickAdd = useCallback(() => {
    setShowQuickAdd(false);
    if (searchParams.get("new") === "1") {
      router.replace("/spese", { scroll: false });
    }
  }, [router, searchParams]);

  const accountById = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  // Transazioni filtrate per periodo e conto (esclude movimenti futuri programmati)
  const todayISO = getTodayISO();

  const scopedTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (tx.date > todayISO) return false;
      if (!showAllTime && !tx.date.startsWith(monthKey)) return false;
      if (selectedAccountId !== "all" && tx.account_id !== selectedAccountId) {
        return false;
      }
      return true;
    });
  }, [transactions, todayISO, showAllTime, monthKey, selectedAccountId]);

  const visibleTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scopedTransactions;
    return scopedTransactions.filter((tx) => {
      const catName = tx.category_id
        ? (categoryById.get(tx.category_id)?.name ?? "").toLowerCase()
        : "";
      const accName = tx.account_id
        ? (accountById.get(tx.account_id)?.name ?? "").toLowerCase()
        : "";
      return (
        tx.description.toLowerCase().includes(q) ||
        catName.includes(q) ||
        accName.includes(q)
      );
    });
  }, [scopedTransactions, searchQuery, categoryById, accountById]);

  const transferCatIds = useMemo(
    () =>
      new Set(
        categories
          .filter((c) => c.name.toLowerCase() === "trasferimento")
          .map((c) => c.id)
      ),
    [categories]
  );

  const totals = useMemo(() => {
    let expense = 0;
    let income = 0;
    for (const tx of scopedTransactions) {
      if (tx.category_id && transferCatIds.has(tx.category_id)) continue;
      if (tx.type === "expense") expense += tx.amount;
      else income += tx.amount;
    }
    const net = income - expense;
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : null;
    return { expense, income, net, savingsRate };
  }, [scopedTransactions, transferCatIds]);

  const categoryBreakdown: CategoryBreakdownItem[] = useMemo(() => {
    const map = new Map<string, CategoryBreakdownItem>();
    for (const tx of scopedTransactions) {
      if (tx.type !== "expense") continue;
      if (tx.category_id && transferCatIds.has(tx.category_id)) continue;
      const cat = tx.category_id ? categoryById.get(tx.category_id) : null;
      const id = cat?.id ?? "uncategorized";
      const existing = map.get(id);
      if (existing) {
        existing.total += tx.amount;
        existing.count += 1;
      } else {
        map.set(id, {
          id,
          name: cat?.name ?? "Senza categoria",
          color: cat?.color ?? "#64748b",
          total: tx.amount,
          count: 1,
          budget: cat?.monthly_budget ?? null,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [scopedTransactions, categoryById, transferCatIds]);

  const monthlyTrend: MonthlyTrendPoint[] = useMemo(() => {
    const keys = getRecentMonthKeys(monthKey, 6);
    const byMonth = new Map<string, { income: number; expense: number }>();
    for (const k of keys) byMonth.set(k, { income: 0, expense: 0 });

    for (const tx of transactions) {
      if (tx.date > todayISO) continue;
      if (tx.category_id && transferCatIds.has(tx.category_id)) continue;
      if (selectedAccountId !== "all" && tx.account_id !== selectedAccountId) {
        continue;
      }
      const mk = tx.date.slice(0, 7);
      const bucket = byMonth.get(mk);
      if (!bucket) continue;
      if (tx.type === "income") bucket.income += tx.amount;
      else bucket.expense += tx.amount;
    }

    return keys.map((k) => {
      const [y, m] = k.split("-").map(Number);
      const short = new Intl.DateTimeFormat("it-IT", { month: "short" }).format(
        new Date(y, m - 1, 1)
      );
      const bucket = byMonth.get(k) ?? { income: 0, expense: 0 };
      return {
        monthKey: k,
        label: short.charAt(0).toUpperCase() + short.slice(1),
        income: bucket.income,
        expense: bucket.expense,
      };
    });
  }, [transactions, todayISO, monthKey, selectedAccountId, transferCatIds]);

  const handleDeleteTx = async (id: string) => {
    const prev = transactions;
    setTransactions((list) => list.filter((t) => t.id !== id));
    const res = await fetch(`/api/expenses/transactions/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setTransactions(prev);
      setError("Impossibile eliminare il movimento.");
    }
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(
      scopedTransactions,
      accounts,
      categories
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = showAllTime
      ? "sitofinanze-spese-completo.csv"
      : `sitofinanze-spese-${monthKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateCategory = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    const res = await fetch("/api/expenses/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newCatName.trim(),
        type: newCatType,
        color: newCatColor,
        monthly_budget: newCatBudget ? Number(newCatBudget.replace(",", ".")) : null,
      }),
    });
    const data = (await res.json()) as { category?: Category; error?: string };
    if (!res.ok || !data.category) {
      setError(data.error ?? "Errore nella creazione della categoria.");
      return;
    }
    setCategories((prev) =>
      [...prev, data.category!].sort((a, b) => a.name.localeCompare(b.name))
    );
    setNewCatName("");
    setNewCatBudget("");
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await fetch(`/api/expenses/categories?id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setCategories((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const handleSaveGlobalBudget = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const numeric = budgetInput.trim()
      ? Number(budgetInput.replace(",", "."))
      : 0;
    if (!Number.isFinite(numeric) || numeric < 0) return;

    const res = await fetch("/api/expenses/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthlyBudget: numeric }),
    });
    if (res.ok) {
      setMonthlyBudget(numeric);
      setBudgetSaved(true);
      setTimeout(() => setBudgetSaved(false), 2000);
    }
  };

  const handleCreateRecurring = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const numeric = Number(recAmount.replace(",", "."));
    if (!recName.trim() || !Number.isFinite(numeric) || numeric <= 0) return;

    const res = await fetch("/api/expenses/recurring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: recName.trim(),
        type: "expense",
        amount: numeric,
        frequency: recFreq,
        account_id: recAccountId || null,
        category_id: recCategoryId || null,
        next_run_date: recNextDate,
      }),
    });
    const data = (await res.json()) as { rule?: RecurringRule; error?: string };
    if (!res.ok || !data.rule) {
      setError(data.error ?? "Errore nella creazione della spesa ricorrente.");
      return;
    }
    setRecurringRules((prev) => [...prev, data.rule!]);
    setRecName("");
    setRecAmount("");
  };

  const handleLogRecurringNow = async (id: string) => {
    const res = await fetch("/api/expenses/recurring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "log_now" }),
    });
    const data = (await res.json()) as {
      transaction?: Transaction;
      rule?: RecurringRule;
    };
    if (res.ok && data.transaction && data.rule) {
      setTransactions((prev) => [data.transaction!, ...prev]);
      setRecurringRules((prev) =>
        prev.map((r) => (r.id === id ? data.rule! : r))
      );
    }
  };

  const handleDeleteRecurring = async (id: string) => {
    const res = await fetch(`/api/expenses/recurring?id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setRecurringRules((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const budgetPct =
    !showAllTime && monthlyBudget > 0
      ? Math.min(100, Math.round((totals.expense / monthlyBudget) * 100))
      : null;

  return (
    <div className="stack-lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Spese &amp; Entrate</h1>
          <p className="page-subtitle">
            Monitora uscite, entrate, conti e categorie di spesa.
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowCsvImport(true)}
            disabled={!dbReady}
            id="open-csv-import-btn"
          >
            <Upload size={15} />
            <span>Importa CSV</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportCsv}
            disabled={scopedTransactions.length === 0}
            id="export-csv-btn"
          >
            <Download size={15} />
            <span>Esporta</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowQuickAdd(true)}
            disabled={!dbReady}
            id="open-quick-add-btn"
          >
            <Plus size={16} />
            <span>Nuova</span>
          </button>
        </div>
      </header>

      {!dbReady ? (
        <div className="banner banner-warning" role="status">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Collega Supabase per salvare le spese.</strong> Configura{" "}
            <code>SUPABASE_URL</code> e <code>SUPABASE_SERVICE_ROLE_KEY</code> e
            lancia <code>supabase/schema.sql</code>.
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="banner banner-warning" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Filtri Periodo & Conto */}
      <div className="toolbar">
        <div className="month-switcher">
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setShowAllTime(false);
              setMonthKey((m) => shiftMonthKey(m, -1));
            }}
            aria-label="Mese precedente"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="month-label">
            {showAllTime ? "Tutto lo storico" : formatMonthLabel(monthKey)}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setShowAllTime(false);
              setMonthKey((m) => shiftMonthKey(m, 1));
            }}
            aria-label="Mese successivo"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className={`chip ${showAllTime ? "active" : ""}`}
            onClick={() => setShowAllTime((v) => !v)}
          >
            Tutto
          </button>
        </div>

        <div className="chip-group">
          <button
            type="button"
            className={`chip ${selectedAccountId === "all" ? "active" : ""}`}
            onClick={() => setSelectedAccountId("all")}
          >
            Tutti i conti
          </button>
          {accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              className={`chip ${selectedAccountId === acc.id ? "active" : ""}`}
              onClick={() => setSelectedAccountId(acc.id)}
            >
              {acc.name}
            </button>
          ))}
        </div>
      </div>

      {/* 3 KPI Cards */}
      <section className="grid-3" aria-label="Riepilogo spese del periodo">
        <article className="card">
          <p className="card-label">Uscite</p>
          <p className="card-value num">{formatEUR(totals.expense)}</p>
          {budgetPct !== null ? (
            <div style={{ marginTop: 10 }}>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${budgetPct}%`,
                    backgroundColor:
                      totals.expense > monthlyBudget
                        ? "var(--negative)"
                        : "var(--text)",
                  }}
                />
              </div>
              <p className="budget-hint num">
                {budgetPct}% del budget ({formatEUR(monthlyBudget)})
              </p>
            </div>
          ) : null}
        </article>

        <article className="card">
          <p className="card-label">Entrate</p>
          <p className="card-value num" style={{ color: "var(--positive)" }}>
            {formatEUR(totals.income)}
          </p>
        </article>

        <article className="card">
          <p className="card-label">Risparmio netto</p>
          <p
            className="card-value num"
            style={{
              color:
                totals.net >= 0 ? "var(--positive)" : "var(--negative)",
            }}
          >
            {totals.net >= 0 ? "+" : ""}
            {formatEUR(totals.net)}
          </p>
          {totals.savingsRate !== null ? (
            <p className="budget-hint num">
              Tasso di risparmio: {totals.savingsRate}%
            </p>
          ) : null}
        </article>
      </section>

      {/* Grafici */}
      <section className="grid-2" aria-label="Grafici spese">
        <CategoryBreakdownChart
          items={categoryBreakdown}
          totalSpent={totals.expense}
        />
        <MonthlyTrendChart data={monthlyTrend} />
      </section>

      {/* Tabs: Movimenti / Ricorrenti / Categorie & Budget */}
      <section className="card">
        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${activeTab === "transactions" ? "active" : ""}`}
            onClick={() => setActiveTab("transactions")}
          >
            Movimenti ({scopedTransactions.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "recurring" ? "active" : ""}`}
            onClick={() => setActiveTab("recurring")}
          >
            Ricorrenti ({recurringRules.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "categories" ? "active" : ""}`}
            onClick={() => setActiveTab("categories")}
          >
            Categorie &amp; Budget
          </button>
        </div>

        {activeTab === "transactions" ? (
          <div className="stack-md">
            <div className="search-wrap">
              <Search size={15} className="search-icon" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca per nota, categoria o conto..."
                className="input search-input"
              />
            </div>

            {loading ? (
              <p className="empty-state">Caricamento movimenti...</p>
            ) : visibleTransactions.length === 0 ? (
              <p className="empty-state">
                Nessun movimento trovato. Usa il pulsante &quot;+&quot; o
                importa il CSV di Monefy.
              </p>
            ) : (
              <ul className="tx-list">
                {visibleTransactions.slice(0, 150).map((tx) => {
                  const cat = tx.category_id
                    ? categoryById.get(tx.category_id)
                    : null;
                  const acc = tx.account_id
                    ? accountById.get(tx.account_id)
                    : null;
                  return (
                    <li key={tx.id} className="tx-row">
                      <div className="tx-left">
                        <span
                          className="tx-dot"
                          style={{
                            backgroundColor:
                              cat?.color ??
                              (tx.type === "income"
                                ? "var(--positive)"
                                : "#64748b"),
                          }}
                        />
                        <div className="tx-info">
                          <div className="tx-title">
                            <span>{cat?.name ?? "Senza categoria"}</span>
                            {tx.description ? (
                              <span className="tx-desc">· {tx.description}</span>
                            ) : null}
                          </div>
                          <div className="tx-meta">
                            <span>{formatDateIT(tx.date)}</span>
                            {acc ? <span>· {acc.name}</span> : null}
                            {tx.is_recurring ? (
                              <span className="inline-badge">
                                <Repeat size={11} /> Ricorrente
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="tx-right">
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
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          onClick={() => handleDeleteTx(tx.id)}
                          aria-label="Elimina movimento"
                          title="Elimina"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}

        {activeTab === "recurring" ? (
          <div className="stack-md">
            <form onSubmit={handleCreateRecurring} className="inline-form">
              <input
                type="text"
                placeholder="Nome (es. Spotify, Google, Affitto)"
                value={recName}
                onChange={(e) => setRecName(e.target.value)}
                required
                className="input"
              />
              <input
                type="text"
                inputMode="decimal"
                placeholder="Importo €"
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
                required
                className="input num"
              />
              <select
                value={recFreq}
                onChange={(e) =>
                  setRecFreq(e.target.value as RecurringFrequency)
                }
                className="input"
              >
                <option value="monthly">Mensile</option>
                <option value="weekly">Settimanale</option>
                <option value="biweekly">Ogni 2 settimane</option>
                <option value="yearly">Annuale</option>
              </select>
              <input
                type="date"
                value={recNextDate}
                onChange={(e) => setRecNextDate(e.target.value)}
                className="input"
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!dbReady}
              >
                <Plus size={15} /> Aggiungi
              </button>
            </form>

            {recurringRules.length === 0 ? (
              <p className="empty-state">
                Nessuna spesa ricorrente configurata (es. Spotify, abbonamenti).
              </p>
            ) : (
              <ul className="tx-list">
                {recurringRules.map((rule) => (
                  <li key={rule.id} className="tx-row">
                    <div className="tx-info">
                      <div className="tx-title">{rule.name}</div>
                      <div className="tx-meta">
                        <span>{FREQ_LABELS[rule.frequency]}</span>
                        <span>· Prossima: {formatDateIT(rule.next_run_date)}</span>
                      </div>
                    </div>
                    <div className="tx-right">
                      <strong className="num">{formatEUR(rule.amount)}</strong>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleLogRecurringNow(rule.id)}
                        title="Registra questa spesa oggi"
                      >
                        <Play size={13} /> Registra
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => handleDeleteRecurring(rule.id)}
                        aria-label="Elimina regola ricorrente"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {activeTab === "categories" ? (
          <div className="stack-lg">
            <form onSubmit={handleSaveGlobalBudget} className="budget-box">
              <div>
                <strong>Budget mensile complessivo</strong>
                <p className="card-label">
                  Opzionale: imposta un tetto mensile per vedere la barra di
                  avanzamento nelle uscite.
                </p>
              </div>
              <div className="budget-box-controls">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Es. 600"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="input num"
                  style={{ width: 130 }}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!dbReady}
                >
                  {budgetSaved ? "Salvato!" : "Salva"}
                </button>
              </div>
            </form>

            <form onSubmit={handleCreateCategory} className="inline-form">
              <input
                type="text"
                placeholder="Nuova categoria..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                required
                className="input"
              />
              <select
                value={newCatType}
                onChange={(e) =>
                  setNewCatType(e.target.value as TransactionType)
                }
                className="input"
              >
                <option value="expense">Uscita</option>
                <option value="income">Entrata</option>
              </select>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Budget € (opz.)"
                value={newCatBudget}
                onChange={(e) => setNewCatBudget(e.target.value)}
                className="input num"
              />
              <div className="swatch-row">
                {COLOR_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewCatColor(c)}
                    className={`swatch ${newCatColor === c ? "active" : ""}`}
                    style={{ backgroundColor: c }}
                    aria-label={`Colore ${c}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!dbReady}
              >
                <Plus size={15} /> Crea
              </button>
            </form>

            <ul className="tx-list">
              {categories.map((cat) => (
                <li key={cat.id} className="tx-row">
                  <div className="tx-left">
                    <span
                      className="tx-dot"
                      style={{ backgroundColor: cat.color }}
                    />
                    <div>
                      <div className="tx-title">{cat.name}</div>
                      <div className="tx-meta">
                        <span>
                          {cat.type === "income" ? "Entrata" : "Uscita"}
                        </span>
                        {cat.monthly_budget ? (
                          <span className="num">
                            · Budget {formatEUR(cat.monthly_budget)}/mese
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    onClick={() => handleDeleteCategory(cat.id)}
                    aria-label={`Elimina categoria ${cat.name}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {isQuickAddOpen ? (
        <QuickAddModal
          accounts={accounts}
          categories={categories}
          onClose={closeQuickAdd}
          onCreated={(tx) => setTransactions((prev) => [tx, ...prev])}
        />
      ) : null}

      {showCsvImport ? (
        <CsvImportModal
          onClose={() => setShowCsvImport(false)}
          onImported={() => void refreshData()}
        />
      ) : null}
    </div>
  );
}

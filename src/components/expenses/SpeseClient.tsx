"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { CategoryIcon } from "@/components/CategoryIcon";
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
import { TransferModal } from "@/components/expenses/TransferModal";
import { exportTransactionsToCsv } from "@/lib/csv-monefy";
import {
  formatDateIT,
  formatEUR,
  getPeriodRange,
  getRecentMonthKeys,
  getTodayISO,
  shiftPeriodAnchor,
} from "@/lib/format";
import type {
  Account,
  Category,
  ExpensesBootstrapResponse,
  PeriodMode,
  Transaction,
  TransactionType,
} from "@/lib/types";

type ActiveTab = "transactions" | "categories";

const PERIOD_MODES: { id: PeriodMode; label: string }[] = [
  { id: "day", label: "Giorno" },
  { id: "week", label: "Settimana" },
  { id: "month", label: "Mese" },
  { id: "year", label: "Anno" },
  { id: "all", label: "Totale" },
];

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
  const todayISO = getTodayISO();

  const [loading, setLoading] = useState(true);
  const [dbReady, setDbReady] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState<number>(0);

  const [periodMode, setPeriodMode] = useState<PeriodMode>("month");
  const [anchorISO, setAnchorISO] = useState<string>(todayISO);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("all");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [breakdownMode, setBreakdownMode] = useState<TransactionType>("expense");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("transactions");

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);

  // Form states for new category
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<TransactionType>("expense");
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[0]);
  const [newCatBudget, setNewCatBudget] = useState("");

  // Inline edit state for existing category
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [editingCatBudget, setEditingCatBudget] = useState("");

  // Form state for global monthly budget
  const [budgetInput, setBudgetInput] = useState("");
  const [budgetSaved, setBudgetSaved] = useState(false);

  const applyBootstrapData = useCallback((data: ExpensesBootstrapResponse) => {
    setDbReady(data.dbReady);
    setAccounts(data.accounts);
    setCategories(data.categories);
    setTransactions(data.transactions);
    setMonthlyBudget(data.monthlyBudget);
    setBudgetInput(data.monthlyBudget > 0 ? String(data.monthlyBudget) : "");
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
  const transferCatIds = useMemo(
    () =>
      new Set(
        categories
          .filter((c) => c.name.toLowerCase() === "trasferimento")
          .map((c) => c.id)
      ),
    [categories]
  );

  const periodRange = useMemo(
    () => getPeriodRange(periodMode, anchorISO),
    [periodMode, anchorISO]
  );

  // Transazioni filtrate per periodo e conto (usate dal grafico categorie)
  const periodAccountTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (tx.date > todayISO) return false;
      if (periodRange.start && tx.date < periodRange.start) return false;
      if (periodRange.end && tx.date > periodRange.end) return false;
      if (selectedAccountId !== "all" && tx.account_id !== selectedAccountId) {
        return false;
      }
      return true;
    });
  }, [transactions, todayISO, periodRange, selectedAccountId]);

  // Transazioni filtrate anche per eventuale categoria singola
  const scopedTransactions = useMemo(() => {
    if (selectedCategoryId === "all") return periodAccountTransactions;
    return periodAccountTransactions.filter(
      (tx) => tx.category_id === selectedCategoryId
    );
  }, [periodAccountTransactions, selectedCategoryId]);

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

  const spendingPace = useMemo(() => {
    if (totals.expense <= 0) return null;

    let startISO = periodRange.start;
    let endISO = periodRange.end;

    if (periodMode === "all") {
      const dates = scopedTransactions.map((t) => t.date).sort();
      if (dates.length === 0) return null;
      startISO = dates[0];
      endISO = todayISO;
    }

    if (!startISO || !endISO) return null;
    const effectiveEnd = endISO > todayISO ? todayISO : endISO;
    if (effectiveEnd < startISO) return null;

    const msPerDay = 86_400_000;
    const startMs = Date.parse(`${startISO}T00:00:00Z`);
    const endMs = Date.parse(`${effectiveEnd}T00:00:00Z`);
    const days = Math.max(1, Math.floor((endMs - startMs) / msPerDay) + 1);
    const daily = totals.expense / days;
    const weekly = days >= 7 ? daily * 7 : null;
    return { daily, weekly, days };
  }, [totals.expense, periodRange, periodMode, scopedTransactions, todayISO]);

  const prevMonthDeltaPct = useMemo(() => {
    if (periodMode !== "month") return null;
    const curMonth = anchorISO.slice(0, 7);
    const [y, m] = curMonth.split("-").map(Number);
    const prevDate = new Date(Date.UTC(y, m - 2, 1));
    const prevKey = `${prevDate.getUTCFullYear()}-${String(
      prevDate.getUTCMonth() + 1
    ).padStart(2, "0")}`;

    const isCurrentMonth = curMonth === todayISO.slice(0, 7);
    const cutoffDay = isCurrentMonth ? Number(todayISO.split("-")[2]) || 31 : 31;
    const prevLastDay = new Date(
      Date.UTC(prevDate.getUTCFullYear(), prevDate.getUTCMonth() + 1, 0)
    ).getUTCDate();
    const prevCutoffISO = `${prevKey}-${String(
      Math.min(cutoffDay, prevLastDay)
    ).padStart(2, "0")}`;

    let prevExp = 0;
    for (const tx of transactions) {
      if (tx.type !== "expense") continue;
      if (tx.category_id && transferCatIds.has(tx.category_id)) continue;
      if (selectedAccountId !== "all" && tx.account_id !== selectedAccountId) {
        continue;
      }
      if (
        selectedCategoryId !== "all" &&
        tx.category_id !== selectedCategoryId
      ) {
        continue;
      }
      if (tx.date >= `${prevKey}-01` && tx.date <= prevCutoffISO) {
        prevExp += tx.amount;
      }
    }

    if (prevExp <= 0) return null;
    return Math.round(((totals.expense - prevExp) / prevExp) * 100);
  }, [
    periodMode,
    anchorISO,
    todayISO,
    transactions,
    transferCatIds,
    selectedAccountId,
    selectedCategoryId,
    totals.expense,
  ]);

  const { categoryBreakdown, breakdownTotal } = useMemo(() => {
    const map = new Map<string, CategoryBreakdownItem>();
    let total = 0;
    for (const tx of periodAccountTransactions) {
      if (tx.type !== breakdownMode) continue;
      if (tx.category_id && transferCatIds.has(tx.category_id)) continue;
      total += tx.amount;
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
          color:
            cat?.color ??
            (breakdownMode === "income" ? "#10b981" : "#64748b"),
          total: tx.amount,
          count: 1,
          budget:
            breakdownMode === "expense" && periodMode === "month"
              ? (cat?.monthly_budget ?? null)
              : null,
        });
      }
    }
    return {
      categoryBreakdown: Array.from(map.values()).sort(
        (a, b) => b.total - a.total
      ),
      breakdownTotal: total,
    };
  }, [
    periodAccountTransactions,
    breakdownMode,
    categoryById,
    transferCatIds,
    periodMode,
  ]);

  const monthlyTrend: MonthlyTrendPoint[] = useMemo(() => {
    const anchorMonth = anchorISO.slice(0, 7);
    const keys = getRecentMonthKeys(anchorMonth, 6);
    const byMonth = new Map<string, { income: number; expense: number }>();
    for (const k of keys) byMonth.set(k, { income: 0, expense: 0 });

    for (const tx of transactions) {
      if (tx.date > todayISO) continue;
      if (tx.category_id && transferCatIds.has(tx.category_id)) continue;
      if (selectedAccountId !== "all" && tx.account_id !== selectedAccountId) {
        continue;
      }
      if (
        selectedCategoryId !== "all" &&
        tx.category_id !== selectedCategoryId
      ) {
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
  }, [
    transactions,
    todayISO,
    anchorISO,
    selectedAccountId,
    selectedCategoryId,
    transferCatIds,
  ]);

  const handleDeleteTx = async (id: string) => {
    const prev = transactions;
    setTransactions((list) => list.filter((t) => t.id !== id));
    const res = await fetch(`/api/expenses/transactions/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setTransactions(prev);
      setError("Impossibile eliminare il movimento.");
      return;
    }
    const data = (await res.json()) as { deletedIds?: string[] };
    if (data.deletedIds && data.deletedIds.length > 1) {
      const removed = new Set(data.deletedIds);
      setTransactions((list) => list.filter((t) => !removed.has(t.id)));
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
    a.download = `sitofinanze-${periodMode}-${anchorISO}.csv`;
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
        monthly_budget: newCatBudget
          ? Number(newCatBudget.replace(",", "."))
          : null,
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

  const handleSaveCategoryEdit = async (cat: Category) => {
    const trimmed = editingCatName.trim();
    if (!trimmed) return;

    const payload: Record<string, unknown> = {
      id: cat.id,
      name: trimmed,
    };
    if (cat.type === "expense") {
      payload.monthly_budget = editingCatBudget.trim()
        ? Number(editingCatBudget.replace(",", "."))
        : null;
    }

    const res = await fetch("/api/expenses/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { category?: Category; error?: string };
    if (!res.ok || !data.category) {
      setError(data.error ?? "Errore nella modifica della categoria.");
      return;
    }
    setCategories((prev) =>
      prev
        .map((c) => (c.id === cat.id ? data.category! : c))
        .sort((a, b) => a.name.localeCompare(b.name))
    );
    setEditingCatId(null);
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

  const budgetPct =
    periodMode === "month" && monthlyBudget > 0
      ? Math.min(100, Math.round((totals.expense / monthlyBudget) * 100))
      : null;

  const editableCategories = categories.filter(
    (c) => c.name.toLowerCase() !== "trasferimento"
  );

  return (
    <div className="stack-lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Spese &amp; Entrate</h1>
          <p className="page-subtitle">
            Analisi giorno, settimana, mese, anno e totale su Conto e Contanti.
          </p>
        </div>

        <div className="header-actions">
          {accounts.length >= 2 ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowTransfer(true)}
              disabled={!dbReady}
            >
              <ArrowLeftRight size={15} />
              <span>Trasferisci</span>
            </button>
          ) : null}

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

      {/* Selettore Granularità: Giorno / Settimana / Mese / Anno / Totale */}
      <div className="stack-md">
        <div className="toolbar">
          <div className="chip-group" role="tablist" aria-label="Periodo">
            {PERIOD_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={periodMode === m.id}
                className={`chip ${periodMode === m.id ? "active" : ""}`}
                onClick={() => setPeriodMode(m.id)}
              >
                {m.label}
              </button>
            ))}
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

        <div className="toolbar">
          {periodMode !== "all" ? (
            <div className="month-switcher">
              <button
                type="button"
                className="icon-btn"
                onClick={() =>
                  setAnchorISO((prev) => shiftPeriodAnchor(periodMode, prev, -1))
                }
                aria-label="Periodo precedente"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="month-label" style={{ minWidth: 190 }}>
                {periodRange.label}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() =>
                  setAnchorISO((prev) => shiftPeriodAnchor(periodMode, prev, 1))
                }
                aria-label="Periodo successivo"
              >
                <ChevronRight size={16} />
              </button>
              {anchorISO !== todayISO ? (
                <button
                  type="button"
                  className="chip"
                  onClick={() => setAnchorISO(todayISO)}
                >
                  Oggi
                </button>
              ) : null}
            </div>
          ) : (
            <div />
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <select
              aria-label="Filtra per categoria singola"
              value={selectedCategoryId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedCategoryId(nextId);
                if (nextId !== "all") {
                  const cat = categoryById.get(nextId);
                  if (cat) setBreakdownMode(cat.type);
                }
              }}
              className="input"
              style={{
                height: 36,
                width: "auto",
                minWidth: 190,
                fontSize: "0.85rem",
              }}
              id="category-filter-select"
            >
              <option value="all">Tutte le categorie</option>
              <optgroup label="Uscite">
                {editableCategories
                  .filter((c) => c.type === "expense")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Entrate">
                {editableCategories
                  .filter((c) => c.type === "income")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
            </select>

            {selectedCategoryId !== "all" ? (
              <button
                type="button"
                className="chip active"
                onClick={() => setSelectedCategoryId("all")}
                title="Rimuovi filtro categoria"
              >
                <span>
                  {categoryById.get(selectedCategoryId)?.name ?? "Categoria"}
                </span>
                <X size={13} />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* 3 KPI Cards */}
      <section className="grid-3" aria-label="Riepilogo spese del periodo">
        <article className="card">
          <p className="card-label">Uscite</p>
          <p className="card-value num" style={{ color: "var(--negative)" }}>
            {formatEUR(totals.expense)}
          </p>
          {spendingPace && periodMode !== "day" ? (
            <p className="budget-hint num">
              Media: {formatEUR(spendingPace.daily)}/giorno
              {spendingPace.weekly !== null
                ? ` · ${formatEUR(spendingPace.weekly)}/sett.`
                : ""}
            </p>
          ) : null}
          {prevMonthDeltaPct !== null ? (
            <p
              className="budget-hint num"
              style={{
                color:
                  prevMonthDeltaPct <= 0
                    ? "var(--positive)"
                    : "var(--negative)",
              }}
            >
              {prevMonthDeltaPct > 0 ? "+" : ""}
              {prevMonthDeltaPct}% vs mese scorso
            </p>
          ) : null}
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
              color: totals.net >= 0 ? "var(--positive)" : "var(--negative)",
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
      <section className="grid-2" aria-label="Grafici spese ed entrate">
        <CategoryBreakdownChart
          mode={breakdownMode}
          onModeChange={setBreakdownMode}
          items={categoryBreakdown}
          totalAmount={breakdownTotal}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={setSelectedCategoryId}
        />
        <MonthlyTrendChart data={monthlyTrend} />
      </section>

      {/* Tabs: Movimenti / Categorie & Budget */}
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
            className={`tab-btn ${activeTab === "categories" ? "active" : ""}`}
            onClick={() => setActiveTab("categories")}
          >
            Categorie &amp; Budget ({editableCategories.length})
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
                Nessun movimento registrato in questo periodo.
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
                        <CategoryIcon
                          name={cat?.name ?? "Altro"}
                          color={
                            cat?.color ??
                            (tx.type === "income"
                              ? "#10b981"
                              : "#64748b")
                          }
                          size={32}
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
                          onClick={() => {
                            setEditingTx(tx);
                            setShowQuickAdd(true);
                          }}
                          aria-label="Modifica movimento"
                          title="Modifica"
                        >
                          <Pencil size={13} />
                        </button>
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

            <div className="grid-2" id="categories-manager">
              {(["expense", "income"] as const).map((catType) => {
                const list = editableCategories.filter((c) => c.type === catType);
                return (
                  <div key={catType}>
                    <p className="field-label" style={{ marginBottom: 8 }}>
                      {catType === "expense"
                        ? `Categorie Uscite (${list.length})`
                        : `Categorie Entrate (${list.length})`}
                    </p>
                    <ul className="tx-list">
                      {list.map((cat) => {
                        const isEditing = editingCatId === cat.id;
                        return (
                          <li key={cat.id} className="tx-row">
                            {isEditing ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void handleSaveCategoryEdit(cat);
                                }}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                  width: "100%",
                                }}
                              >
                                <input
                                  type="text"
                                  value={editingCatName}
                                  onChange={(e) =>
                                    setEditingCatName(e.target.value)
                                  }
                                  className="input"
                                  style={{ height: 34, flex: 1, minWidth: 90 }}
                                  autoFocus
                                  required
                                />
                                {catType === "expense" ? (
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="Budget €"
                                    value={editingCatBudget}
                                    onChange={(e) =>
                                      setEditingCatBudget(e.target.value)
                                    }
                                    className="input num"
                                    style={{ height: 34, width: 92 }}
                                  />
                                ) : null}
                                <button
                                  type="submit"
                                  className="icon-btn icon-btn-sm"
                                  aria-label="Salva modifica"
                                  title="Salva"
                                >
                                  <Check size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn icon-btn-sm"
                                  onClick={() => setEditingCatId(null)}
                                  aria-label="Annulla"
                                  title="Annulla"
                                >
                                  <X size={14} />
                                </button>
                              </form>
                            ) : (
                              <>
                                <div className="tx-left">
                                  <CategoryIcon
                                    name={cat.name}
                                    color={cat.color}
                                    size={30}
                                  />
                                  <div>
                                    <div className="tx-title">{cat.name}</div>
                                    {cat.monthly_budget ? (
                                      <div className="tx-meta num">
                                        Budget {formatEUR(cat.monthly_budget)}/mese
                                      </div>
                                    ) : null}
                                  </div>
                                </div>
                                <div style={{ display: "flex", gap: 6 }}>
                                  <button
                                    type="button"
                                    className="icon-btn icon-btn-sm"
                                    onClick={() => {
                                      setEditingCatId(cat.id);
                                      setEditingCatName(cat.name);
                                      setEditingCatBudget(
                                        cat.monthly_budget
                                          ? String(cat.monthly_budget)
                                          : ""
                                      );
                                    }}
                                    aria-label={`Modifica categoria ${cat.name}`}
                                    title="Modifica nome"
                                  >
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn icon-btn-sm"
                                    onClick={() => handleDeleteCategory(cat.id)}
                                    aria-label={`Elimina categoria ${cat.name}`}
                                    title="Elimina categoria"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      {isQuickAddOpen ? (
        <QuickAddModal
          accounts={accounts}
          categories={categories}
          initialTransaction={editingTx}
          onClose={() => {
            setEditingTx(null);
            closeQuickAdd();
          }}
          onSaved={(tx, isEdit) => {
            setTransactions((prev) => {
              const next = isEdit
                ? prev.map((item) => (item.id === tx.id ? tx : item))
                : [tx, ...prev];
              return next.sort((a, b) => b.date.localeCompare(a.date));
            });
          }}
        />
      ) : null}

      {showCsvImport ? (
        <CsvImportModal
          onClose={() => setShowCsvImport(false)}
          onImported={() => void refreshData()}
        />
      ) : null}

      {showTransfer ? (
        <TransferModal
          accounts={accounts}
          onClose={() => setShowTransfer(false)}
          onCompleted={() => void refreshData()}
        />
      ) : null}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeftRight,
  Check,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  Sun,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { CategoryIcon } from "@/components/CategoryIcon";
import { TransferModal } from "@/components/expenses/TransferModal";
import { useTheme } from "@/components/ThemeProvider";
import { formatEUR, getTodayISO } from "@/lib/format";
import type {
  Account,
  Category,
  ExpensesBootstrapResponse,
  TransactionType,
} from "@/lib/types";

interface AccountBalance {
  id: string;
  name: string;
  type: string;
  balance: number;
}

interface OverviewBalancePayload {
  dbReady: boolean;
  balances?: {
    totalBalance: number;
    accounts: AccountBalance[];
  };
}

export function QuickHomeClient() {
  const router = useRouter();
  const { theme, cycleTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [totalBalance, setTotalBalance] = useState(0);
  const [accountBalances, setAccountBalances] = useState<AccountBalance[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [type, setType] = useState<TransactionType>("expense");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);

  const applyData = useCallback(
    (ov: OverviewBalancePayload, boot: ExpensesBootstrapResponse) => {
      if (ov.balances) {
        setTotalBalance(ov.balances.totalBalance);
        setAccountBalances(ov.balances.accounts);
      }
      if (boot.accounts) {
        setAccounts(boot.accounts);
        setAccountId(
          (prev) =>
            prev ||
            boot.accounts.find((a) => a.is_default)?.id ||
            boot.accounts[0]?.id ||
            ""
        );
      }
      if (boot.categories) {
        setCategories(boot.categories);
        setCategoryId((prev) => {
          if (prev) return prev;
          const first = boot.categories.find(
            (c) =>
              c.type === "expense" && c.name.toLowerCase() !== "trasferimento"
          );
          return first?.id ?? "";
        });
      }
    },
    []
  );

  const loadAll = useCallback(async () => {
    try {
      const [ovRes, bootRes] = await Promise.all([
        fetch("/api/overview", { cache: "no-store" }),
        fetch("/api/expenses/bootstrap", { cache: "no-store" }),
      ]);
      const ov = (await ovRes.json()) as OverviewBalancePayload;
      const boot = (await bootRes.json()) as ExpensesBootstrapResponse;
      applyData(ov, boot);
    } catch {
      setError("Errore di rete nel caricamento.");
    } finally {
      setLoading(false);
    }
  }, [applyData]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/overview", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/expenses/bootstrap", { cache: "no-store" }).then((r) =>
        r.json()
      ),
    ])
      .then(([ov, boot]: [OverviewBalancePayload, ExpensesBootstrapResponse]) => {
        if (!cancelled) applyData(ov, boot);
      })
      .catch(() => {
        if (!cancelled) setError("Errore di rete nel caricamento.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyData]);

  const visibleCategories = categories.filter(
    (c) => c.type === type && c.name.toLowerCase() !== "trasferimento"
  );

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const first = categories.find(
      (c) => c.type === nextType && c.name.toLowerCase() !== "trasferimento"
    );
    setCategoryId(first?.id ?? "");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const numeric = Number(amount.replace(",", "."));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError("Inserisci un importo valido.");
      return;
    }

    setSaving(true);
    setError(null);
    setToast(null);

    try {
      const res = await fetch("/api/expenses/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          amount: numeric,
          date,
          account_id: accountId || null,
          category_id: categoryId || null,
          description,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Errore nel salvataggio.");
        setSaving(false);
        return;
      }

      const accName =
        accounts.find((a) => a.id === accountId)?.name ?? "Conto";
      const sign = type === "income" ? "+" : "-";
      setAmount("");
      setDescription("");
      setToast(`${sign}${formatEUR(numeric)} registrato su ${accName}`);
      setTimeout(() => setToast(null), 3200);
      await loadAll();
    } catch {
      setError("Errore di rete.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="brand" aria-label="FinancIO Home">
            <span className="brand-mark" aria-hidden="true">
              <Wallet size={15} strokeWidth={2.2} />
            </span>
            <span className="brand-wordmark">
              FinancIO<span className="brand-dot" aria-hidden="true" />
            </span>
          </Link>

          <div className="topbar-actions">
            <Link
              href="/panoramica"
              className="btn btn-secondary btn-sm"
              id="open-extended-ui-btn"
              style={{ height: 36, padding: "0 12px" }}
            >
              <LayoutDashboard size={15} />
              <span>Estesa</span>
            </Link>

            <button
              type="button"
              onClick={cycleTheme}
              className="icon-btn"
              aria-label="Cambia tema"
            >
              <ThemeIcon size={16} />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="icon-btn"
              aria-label="Esci"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main
        className="main-content"
        style={{
          maxWidth: 480,
          paddingBottom: "calc(32px + env(safe-area-inset-bottom))",
        }}
      >
        <div className="stack-md">
          {/* Card Saldi compatta */}
          <section className="card" aria-label="Saldo conti">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <div>
                <p className="card-label">Saldo totale</p>
                <p className="card-value num" style={{ marginTop: 2 }}>
                  {loading ? "—" : formatEUR(totalBalance)}
                </p>
              </div>

              {accountBalances.length >= 2 ? (
                <button
                  type="button"
                  className="chip"
                  onClick={() => setShowTransfer(true)}
                  id="quick-transfer-btn"
                >
                  <ArrowLeftRight size={13} /> Trasferisci
                </button>
              ) : null}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 10,
              }}
            >
              {accountBalances.map((acc) => (
                <div
                  key={acc.id}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "var(--radius-md)",
                    background: "var(--surface-subtle)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <p className="card-label">{acc.name}</p>
                  <strong className="num" style={{ fontSize: "1.05rem" }}>
                    {formatEUR(acc.balance)}
                  </strong>
                </div>
              ))}
            </div>
          </section>

          {toast ? (
            <div
              className="banner banner-positive"
              role="status"
              style={{ marginBottom: 0, padding: "10px 14px" }}
            >
              <Check size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{toast}</span>
            </div>
          ) : null}

          {/* Form rapido Entrata / Uscita */}
          <section className="card" aria-label="Registra movimento rapido">
            <form onSubmit={handleSubmit} className="stack-md">
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${type === "expense" ? "active" : ""}`}
                  onClick={() => handleTypeChange("expense")}
                  style={
                    type === "expense"
                      ? { color: "var(--negative)", fontWeight: 600 }
                      : undefined
                  }
                >
                  Uscita
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${type === "income" ? "active" : ""}`}
                  onClick={() => handleTypeChange("income")}
                  style={
                    type === "income"
                      ? { color: "var(--positive)", fontWeight: 600 }
                      : undefined
                  }
                >
                  Entrata
                </button>
              </div>

              <div>
                <label htmlFor="quick-amount" className="field-label">
                  Importo (€)
                </label>
                <input
                  id="quick-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="input input-amount num"
                />
              </div>

              {accounts.length > 0 ? (
                <div>
                  <span className="field-label">Conto</span>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                      gap: 8,
                    }}
                  >
                    {accounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setAccountId(acc.id)}
                        className={`chip ${accountId === acc.id ? "active" : ""}`}
                        style={{
                          justifyContent: "center",
                          height: 40,
                          borderRadius: "var(--radius-sm)",
                        }}
                      >
                        {acc.name}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {visibleCategories.length > 0 ? (
                <div>
                  <span className="field-label">Categoria</span>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 7,
                    }}
                  >
                    {visibleCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className={`chip ${categoryId === cat.id ? "active" : ""}`}
                        style={{ minHeight: 38 }}
                      >
                        <CategoryIcon
                          name={cat.name}
                          color={cat.color}
                          size={20}
                        />
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 8,
                }}
              >
                <div>
                  <label htmlFor="quick-note" className="field-label">
                    Nota (opz.)
                  </label>
                  <input
                    id="quick-note"
                    type="text"
                    placeholder="Es. Pranzo..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={240}
                    className="input"
                  />
                </div>

                <div>
                  <label htmlFor="quick-date" className="field-label">
                    Data
                  </label>
                  <input
                    id="quick-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="input"
                  />
                </div>
              </div>

              {error ? (
                <p className="error-text" role="alert">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={saving}
                className="btn btn-primary"
                style={{ width: "100%", height: 48, fontSize: "0.95rem" }}
                id="quick-home-submit"
              >
                {saving
                  ? "Salvataggio..."
                  : type === "income"
                    ? "Registra entrata"
                    : "Registra uscita"}
              </button>
            </form>
          </section>
        </div>
      </main>

      {showTransfer ? (
        <TransferModal
          accounts={accounts}
          onClose={() => setShowTransfer(false)}
          onCompleted={() => void loadAll()}
        />
      ) : null}
    </div>
  );
}

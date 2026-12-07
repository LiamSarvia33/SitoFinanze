"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  SubscriptionModal,
  type RecurringSection,
} from "@/components/subscriptions/SubscriptionModal";
import { formatDateIT, formatEUR } from "@/lib/format";
import type {
  Account,
  Category,
  ExpensesBootstrapResponse,
  RecurringFrequency,
  RecurringRule,
} from "@/lib/types";

const WEEKDAY_NAMES = [
  "",
  "lunedì",
  "martedì",
  "mercoledì",
  "giovedì",
  "venerdì",
  "sabato",
  "domenica",
];

function formatSchedule(rule: RecurringRule): string {
  const day = rule.day_of_month ?? 1;
  if (rule.frequency === "weekly") {
    return `Ogni ${WEEKDAY_NAMES[day] ?? "settimana"}`;
  }
  if (rule.frequency === "biweekly") {
    return `Ogni 2 settimane (${WEEKDAY_NAMES[day] ?? ""})`;
  }
  if (rule.frequency === "yearly") {
    return `Annuale · giorno ${day}`;
  }
  return `Ogni ${day}° del mese`;
}

function toMonthlyEquivalent(
  amount: number,
  frequency: RecurringFrequency
): number {
  if (frequency === "weekly") return amount * 4.333;
  if (frequency === "biweekly") return amount * 2.167;
  if (frequency === "yearly") return amount / 12;
  return amount;
}

export function AbbonamentiClient() {
  const [loading, setLoading] = useState(true);
  const [dbReady, setDbReady] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<RecurringRule[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  const [modalSection, setModalSection] =
    useState<RecurringSection>("subscription");

  const applyData = useCallback((data: ExpensesBootstrapResponse) => {
    setDbReady(data.dbReady);
    setAccounts(data.accounts);
    setCategories(data.categories);
    setRules(data.recurringRules);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const res = await fetch("/api/expenses/bootstrap", { cache: "no-store" });
      const data = (await res.json()) as ExpensesBootstrapResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Errore nel caricamento.");
        return;
      }
      applyData(data);
    } catch {
      setError("Errore di rete.");
    }
  }, [applyData]);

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
        applyData(data);
      })
      .catch(() => {
        if (!cancelled) setError("Errore di rete.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyData]);

  const accountById = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const getRuleSection = useCallback(
    (rule: RecurringRule): RecurringSection => {
      const cat = rule.category_id ? categoryById.get(rule.category_id) : null;
      if (
        (cat?.name ?? "").toLowerCase().includes("investiment") ||
        rule.name.toLowerCase().includes("trade republic")
      ) {
        return "investment";
      }
      return "subscription";
    },
    [categoryById]
  );

  const { subscriptionRules, investmentRules, subMonthly, invMonthly } =
    useMemo(() => {
      const subs: RecurringRule[] = [];
      const invs: RecurringRule[] = [];
      let subM = 0;
      let invM = 0;

      for (const r of rules) {
        const sec = getRuleSection(r);
        if (sec === "investment") {
          invs.push(r);
          if (r.active) invM += toMonthlyEquivalent(r.amount, r.frequency);
        } else {
          subs.push(r);
          if (r.active) subM += toMonthlyEquivalent(r.amount, r.frequency);
        }
      }

      return {
        subscriptionRules: subs,
        investmentRules: invs,
        subMonthly: Math.round(subM * 100) / 100,
        invMonthly: Math.round(invM * 100) / 100,
      };
    }, [rules, getRuleSection]);

  const handleToggleActive = async (rule: RecurringRule) => {
    const res = await fetch("/api/expenses/recurring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, active: !rule.active }),
    });
    if (res.ok) {
      void refreshData();
    }
  };

  const handleLogNow = async (rule: RecurringRule) => {
    const res = await fetch("/api/expenses/recurring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, action: "log_now" }),
    });
    if (res.ok) {
      void refreshData();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/expenses/recurring?id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setRules((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const openNew = (sec: RecurringSection) => {
    setEditingRule(null);
    setModalSection(sec);
    setModalOpen(true);
  };

  const openEdit = (rule: RecurringRule) => {
    setEditingRule(rule);
    setModalSection(getRuleSection(rule));
    setModalOpen(true);
  };

  const renderRuleList = (list: RecurringRule[], emptyText: string) => {
    if (loading) {
      return <p className="empty-state">Caricamento...</p>;
    }
    if (list.length === 0) {
      return <p className="empty-state">{emptyText}</p>;
    }
    return (
      <ul className="tx-list">
        {list.map((rule) => {
          const acc = rule.account_id ? accountById.get(rule.account_id) : null;
          return (
            <li
              key={rule.id}
              className="tx-row"
              style={{ opacity: rule.active ? 1 : 0.55 }}
            >
              <div className="tx-info">
                <div className="tx-title">
                  <span>{rule.name}</span>
                  {!rule.active ? (
                    <span className="count-pill">In pausa</span>
                  ) : null}
                </div>
                <div className="tx-meta">
                  <span>{formatSchedule(rule)}</span>
                  {acc ? <span>· {acc.name}</span> : null}
                  <span>· Prossimo: {formatDateIT(rule.next_run_date)}</span>
                </div>
              </div>

              <div className="tx-right">
                <strong className="num">{formatEUR(rule.amount)}</strong>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleLogNow(rule)}
                  title="Registra subito questo addebito oggi"
                >
                  <Play size={12} /> Addebita
                </button>

                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={() => handleToggleActive(rule)}
                  title={rule.active ? "Metti in pausa" : "Riattiva"}
                  aria-label={rule.active ? "Metti in pausa" : "Riattiva"}
                >
                  {rule.active ? <Pause size={13} /> : <Play size={13} />}
                </button>

                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={() => openEdit(rule)}
                  title="Modifica frequenza, giorno o importo"
                  aria-label={`Modifica ${rule.name}`}
                >
                  <Pencil size={13} />
                </button>

                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={() => handleDelete(rule.id)}
                  title="Elimina"
                  aria-label={`Elimina ${rule.name}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className="stack-lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Abbonamenti</h1>
          <p className="page-subtitle">
            Gestisci gli addebiti ricorrenti di abbonamenti e investimenti
            programmati.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => openNew("subscription")}
          disabled={!dbReady}
          id="add-subscription-btn"
        >
          <Plus size={16} />
          <span>Nuovo ricorrente</span>
        </button>
      </header>

      {error ? (
        <div className="banner banner-warning" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      ) : null}

      <section className="grid-3" aria-label="Riepilogo mensile ricorrenti">
        <article className="card">
          <p className="card-label">Abbonamenti / mese</p>
          <p className="card-value num">{formatEUR(subMonthly)}</p>
          <p className="budget-hint">
            {subscriptionRules.filter((r) => r.active).length} attivi
          </p>
        </article>

        <article className="card">
          <p className="card-label">Investimenti / mese (stima)</p>
          <p className="card-value num">{formatEUR(invMonthly)}</p>
          <p className="budget-hint">
            {investmentRules.filter((r) => r.active).length} attivi
          </p>
        </article>

        <article className="card">
          <p className="card-label">Totale uscite ricorrenti / mese</p>
          <p className="card-value num">{formatEUR(subMonthly + invMonthly)}</p>
          <p className="budget-hint">Addebito automatico alle date previste</p>
        </article>
      </section>

      {/* Sottosezione 1: Abbonamenti */}
      <section className="card" aria-label="Sottosezione Abbonamenti">
        <div className="section-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Repeat size={17} />
            <div>
              <h2 className="section-title">Abbonamenti</h2>
              <p className="card-label">
                Servizi mensili o annuali (es. Spotify, Google)
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openNew("subscription")}
            disabled={!dbReady}
          >
            <Plus size={14} /> Aggiungi
          </button>
        </div>

        {renderRuleList(
          subscriptionRules,
          "Nessun abbonamento attivo. Aggiungi Spotify, Google o altri servizi."
        )}
      </section>

      {/* Sottosezione 2: Investimenti ricorrenti */}
      <section className="card" aria-label="Sottosezione Investimenti">
        <div className="section-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <TrendingUp size={17} />
            <div>
              <h2 className="section-title">Investimenti</h2>
              <p className="card-label">
                Versamenti periodici verso broker (es. Trade Republic settimanale)
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openNew("investment")}
            disabled={!dbReady}
          >
            <Plus size={14} /> Aggiungi
          </button>
        </div>

        {renderRuleList(
          investmentRules,
          "Nessun investimento ricorrente configurato."
        )}
      </section>

      {modalOpen ? (
        <SubscriptionModal
          accounts={accounts}
          initialRule={editingRule}
          initialSection={modalSection}
          onClose={() => {
            setModalOpen(false);
            setEditingRule(null);
          }}
          onSaved={() => void refreshData()}
        />
      ) : null}
    </div>
  );
}

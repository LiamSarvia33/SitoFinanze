"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
  Wallet,
} from "lucide-react";
import { AllocationChart } from "@/components/investments/AllocationChart";
import { ContributionModal } from "@/components/investments/ContributionModal";
import { PositionModal } from "@/components/investments/PositionModal";
import { formatDateIT, formatEUR } from "@/lib/format";
import type {
  EnrichedPosition,
  InvestmentContribution,
  InvestmentsBootstrapResponse,
  PacFrequency,
} from "@/lib/types";

const PAC_FREQ_LABELS: Record<PacFrequency, string> = {
  weekly: "Settimanale",
  twice_monthly: "2× al mese",
  monthly: "Mensile",
  quarterly: "Trimestrale",
};

export function InvestimentiClient() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dbReady, setDbReady] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [positions, setPositions] = useState<EnrichedPosition[]>([]);
  const [contributions, setContributions] = useState<InvestmentContribution[]>([]);
  const [trCashBalance, setTrCashBalance] = useState(0);
  const [summary, setSummary] = useState<InvestmentsBootstrapResponse["summary"]>({
    totalMarketValue: 0,
    totalInvested: 0,
    openProfitLoss: 0,
    totalProfitLoss: 0,
    totalProfitLossPct: 0,
    monthlyPacTotal: 0,
    activePacCount: 0,
  });

  const [editingCash, setEditingCash] = useState(false);
  const [cashInput, setCashInput] = useState("");

  const [showPositionModal, setShowPositionModal] = useState(false);
  const [editingPosition, setEditingPosition] =
    useState<EnrichedPosition | null>(null);
  const [contribPosition, setContribPosition] =
    useState<EnrichedPosition | null>(null);

  const applyData = useCallback((data: InvestmentsBootstrapResponse) => {
    setDbReady(data.dbReady);
    setPositions(data.positions);
    setContributions(data.contributions);
    setTrCashBalance(data.trCashBalance);
    setCashInput(String(data.trCashBalance));
    setSummary(data.summary);
  }, []);

  const refreshData = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/investments/bootstrap", {
        cache: "no-store",
      });
      const data = (await res.json()) as InvestmentsBootstrapResponse & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Errore nel caricamento investimenti.");
        return;
      }
      applyData(data);
    } catch {
      setError("Errore di rete.");
    } finally {
      setRefreshing(false);
    }
  }, [applyData]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/investments/bootstrap", { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as InvestmentsBootstrapResponse & {
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error ?? "Errore nel caricamento investimenti.");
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

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetch("/api/investments/bootstrap", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((json: InvestmentsBootstrapResponse | null) => {
            if (!cancelled && json && json.dbReady) {
              applyData(json);
            }
          })
          .catch(() => {
            // ignore transient background poll error
          });
      }
    }, 60_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [applyData]);

  const handleSaveCash = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const numeric = Number(cashInput.replace(",", "."));
    if (!Number.isFinite(numeric) || numeric < 0) return;

    const res = await fetch("/api/investments/cash", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: numeric }),
    });
    if (res.ok) {
      setTrCashBalance(numeric);
      setEditingCash(false);
    }
  };

  const handleDeletePosition = async (id: string) => {
    const res = await fetch(`/api/investments/positions?id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      void refreshData();
    }
  };

  const isPositive = summary.totalProfitLoss >= 0;
  const activePacs = positions.filter((p) => p.has_pac);
  const posById = new Map(positions.map((p) => [p.id, p]));

  return (
    <div className="stack-lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Investimenti &amp; PAC</h1>
          <p className="page-subtitle">
            Conto titoli Trade Republic, piani di accumulo e prezzi di mercato.
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refreshData()}
            disabled={refreshing || !dbReady}
            id="refresh-prices-btn"
          >
            <RefreshCw size={15} />
            <span>{refreshing ? "Aggiorno..." : "Aggiorna prezzi"}</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingPosition(null);
              setShowPositionModal(true);
            }}
            disabled={!dbReady}
            id="add-position-btn"
          >
            <Plus size={16} />
            <span>Aggiungi ETF / PAC</span>
          </button>
        </div>
      </header>

      {!dbReady ? (
        <div className="banner banner-warning" role="status">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Collega Supabase per salvare il portafoglio.</strong>{" "}
            Configura <code>SUPABASE_URL</code> e{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> e lancia{" "}
            <code>supabase/schema.sql</code>.
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="banner banner-warning" role="alert">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{error}</span>
        </div>
      ) : null}

      {/* KPI Cards */}
      <section className="grid-3" aria-label="Riepilogo portafoglio">
        <article className="card">
          <p className="card-label">Conto titoli</p>
          <p className="card-value num">
            {formatEUR(summary.totalMarketValue)}
          </p>
          <p
            className="budget-hint num"
            style={{
              color: isPositive ? "var(--positive)" : "var(--negative)",
              fontWeight: 600,
            }}
          >
            {isPositive ? "+" : ""}
            {formatEUR(summary.totalProfitLoss)} ({isPositive ? "+" : ""}
            {summary.totalProfitLossPct.toFixed(2)}%)
          </p>
        </article>

        <article className="card">
          <p className="card-label">Capitale investito</p>
          <p className="card-value num">{formatEUR(summary.totalInvested)}</p>
          <p className="budget-hint num">
            PAC attivo: {formatEUR(summary.monthlyPacTotal)}/mese (
            {summary.activePacCount} piani)
          </p>
        </article>

        <article className="card">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <p className="card-label">Liquidita&apos; Trade Republic</p>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              onClick={() => setEditingCash((v) => !v)}
              aria-label="Modifica liquidita Trade Republic"
            >
              <Wallet size={14} />
            </button>
          </div>

          {editingCash ? (
            <form
              onSubmit={handleSaveCash}
              style={{ display: "flex", gap: 8, marginTop: 8 }}
            >
              <input
                type="text"
                inputMode="decimal"
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                className="input num"
                style={{ height: 36 }}
                autoFocus
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Salva
              </button>
            </form>
          ) : (
            <>
              <p className="card-value num">{formatEUR(trCashBalance)}</p>
              <p className="budget-hint num">
                Totale TR:{" "}
                {formatEUR(summary.totalMarketValue + trCashBalance)}
              </p>
            </>
          )}
        </article>
      </section>

      {/* Allocazione */}
      <AllocationChart
        positions={positions}
        totalValue={summary.totalMarketValue}
      />

      {/* Lista posizioni in portafoglio */}
      <section className="card">
        <div className="section-head">
          <div>
            <h2 className="section-title">
              Portafoglio ({positions.length})
            </h2>
            <p className="card-label">
              ETF con PAC attivo e posizioni singole
            </p>
          </div>
        </div>

        {loading ? (
          <p className="empty-state">Caricamento portafoglio e prezzi...</p>
        ) : positions.length === 0 ? (
          <p className="empty-state">
            Nessun ETF inserito. Clicca su &quot;Aggiungi ETF / PAC&quot; per
            inserire le tue posizioni di Trade Republic.
          </p>
        ) : (
          <ul className="tx-list">
            {positions.map((pos) => {
              const gain = pos.profit_loss >= 0;
              return (
                <li key={pos.id} className="tx-row">
                  <div className="tx-left">
                    <span
                      className="tx-dot"
                      style={{ backgroundColor: pos.color }}
                    />
                    <div className="tx-info">
                      <div className="tx-title">
                        <span>{pos.name}</span>
                        {pos.ticker ? (
                          <span className="count-pill num">{pos.ticker}</span>
                        ) : null}
                        {pos.has_pac && pos.pac_amount && pos.pac_frequency ? (
                          <span className="inline-badge num">
                            <Repeat size={11} /> {formatEUR(pos.pac_amount)}{" "}
                            {PAC_FREQ_LABELS[pos.pac_frequency]}
                          </span>
                        ) : null}
                      </div>
                      <div className="tx-meta num">
                        <span>{pos.shares.toFixed(4)} quote</span>
                        <span>· PMC {formatEUR(pos.avg_price)}</span>
                        <span>
                          · Prezzo {formatEUR(pos.current_price)} (
                          {pos.price_source === "live"
                            ? "live"
                            : pos.price_source === "manual"
                              ? "manuale"
                              : "PMC"}
                          )
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="tx-right">
                    <div style={{ textAlign: "right" }}>
                      <strong className="num" style={{ display: "block" }}>
                        {formatEUR(pos.market_value)}
                      </strong>
                      <span
                        className="num"
                        style={{
                          fontSize: "0.78rem",
                          color: gain ? "var(--positive)" : "var(--negative)",
                        }}
                      >
                        {gain ? "+" : ""}
                        {formatEUR(pos.profit_loss)} ({gain ? "+" : ""}
                        {pos.profit_loss_pct.toFixed(2)}%)
                      </span>
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setContribPosition(pos)}
                      title="Registra versamento o esecuzione PAC"
                    >
                      <Plus size={13} /> Versa
                    </button>

                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() => {
                        setEditingPosition(pos);
                        setShowPositionModal(true);
                      }}
                      aria-label={`Modifica ${pos.name}`}
                    >
                      <Pencil size={14} />
                    </button>

                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() => handleDeletePosition(pos.id)}
                      aria-label={`Elimina ${pos.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Prossimi PAC & Storico versamenti */}
      {activePacs.length > 0 || contributions.length > 0 ? (
        <section className="grid-2">
          <div className="card">
            <div className="section-head">
              <div>
                <h2 className="section-title">Piani di Accumulo attivi</h2>
                <p className="card-label">
                  Totale stimato: {formatEUR(summary.monthlyPacTotal)} / mese
                </p>
              </div>
            </div>

            {activePacs.length === 0 ? (
              <p className="empty-state">Nessun PAC attivo.</p>
            ) : (
              <ul className="tx-list">
                {activePacs.map((pac) => (
                  <li key={pac.id} className="tx-row">
                    <div className="tx-info">
                      <div className="tx-title">{pac.name}</div>
                      <div className="tx-meta">
                        <span>
                          {pac.pac_frequency
                            ? PAC_FREQ_LABELS[pac.pac_frequency]
                            : ""}
                        </span>
                        {pac.pac_next_date ? (
                          <span>
                            · Prossima: {formatDateIT(pac.pac_next_date)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <strong className="num">
                      {formatEUR(pac.pac_amount ?? 0)}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card">
            <div className="section-head">
              <div>
                <h2 className="section-title">Ultimi versamenti</h2>
                <p className="card-label">Storico esecuzioni PAC e acquisti</p>
              </div>
            </div>

            {contributions.length === 0 ? (
              <p className="empty-state">
                Usa &quot;+ Versa&quot; su un ETF per registrare le esecuzioni del
                PAC.
              </p>
            ) : (
              <ul className="tx-list">
                {contributions.slice(0, 8).map((c) => {
                  const pos = posById.get(c.position_id);
                  return (
                    <li key={c.id} className="tx-row">
                      <div className="tx-info">
                        <div className="tx-title">
                          {pos?.name ?? "ETF"}
                        </div>
                        <div className="tx-meta num">
                          <span>{formatDateIT(c.date)}</span>
                          <span>· +{c.shares.toFixed(4)} quote</span>
                          {c.notes ? <span>· {c.notes}</span> : null}
                        </div>
                      </div>
                      <strong className="num">{formatEUR(c.amount)}</strong>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      ) : null}

      {showPositionModal ? (
        <PositionModal
          initial={editingPosition}
          onClose={() => {
            setShowPositionModal(false);
            setEditingPosition(null);
          }}
          onSaved={() => void refreshData()}
        />
      ) : null}

      {contribPosition ? (
        <ContributionModal
          position={contribPosition}
          onClose={() => setContribPosition(null)}
          onSaved={() => void refreshData()}
        />
      ) : null}
    </div>
  );
}

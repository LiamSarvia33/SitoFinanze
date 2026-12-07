"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import type { Account, RecurringFrequency, RecurringRule } from "@/lib/types";

export type RecurringSection = "subscription" | "investment";

interface Props {
  accounts: Account[];
  initialRule?: RecurringRule | null;
  initialSection?: RecurringSection;
  onClose: () => void;
  onSaved: () => void;
}

const WEEKDAYS = [
  { value: 1, label: "Lunedì" },
  { value: 2, label: "Martedì" },
  { value: 3, label: "Mercoledì" },
  { value: 4, label: "Giovedì" },
  { value: 5, label: "Venerdì" },
  { value: 6, label: "Sabato" },
  { value: 7, label: "Domenica" },
];

export function SubscriptionModal({
  accounts,
  initialRule,
  initialSection = "subscription",
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialRule);
  const defaultAccount =
    initialRule?.account_id ??
    accounts.find((a) => a.is_default)?.id ??
    accounts[0]?.id ??
    "";

  const [section, setSection] = useState<RecurringSection>(initialSection);
  const [name, setName] = useState(initialRule?.name ?? "");
  const [amount, setAmount] = useState(
    initialRule ? String(initialRule.amount) : ""
  );
  const [accountId, setAccountId] = useState(defaultAccount);
  const [frequency, setFrequency] = useState<RecurringFrequency>(
    initialRule?.frequency ?? (initialSection === "investment" ? "weekly" : "monthly")
  );
  const [daySetting, setDaySetting] = useState<number>(
    initialRule?.day_of_month ?? 1
  );
  const [nextRunDate, setNextRunDate] = useState(
    initialRule?.next_run_date ?? ""
  );
  const [active, setActive] = useState(initialRule?.active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isWeeklyLike = frequency === "weekly" || frequency === "biweekly";

  const handleFrequencyChange = (nextFreq: RecurringFrequency) => {
    setFrequency(nextFreq);
    if (
      (nextFreq === "weekly" || nextFreq === "biweekly") &&
      daySetting > 7
    ) {
      setDaySetting(1);
    }
    // Se si cambia frequenza, lascia ricalcolare la prossima data automaticamente
    setNextRunDate("");
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const numeric = Number(amount.replace(",", "."));
    if (!name.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setError("Inserisci nome e importo valido.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const payload: Record<string, unknown> = {
        id: initialRule?.id,
        name: name.trim(),
        amount: numeric,
        account_id: accountId || null,
        section,
        frequency,
        day_of_month: daySetting,
        active,
      };
      if (nextRunDate.trim()) {
        payload.next_run_date = nextRunDate.trim();
      }

      const res = await fetch("/api/expenses/recurring", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Errore nel salvataggio.");
        setSaving(false);
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Errore di rete.");
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sub-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="sub-modal-title" className="section-title">
            {isEdit ? "Modifica addebito ricorrente" : "Nuovo abbonamento / investimento"}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Chiudi"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div>
            <span className="field-label">Sottosezione</span>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${section === "subscription" ? "active" : ""}`}
                onClick={() => setSection("subscription")}
              >
                Abbonamenti
              </button>
              <button
                type="button"
                className={`segmented-btn ${section === "investment" ? "active" : ""}`}
                onClick={() => setSection("investment")}
              >
                Investimenti
              </button>
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label htmlFor="sub-name" className="field-label">
                Nome
              </label>
              <input
                id="sub-name"
                type="text"
                placeholder={
                  section === "investment"
                    ? "Es. Trade Republic"
                    : "Es. Spotify, Google..."
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
                className="input"
              />
            </div>

            <div>
              <label htmlFor="sub-amount" className="field-label">
                Importo (€)
              </label>
              <input
                id="sub-amount"
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="input num"
              />
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label htmlFor="sub-freq" className="field-label">
                Frequenza
              </label>
              <select
                id="sub-freq"
                value={frequency}
                onChange={(e) =>
                  handleFrequencyChange(e.target.value as RecurringFrequency)
                }
                className="input"
              >
                <option value="weekly">Ogni settimana</option>
                <option value="biweekly">Ogni 2 settimane</option>
                <option value="monthly">Ogni mese</option>
                <option value="yearly">Ogni anno</option>
              </select>
            </div>

            <div>
              <label htmlFor="sub-day" className="field-label">
                {isWeeklyLike ? "Giorno della settimana" : "Giorno del mese"}
              </label>
              {isWeeklyLike ? (
                <select
                  id="sub-day"
                  value={daySetting}
                  onChange={(e) => {
                    setDaySetting(Number(e.target.value));
                    setNextRunDate("");
                  }}
                  className="input"
                >
                  {WEEKDAYS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  id="sub-day"
                  value={daySetting}
                  onChange={(e) => {
                    setDaySetting(Number(e.target.value));
                    setNextRunDate("");
                  }}
                  className="input num"
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                    <option key={day} value={day}>
                      Giorno {day}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label htmlFor="sub-account" className="field-label">
                Conto di addebito
              </label>
              <select
                id="sub-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="input"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sub-next" className="field-label">
                Prossimo addebito (opz.)
              </label>
              <input
                id="sub-next"
                type="date"
                value={nextRunDate}
                onChange={(e) => setNextRunDate(e.target.value)}
                className="input"
              />
            </div>
          </div>

          {isEdit ? (
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: "0.875rem",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              Attivo (registra automaticamente alla data prevista)
            </label>
          ) : null}

          {error ? (
            <p className="error-text" role="alert">
              {error}
            </p>
          ) : null}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Annulla
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? "Salvataggio..." : isEdit ? "Salva modifiche" : "Aggiungi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeftRight, X } from "lucide-react";
import { getTodayISO } from "@/lib/format";

export interface SimpleAccount {
  id: string;
  name: string;
}

interface Props {
  accounts: SimpleAccount[];
  onClose: () => void;
  onCompleted: () => void;
}

export function TransferModal({ accounts, onClose, onCompleted }: Props) {
  const [fromId, setFromId] = useState(accounts[0]?.id ?? "");
  const [toId, setToId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSwap = () => {
    setFromId(toId);
    setToId(fromId);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const numeric = Number(amount.replace(",", "."));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError("Inserisci un importo valido.");
      return;
    }
    if (fromId === toId) {
      setError("Scegli due conti diversi.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/expenses/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromAccountId: fromId,
          toAccountId: toId,
          amount: numeric,
          date,
          description,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Errore durante il trasferimento.");
        setSaving(false);
        return;
      }
      onCompleted();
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
      aria-labelledby="transfer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="transfer-title" className="section-title">
              Trasferimento tra conti
            </h2>
            <p className="card-label">
              Sposta soldi tra Conto e Contanti senza alterare le spese del mese
            </p>
          </div>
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
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto 1fr",
              gap: 8,
              alignItems: "end",
            }}
          >
            <div>
              <label htmlFor="tr-from" className="field-label">
                Da
              </label>
              <select
                id="tr-from"
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="input"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={handleSwap}
              title="Inverti conti"
              aria-label="Inverti conti"
              style={{ height: 44, width: 40 }}
            >
              <ArrowLeftRight size={15} />
            </button>

            <div>
              <label htmlFor="tr-to" className="field-label">
                A
              </label>
              <select
                id="tr-to"
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="input"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tr-amount" className="field-label">
              Importo (€)
            </label>
            <input
              id="tr-amount"
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
              required
              className="input input-amount num"
            />
          </div>

          <div className="grid-2">
            <div>
              <label htmlFor="tr-date" className="field-label">
                Data
              </label>
              <input
                id="tr-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="input"
              />
            </div>

            <div>
              <label htmlFor="tr-note" className="field-label">
                Nota (opzionale)
              </label>
              <input
                id="tr-note"
                type="text"
                placeholder="Es. Prelievo, Versamento..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={160}
                className="input"
              />
            </div>
          </div>

          {error ? (
            <p className="error-text" role="alert">
              {error}
            </p>
          ) : null}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Annulla
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary"
              id="transfer-submit-btn"
            >
              {saving ? "Salvataggio..." : "Conferma trasferimento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { getTodayISO } from "@/lib/format";
import type { EnrichedPosition } from "@/lib/types";

interface Props {
  position: EnrichedPosition;
  onClose: () => void;
  onSaved: () => void;
}

export function ContributionModal({ position, onClose, onSaved }: Props) {
  const [amount, setAmount] = useState(
    position.pac_amount ? String(position.pac_amount) : ""
  );
  const [pricePerShare, setPricePerShare] = useState(
    position.current_price > 0 ? String(position.current_price) : ""
  );
  const [date, setDate] = useState(getTodayISO());
  const [advancePac, setAdvancePac] = useState(position.has_pac);
  const [notes, setNotes] = useState(
    position.has_pac ? "Esecuzione PAC" : "Acquisto"
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const numAmount = Number(amount.replace(",", "."));
  const numPrice = Number(pricePerShare.replace(",", "."));
  const computedShares =
    Number.isFinite(numAmount) &&
    Number.isFinite(numPrice) &&
    numAmount > 0 &&
    numPrice > 0
      ? numAmount / numPrice
      : 0;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (computedShares <= 0) {
      setError("Inserisci importo e prezzo per quota validi.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/investments/contributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          position_id: position.id,
          date,
          amount: numAmount,
          price_per_share: numPrice,
          notes,
          advance_pac: advancePac,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Errore nella registrazione del versamento.");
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
      aria-labelledby="contrib-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="contrib-title" className="section-title">
              Registra versamento
            </h2>
            <p className="card-label">{position.name}</p>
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
          <div className="grid-2">
            <div>
              <label htmlFor="c-amount" className="field-label">
                Importo investito (€)
              </label>
              <input
                id="c-amount"
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                autoFocus
                className="input num"
              />
            </div>

            <div>
              <label htmlFor="c-price" className="field-label">
                Prezzo quota (€)
              </label>
              <input
                id="c-price"
                type="text"
                inputMode="decimal"
                value={pricePerShare}
                onChange={(e) => setPricePerShare(e.target.value)}
                required
                className="input num"
              />
            </div>
          </div>

          {computedShares > 0 ? (
            <p className="card-label num">
              Quote aggiunte: <strong>+{computedShares.toFixed(6)}</strong>{" "}
              (quote e PMC verranno ricalcolati in automatico)
            </p>
          ) : null}

          <div className="grid-2">
            <div>
              <label htmlFor="c-date" className="field-label">
                Data
              </label>
              <input
                id="c-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="input"
              />
            </div>

            <div>
              <label htmlFor="c-notes" className="field-label">
                Nota
              </label>
              <input
                id="c-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input"
              />
            </div>
          </div>

          {position.has_pac ? (
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: "0.85rem",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={advancePac}
                onChange={(e) => setAdvancePac(e.target.checked)}
              />
              Aggiorna automaticamente la prossima data del PAC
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
              {saving ? "Salvataggio..." : "Conferma versamento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { getTodayISO } from "@/lib/format";
import type {
  AssetType,
  EnrichedPosition,
  PacFrequency,
} from "@/lib/types";

interface Props {
  initial?: EnrichedPosition | null;
  onClose: () => void;
  onSaved: () => void;
}

const ETF_HINTS = [
  { label: "MSCI World (SWDA.MI)", name: "Core MSCI World USD (Acc)", ticker: "SWDA.MI" },
  { label: "MSCI EM IMI (EIMI.MI)", name: "Core MSCI EM IMI USD (Acc)", ticker: "EIMI.MI" },
  { label: "Euro Bond 0-6M (C3M.PA)", name: "Euro Government Bond 0-6M EUR", ticker: "C3M.PA" },
  { label: "Semiconductors (SMH.MI)", name: "MSCI Semiconductors ESG", ticker: "SMH.MI" },
];

const COLORS = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#6366f1",
  "#14b8a6",
  "#ec4899",
  "#ef4444",
  "#64748b",
];

export function PositionModal({ initial, onClose, onSaved }: Props) {
  const isEdit = Boolean(initial);

  const [name, setName] = useState(initial?.name ?? "");
  const [ticker, setTicker] = useState(initial?.ticker ?? "");
  const [isin, setIsin] = useState(initial?.isin ?? "");
  const [assetType, setAssetType] = useState<AssetType>(
    initial?.asset_type ?? "etf"
  );
  const [shares, setShares] = useState(
    initial ? String(initial.shares) : ""
  );
  const [avgPrice, setAvgPrice] = useState(
    initial ? String(initial.avg_price) : ""
  );
  const [manualPrice, setManualPrice] = useState(
    initial?.manual_price ? String(initial.manual_price) : ""
  );
  const [hasPac, setHasPac] = useState(initial?.has_pac ?? true);
  const [pacAmount, setPacAmount] = useState(
    initial?.pac_amount ? String(initial.pac_amount) : ""
  );
  const [pacFrequency, setPacFrequency] = useState<PacFrequency>(
    initial?.pac_frequency ?? "twice_monthly"
  );
  const [pacNextDate, setPacNextDate] = useState(
    initial?.pac_next_date ?? getTodayISO()
  );
  const [color, setColor] = useState(initial?.color ?? COLORS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/investments/positions", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: initial?.id,
          name,
          ticker,
          isin,
          asset_type: assetType,
          shares: Number(shares.replace(",", ".")) || 0,
          avg_price: Number(avgPrice.replace(",", ".")) || 0,
          manual_price: manualPrice
            ? Number(manualPrice.replace(",", "."))
            : null,
          has_pac: hasPac,
          pac_amount: hasPac ? Number(pacAmount.replace(",", ".")) : null,
          pac_frequency: hasPac ? pacFrequency : null,
          pac_next_date: hasPac ? pacNextDate : null,
          color,
        }),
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
      aria-labelledby="pos-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <h2 id="pos-modal-title" className="section-title">
            {isEdit ? "Modifica posizione" : "Aggiungi ETF / PAC"}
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

        {!isEdit ? (
          <div style={{ marginBottom: 14 }}>
            <span className="field-label">Ticker rapidi ETF europei</span>
            <div className="chip-group">
              {ETF_HINTS.map((hint) => (
                <button
                  key={hint.ticker}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setName(hint.name);
                    setTicker(hint.ticker);
                  }}
                >
                  {hint.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="grid-2">
            <div>
              <label htmlFor="pos-name" className="field-label">
                Nome ETF / Asset
              </label>
              <input
                id="pos-name"
                type="text"
                placeholder="Es. Core MSCI World USD (Acc)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="input"
              />
            </div>

            <div>
              <label htmlFor="pos-ticker" className="field-label">
                Ticker Yahoo Finance (per prezzo live)
              </label>
              <input
                id="pos-ticker"
                type="text"
                placeholder="Es. SWDA.MI, EUNL.DE"
                value={ticker}
                onChange={(e) => setTicker(e.target.value)}
                className="input num"
              />
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label htmlFor="pos-shares" className="field-label">
                Quote possedute
              </label>
              <input
                id="pos-shares"
                type="text"
                inputMode="decimal"
                placeholder="Es. 16.452"
                value={shares}
                onChange={(e) => setShares(e.target.value)}
                required
                className="input num"
              />
            </div>

            <div>
              <label htmlFor="pos-avg" className="field-label">
                Prezzo medio di carico (PMC €)
              </label>
              <input
                id="pos-avg"
                type="text"
                inputMode="decimal"
                placeholder="Es. 103.50"
                value={avgPrice}
                onChange={(e) => setAvgPrice(e.target.value)}
                required
                className="input num"
              />
            </div>
          </div>

          <div className="grid-3">
            <div>
              <label htmlFor="pos-type" className="field-label">
                Tipo
              </label>
              <select
                id="pos-type"
                value={assetType}
                onChange={(e) => setAssetType(e.target.value as AssetType)}
                className="input"
              >
                <option value="etf">ETF</option>
                <option value="stock">Azione</option>
                <option value="bond">Obbligazione</option>
                <option value="crypto">Crypto</option>
                <option value="other">Altro</option>
              </select>
            </div>

            <div>
              <label htmlFor="pos-isin" className="field-label">
                ISIN (opzionale)
              </label>
              <input
                id="pos-isin"
                type="text"
                placeholder="IE00B4L5Y983"
                value={isin}
                onChange={(e) => setIsin(e.target.value)}
                className="input num"
              />
            </div>

            <div>
              <label htmlFor="pos-manual" className="field-label">
                Prezzo manuale € (fallback)
              </label>
              <input
                id="pos-manual"
                type="text"
                inputMode="decimal"
                placeholder="Solo se senza ticker"
                value={manualPrice}
                onChange={(e) => setManualPrice(e.target.value)}
                className="input num"
              />
            </div>
          </div>

          <div className="budget-box" style={{ flexDirection: "column", alignItems: "stretch" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={hasPac}
                onChange={(e) => setHasPac(e.target.checked)}
              />
              <strong>Piano di Accumulo (PAC) attivo su questo ETF</strong>
            </label>

            {hasPac ? (
              <div className="grid-3" style={{ marginTop: 10 }}>
                <div>
                  <label htmlFor="pac-amount" className="field-label">
                    Importo per esecuzione (€)
                  </label>
                  <input
                    id="pac-amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="Es. 21"
                    value={pacAmount}
                    onChange={(e) => setPacAmount(e.target.value)}
                    required={hasPac}
                    className="input num"
                  />
                </div>

                <div>
                  <label htmlFor="pac-freq" className="field-label">
                    Frequenza
                  </label>
                  <select
                    id="pac-freq"
                    value={pacFrequency}
                    onChange={(e) =>
                      setPacFrequency(e.target.value as PacFrequency)
                    }
                    className="input"
                  >
                    <option value="twice_monthly">Due volte al mese</option>
                    <option value="monthly">Mensile</option>
                    <option value="weekly">Settimanale</option>
                    <option value="quarterly">Trimestrale</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pac-next" className="field-label">
                    Prossima esecuzione
                  </label>
                  <input
                    id="pac-next"
                    type="date"
                    value={pacNextDate}
                    onChange={(e) => setPacNextDate(e.target.value)}
                    className="input"
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div>
            <span className="field-label">Colore nei grafici</span>
            <div className="swatch-row">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`swatch ${color === c ? "active" : ""}`}
                  style={{ backgroundColor: c }}
                  aria-label={`Colore ${c}`}
                />
              ))}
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
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? "Salvataggio..." : isEdit ? "Aggiorna" : "Salva posizione"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

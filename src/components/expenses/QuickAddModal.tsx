"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { CategoryIcon } from "@/components/CategoryIcon";
import { getTodayISO } from "@/lib/format";
import type { Account, Category, Transaction, TransactionType } from "@/lib/types";

interface Props {
  accounts: Account[];
  categories: Category[];
  initialTransaction?: Transaction | null;
  onClose: () => void;
  onSaved: (tx: Transaction, isEdit: boolean) => void;
}

export function QuickAddModal({
  accounts,
  categories,
  initialTransaction,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialTransaction);
  const defaultAccount =
    initialTransaction?.account_id ??
    accounts.find((a) => a.is_default)?.id ??
    accounts[0]?.id ??
    "";

  const [type, setType] = useState<TransactionType>(
    initialTransaction?.type ?? "expense"
  );
  const [amount, setAmount] = useState(
    initialTransaction ? String(initialTransaction.amount) : ""
  );
  const [accountId, setAccountId] = useState(defaultAccount);
  const [categoryId, setCategoryId] = useState(() => {
    if (initialTransaction?.category_id) return initialTransaction.category_id;
    const first = categories.find(
      (c) => c.type === "expense" && c.name.toLowerCase() !== "trasferimento"
    );
    return first?.id ?? "";
  });
  const [date, setDate] = useState(initialTransaction?.date ?? getTodayISO());
  const [description, setDescription] = useState(
    initialTransaction?.description ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleCategories = categories.filter(
    (c) => c.type === type && c.name.toLowerCase() !== "trasferimento"
  );

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const firstForType = categories.find(
      (c) => c.type === nextType && c.name.toLowerCase() !== "trasferimento"
    );
    setCategoryId(firstForType?.id ?? "");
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

    try {
      const url = isEdit
        ? `/api/expenses/transactions/${initialTransaction!.id}`
        : "/api/expenses/transactions";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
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
      const data = (await res.json()) as {
        transaction?: Transaction;
        error?: string;
      };
      if (!res.ok || !data.transaction) {
        setError(data.error ?? "Errore nel salvataggio.");
        setSaving(false);
        return;
      }
      onSaved(data.transaction, isEdit);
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
      aria-labelledby="quick-add-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="quick-add-title" className="section-title">
            {isEdit ? "Modifica movimento" : "Nuovo movimento"}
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
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${type === "expense" ? "active" : ""}`}
              onClick={() => handleTypeChange("expense")}
            >
              Uscita
            </button>
            <button
              type="button"
              className={`segmented-btn ${type === "income" ? "active" : ""}`}
              onClick={() => handleTypeChange("income")}
            >
              Entrata
            </button>
          </div>

          <div>
            <label htmlFor="tx-amount" className="field-label">
              Importo (€)
            </label>
            <input
              id="tx-amount"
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

          {accounts.length > 0 ? (
            <div>
              <span className="field-label">Conto</span>
              <div className="chip-group">
                {accounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountId(acc.id)}
                    className={`chip ${accountId === acc.id ? "active" : ""}`}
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
              <div className="chip-group">
                {visibleCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`chip ${categoryId === cat.id ? "active" : ""}`}
                  >
                    <CategoryIcon name={cat.name} color={cat.color} size={20} />
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid-2">
            <div>
              <label htmlFor="tx-date" className="field-label">
                Data
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="input"
              />
            </div>

            <div>
              <label htmlFor="tx-desc" className="field-label">
                Nota (opzionale)
              </label>
              <input
                id="tx-desc"
                type="text"
                placeholder="Es. Pranzo, Spotify..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={240}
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
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary"
              id="quick-add-submit"
            >
              {saving
                ? "Salvataggio..."
                : isEdit
                  ? "Salva modifiche"
                  : "Salva movimento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

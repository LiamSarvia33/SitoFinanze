"use client";

import { useState, type ChangeEvent } from "react";
import { Upload, X } from "lucide-react";
import { parseFinanceCsv, type CsvParseResult } from "@/lib/csv-monefy";
import { formatDateIT, formatEUR } from "@/lib/format";

interface Props {
  onClose: () => void;
  onImported: () => void;
}

export function CsvImportModal({ onClose, onImported }: Props) {
  const [parsed, setParsed] = useState<CsvParseResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setFileName(file.name);

    try {
      const text = await file.text();
      const result = parseFinanceCsv(text);
      if (result.rows.length === 0) {
        setError(
          "Nessuna transazione riconosciuta. Assicurati di aver usato 'Esporta in file' (.csv) su Monefy."
        );
        setParsed(null);
        return;
      }
      setParsed(result);
    } catch {
      setError("Impossibile leggere il file selezionato.");
      setParsed(null);
    }
  };

  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (!parsed || parsed.rows.length === 0 || importing) return;

    setImporting(true);
    setError(null);
    setResultMsg(null);

    try {
      const res = await fetch("/api/expenses/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: parsed.rows }),
      });
      const data = (await res.json()) as {
        imported?: number;
        skippedDuplicates?: number;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Errore durante l'importazione.");
        setImporting(false);
        return;
      }
      const imported = data.imported ?? 0;
      const dupes = data.skippedDuplicates ?? 0;
      onImported();
      setResultMsg(
        `Importati ${imported} nuovi movimenti (${dupes} duplicati gia' presenti saltati).`
      );
      setImporting(false);
    } catch {
      setError("Errore di rete durante l'importazione.");
      setImporting(false);
    }
  };

  const expenseCount =
    parsed?.rows.filter((r) => r.type === "expense").length ?? 0;
  const incomeCount =
    parsed?.rows.filter((r) => r.type === "income").length ?? 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <h2 id="csv-import-title" className="section-title">
            Importa CSV (Monefy / Backup)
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

        <p className="page-subtitle" style={{ marginBottom: 16 }}>
          Su Monefy vai in <strong>Menu (⋮) → Impostazioni → Esporta in file</strong>{" "}
          e seleziona qui il file <code>.csv</code>. Conti e categorie mancanti
          verranno creati automaticamente.
        </p>

        <label className="upload-zone" htmlFor="csv-file-input">
          <Upload size={20} />
          <span>
            {fileName ? fileName : "Seleziona un file .csv dal dispositivo"}
          </span>
          <input
            id="csv-file-input"
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            style={{ display: "none" }}
          />
        </label>

        {error ? (
          <p className="error-text" role="alert">
            {error}
          </p>
        ) : null}

        {parsed ? (
          <div className="stack-md" style={{ marginTop: 16 }}>
            <div className="import-stats">
              <div>
                <span className="card-label">Movimenti validi</span>
                <strong className="num">{parsed.rows.length}</strong>
              </div>
              <div>
                <span className="card-label">Uscite / Entrate</span>
                <strong className="num">
                  {expenseCount} / {incomeCount}
                </strong>
              </div>
              <div>
                <span className="card-label">Conti rilevati</span>
                <strong>{parsed.accounts.join(", ")}</strong>
              </div>
            </div>

            <div className="preview-table-wrap">
              <table className="simple-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Conto</th>
                    <th>Categoria</th>
                    <th style={{ textAlign: "right" }}>Importo</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.rows.slice(0, 5).map((row, idx) => (
                    <tr key={`${row.date}-${idx}`}>
                      <td>{formatDateIT(row.date)}</td>
                      <td>{row.accountName}</td>
                      <td>{row.categoryName}</td>
                      <td
                        className="num"
                        style={{
                          textAlign: "right",
                          color:
                            row.type === "income"
                              ? "var(--positive)"
                              : "var(--text)",
                        }}
                      >
                        {row.type === "income" ? "+" : "-"}
                        {formatEUR(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {resultMsg ? (
          <div
            className="banner banner-positive"
            role="status"
            style={{ marginTop: 14, marginBottom: 0 }}
          >
            <span>{resultMsg}</span>
          </div>
        ) : null}

        <div className="modal-actions" style={{ marginTop: 20 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {resultMsg ? "Chiudi" : "Annulla"}
          </button>
          {!resultMsg ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!parsed || importing}
              onClick={handleConfirm}
              id="csv-import-confirm"
            >
              {importing
                ? "Importazione in corso..."
                : parsed
                  ? `Importa solo nuovi (${parsed.rows.length} nel file)`
                  : "Importa"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

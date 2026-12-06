import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Spese · SitoFinanze",
  description: "Gestione spese, entrate, categorie, budget e import CSV Monefy.",
};

export default function SpesePage() {
  return (
    <AppShell>
      <header className="page-header">
        <div>
          <h1 className="page-title">Spese</h1>
          <p className="page-subtitle">
            Entrate, uscite, conti, categorie e importazione CSV da Monefy.
          </p>
        </div>
      </header>

      <section className="card">
        <p className="card-label">In arrivo nello Step 2</p>
        <p className="page-subtitle" style={{ marginTop: 6 }}>
          Qui troverai l&apos;inserimento rapido mobile, i grafici delle
          categorie in cui spendi di piu&apos; e di meno, il budget mensile, le
          spese ricorrenti e l&apos;importazione diretta del CSV di Monefy.
        </p>
      </section>
    </AppShell>
  );
}

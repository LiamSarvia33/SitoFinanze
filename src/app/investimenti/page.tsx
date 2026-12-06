import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "Investimenti · SitoFinanze",
  description: "Monitoraggio PAC e portafoglio ETF su Trade Republic.",
};

export default function InvestimentiPage() {
  return (
    <AppShell>
      <header className="page-header">
        <div>
          <h1 className="page-title">Investimenti</h1>
          <p className="page-subtitle">
            Portafoglio ETF, piani di accumulo (PAC) e liquidita&apos; Trade
            Republic.
          </p>
        </div>
      </header>

      <section className="card">
        <p className="card-label">In arrivo nello Step 3</p>
        <p className="page-subtitle" style={{ marginTop: 6 }}>
          Qui troverai i tuoi ETF con prezzi di mercato aggiornati
          automaticamente, i PAC attivi (anche bisettimanali), il rendimento
          complessivo e i grafici di allocazione.
        </p>
      </section>
    </AppShell>
  );
}

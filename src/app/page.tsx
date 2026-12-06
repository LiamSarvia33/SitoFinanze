import Link from "next/link";
import { AlertCircle, CheckCircle2, Receipt, TrendingUp } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { isSupabaseConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const dbReady = isSupabaseConfigured();

  return (
    <AppShell>
      <header className="page-header">
        <div>
          <h1 className="page-title">Panoramica</h1>
          <p className="page-subtitle">
            Riepilogo del mese corrente e stato del portafoglio investimenti.
          </p>
        </div>
      </header>

      {!dbReady ? (
        <div className="banner banner-warning" role="status">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Database Supabase non ancora collegato.</strong> Imposta{" "}
            <code>SUPABASE_URL</code> e <code>SUPABASE_SERVICE_ROLE_KEY</code>{" "}
            nelle variabili d&apos;ambiente ed esegui{" "}
            <code>supabase/schema.sql</code> sul tuo progetto Supabase.
          </div>
        </div>
      ) : (
        <div className="banner banner-positive" role="status">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Connessione Supabase attiva.</strong> Il sito e&apos; pronto
            per salvare spese e piani di accumulo in sicurezza.
          </div>
        </div>
      )}

      <section className="grid-3" aria-label="Indicatori principali">
        <article className="card">
          <p className="card-label">Spese del mese</p>
          <p className="card-value num">0,00 €</p>
        </article>

        <article className="card">
          <p className="card-label">Entrate del mese</p>
          <p className="card-value num">0,00 €</p>
        </article>

        <article className="card">
          <p className="card-label">Portafoglio PAC</p>
          <p className="card-value num">0,00 €</p>
        </article>
      </section>

      <section
        className="grid-2"
        style={{ marginTop: 16 }}
        aria-label="Sezioni rapide"
      >
        <Link href="/spese" className="card" style={{ display: "block" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Receipt size={18} />
            <strong>Spese &amp; Entrate</strong>
          </div>
          <p className="page-subtitle" style={{ marginTop: 8 }}>
            Registra movimenti su Conto bancario e Contanti, importa il CSV di
            Monefy e analizza le categorie.
          </p>
        </Link>

        <Link
          href="/investimenti"
          className="card"
          style={{ display: "block" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <TrendingUp size={18} />
            <strong>Investimenti &amp; PAC</strong>
          </div>
          <p className="page-subtitle" style={{ marginTop: 8 }}>
            Monitora i tuoi ETF su Trade Republic, i piani di accumulo attivi e
            il rendimento complessivo.
          </p>
        </Link>
      </section>
    </AppShell>
  );
}

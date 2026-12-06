# SitoFinanze

Dashboard personale minimale (web + PWA mobile) per monitorare **spese/entrate** e **investimenti/PAC**, progettata per essere ospitata su **Vercel** con database privato su **Supabase (PostgreSQL)**.

Il repository e' pubblico per l'integrazione con CodeRabbit: **nessuna password e nessun dato finanziario personale vengono salvati nel codice**.

## Funzionalita' principali
- **Accesso protetto da password**: cookie firmato `HttpOnly` (HMAC-SHA256, durata 30 giorni), verifica in tempo costante, blocco anti-brute-force e `proxy.ts` su tutte le rotte e API.
- **PWA mobile**: installabile su smartphone (*Aggiungi a schermata Home*) con barra di navigazione inferiore e pulsante `+` rapido.
- **Tema minimale Light & Dark**: segue le preferenze di sistema con toggle manuale.
- **Spese & Entrate** *(Step 2)*: conti separati (`Conto bancario`, `Contanti`), categorie personalizzabili, budget mensile, ricorrenti, grafici e import/export CSV (compatibile con Monefy).
- **Investimenti & PAC** *(Step 3)*: portafoglio ETF (con o senza PAC attivo, inclusa frequenza due volte al mese), prezzi di mercato automatici, rendimenti e allocazione.

## Setup locale
1. Copia `.env.example` in `.env.local` e compila le variabili:
   ```bash
   cp .env.example .env.local
   ```
2. Esegui `supabase/schema.sql` nel SQL Editor del tuo progetto Supabase.
3. Avvia il server di sviluppo:
   ```bash
   npm install
   npm run dev
   ```

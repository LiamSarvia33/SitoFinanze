# SitoFinanze

Dashboard personale minimale (web + PWA mobile) per monitorare **spese/entrate** e **investimenti/PAC (Trade Republic)**, progettata per essere ospitata gratuitamente su **Vercel** con database privato su **Supabase (PostgreSQL)**.

Il repository e' pubblico per l'integrazione con **CodeRabbit**: **nessuna password e nessun dato finanziario personale vengono salvati nel codice**.

## Funzionalita'
- **Accesso protetto da sola password**: verifica in tempo costante, cookie firmato `HMAC-SHA256` `HttpOnly` (durata 30 giorni), rate limiting anti-brute-force e `src/proxy.ts` su tutte le pagine e API.
- **PWA installabile su telefono**: barra di navigazione mobile inferiore + pulsante `+` rapido per segnare una spesa in pochi secondi.
- **Tema minimale Light & Dark**: segue le preferenze di sistema con toggle manuale.
- **Sezione Spese (`/spese`)**:
  - Entrate + Uscite, conti separati (`Conto bancario`, `Contanti`, ecc.), categorie personalizzabili, budget mensile globale e per categoria, spese ricorrenti.
  - Grafici: ciambella + classifica categorie dalla spesa maggiore alla minore, trend 6 mesi Entrate vs Uscite.
  - **Importazione CSV Monefy** (*Menu ⋮ → Impostazioni → Esporta in file*) ed **Export CSV** di backup.
- **Sezione Investimenti (`/investimenti`)**:
  - ETF con **PAC attivo** (settimanale, **due volte al mese**, mensile, trimestrale) e posizioni singole senza PAC.
  - Prezzi di mercato aggiornati automaticamente via ticker Yahoo Finance (con cache 15 min e fallback manuale), calcolo valore attuale, P&L (€ e %), allocazione portafoglio, registro versamenti e **Liquidita' Trade Republic**.

---

## Guida al deploy gratuito (Supabase + Vercel)

### 1. Crea il database su Supabase (gratis)
1. Vai su [supabase.com](https://supabase.com) e crea un nuovo progetto gratuito.
2. Nel menu laterale apri **SQL Editor** → **New query**, incolla tutto il contenuto di `supabase/schema.sql` e clicca **Run**.
3. Vai su **Project Settings → API** e copia:
   - **Project URL** (`SUPABASE_URL`)
   - **service_role secret** (`SUPABASE_SERVICE_ROLE_KEY`) — *non usare la anon key*.

### 2. Pubblica il sito su Vercel (gratis)
1. Vai su [vercel.com](https://vercel.com), accedi con GitHub e clicca **Add New → Project** selezionando `LiamSarvia33/SitoFinanze`.
2. Prima di cliccare Deploy, aggiungi queste 4 **Environment Variables**:
   - `APP_PASSWORD` → la tua password personale per accedere al sito
   - `AUTH_SECRET` → una stringa casuale lunga (almeno 32 caratteri, es. generata con `openssl rand -hex 32`)
   - `SUPABASE_URL` → l'URL copiato da Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` → la `service_role` key copiata da Supabase
3. Clicca **Deploy**.

### 3. Installa come app sul telefono (PWA)
- **iPhone (Safari)**: apri l'URL del tuo sito → icona **Condividi** → **Aggiungi alla schermata Home**.
- **Android (Chrome)**: apri l'URL del tuo sito → menu **⋮** → **Installa app** / **Aggiungi a schermata Home**.

---

## Sviluppo locale
```bash
cp .env.example .env.local
npm install
npm run dev
```

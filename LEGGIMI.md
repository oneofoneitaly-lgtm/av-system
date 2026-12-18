# A.V. SYSTEM s.r.l. · Gestionale manutenzioni caldaie

App web + Android (APK) con lo stesso codice e gli stessi dati: quello che inserisci da una parte lo vedi subito sull'altra.
Funziona anche senza rete (Android e web): le modifiche partono da sole quando torna la connessione.

## Cosa serve (tutto gratuito per iniziare)
1. Un account **Supabase** (database + login + archivio foto)
2. Un account **GitHub** (per compilare l'APK)
3. **Cloudflare Pages** per pubblicare la versione web (o qualsiasi hosting statico)

## 1) Database (10 minuti)
1. supabase.com → New project (regione EU).
2. **SQL Editor** → incolla tutto `supabase/schema.sql` → Run.
3. **Authentication → Sign In / Providers → Email**: disattiva **"Allow new users to sign up"** (importante: così entra solo chi crei tu).
4. **Authentication → Users → Add user**: crea il tuo utente (email + password, spunta "Auto confirm"). Il **primo utente diventa Amministratore**; gli altri compaiono come Tecnico e li promuovi da *Impostazioni → Utenti*.
5. **Project Settings → API**: copia *Project URL* e *anon public key*.

## 2) Versione web
- Carica questa cartella su un repository GitHub.
- Cloudflare Pages → Create → collega il repo →
  Build command `npm run build`, Output directory `dist`,
  variabili d'ambiente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
- Apri l'indirizzo e accedi. (Su Android/Chrome: menu → "Installa app".)
- Se non imposti le variabili, al primo avvio l'app chiede URL e chiave.

## 3) APK Android
- Su GitHub: Settings → Secrets and variables → Actions → aggiungi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
- Tab **Actions** → "Build APK Android" → Run workflow (parte anche a ogni push).
- A fine lavoro scarica l'artefatto **AV-SYSTEM-apk** → `AV-SYSTEM.apk` → installalo sul telefono (consenti "origini sconosciute").
- Al primo avvio accetta le notifiche: gli avvisi di scadenza sono programmati sul telefono e arrivano anche offline.

## Provare subito
`npm install && npm run dev`, poi "Prova senza database": dati solo sul dispositivo, utile per vedere come funziona.

## Ruoli
- **Amministratore**: tutto.
- **Segreteria**: tutto tranne gestione utenti.
- **Tecnico**: clienti, impianti, interventi, foto; non vede costi, contratti, impostazioni e non elimina.

## Note
- Il libretto PDF è un riepilogo dei dati e degli interventi, non il modulo ufficiale del catasto regionale impianti.
- I valori limite (rendimento minimo, CO) vanno impostati secondo la normativa per il tuo generatore. L'app propone l'esito ma decide il tecnico.
- Backup: automatico ogni settimana nel cloud (apertura da amministratore/segreteria) + scarico JSON da Impostazioni → Dati.

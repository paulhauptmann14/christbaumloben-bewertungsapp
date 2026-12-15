# Deployment

Die App läuft auf **Vercel** und nutzt ein **Supabase**-Projekt für Datenbank und Foto-Speicher. Eigene Server sind nicht nötig.

Wer die App öffentlich betreibt, trägt in `src/lib/legal.ts` die eigenen Betreiberdaten für Impressum und Datenschutzerklärung ein und prüft die Texte unter `src/app/impressum` und `src/app/datenschutz`.

## Supabase

1. Projekt anlegen (Free Plan reicht), Region **Frankfurt (`eu-central-1`)**.
2. Migrationen aus `supabase/migrations/` anwenden (`npx supabase db push` oder per Supabase-MCP `apply_migration`). Sie legen Tabellen, Funktionen und den privaten Bucket `tree-photos` an.
3. Unter *Project Settings → API Keys* den **Secret Key** (`sb_secret_…`) und die Projekt-URL kopieren.

Alle Tabellen haben Row Level Security ohne Policies, die Funktionen sind nur für `service_role` ausführbar: Die App greift ausschließlich serverseitig mit dem Secret Key zu, die öffentliche Supabase-API gibt nichts preis.

**Free-Plan-Pause:** Supabase pausiert Free-Projekte nach längerer Inaktivität (derzeit eine Woche). Vor einem Lob-Abend einmal die App öffnen bzw. das Projekt im Dashboard fortsetzen. Ist das Projekt pausiert, läuft auch der Aufräum-Job nicht; er holt das Löschen beim nächsten Lauf nach, und eine abgelaufene Runde ist ab Tag 90 ohnehin nicht mehr aufrufbar.

## Vercel

1. Repository importieren (Framework wird erkannt). Die Funktionen laufen in **Frankfurt** (`fra1`, festgelegt in `vercel.json`), nah am Supabase-Projekt.
2. Unter *Settings → Environment Variables* setzen:

| Variable | Production | Preview | Development |
|---|---|---|---|
| `SUPABASE_URL` | ja | ja | ja |
| `SUPABASE_SECRET_KEY` (als *Sensitive*) | ja | ja | ja |
| `SESSION_SECRET` (`openssl rand -base64 48`) | ja | ja | ja |
| `APP_URL` = `https://<deine-domain>` (QR-Codes) | ja | nein (wird aus dem Host abgeleitet) | nein |
| `CRON_SECRET` (`openssl rand -hex 32`) | ja | nein | nein |

Preview-Deploys und Production teilen sich hier dasselbe Supabase-Projekt, solange kein zweites angelegt wird; Testrunden dort bitte „E2E …“ nennen oder danach löschen. Bei einem öffentlichen Repository die *Git Fork Protection* eingeschaltet lassen, damit Pull Requests aus Forks nicht ungefragt mit den Preview-Variablen deployen.

3. Deployen. Migrationen laufen nicht automatisch beim Deploy – vor einem Release mit neuer Migration diese zuerst auf das Projekt anwenden und additiv halten, weil die alte Version kurz gegen das neue Schema läuft.

## Aufräumen (Cron)

Ein Vercel Cron Job ruft jeden Tag gegen 3 Uhr UTC `/api/cron/purge` auf (`crons` in `vercel.json`). Er löscht Runden, die älter als 90 Tage sind, mitsamt allen Fotos im Storage sowie abgelaufene Sessions. Vercel schickt dabei `CRON_SECRET` mit; fehlt die Variable, lehnt die Route ab – im Log unter *Settings → Cron Jobs* steht dann 401. Zusätzlich läuft die Aufräum-Routine bei jedem Erstellen einer Runde.

## Prüfen nach dem Deploy

- Startseite öffnen, eine Runde „Test“ anlegen, einen Baum mit Foto eintragen, die Runde löschen.
- Im Supabase-Dashboard bzw. per `get_advisors` Sicherheitshinweise prüfen.

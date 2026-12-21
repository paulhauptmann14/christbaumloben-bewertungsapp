# Entwicklung

## Lokal starten

Voraussetzungen: Node.js ≥ 20.12, ein Supabase-Projekt (Free Plan reicht), Google Chrome (für die E2E-Tests).

```bash
npm install
cp .env.example .env.local
git config core.hooksPath .githooks   # Secret-Scan vor jedem Commit (braucht: brew install gitleaks)
npm run dev                           # http://localhost:3000
```

Die Werte in `.env.local` siehe unten. Eine lokale Datenbank gibt es nicht: die App und die E2E-Tests laufen gegen ein echtes Supabase-Projekt (Migrationen siehe unten). Testrunden heißen „E2E …“ und werden nach jedem Test samt Fotos gelöscht.

### Mit dem Handy testen

Im selben WLAN den Dev-Server für das Netzwerk öffnen und die Seite über die IP des Rechners aufrufen (z. B. `http://192.168.1.20:3000`). Der QR-Code in der Verwaltung enthält dann automatisch diese Adresse.

```bash
npm run dev -- -H 0.0.0.0
```

## Umgebungsvariablen

| Variable | Pflicht | Bedeutung |
|---|---|---|
| `SUPABASE_URL` | ja | URL des Supabase-Projekts, `https://<project-ref>.supabase.co` |
| `SUPABASE_SECRET_KEY` | ja | Secret Key (`sb_secret_…`), umgeht Row Level Security. Nie mit `NEXT_PUBLIC_`, nie in den Browser, nie in Logs |
| `SESSION_SECRET` | ja | Schlüssel zum Signieren von Admin-Cookie und Rückkehr-Links, mind. 32 Zeichen (`openssl rand -base64 48`) |
| `APP_URL` | nein | Feste Basis-URL für QR-Codes; sonst aus dem Request-Host |
| `CRON_SECRET` | nein | Schützt den täglichen Aufräum-Job `/api/cron/purge`, mind. 16 Zeichen. Ohne die Variable antwortet die Route immer mit 401 |

## Tests

```bash
npm test                                                     # Unit-Tests und SQL-Tests (PGlite im Speicher, ohne Netz)
npm run e2e                                                  # Playwright: Handy, Tablet, Laptop – gegen das Supabase-Projekt aus .env.local
RUN_SUPABASE_IT=1 npx vitest run src/server/supabase.integration.test.ts   # Server-Funktionen gegen das echte Projekt (legt eine Runde „E2E Smoke“ an und löscht sie)
npm run lint
npx tsc --noEmit
```

Die E2E-Tests bauen die App, starten sie auf Port 3100 und nutzen das installierte Google Chrome (`channel: 'chrome'`). Next lädt `.env.local` selbst; die Test-Helfer (`e2e/supabase.ts`) lesen `SUPABASE_URL` und `SUPABASE_SECRET_KEY` daraus, um nach jedem Test alle Runden namens „E2E …“ und ihre Fotos zu löschen. Es läuft nur ein Worker, weil alle Tests dieselbe Datenbank teilen.

## Datenbank ändern (Migrationen)

1. Neue Datei `supabase/migrations/<JJJJMMTThhmmss>_<beschreibung>.sql` anlegen. Neue Funktionen: `security definer`, `set search_path = public`, `revoke execute … from public, anon, authenticated`, `grant … to service_role`. Neue Tabellen: RLS an, keine Policies.
2. Test schreiben, der die Funktion per PGlite prüft (`src/test/sql-db.ts` spielt alle Migrationen ein; Beispiele: `src/server/*.test.ts`).
3. Auf das Projekt anwenden: per Supabase-MCP `apply_migration` oder `npx supabase db push`.
4. Typen neu erzeugen nach `src/db/database.types.ts` (MCP `generate_typescript_types` oder `npx supabase gen types typescript --project-id <ref> > src/db/database.types.ts`).

Migrationen additiv halten – beim Deploy läuft die alte Version kurz gegen das neue Schema. Jede neue Fremdschlüssel-Spalte braucht einen Index, in dem sie vorn steht; Postgres legt keinen an.

## Projektstruktur

```
src/
├── app/            Seiten und Server Actions
│   ├── page.tsx, new/, manage/          Start, Runde erstellen, Admin-Login
│   ├── impressum/, datenschutz/         Rechtliches
│   ├── api/cron/purge/                  Aufräum-Job
│   └── runde/[code]/                    Gäste: beitreten, Bäume, Bewertung, Ergebnis
│       ├── tisch/                       Tisch-Ansicht für Tablet oder Fernseher
│       └── admin/                       Verwaltung (Teilen, Allgemein, Bäume, Bewertung, …)
├── components/     UI (Ringe, Sterne, Ergebnisse, Admin-Editoren, shadcn/ui)
├── db/             Supabase-Client (nur Server) und generierte Typen
├── server/         Datenzugriff (bekommt den Client als Parameter, getestet mit PGlite bzw. Fakes)
├── lib/            Logik ohne Datenschicht: Regeln, Ergebnisse, Validierung, Auth- und Session-Helfer
└── test/           Test-Helfer
supabase/migrations/  SQL-Migrationen und -Funktionen
e2e/                Playwright-Tests
```

## Sicherheit

- Gäste-Sessions: zufälliges Token im HttpOnly-Cookie, in der Datenbank nur als SHA-256-Hash
- Admin-PIN: mit scrypt gehasht; nach 5 Fehlversuchen gesperrt – erst 10 Minuten, jede weitere Sperre doppelt so lang (höchstens 24 Stunden), zurückgesetzt nach erfolgreichem Login. Der Versuch wird vor der Prüfung unter Zeilensperre gezählt (`claim_pin_attempt`), auch parallele Anfragen bekommen also höchstens 5 Prüfungen pro Sperrfenster.
- Admin-Cookie: HMAC-signiert, 90 Tage gültig (so lange, wie eine Runde höchstens besteht), nur für eine Runde
- Datenzugriff nur serverseitig mit dem Secret Key; alle Tabellen mit Row Level Security ohne Policies, alle SQL-Funktionen nur für `service_role` ausführbar – die öffentliche Supabase-API gibt nichts preis
- Fotos im privaten Bucket `tree-photos` (ohne Policies auf `storage.objects`), Anzeige nur über kurzlebige signierte URLs; Upload nur über eine vom Server erzeugte signierte URL, Pfad und Größe prüft der Server vor der Bestätigung
- Automatisches Löschen 90 Tage nach dem Erstellen (`src/lib/runde/retention.ts`), einschließlich aller Fotos der Runde
- Secrets bleiben aus dem Repo: Der Pre-Commit-Hook (`.githooks/pre-commit`) bricht Commits mit API-Keys, Tokens oder Datenbank-URLs mit Passwort ab; Regeln in `.gitleaks.toml`. Ganze Historie prüfen: `gitleaks git .`

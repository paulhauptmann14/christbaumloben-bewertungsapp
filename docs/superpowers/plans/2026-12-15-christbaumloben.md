# Christbaumloben Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine Webapp zum Bewerten von Christbäumen beim Christbaumloben, abgeleitet aus der Weintasting-App, gehostet auf Vercel mit Supabase.

**Architecture:** Kopie der Weintasting-App ins Repo-Root, Wein-Spezifisches entfernt, Domäne umbenannt (Tasting→Round, Wine→Tree). Drizzle/postgres-js wird durch `@supabase/supabase-js` ersetzt, das nur serverseitig mit dem Secret Key läuft; alles, was in der Weinapp eine Transaktion oder Zeilensperre braucht, wird eine plpgsql-Funktion (per `rpc`). Die SQL-Funktionen werden offline mit PGlite getestet (Migrationsdateien werden direkt eingelesen).

**Tech Stack:** Next.js 16 (App Router, Server Actions), TypeScript, Tailwind 4, shadcn/ui, Zod, `@supabase/supabase-js` v2, Supabase Postgres 17 + Storage, Vitest + PGlite, Playwright, Vercel.

**Spec:** `docs/superpowers/specs/2026-12-15-christbaumloben-design.md`

## Global Constraints

- UI nur Deutsch; Commit-Messages Englisch (Conventional Commits), Ende: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- Commits und Push durch Claude mit Pauls Git-Identität (`Paul Hauptmann <paulhauptmann14@icloud.com>`, global konfiguriert)
- Der Browser spricht nie mit der Datenbank; einzige Ausnahme: Foto-Upload über eine serverseitig erzeugte signierte Upload-URL
- `SUPABASE_SECRET_KEY` nie mit `NEXT_PUBLIC_`, nie in Logs oder Chat ausgeben
- Alle Tabellen: RLS an, keine Policies; alle RPC-Funktionen `security definer`, `set search_path = public`, `revoke execute … from public, anon, authenticated`, `grant … to service_role`
- Sterne fest 1–5; Ergebnis 0–5 mit einer Nachkommastelle, Komma als Dezimaltrenner
- Sterne-Texte exakt: 1 „Auch schön!“, 2 „Hübsch“, 3 „Schön“, 4 „Prächtig“, 5 „Traumbaum“
- Lob max. 280 Zeichen; Baumname 1–60 Zeichen; Höhe 30–600 cm
- Aufbewahrung 90 Tage; Foto max. 5 MB, `image/jpeg|png|webp`, lange Kante 1600 px
- Supabase-Region `eu-central-1`, Vercel-Region `fra1`
- Vor Abschluss jeder Task: `npm test`, `npx tsc --noEmit`, `npm run lint`; ab Task 4 zusätzlich `npm run build`

## Review Focus

- Organisator sortiert Bäume um, während ein Gast Baum #3 offen hat → Speichern wird mit „moved“ abgelehnt, nicht dem falschen Baum zugeordnet (Test in Task 3: `save_rating rejects moved position`)
- Organisator beendet die Runde, während ein Gast speichert → „finished“, keine Bewertung geschrieben (Task 3: `save_rating rejects finished round`)
- iPhone-Foto im HEIC-Format oder > 20 MB → wird im Browser verkleinert oder mit klarer Meldung „Foto konnte nicht gelesen werden“ abgelehnt, kein Server-Fehler (Task 7: `downscale rejects undecodable file`)
- Code klein oder mit Leerzeichen getippt („ab c12 3“) → landet in der richtigen Runde (bestehender Test `normalizeCode` bleibt erhalten, Task 2)
- Tischansicht bleibt stundenlang offen → Fotos laden weiter, weil signierte URLs vor Ablauf erneuert werden (Task 7: `signed url cache renews 10 min before expiry`)

---

### Task 1: Gerüst aus der Weinapp, Wein-Spezifisches entfernen

**Files:**
- Create: Repo-Root aus `winetasting_app/` per `rsync` (ohne `node_modules .next .git .vercel .env.local test-results tsconfig.tsbuildinfo .superpowers .agents docs Dockerfile docker-compose*.yml .dockerignore .env.production.example public/tesseract public/data scripts/build-*.mjs src/lib/label src/lib/wineries src/components/admin/label-scan .github/screenshots`)
- Delete: `src/lib/tasting/{sweetness,wine-type,alcohol,vintage}.ts` (+Tests), `<WineryInput>`, Shuffle (`shuffleWines`, `canShuffleWines`, `SHUFFLE_*`, UI-Knopf), Blind-Logik (`blind_tasting`, `canSeeWineNames`, `BLIND_ADMIN_HINT`, `setBlindTasting`, `revealNames`), `tesseract.js` aus `package.json`
- Modify: `package.json` (`name: "christbaum-loben"`), `.gitignore` (zusätzlich `/winetasting_app`), `src/db/schema.ts`, Formulare/Seiten, die die gelöschten Felder nutzen

**Interfaces:**
- Produces: lauffähige App ohne Etikett-Scan/Blind/Shuffle; Wein hat nur noch `name, position, description`

- [ ] **Step 1:** Kopieren, löschen, `npm install`
- [ ] **Step 2:** Imports der gelöschten Module bis `npx tsc --noEmit` grün entfernen; Tests zu gelöschten Features mitlöschen
- [ ] **Step 3:** Drizzle-Migrationen nicht anpassen (fallen in Task 4 ganz weg); `npm test` grün bis auf DB-Tests, die gelöschte Spalten erwarten → diese Tests anpassen
- [ ] **Step 4:** `npm test && npx tsc --noEmit && npm run lint` grün
- [ ] **Step 5:** Commit `chore: scaffold from wine tasting app without label scan, blind mode and shuffle`

### Task 2: Domäne umbenennen und Baum-Felder

**Files:**
- Move: `src/lib/tasting/` → `src/lib/runde/`, `src/app/tasting/[code]/` → `src/app/runde/[code]/` mit `wine/[nr]` → `baum/[nr]`, `results` → `ergebnis`, `table` → `tisch`; Komponenten `wine-*` → `tree-*`, `glass-*` bleiben bis Task 5
- Create: `src/lib/runde/species.ts`, `src/lib/runde/species.test.ts`
- Modify: alle Bezeichner `Tasting/tasting/Wine/wine/wines` → `Round/round/Tree/tree/trees`; Cookies `wt_p_`/`wt_a_` → `cb_p_`/`cb_a_`; `presets.ts`, `star-labels.ts`; UI-Texte (Wein→Baum, Tasting→Runde, Gastgeber→Organisator, Notiz→Lob)

**Interfaces:**
- Produces:
  - `TREE_SPECIES = ['nordmann','fichte','blaufichte','nobilis','kiefer','douglasie','kuenstlich','andere'] as const`, `SPECIES_LABELS: Record<TreeSpecies,string>` = Nordmanntanne, Fichte, Blaufichte, Nobilistanne, Kiefer, Douglasie, Künstlich, Andere
  - `Tree = { id; roundId; position; name; species: TreeSpecies|null; heightCm: number|null; description: string|null; photoPath: string|null }`
  - `PRESET_KEYS = ['simple','classic','schnaps']`, Kriterien exakt wie Spec §6
  - Rating-Feld `praise` (statt `notes`)

- [ ] **Step 1: Failing tests**

```ts
// species.test.ts
expect(SPECIES_LABELS.nordmann).toBe('Nordmanntanne')
expect(parseSpecies('kuenstlich')).toBe('kuenstlich'); expect(parseSpecies('palme')).toBeNull()
// presets.test.ts
expect(PRESETS.classic.criteria.map((c) => c.name)).toEqual(['Wuchs & Form','Schmuck','Beleuchtung','Spitze','Gesamteindruck'])
expect(PRESETS.schnaps.criteria.at(-1)?.name).toBe('Schnaps des Hauses')
// star-labels.test.ts
expect([1,2,3,4,5].map(starLabel)).toEqual(['Auch schön!','Hübsch','Schön','Prächtig','Traumbaum'])
// validation.test.ts
expect(treeInputSchema.safeParse({ name: 'Familie Huber', heightCm: '220', species: 'fichte' }).success).toBe(true)
expect(treeInputSchema.safeParse({ name: 'x', heightCm: '20' }).success).toBe(false)
expect(ratingPraiseSchema.safeParse('a'.repeat(281)).success).toBe(false)
```

- [ ] **Step 2:** `npx vitest run src/lib` → FAIL
- [ ] **Step 3:** Umbenennen (git mv + gezieltes sed, danach tsc-Fehler einzeln beheben), Felder/Presets/Labels implementieren; Drizzle-Schema auf `round`/`tree` mit neuen Spalten anpassen und eine neue Drizzle-Migration nur für die noch laufenden PGlite-Tests erzeugen
- [ ] **Step 4:** `npm test && npx tsc --noEmit && npm run lint` grün; `grep -rni "wein\|tasting" src | grep -v test` zeigt nur bewusst verbliebene Stellen
- [ ] **Step 5:** Commit `refactor: rename domain to rounds and trees, add tree fields and presets`

### Task 3: Supabase-Schema und RPC-Funktionen

**Files:**
- Create: `supabase/config.toml` (`npx supabase init`), `supabase/migrations/20261215000000_init.sql`, `src/test/sql-db.ts`, `src/server/sql/*.test.ts`

**Interfaces:**
- Produces (SQL, alle mit `p_`-Parametern, Rückgabe `jsonb` wo mehrere Felder):
  - `create_round(p_code text, p_name text, p_description text, p_pin_hash text, p_criteria jsonb) returns round` – `null` bei Code-Kollision (TS wiederholt bis 5×)
  - `claim_pin_attempt(p_round_id uuid, p_now timestamptz) returns jsonb` – `{claimed:false, lockedUntil}` | `{claimed:true, locksUntil}` | `null`; Sperrdauer wie `lockMinutes` (Weinapp `pin-lockout.ts`), als SQL-Ausdruck nachgebaut
  - `set_round_status(p_round_id uuid, p_to round_status) returns jsonb` – `{ok:true}` | `{ok:false, reason}` mit Texten aus `canTransition`
  - `save_rating(p_round_id uuid, p_participant_id uuid, p_tree_id uuid, p_shown_position int, p_praise text, p_values jsonb) returns jsonb` – `{ok:true, position, total}` | `{ok:false, reason:'paused'|'finished'|'tree_gone'|'moved'|'incomplete'}`
  - `add_tree(p_round_id, p_fields jsonb) returns tree`, `move_tree(p_round_id, p_tree_id, p_direction text) returns boolean`, `delete_tree(p_round_id, p_tree_id) returns text` (gelöschter `photo_path`; `structure_locked`-Fehler außerhalb `setup`)
  - `add_criterion`, `move_criterion`, `delete_criterion`, `apply_preset(p_round_id, p_criteria jsonb)` – Sperrregeln wie `assertStructureEditable`
  - `purge_expired(p_now timestamptz) returns jsonb` – `{rounds, sessions, photoPaths: text[]}`

- [ ] **Step 1: Test-Helfer** `createSqlDb(): Promise<PGlite>` – legt Rolle `service_role` an (`create role service_role nologin`), führt alle Dateien aus `supabase/migrations/` aus, truncatet wie `src/test/db.ts`
- [ ] **Step 2: Failing tests** (je Funktion; Kerntests wörtlich):

```ts
it('save_rating rejects moved position', async () => {
  // Runde active, Bäume A(1), B(2); Gast hat Baum A als #1 offen; move_tree(A,'down')
  expect(await saveRating({ treeId: A, shownPosition: 1 })).toEqual({ ok: false, reason: 'moved' })
})
it('save_rating rejects finished round', …reason 'finished', count(rating) = 0)
it('save_rating rejects tree of another round', …reason 'tree_gone')
it('save_rating upserts and drops values of removed criteria', …)
it('claim_pin_attempt locks on 5th attempt', …5. Aufruf liefert locksUntil = now + lockMinutes(1))
it('delete_tree renumbers positions gaplessly and returns photo_path', …)
it('purge_expired returns photo paths of rounds older than 90 days', …)
it('functions are not executable by anon', …has_function_privilege('anon', …) = false)
```

- [ ] **Step 3:** `npx vitest run src/server/sql` → FAIL
- [ ] **Step 4:** Migration schreiben (Tabellen, Enums, Indizes auf jedem FK, RLS, Funktionen, Grants; Bucket-Anlage kommt in Task 7)
- [ ] **Step 5:** Tests grün
- [ ] **Step 6:** Commit `feat(db): add Supabase schema and transactional RPC functions`

### Task 4: Server-Schicht auf supabase-js, Supabase-Projekt anlegen

**Files:**
- Create: `src/db/supabase.ts` (`server-only`, Singleton auf `globalThis`, `createClient<Database>(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } })`), `src/db/database.types.ts` (generiert)
- Modify: alle `src/server/*.ts` – gleiche exportierte Namen (umbenannt aus Task 2), Parameter `db: Db` → `sb: Sb` (`type Sb = SupabaseClient<Database>`); `src/lib/env.ts` (neue Variablen), `.env.example`, `vercel.json` (`regions: ["fra1"]`, `buildCommand` entfernen, Cron bleibt)
- Delete: `drizzle/`, `drizzle.config.ts`, `src/db/schema.ts`, `src/db/types.ts`, `src/db/client.ts`, `src/test/db.ts`, PGlite-Drizzle-Tests in `src/server/*.test.ts`, Pakete `drizzle-orm drizzle-kit postgres`, Script `db:*`
- Add: `@supabase/supabase-js`

**Interfaces:**
- Consumes: SQL-Funktionen aus Task 3
- Produces: `getSupabase(): Sb`; Server-Funktionen werfen bei Supabase-Fehler `new Error(error.message)`; snake_case → camelCase-Mapping in je einer `toRound/toTree/toCriterion`-Funktion pro Modul

- [ ] **Step 1:** Supabase-Projekt `christbaumloben` per MCP anlegen (Org `yrunswqpfwyzsyzftbfn`, `eu-central-1`, Kosten per `get_cost`/`confirm_cost` prüfen – Free = 0 €), Migration per `apply_migration` anwenden, `get_advisors` (security) ohne Fehler
- [ ] **Step 2:** Typen per `generate_typescript_types` nach `src/db/database.types.ts`
- [ ] **Step 3:** Paul legt den Secret Key im Dashboard an und trägt `SUPABASE_URL`/`SUPABASE_SECRET_KEY` in `.env.local` ein (plus `SESSION_SECRET` via `openssl rand -base64 48`, von Claude erzeugt)
- [ ] **Step 4:** Server-Module portieren; Drizzle entfernen
- [ ] **Step 5:** `npm test && npx tsc --noEmit && npm run lint && npm run build` grün
- [ ] **Step 6:** Smoke-Test lokal (`npm run dev`, Browser-Pane): Runde anlegen → Baum → beitreten → bewerten → Ergebnis; danach Testrunde löschen
- [ ] **Step 7:** Commit `feat: replace Drizzle with server-side supabase-js`

### Task 5: Optik Tanne & Kerzenlicht

**Files:**
- Modify: `src/app/globals.css` (Farb-Tokens hell/dunkel), `src/app/icon.svg`, `app-icon-image.tsx`, `apple-icon.tsx`, `manifest.ts`, `layout.tsx` (Titel „Christbaumloben“)
- Replace: `glass-ring.tsx` → `tree-ring.tsx` (Fortschritt), `glass-mark.tsx`/`corner-stain.tsx` → `tree-mark.tsx` (stilisierte Tanne) inkl. Tests

- [ ] **Step 1:** Mit Skill `frontend-design` Tokens und Motiv festlegen (Spec §9)
- [ ] **Step 2:** Tests der ersetzten Komponenten anpassen → grün
- [ ] **Step 3:** Sichtprüfung im Browser-Pane: 375 px und 1366 px, hell/dunkel, Startseite, Baumliste, Bewerten, Ergebnis, Admin
- [ ] **Step 4:** Commit `feat(ui): fir and candlelight theme`

### Task 6: GitHub + Vercel, erster Deploy

- [ ] **Step 1:** `git push -u origin main`
- [ ] **Step 2:** Vercel-Projekt `christbaum-loben` (Team `team_M5Yb2nt5ljQkZe1ZmM2gXrdV`) per `vercel link`/`vercel git connect` an das Repo binden
- [ ] **Step 3:** Env-Variablen aus `.env.local` per `vercel env add` (Production + Preview, ohne Ausgabe), `APP_URL` = Production-Domain, `CRON_SECRET` = `openssl rand -hex 32` nur Production
- [ ] **Step 4:** Deploy abwarten (`get_deployment`), Smoke-Test auf der Production-URL wie Task 4 Step 6
- [ ] **Step 5:** README.md/AGENTS.md/DEPLOYMENT.md auf Christbaumloben + Supabase-JS umschreiben, Commit `docs: describe Christbaumloben setup`, push

### Task 7: Baumfotos

**Files:**
- Create: `supabase/migrations/20261216000000_photos.sql` (Bucket `tree-photos`, privat, `file_size_limit 5242880`, `allowed_mime_types {image/jpeg,image/png,image/webp}`), `src/lib/photo/downscale.ts` (+Test), `src/server/photos.ts` (+Test für Cache), `src/components/admin/tree-photo-input.tsx`
- Modify: Baum-Formular, Baumliste, Bewerten, Ergebnis/Podest, Tisch, `delete_tree`-/Runde-löschen-Actions, Cron-Route `/api/cron/purge`

**Interfaces:**
- Produces:
  - `downscale(file: File, maxEdge = 1600, quality = 0.8): Promise<Blob>` – wirft `PhotoReadError` bei nicht dekodierbarer Datei
  - `createPhotoUpload(sb, roundId, treeId): Promise<{ path: string; token: string; signedUrl: string }>` (Admin-Action prüft Recht)
  - `confirmPhoto(sb, roundId, treeId, path)` setzt `photo_path`, löscht altes Objekt
  - `signedPhotoUrls(sb, paths: string[]): Promise<Record<string,string>>` mit Cache (Ablauf 3600 s, Erneuerung < 600 s Rest)
  - `removePhotos(sb, paths: string[])`

- [ ] **Step 1: Failing tests:** `downscale rejects undecodable file`, `downscale keeps aspect ratio with long edge 1600`, `signed url cache renews 10 min before expiry` (Fake-Uhr), `confirmPhoto rejects path outside round/tree prefix`
- [ ] **Step 2:** FAIL bestätigen, implementieren, grün
- [ ] **Step 3:** Migration per MCP anwenden; Sichtprüfung Upload vom Handy-Viewport
- [ ] **Step 4:** Commit `feat: tree photos via Supabase Storage`, push, Deploy prüfen

### Task 8: Sonderpreise, Lob, Teilen-Bild

**Files:**
- Create: `src/lib/runde/awards.ts` (+Test)
- Modify: `results-view.tsx`, `results-review.tsx`, Ergebnisbild-Route, Tischansicht

**Interfaces:**
- Produces: `computeAwards(results: Results): { criterionId: string; title: string; treeIds: string[]; average: number }[]`; `AWARD_TITLES` exakt wie Spec §6, Fallback `Bester in ${name}`

- [ ] **Step 1: Failing tests:** kein Preis für „Gesamteindruck“; Baum braucht ≥ 2 Bewertungen; Gleichstand → beide `treeIds`; unbekanntes Kriterium „Lametta“ → „Bester in Lametta“
- [ ] **Step 2:** Implementieren, Anzeige nur bei `finished`; Lob je Baum ohne Namen; Teilen-Bild mit Titel „Schönster Baum“
- [ ] **Step 3:** Tests grün, Sichtprüfung
- [ ] **Step 4:** Commit `feat: special awards and praise on results`, push

### Task 9: E2E, Rechtstexte, Abschluss

**Files:**
- Replace: `e2e/` durch `e2e/lob-runde.spec.ts`; Modify: `playwright.config.ts`, `src/app/datenschutz/page.tsx` (Fotos, Supabase Storage, Frankfurt), `src/app/impressum/page.tsx`

- [ ] **Step 1:** E2E: Runde „E2E …“ anlegen → 2 Bäume (einer mit Foto aus `e2e/fixtures/baum.jpg`) → starten → zwei Gäste in getrennten Kontexten bewerten → beenden → Podest, Sonderpreis und Lob sichtbar → Runde löschen
- [ ] **Step 2:** `npm run e2e` grün (lokal gegen Supabase-Projekt)
- [ ] **Step 3:** Abschluss-Check: `npm test && npx tsc --noEmit && npm run lint && npm run build`, Production-Smoke-Test, Supabase `get_advisors`
- [ ] **Step 4:** Commit `test: end-to-end round with photos and awards`, push

# HB-Club-Bogen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Paul's paper sheet "HB-Club-Christbaumloben" becomes the default rating system: 7 main criteria, 2 optional bonus criteria (+0,1 per star on top), beer/schnaps counters, "Baumbesitzer" as tree name label.

**Architecture:** `rating_criteria.bonus` flags bonus criteria; `rating.beer` / `rating.schnaps` hold the guest's cumulative drink count at rating time. SQL functions accept both (new params with defaults, so the previously deployed code keeps working). Pure logic in `src/lib/runde` computes main score, bonus and drink stats; UI shows "4,3 + 0,6".

**Tech Stack:** Next.js 16, supabase-js (server only), plpgsql, Vitest + PGlite, Playwright.

**Spec (approved by Paul in chat, 2026-12-16 – "Ja baue das genau so"):**
- Preset "HB-Club" is the new default when creating a round: Nadeldichte, Beleuchtung, Baumschmuck, Form & Symmetrie, Größe im Verhältnis zum Raum, Geruch, Gestaltung Baumspitze (all weight 1) → main score 0–5. Preset "Mit Schnaps" is removed (the drink counter replaces it). Existing rounds keep their criteria.
- Bonus ("Zusatzpunkte") in its own section under the stars: "Zusätzliche Elemente (Krippe etc.)", "USPs & Easter Eggs". Optional, empty = 0. Each bonus star +0,1 → both together max +1,0. Result "4,3 + 0,6 = 4,9"; ranking by the sum.
- Special awards for the new criteria: Dichtestes Nadelkleid, Schönster Schmuck, Hellster Glanz, Beste Form, Perfekt im Raum, Bester Duft, Schönste Spitze, Schönste Extras, Bestes Easter Egg.
- Beer & Schnaps: two small counters (− / +) under the rating, optional, no effect on the score; prefilled with the guest's last entered values (the sheet asks for drinks consumed up to the time of rating). At the end the results page shows group sums ("Bei Baum #4 lag der Schnitt bei 3 Bier"), the viewer's own numbers, no names.
- Tree field "Name" is labelled "Baumbesitzer" (e.g. "Familie Huber").

## Global Constraints

- Follow `AGENTS.md` (local, read it first): code style (no semicolons, single quotes), German UI copy (duzen), English code/commits, Conventional Commits, **never a Co-Authored-By line**, colors only via role tokens, tap targets ≥ 48 px.
- SQL functions: `security definer`, `set search_path = public`, execute only for `service_role`. Migrations additive; new file `supabase/migrations/20261218000000_hb_club.sql`. Do NOT apply it to the real Supabase project – the controller does that.
- `src/db/database.types.ts`: edit by hand to match (new columns, new function args).
- Never touch `winetasting_app/`, `.env.local`.
- Before each commit: `npm test`, `npx tsc --noEmit`, `npm run lint` green.

## Review Focus

1. A guest who leaves all bonus stars empty must get a "done" ring and a counted rating (bonus 0).
2. Old rounds (no bonus criteria, no drinks) must render exactly as before (no "+ 0,0", no empty drinks block).
3. A guest's drink counts carry over from the previous tree but never overwrite values already saved on the current tree.
4. Bonus criterion averages count missing values as 0; no bonus award when the best average is 0.
5. Totals above 5 (e.g. 5,0 + 1,0) must not break rings, share image or table view.

---

### Task 1: Database and server layer

**Files:** Create `supabase/migrations/20261218000000_hb_club.sql`, SQL tests in `src/server/sql/hb-club.test.ts`; modify `src/db/database.types.ts`, `src/server/criteria.ts`, `src/server/ratings.ts`, `src/server/results-data.ts`, `src/server/participants.ts` (only if needed).

**Interfaces – Produces:**
- Migration:
  - `rating_criteria.bonus boolean not null default false`; `rating.beer smallint`, `rating.schnaps smallint`, both nullable, `check (… between 0 and 99)`.
  - `create_round`, `apply_preset`: read `bonus` from each item (`coalesce((item->>'bonus')::boolean, false)`). Same signatures (`create or replace`).
  - `add_criterion(p_round_id uuid, p_name text, p_bonus boolean default false)`: drop the old 2-arg function, recreate with grants.
  - `save_rating(..., p_values jsonb, p_beer int default null, p_schnaps int default null)`: drop old, recreate. Non-bonus criteria required 1..5 integer (as now); bonus criteria optional, but if the key is present it must be an integer 1..5; beer/schnaps null or integer 0..99; anything else → `incomplete`. Stores praise, beer, schnaps; inserts values only for keys present.
  - `rating_value_counts`: count only values of non-bonus criteria (`create or replace`, same signature).
  - `set_round_status`: start needs at least one non-bonus criterion.
  - `load_round_ratings`: each item also has `beer` and `schnaps` (null when not given).
- `Criterion.bonus: boolean`; `countCriteria` counts non-bonus criteria only; `addCriterion(sb, roundId, name, bonus = false)`; `presetCriteriaJson` includes `bonus` (false when absent).
- `saveGuestRating` input: `beer: number | null; schnaps: number | null`.
- `getRating` returns `{ praise, values, beer, schnaps }`.
- `getLastDrinks(sb, participantId): Promise<{ beer: number | null; schnaps: number | null } | null>` – from the participant's rating with the latest `updated_at` that has beer or schnaps set; null when none.
- `loadResultsInput`: criteria carry `bonus`; ratings carry `beer`, `schnaps`.

- [ ] **Step 1:** SQL tests (PGlite, pattern of existing tests in `src/server/sql/`): save without bonus values → ok and `rating_value_counts` equals main count; bonus value 6 → incomplete; beer 100 → incomplete; beer/schnaps saved and returned by `load_round_ratings`; `add_criterion` with `p_bonus` true; `create_round` with a bonus item; start refused with only bonus criteria. Run, watch fail.
- [ ] **Step 2:** Write the migration; run tests green.
- [ ] **Step 3:** Server functions + types + their unit tests (fake client pattern where tests exist). Commit `feat(db): bonus criteria and drink counts`.

### Task 2: Pure logic

**Files:** `src/lib/runde/presets.ts`, `results.ts`, `awards.ts`, `scoring.ts`, new `drinks.ts`, `src/lib/validation.ts`, `src/lib/limits.ts`, tests next to each.

**Interfaces – Produces:**
- `PRESET_KEYS = ['hb', 'simple', 'classic']`; `PRESETS.hb = { label: 'HB-Club', hint: '7 Kriterien vom HB-Club-Bogen, dazu freiwillige Zusatzpunkte.', … }`; criteria entries `{ name, weight, bonus?: true }`. Bonus names exactly `Zusätzliche Elemente (Krippe etc.)`, `USPs & Easter Eggs`. `matchesPreset` also compares `bonus` (missing = false). `DEFAULT_PRESET: PresetKey = 'hb'` (used by create form, preset picker "recommended").
- `results.ts`: `export const BONUS_PER_STAR = 0.1`. Input criteria `bonus?: boolean`, ratings `beer?: number | null; schnaps?: number | null`. `completePersonScores` → complete iff every non-bonus criterion has a value (and there is at least one); returns `{ participantId, treeId, values, base, bonus, score }` with `base` = weighted mean of main values, `bonus` = sum of bonus values × 0,1 (missing 0), `score = base + bonus`. `TreeResult` gains `baseScore: number | null` and `bonus: number | null` (null when the round has no bonus criteria or the tree no complete rating); `score` = mean of person scores. `criterionAverages` of bonus criteria count missing as 0. `Results.criteria` items gain `bonus: boolean`. `Results.hasBonus: boolean`.
- `awards.ts`: titles from the spec (keep the old ones); a bonus criterion gets an award only if best average > 0.
- `scoring.ts`: shares/points over non-bonus criteria only; add `bonus: { names: string[]; perStar: number; max: number } | null`.
- `drinks.ts`: `computeDrinks(input: ResultsInput, viewerId: string | null): DrinkSummary | null` → `{ trees: { position, name, beer: number | null, schnaps: number | null }[]` (averages over ratings that have the value, by position), `total: { beer, schnaps }` (sum over guests of each guest's max), `mine: { beer, schnaps } | null }`; null when no rating has beer or schnaps.
- `validation.ts`: `parseRatingForm(fd, criteria)` – criteria items have `bonus?: boolean`; empty bonus field is fine (omitted from values); returns `beer`, `schnaps` from fields `beer`/`schnaps` (empty → null; integer 0..`LIMITS.drinksMax` else fieldError `Bitte gib eine Zahl von 0 bis 99 ein.`). `LIMITS.drinksMax = 99`. Criterion add schema accepts checkbox `bonus` ('on' → true).
- [ ] TDD per file: failing tests first (exact values: two guests, main 4 and 5 → base 4,5; bonus stars 3+2 and none → bonus (0,5+0)/2 = 0,25 → score 4,75). Commit `feat: HB-Club preset, bonus points and drink stats`.

### Task 3: UI, copy, privacy, E2E

**Files:** `src/components/rating-form.tsx`, `star-rating.tsx`, `results-view.tsx`, `table-view.tsx` (only if needed), `scoring-explainer.tsx`, `preset-picker.tsx`, `create-round-form.tsx`, `components/admin/tree-form.tsx`, admin criteria page + its form, `src/app/runde/[code]/baum/[nr]/page.tsx`, `src/app/runde/[code]/actions.ts`, `src/app/runde/[code]/ergebnis/page.tsx`, new `src/components/drinks-summary.tsx`, `src/app/datenschutz/page.tsx` + `PRIVACY_POLICY_DATE`, new `e2e/hb-club.spec.ts`, existing tests that mention "Mit Schnaps" / preset `schnaps`.

- Rating form: main criteria as now. If bonus criteria exist: heading "Zusatzpunkte", hint "Freiwillig – jeder Stern bringt +0,1.", star rows that can be cleared (tapping the selected star again clears it, plus Backspace/Delete; label stage "keine" when empty). Then "Getränke bisher" with hint "Zur Beurteilung der Zurechnungsfähigkeit: Wie viel hast du bis jetzt getrunken?" and two steppers Bier / Schnaps (− / value / +, buttons ≥ 48 px, aria-labels "Ein Bier weniger" / "Ein Bier mehr" etc., value starts at saved value, else the guest's last drinks, else "–" = null; + from null → 1). Hidden inputs `beer`, `schnaps`. Show the drink block in every round (also old ones).
- Page `baum/[nr]`: prefill from `getRating`, else `getLastDrinks`.
- Results view (Ergebnis + Admin results): score shows the total; when `results.hasBonus` and tree bonus > 0 a small muted line "4,3 + 0,6 Zusatz". Criteria table marks bonus columns. Old rounds unchanged.
- `<DrinksSummary>` on the results page only when finished and `computeDrinks` is not null: "Zurechnungsfähigkeit" – total ("Zusammen: 23 Bier · 9 Schnaps"), own line ("Du: 4 Bier · 2 Schnaps"), per tree average ("Baum #4 · Familie Huber – im Schnitt 3,0 Bier · 1,5 Schnaps"). Not on Tisch-Ansicht and share image.
- Admin criteria: main list, then section "Zusatzpunkte" for bonus criteria; add form gets checkbox "Als Zusatzpunkte (freiwillig, +0,1 je Stern)". Scoring explainer mentions the bonus.
- Create round: preset default `hb`; picker shows HB-Club first and recommended.
- Tree form: label "Baumbesitzer", placeholder "z. B. Familie Huber".
- Datenschutz: mention optional drink counts per rating (same retention, 90 days); bump `PRIVACY_POLICY_DATE`.
- E2E `e2e/hb-club.spec.ts` (fixtures from `e2e/fixtures.ts`, round name starts with "E2E"): create round (HB-Club default), add tree, start, guest A rates all main + one bonus star + 2 Bier, guest B rates main only; ring done for B; finish; results show total, "Zusatz" line and the drinks summary.
- [ ] Component tests first where behavior is new (rating-form bonus clear, stepper, drinks summary, results breakdown). Commit `feat(ui): HB-Club sheet with bonus points and drink counters`.

### Closing

- `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` green; `npm run e2e` after the controller applied the migration.
- Visual check 375 px and 1366 px, light and dark.
- Update local `AGENTS.md` (presets, bonus, drinks).

---

## Addendum (2026-12-16): preset renamed, round logo

Paul: the preset must not be called "HB-Club" → it is **"Ausführlich"** (key `detailed`, done in 2f384c0). Then: "für eine Lobrunde ein Logo hinzufügen (optional)" – design approved ("Ja, so bauen"):

- Upload in Verwaltung › Allgemein: field "Logo (optional)" with preview, "Ändern", "Entfernen"; allowed in every status.
- Browser downscales to max 512 px long edge and keeps **PNG** (transparency); EXIF gone via canvas. Unreadable → "Logo konnte nicht gelesen werden …".
- Private bucket `tree-photos`, path `<roundId>/logo/<uuid>.png`; column `round.logo_path text` (migration `20261218020000_round_logo.sql`, additive). Deleted with the round (already: everything below `<roundId>/`).
- Shown: small above the round name on the join/pre-round view, tree list and results page; large on the Tisch-Ansicht; on the share image above the title. Without a logo everything looks as before.
- Datenschutz: one sentence about the optional logo; bump `PRIVACY_POLICY_DATE` only if not already today.

### Task 4: Round logo

**Interfaces – Produces:**
- `src/server/logo.ts`: `createLogoUpload(sb, roundId): Promise<{ path; token; signedUrl }>` (path `<roundId>/logo/<uuid>.png`), `confirmLogo(sb, roundId, path)` (checks own path with a strict regex, existence, sets `round.logo_path`, removes the previous object quietly), `clearLogo(sb, roundId)` (unsets and removes the object). Reuse `PHOTO_BUCKET`, `removePhotosQuietly`, `signedPhotoUrls` from `photos.ts`. Path checks unit-tested like `photos.test.ts`.
- `src/lib/photo/downscale.ts`: allow output type/size parameters (`downscale(file, maxEdge, quality, type = 'image/jpeg')`), logo uses `512` and `'image/png'`.
- Admin actions (each calls `getAdminRound`, validates input): `createLogoUploadAction`, `confirmLogoAction(path)`, `clearLogoAction`.
- `Round` type gets `logoPath: string | null`; pages resolve a signed URL via `signedPhotoUrls` (failure → no logo, page works).
- `<RoundLogo url alt size>` component (plain `<img>`, `object-contain`, fixed box, `alt` = "Logo von {Rundenname}" when no visible name next to it, else "").
- Share image (`ergebnis/image`): logo above the title when present – fetch the bytes server-side (Storage `download`) and pass as data URL to `ImageResponse`; failure → image without logo. Keep ETag correct (include `logo_path` in it).
- Tests: logo server (path check, confirm/clear), downscale type param, admin form component (preview, remove), page/component renders nothing without logo, ranking card/image includes logo only when given, E2E `e2e/round-logo.spec.ts` (upload `e2e/fixtures/logo.png` – create a small transparent PNG fixture – see it on admin, tree list, results, then remove it).

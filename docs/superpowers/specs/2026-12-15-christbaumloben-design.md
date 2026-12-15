# Christbaumloben – Design (V1)

Stand: 2026-12-15 · Status: abgestimmt im Chat, Builder-Check offen

## 1. Ziel und Warum

Mobile-first Webapp, mit der eine Gruppe (Freunde, Nachbarn, Familie) beim Christbaumloben die besuchten Christbäume bewertet. Ein Organisator legt eine **Lob-Runde** an, trägt die Bäume ein und zeigt einen QR-Code. Gäste treten nur mit Namen bei, vergeben pro Baum Sterne je Kriterium und schreiben ein Lob. Am Ende gibt es ein Podest „Schönster Baum“ plus Sonderpreise (z. B. bester Schnaps).

Warum: Der Brauch (v. a. Bayern, Tirol, Vorarlberg) – man zieht von Haus zu Haus, lobt den Baum überschwänglich und bekommt dafür einen Schnaps – soll mit der App lustiger werden. Traditionell wird **nie kritisiert**. Die App bewertet trotzdem, aber mit Augenzwinkern: auch der schwächste Stern ist ein Lob.

Vorlage ist die Weintasting-App (`winetasting_app/`, nur lokal, gitignored). Deren Abläufe, Sicherheitsregeln und UI-Muster werden übernommen; was nur für Wein gilt, fällt weg.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Runde anlegen, Bäume eintragen (optional mit Foto), per QR/Link/6-stelligem Code einladen
- Sterne 1–5 je Kriterium, Lob-Text, auf dem Handy zwischen Bäumen wischen
- Live-Ranking (Polling), Tischansicht (iPad/TV), Ergebnis als Bild teilen
- Rückkehr-Link, Admin-PIN, automatisches Löschen nach 90 Tagen
- Hell/dunkel, Deutsch

**Nicht-Ziele (V1)**
- Konten, Supabase Auth, Realtime, Supabase im Browser (außer Foto-Upload, s. u.)
- Etikett-Scan und alle Wein-Referenzdaten (Weingüter, Appellationen, Lagen)
- Blindverkostung (Bäume sieht man ohnehin, siehe §8)
- 20-/100-Punkte-Schema; Gäste melden selbst Bäume an; Karte/Route
- Docker-/Raspberry-Pi-Deployment (nur Vercel + Supabase)

**Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)**
- Die App fühlt sich an wie ein Bewertungsportal mit harter Kritik („1 Stern – hässlich“)
- Fotos aus fremden Wohnzimmern sind öffentlich abrufbar
- Gäste müssen sich registrieren oder etwas installieren
- Kitschige Optik (blinkende Sterne, Schnee-Overlays, Comic-Weihnachtsmann)

## 3. Entscheidungen

| Thema | Entscheidung |
|---|---|
| Basis | Kopie der Weintasting-App: Next.js 16 (App Router, Server Actions), TypeScript, Tailwind 4, shadcn/ui, Zod, Vitest, Playwright |
| Datenzugriff | **Supabase-JS (`@supabase/supabase-js`) nur serverseitig** mit dem Secret Key (Paul: „Variante A“). Ersetzt Drizzle + postgres-js komplett. Der Browser spricht nie direkt mit der Datenbank |
| Transaktionen | Wo die Weinapp Transaktionen/Zeilensperren nutzt, wird eine Postgres-Funktion (`rpc`) daraus |
| Schema/Migrationen | Supabase-Migrationen (SQL) in `supabase/migrations/`, angewendet über Supabase MCP bzw. `npx supabase db push`; Typen per `generate_typescript_types` nach `src/db/database.types.ts` |
| Authentifizierung | Keine Konten. Wie Weinapp: Gast-Session per Cookie (Token-Hash in DB), Admin per PIN + signiertem Cookie |
| Fotos | Supabase Storage, **privater** Bucket `tree-photos`. Upload: Server Action prüft Admin-Recht und erzeugt eine signierte Upload-URL, der Browser lädt das (vorher verkleinerte) Bild direkt hoch. Anzeige über signierte URLs (1 h), serverseitig erzeugt |
| Live | Polling alle 5 s wie Weinapp |
| Hosting | Neues Supabase-Projekt `christbaumloben` (Free Plan, Region `eu-central-1` Frankfurt), neues Vercel-Projekt `christbaum-loben`, Funktionsregion `fra1`, verbunden mit GitHub-Repo `paulhauptmann14/christbaumlosen-bewertung` |
| Git | Commits und Push durch Claude mit Pauls Git-Identität (Paul hat das ausdrücklich verlangt; abweichend von der Weinapp-Regel „nie selbst committen“) |

## 4. Begriffe (Wein → Baum)

| Weinapp | Christbaumloben | Tabelle |
|---|---|---|
| Tasting | Lob-Runde („Runde“) | `round` |
| Wein | Baum | `tree` |
| Gastgeber | Organisator | – |
| Notiz | Lob | `rating.praise` |
| Weinliste | Baumliste / „Stationen“ | – |

Routen: `/`, `/new`, `/manage`, `/runde/[code]`, `/runde/[code]/baum/[nr]`, `/runde/[code]/ergebnis`, `/runde/[code]/tisch`, `/runde/[code]/admin/...`, `/runde/[code]/rejoin/[token]`, `/impressum`, `/datenschutz`, `/api/cron/purge`.

## 5. Datenmodell (Postgres, RLS an, keine Policies)

```
round
  id uuid pk, code text unique (6 Zeichen, Alphabet wie Weinapp), name text, description text null,
  status round_status (setup|active|finished, default setup),
  admin_pin_hash text, pin_failed_attempts int, pin_locked_until timestamptz null, pin_lock_count int,
  created_at timestamptz   (index auf created_at für purge)

tree
  id uuid pk, round_id → round (cascade), position int, UNIQUE(round_id, position)
  name text            -- Pflicht, z. B. „Familie Huber“ oder „Omas Baum“
  species tree_species null  -- nordmann|fichte|blaufichte|nobilis|kiefer|douglasie|kuenstlich|andere
  height_cm smallint null    -- 30–600
  description text null      -- frei, z. B. „Nur Strohsterne“
  photo_path text null       -- Pfad im Bucket tree-photos

participant  (wie Weinapp, round_id statt tasting_id, rejoin_version)
session      (wie Weinapp)
rating_criteria (round_id, name, weight smallint, position; scale fest 1–5)
rating       (participant_id, tree_id, praise text null, created_at, updated_at; UNIQUE(participant_id, tree_id))
rating_value (rating_id, criterion_id, value smallint 1–5; UNIQUE(rating_id, criterion_id))
```

Jeder Fremdschlüssel bekommt einen Index (wie Weinapp). Die Spalte `scale` entfällt: Ergebnis immer 0–5 mit einer Nachkommastelle, Kriterien gewichtet.

**Postgres-Funktionen (`security definer`, nur für `service_role` ausführbar):**
- `claim_pin_attempt(round_id)` – zählt den Versuch mit Zeilensperre, setzt Sperre beim 5. Fehlversuch (Logik aus `pin-lockout.ts`/`claimPinAttempt` der Weinapp)
- `save_rating(participant_id, tree_id, praise, values jsonb)` – Upsert der Bewertung + Ersetzen der Werte in einer Transaktion
- `move_tree(round_id, tree_id, direction)`, `delete_tree(round_id, tree_id)` – Positionen lückenlos halten
- `move_criterion`, `delete_criterion`, `replace_criteria(round_id, criteria jsonb)` – analog
- `create_round(...)` – Runde + Kriterien aus Vorlage in einem Schritt, mit Retry bei Code-Kollision (oder Retry im TS-Code)
- `purge_expired(days)` – löscht Runden > 90 Tage und abgelaufene Sessions und gibt die `photo_path`s der gelöschten Bäume zurück, damit die Route sie aus Storage entfernt

Einfache Lese-/Schreibzugriffe laufen direkt über `supabase.from(...)`.

## 6. Bewertung

**Vorlagen** (`src/lib/runde/presets.ts`, beim Anlegen in `rating_criteria` kopiert, danach frei änderbar wie in der Weinapp):

| Vorlage | Kriterien (Gewicht) |
|---|---|
| Einfach | Gesamteindruck (1) |
| Klassisch | Wuchs & Form (1), Schmuck (1), Beleuchtung (1), Spitze (1), Gesamteindruck (1) |
| Mit Schnaps | wie Klassisch + Schnaps des Hauses (1) |

**Sterne-Texte** (positiv, Anti-Ziel „Kritik“): 1 „Auch schön!“, 2 „Hübsch“, 3 „Schön“, 4 „Prächtig“, 5 „Traumbaum“.

**Ergebnis:** wie Weinapp (`results.ts`): Personenwert = gewichteter Mittelwert der Kriterien, Baumnote = Mittel der Personenwerte, Rang mit geteilten Plätzen, „von n bewertet“.

**Sonderpreise:** Für jedes Kriterium außer „Gesamteindruck“ der Baum mit dem höchsten Durchschnitt (mindestens 2 Bewertungen, Gleichstand → beide). Titel aus fester Zuordnung, Fallback „Bester in {Kriterium}“: Wuchs & Form → „Bester Wuchs“, Schmuck → „Schönster Schmuck“, Beleuchtung → „Hellster Glanz“, Spitze → „Schönste Spitze“, Schnaps des Hauses → „Bester Schnaps“. Sichtbar ab `finished` (davor nur Ranking).

**Lob:** max. 280 Zeichen; Platzhalter „Was gefällt dir an dem Baum?“; nach dem Ende auf der Ergebnisseite ohne Namen, je Baum.

**Rückblick** aus der Weinapp (dein Favorit vs. Gruppe, umstrittenster/einigster Baum) wird übernommen und umbenannt.

## 7. Fotos

- Optional ein Foto pro Baum, nur der Organisator lädt hoch (Admin › Bäume, im Baum-Formular).
- Im Browser vor dem Upload auf max. 1600 px lange Kante verkleinert, JPEG ~0,8, EXIF fällt durch Canvas weg (kein Standort im Bild). Max. 5 MB nach Verkleinerung, nur `image/*`.
- Pfad: `{round_id}/{tree_id}/{random}.jpg`. Ersetzen löscht das alte Objekt; Baum/Runde löschen und purge löschen die Objekte mit.
- Anzeige: Baumliste (Thumbnail), Bewertungsseite (groß), Ergebnis/Podest, Tischansicht. Signierte URLs serverseitig erzeugt (gebündelt per `createSignedUrls`). Im Teilen-Bild (OG-Image-Route) werden die Fotos **nicht** verwendet (V1).

## 8. Status und Regeln

Wie Weinapp (`rules.ts`) ohne Blind-Teile: `setup` (beitreten ja, bewerten nein), `active` (bewerten, Live-Ergebnis), `finished` (gesperrt, Lob + Sonderpreise sichtbar). Rückwärts erlaubt. Zum Starten mind. 1 Baum + 1 Kriterium. Struktur (Bäume löschen, Kriterien ändern) nur in `setup`; umsortieren und umbenennen immer. „Reihenfolge mischen“ entfällt (war für Blindverkostung).

## 9. Optik

Ruhig und warm, kein Kitsch: Tannengrün (dunkel, gedeckt) als Primärfarbe, Gold/Kerzenlicht als Akzent, cremiges Papierweiß hell bzw. tiefes Nachtgrün dunkel. Serifenschrift für Überschriften (Newsreader aus der Weinapp darf bleiben), Inter für Text. Das Glas-Motiv der Weinapp (`glass-ring`, `glass-mark`, `corner-stain`) wird durch ein Baum-/Kerzen-Motiv ersetzt. App-Icon: stilisierte Tanne. Umsetzung mit Skill `frontend-design`, Prüfung auf 375 px und 1366 px, hell/dunkel.

## 10. Datenschutz und Recht

Wie Weinapp: keine Konten, 90 Tage Aufbewahrung, Impressum/Datenschutz mit Betreiberdaten aus `src/lib/legal.ts` (aus der Weinapp übernommen). Datenschutztext ergänzt um Fotos (Supabase Storage, privat, gelöscht mit der Runde).

## 11. Umgebungsvariablen

`SUPABASE_URL`, `SUPABASE_SECRET_KEY` (serverseitig, nie `NEXT_PUBLIC_`), `SESSION_SECRET`, `APP_URL`, `CRON_SECRET`. Kein `DATABASE_URL` mehr. Den Secret Key legt Paul einmal im Supabase-Dashboard an und trägt ihn in `.env.local` ein; Claude überträgt ihn von dort nach Vercel, ohne ihn auszugeben.

## 12. Tests

- Vitest für alle reinen Module (`src/lib/**`), übernommen und angepasst.
- Die PGlite-Integrationstests der Weinapp entfallen (kein Drizzle mehr). Ersatz: SQL-Funktionen werden nach dem Anwenden per `execute_sql` mit Testdaten geprüft; Server-Module mit einem schlanken Fake des Supabase-Clients nur dort, wo Logik drinsteckt.
- Playwright-E2E: ein Ablauf „Runde anlegen → Baum + Foto → zwei Gäste bewerten → beenden → Podest + Sonderpreise“ gegen den lokalen Dev-Server mit dem Supabase-Projekt.

## 13. Aus dem Builder-Check (Claudes Entscheidungen)

- **Reihenfolge:** Christbaumloben findet meist zwischen 26.12. und 6.1. statt. Deshalb zuerst der Kern (Schema + RPCs, Runde, Bäume, Beitreten, Bewerten, Live-Ranking, Podest, Deploy), danach Fotos, Sonderpreise, Rückblick, Teilen-Bild und E2E.
- **Repo:** `paulhauptmann14/christbaumlosen-bewertung` existiert (leer); Name wie von Paul angegeben, Sichtbarkeit bleibt wie angelegt.
- **Signierte Foto-URLs** werden serverseitig gecacht (Ablauf 1 h, Wiederverwendung bis 10 min vor Ablauf), damit der 5-s-Refresh die Bilder nicht neu lädt.
- **Neuer Baum mit Foto:** erst Baum speichern (ID entsteht), dann Foto hochladen; das Formular macht beides nacheinander.
- **Bucket-Limits** (5 MB, `image/jpeg|png|webp`) am Bucket selbst, weil signierte Upload-URLs sie nicht erzwingen.
- **`save_rating`** prüft in der Funktion Status `active`, Zugehörigkeit von Baum und Teilnehmer zur selben Runde und Vollständigkeit der Kriterien.
- **Tests im Live-Projekt:** Test-Runden heißen „E2E …“ und werden am Ende jedes Tests gelöscht (inkl. Fotos).
- Kriterien: Paul liefert später eigene; bis dahin gelten die Vorlagen aus §6.

## 14. Dem Builder überlassen

Dateistruktur im Detail, welche Weinapp-Komponenten 1:1 bleiben, Animationen, genaue Farbtöne, Texte außerhalb der oben festgelegten.

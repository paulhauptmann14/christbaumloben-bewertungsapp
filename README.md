# Christbaumloben

Webapp zum Bewerten von Christbäumen – gemacht fürs Handy beim Rundgang, mit Tisch-Ansicht für Tablet oder Fernseher.

Beim Christbaumloben ziehen Freunde und Nachbarn reihum von Haus zu Haus, loben die Bäume der anderen und bewerten sie. Der Organisator legt eine Lob-Runde an, trägt die Bäume ein und zeigt einen QR-Code; Gäste treten nur mit ihrem Namen bei und vergeben pro Baum 1–5 Sterne, dazu ein freiwilliges Lob.

## Funktionen

- **Lob-Runde erstellen** mit Name, optionaler Beschreibung und Organisator-PIN; Bewertungssystem zur Wahl: Einfach (nur Gesamteindruck), Klassisch (Wuchs & Form, Schmuck, Beleuchtung, Spitze, Gesamteindruck) oder Mit Schnaps (zusätzlich „Schnaps des Hauses“)
- **Bäume** mit Name, optional Baumart, Höhe, Beschreibung und einem **Foto**; die Reihenfolge lässt sich auch während des Abends ändern
- **Einladen** per QR-Code, Link oder 6-stelligem Code
- **Bäume unterwegs eintragen:** Die Runde startet auch ohne Bäume; der Organisator trägt sie vorher oder während der Runde direkt aus der Baumliste ein (Gäste sehen sie ohne Neuladen), bis die Runde beendet ist
- **Bewerten** mit 1–5 Sternen („Auch schön!“ bis „Traumbaum“) und optionalem Lob; auf dem Handy wischt man zwischen den Bäumen
- **Ergebnis** nach dem Ende: Podest „Schönster Baum“ mit Foto, **Sonderpreise** je Kriterium (z. B. „Hellster Glanz“), das Lob der Gäste ohne Namen und ein **Rückblick** mit dem eigenen Favoriten
- **Ergebnis als Bild** zum Teilen, z. B. in WhatsApp
- **Tisch-Ansicht** für Tablet oder Fernseher: QR-Code zum Beitreten, Fortschritt, am Ende das Podest
- **Rückkehr-Link:** Neues Handy oder Cookies gelöscht? Der Organisator schickt dem Gast einen persönlichen Link, damit macht er auf jedem Gerät weiter
- **Verwaltung** mit PIN, auch vom Handy eines Gastes aus
- **Hell und dunkel**, folgt dem System oder per Schalter

## Datenschutz

Keine Konten, keine E-Mail-Adressen, keine Werbung. Gespeichert wird nur, was für den Abend nötig ist: die Bäume, selbst gewählte Namen, Sterne und Lob. Jede Runde wird 90 Tage nach dem Erstellen automatisch gelöscht, auf Wunsch auch früher. Fotos liegen privat in Supabase Storage (Frankfurt), werden im Browser verkleinert und von Metadaten befreit und sind nur über kurzlebige, signierte Links sichtbar; mit der Runde werden sie gelöscht.

## Tech-Stack

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS 4 · shadcn/ui · Zod · `@supabase/supabase-js` (nur serverseitig, Secret Key) · Supabase Postgres 17 und Storage (Region `eu-central-1`) · Vercel (`fra1`) · Vitest · PGlite · Playwright

Es gibt kein separates Backend: Seiten, Server-Logik und Datenzugriff laufen in Next.js. Der Browser spricht nie mit der Datenbank; einzige Ausnahme ist der Foto-Upload über eine vom Server erzeugte, signierte Upload-URL. Alles, was eine Transaktion oder Zeilensperre braucht, sind SQL-Funktionen in `supabase/migrations/`, die der Server per `rpc` aufruft.

## Selbst betreiben

- [DEVELOPMENT.md](DEVELOPMENT.md) – lokal starten, Tests, Migrationen, Projektstruktur, Sicherheit
- [DEPLOYMENT.md](DEPLOYMENT.md) – Vercel + Supabase

## Lizenz

MIT – siehe [LICENSE](LICENSE).

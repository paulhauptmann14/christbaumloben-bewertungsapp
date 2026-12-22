import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPage } from '@/components/legal-page'
import { ADMIN_SESSION_DAYS, GUEST_SESSION_DAYS } from '@/lib/auth/session-lifetimes'
import { OPERATOR, PRIVACY_POLICY_DATE } from '@/lib/legal'
import { LIMITS } from '@/lib/limits'
import { RETENTION_DAYS } from '@/lib/runde/retention'

export const metadata: Metadata = { title: 'Datenschutz' }

export default function DatenschutzPage() {
  return (
    <LegalPage title="Datenschutz">
      <p>
        Christbaumloben speichert nur, was für ein Christbaumloben nötig ist. Es gibt keine Konten, keine E-Mail-Adressen und
        keine Passwörter.
      </p>

      <h2>Verantwortlich</h2>
      <p>
        {OPERATOR.name}, {OPERATOR.street}, {OPERATOR.city}, Deutschland
        <br />
        E-Mail: <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>
      </p>

      <h2>Was gespeichert wird</h2>
      <ul>
        <li>
          <strong>Beim Erstellen einer Runde:</strong> der Name der Runde und eine freiwillige Beschreibung, die Bäume mit ihren Angaben, die
          Bewertungskriterien und die Admin-PIN – die PIN nur verschlüsselt (als Hash), nie im Klartext.
        </li>
        <li>
          <strong>Von Gästen:</strong> der selbst gewählte Name, die vergebenen Sterne, freiwilliges Lob und
          freiwillige Angaben, wie viel Bier und Schnaps du bis zu einer Bewertung getrunken hast (je Bewertung eine
          Zahl) und, ebenfalls freiwillig, wie das Bier und der Schnaps zu einem Baum hießen (Freitext, höchstens 60
          Zeichen). Dazu merkt sich die App, wann du eine Bewertung gespeichert hast (für das Diagramm „Getränke im Lauf
          des Abends“, ohne Namen), und welchen Baum du als deinen eigenen markierst, falls du das tust. Ein Spitzname
          genügt.
        </li>
      </ul>
      <p>
        Zweck ist allein die Durchführung der Runde. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Nutzung des
        Dienstes, den du aufrufst). Das Lob wird erst nach dem Ende der Runde angezeigt und dann ohne Namen. Die Getränkezahlen
        erscheinen am Ende als Summen und Durchschnitte, ohne Namen; die eigenen siehst nur du. Die Namen von Bier
        und Schnaps erscheinen am Ende je Baum, ebenfalls ohne deinen Namen.
      </p>
      <p>
        <strong>Statistiken mit Namen:</strong> Nach dem Ende einer Runde zeigt die Ergebnisseite Statistiken. Dabei
        können Gastnamen mit Titeln wie „Strengster Juror“, „Großzügigster Juror“ oder „Durstigster Gast“
        erscheinen – berechnet aus den Sternen und den Getränkezahlen. Sehen kann das jeder, der den Code oder Link der Runde hat. Einzelne Noten anderer Gäste zeigt
        die App weiterhin nicht. Darauf weist die App schon beim Beitreten hin.
      </p>

      <h2>Baumfotos</h2>
      <p>
        Fotos von Bäumen können der Organisator und alle Gäste der Runde hochladen, freiwillig und höchstens{' '}
        {LIMITS.treePhotos} pro Baum. Dein Browser verkleinert das Foto vor dem Hochladen und entfernt dabei Standortdaten
        und andere Metadaten (EXIF). Gespeichert wird es privat in Supabase Storage in Frankfurt (EU). Es ist nicht
        öffentlich: Sehen kann es jeder, der den Code oder Link der Runde hat. Wer ein Foto hochgeladen hat, zeigt die
        App nirgends an; sie merkt es sich nur, damit du deine eigenen Fotos wieder löschen kannst. Der Organisator kann
        jedes Foto löschen. Lade bitte keine Fotos hoch, auf denen Menschen zu erkennen sind, die das nicht möchten.
      </p>
      <p>
        Ein Foto wird gelöscht, sobald du oder der Organisator es löscht oder der Baum, der Gast oder die Runde gelöscht
        wird, spätestens {RETENTION_DAYS} Tage nach dem Erstellen der Runde. Auf dem Ergebnisbild zum Teilen sind keine
        Fotos; der Steckbrief eines Baums zum Teilen zeigt dessen ältestes Foto (Titelfoto).
      </p>
      <p>
        Außerdem kann der Organisator ein Logo für die Runde hochladen, freiwillig. Es wird wie ein Baumfoto verkleinert
        und privat gespeichert und mit der Runde gelöscht. Es erscheint auf den Seiten der Runde und auf dem Ergebnisbild
        zum Teilen.
      </p>

      <h2>Wie lange</h2>
      <ul>
        <li>
          Jede Runde wird <strong>{RETENTION_DAYS} Tage nach dem Erstellen automatisch gelöscht</strong> – mit allen
          Bäumen und deren Fotos, Gästen, Bewertungen, Lob und Getränkezahlen.
        </li>
        <li>Der Organisator kann die Runde, einzelne Gäste oder Fotos jederzeit vorher löschen, du deine eigenen Fotos.</li>
        <li>
          Die Anmeldung auf deinem Gerät läuft für Gäste nach {GUEST_SESSION_DAYS} Tagen ab, für die Verwaltung nach{' '}
          {ADMIN_SESSION_DAYS} Tagen. Aus der Verwaltung kannst du dich auch vorher abmelden.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        Es werden nur technisch notwendige Cookies gesetzt (§ 25 Abs. 2 Nr. 2 TDDDG), dafür ist keine Einwilligung
        nötig – auch nicht für die private Kopie des Ergebnisbilds, die dein Browser nach dem Ende einer Runde im
        Cache behält, damit du es schneller teilen kannst. Es gibt keine Werbe- oder Tracking-Cookies.
      </p>
      <ul>
        <li>
          <code>cb_p_…</code> – hält dich als Gast in einer Runde angemeldet ({GUEST_SESSION_DAYS} Tage).
        </li>
        <li>
          <code>cb_a_…</code> – hält dich nach Eingabe der PIN in der Verwaltung angemeldet ({ADMIN_SESSION_DAYS} Tage).
        </li>
        <li>
          <code>cb_theme</code> – merkt sich, ob du das helle oder dunkle Design gewählt hast (1 Jahr).
        </li>
        <li>
          <code>cb_palette</code> – merkt sich, ob du das rot-weiße oder grün-weiße Design gewählt hast (1 Jahr).
        </li>
      </ul>
      <p>
        Kann eine Bewertung mangels Netz nicht gesendet werden, bleibt sie kurz im lokalen Speicher deines
        Browsers (<code>cb_pending_ratings:…</code>), bis sie gesendet ist – höchstens 24 Stunden.
        Was du bei einem Baum eingibst, aber noch nicht gespeichert hast, merkt sich dein Browser ebenso
        (<code>cb_rating_drafts</code>), damit es beim Neuladen nicht verloren geht. Es wird nicht gesendet, nach dem
        Speichern gelöscht und nach 24 Stunden nicht mehr verwendet.
      </p>

      <h2>Hosting und Server-Protokolle</h2>
      <p>
        Die App läuft bei Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, USA. Die Server, die deine
        Anfragen verarbeiten, stehen in Frankfurt (EU). Beim Aufruf verarbeitet Vercel technisch nötige Daten wie
        IP-Adresse, Zeitpunkt, aufgerufene Adresse und Browser, um die Seite auszuliefern und vor Missbrauch zu schützen
        (Art. 6 Abs. 1 lit. f DSGVO). Vercel ist nach dem EU-US Data Privacy Framework zertifiziert, damit ist eine
        Übermittlung in die USA durch einen Angemessenheitsbeschluss abgesichert (Art. 45 DSGVO). Mehr dazu:{' '}
        <a href="https://vercel.com/legal/privacy-notice">Datenschutzhinweise von Vercel</a>.
      </p>

      <h2>Datenbank</h2>
      <p>
        Die Daten der Runden liegen in einer Datenbank von Supabase Inc. mit Serverstandort in Frankfurt (EU). Supabase
        verarbeitet sie in meinem Auftrag (Art. 28 DSGVO). Soweit Supabase Daten in Länder außerhalb der EU übermittelt,
        geschieht das auf Grundlage von Standardvertragsklauseln (Art. 46 DSGVO). Mehr dazu:{' '}
        <a href="https://supabase.com/privacy">Datenschutzerklärung von Supabase</a>.
      </p>

      <h2>Reichweitenmessung</h2>
      <p>
        Um zu sehen, welche Seiten genutzt werden, verwende ich Vercel Web Analytics. Es setzt keine Cookies und bildet
        keine Profile. Pro Seitenaufruf werden die Seite (ohne Runden-Code und Rückkehr-Link), Zeitpunkt, vorherige Seite, ungefährer
        Standort (Land und Region), Betriebssystem, Browser und Gerätetyp erfasst. Besuche werden über einen Hash aus der
        Anfrage gezählt, der nach 24 Stunden verworfen wird; ausgewertet werden nur zusammengefasste Zahlen.
        Rechtsgrundlage ist mein berechtigtes Interesse, die App zu verbessern (Art. 6 Abs. 1 lit. f DSGVO). Du kannst
        dem per E-Mail widersprechen.
      </p>

      <h2>Schriften</h2>
      <p>Alle Schriften werden von dieser App selbst ausgeliefert. Es besteht keine Verbindung zu Google Fonts.</p>

      <h2>Deine Rechte</h2>
      <p>
        Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und
        Widerspruch (Art. 15–21 DSGVO). Schreib dazu einfach an{' '}
        <a href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a>. Weil es keine Konten gibt, nenne bitte den Code der
        Runde und den Namen, den du dort verwendet hast.
      </p>
      <p>
        Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Bayerischen
        Landesamt für Datenschutzaufsicht, Promenade 18, 91522 Ansbach.
      </p>

      <p className="mt-6 text-sm text-muted-foreground">
        Stand: {PRIVACY_POLICY_DATE} · <Link href="/impressum">Impressum</Link>
      </p>
    </LegalPage>
  )
}

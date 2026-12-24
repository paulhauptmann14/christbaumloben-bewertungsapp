import type { ReactNode } from 'react'
import Link from 'next/link'
import { marginNote, textLinkFocus } from '@/components/styles'
import { ADMIN_SESSION_DAYS } from '@/lib/auth/session-lifetimes'
import { LIMITS } from '@/lib/limits'
import { MIN_AWARD_RATINGS } from '@/lib/runde/awards'
import { RETENTION_DAYS } from '@/lib/runde/retention'
import { cn } from '@/lib/utils'

/** Link inside running text – inline, so no 48 px box (WCAG exempts links within a sentence) */
const inlineLink = cn(
  'font-medium underline decoration-border decoration-2 underline-offset-4 hover:decoration-fir',
  textLinkFocus,
)

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-border pt-6">
      <h2 className="font-display text-2xl font-medium">{title}</h2>
      <div className="mt-3 grid gap-3 text-[15px] leading-relaxed">{children}</div>
    </section>
  )
}

/** How a Lob-Runde works for the organizer, in the order of the evening. Static text with links to the tabs. */
export function AdminGuide({ code }: { code: string }) {
  const base = `/runde/${code}/admin`
  const tab = (path: string, label: string) => (
    <Link href={base + path} className={inlineLink}>
      {label}
    </Link>
  )

  return (
    <div className="grid max-w-2xl gap-8">
      <p className="text-muted-foreground">
        So läuft ein Abend mit der App – vom Eintragen der Bäume bis zum Siegerbild. Alles hier kannst du jederzeit
        wieder nachlesen.
      </p>

      <Step title="1. Vorbereiten">
        <p>
          Unter {tab('/general', 'Allgemein')} stehen Name und Beschreibung der Runde. Dort lädst du auch ein Logo hoch
          (freiwillig) – am schönsten als PNG mit durchsichtigem Hintergrund. Es erscheint über dem Rundennamen, in der
          Tisch-Ansicht und auf dem Bild zum Teilen.
        </p>
        <p>
          Unter {tab('/criteria', 'Bewertung')} wählst du das Bewertungssystem: „Ausführlich“ mit sieben Kriterien und
          Zusatzpunkten, „Klassisch“ oder „Einfach“. Du kannst Kriterien auch umbenennen, verschieben, löschen oder
          eigene anlegen. Zusatzpunkte sind für Gäste freiwillig, jeder Stern bringt +0,1 auf die Note. Kriterien
          hinzufügen und löschen geht nur in der Vorbereitung, das System wechseln nur, solange noch niemand bewertet
          hat.
        </p>
        <p>
          Jedes Hauptkriterium zählt erst einmal gleich viel. Soll eins wichtiger sein, stell es auf „zählt 2×“ oder
          „zählt 3×“. Das geht bis zum Ende der Runde, die Noten werden dann einfach neu gerechnet. Unter „So wird
          gerechnet“ siehst du, wie viel Prozent jedes Kriterium ausmacht.
        </p>
        <p>
          Unter {tab('/trees', 'Bäume')} trägst du die Bäume ein: Baumbesitzer, auf Wunsch Baumart, Höhe, Foto und
          eine kurze Beschreibung. Du musst nicht alle vorher kennen – weitere Bäume kannst du während der Runde
          hinzufügen.
        </p>
        <p>
          Pro Baum gibt es bis zu {LIMITS.treePhotos} Fotos, deine und die der Gäste zusammen. Das erste ist das
          Titelfoto in Listen und in der Tisch-Ansicht. Beim Bewerten und im Ergebnis öffnet ein Tipp das Foto groß.
          Über ✎ bei einem Baum siehst du alle seine Fotos, fügst weitere hinzu oder löschst jedes davon.
        </p>
      </Step>

      <Step title="2. Gäste einladen">
        <p>
          Unter {tab('', 'Teilen')} findest du QR-Code, Code und Link. Gäste scannen oder tippen den Code und geben nur
          einen Namen ein – ohne Konto, ohne App. Beitreten geht schon in der Vorbereitung, bewerten erst nach dem
          Start.
        </p>
        <p>
          Die Tisch-Ansicht (ebenfalls unter Teilen) ist für ein iPad oder einen Fernseher: Sie zeigt den Fortschritt
          und am Ende das Ergebnis, ohne dass jemand beitreten muss.
        </p>
        <p>Du willst selbst mitloben? Tipp oben auf „Zur Runde“ und tritt wie ein Gast bei.</p>
      </Step>

      <Step title="3. Loben">
        <p>
          Mit „Runde starten“ können alle bewerten. Dafür braucht es mindestens ein Kriterium ohne Zusatzpunkte. Die
          Rangliste läuft für alle live mit – außer du schaltest unter Allgemein „Live-Ergebnisse für Gäste“ aus: Dann sehen Gäste die Rangliste erst, wenn du die Runde beendest, und bis dahin nur den Hinweis „Das Ergebnis gibt es am Ende.“ Du selbst siehst sie unter {tab('/results', 'Ergebnisse')} immer, den Schalter kannst du jederzeit umlegen. Sonderpreise, Lob und Getränke erscheinen erst nach dem Ende, die
          Tisch-Ansicht zeigt bis dahin nur, wie weit alle sind.
        </p>
        <p>
          Neuer Baum unterwegs: In der Baumliste der Runde auf „Baum hinzufügen“ tippen. Er kommt hinten dran und taucht
          bei allen nach wenigen Sekunden auf. Die Reihenfolge änderst du unter Bäume – Bewertungen bleiben dabei beim
          richtigen Baum.
        </p>
        <p>
          Gäste können beim Bewerten selbst Fotos zum Baum hinzufügen, bis er {LIMITS.treePhotos} hat, und ihre eigenen
          wieder löschen. Wer ein Foto hochgeladen hat, sieht niemand. Ein unpassendes Foto löschst du unter Bäume.
        </p>
        <p>
          Steht der eigene Baum mit auf der Liste? Der Gast tippt auf der Baumseite auf „Das ist mein Baum“. Er bewertet
          ihn dann nicht, und der Baum zählt für ihn als besucht. Hatte er ihn schon bewertet, zählen diese Sterne nicht
          mit.
        </p>
        <p>
          Kein Netz, etwa im Keller? Gäste können trotzdem speichern: Die Bewertung wartet auf dem Handy und wird
          gesendet, sobald wieder Netz da ist.
        </p>
        <p>
          Unter {tab('/participants', 'Teilnehmer')} siehst du, wer wie weit ist. Hat jemand das Handy gewechselt,
          schick ihm seinen Rückkehr-Link. „Link sperren“ macht einen alten Link ungültig, „Entfernen“ löscht den Gast
          samt seinen Bewertungen.
        </p>
        <p>
          Musst du etwas an Kriterien oder Bäumen ändern, holst du die Runde mit „Zurück in Vorbereitung“ kurz zurück.
          Solange können Gäste nicht bewerten.
        </p>
      </Step>

      <Step title="4. Auflösen">
        <p>
          „Runde beenden“ zeigt allen das Ergebnis: Podest, Sonderpreise je Kriterium (nur Bäume mit mindestens{' '}
          {MIN_AWARD_RATINGS} Bewertungen), das Lob ohne Namen und die Zurechnungsfähigkeit mit Bier und Schnaps.
          Danach lassen sich keine Bäume mehr hinzufügen. Hast du zu früh beendet, kannst du die Runde wieder öffnen.
        </p>
        <p>
          Auf der Ergebnisseite gibt es das Siegerbild zum Herunterladen und Teilen – ab elf Bäumen verteilt auf mehrere
          Bilder.
        </p>
        <p>
          Dazu kommen „Zahlen &amp; Diagramme“ mit Titeln wie „Strengster Juror“ oder „Treffsicherster Juror“ (am
          nächsten an den Noten der anderen). Sie zeigen Namen, darauf werden Gäste beim Beitreten hingewiesen. Für jeden
          Baum gibt es einen Steckbrief mit Titelfoto zum Teilen.
        </p>
        <p>
          Zum Mitnehmen gibt es unter {tab('/results', 'Ergebnisse')} Urkunden mit Foto für die ersten drei Plätze und
          die Sonderpreise, eine Excel-Datei mit Rangliste, Lob und Zahlen, alle Fotos als ZIP und eine Druckansicht, die du
          auch als PDF sichern kannst. Tabelle und Druckansicht gehen schon während der Runde.
        </p>
      </Step>

      <Step title="Gut zu wissen">
        <p>
          Merk dir Code und PIN. Auf diesem Gerät bleibst du {ADMIN_SESSION_DAYS} Tage angemeldet. Von einem anderen Gerät kommst du über
          „Runde verwalten“ auf der Startseite oder „Für Organisator“ in der Runde wieder hinein. Nach zu vielen falschen
          PINs ist die Anmeldung kurz gesperrt. Auf einem fremden Gerät meldest du dich unter
          Allgemein wieder ab.
        </p>
        <p className={marginNote}>
          Die Runde wird {RETENTION_DAYS} Tage nach dem Erstellen automatisch gelöscht – mit Bäumen, Fotos, Logo, Gästen
          und Bewertungen. Früher löschen kannst du sie unter Allgemein.
        </p>
      </Step>
    </div>
  )
}

import { type Scale } from '@/lib/runde/presets'
import { scoring } from '@/lib/runde/scoring'
import { cn } from '@/lib/utils'

/**
 * "So wird gerechnet": one row per criterion with what it's worth and a bar for its weight,
 * plus the rule in plain words and a worked example. Used when creating, in the admin area and with the results.
 */
export function ScoringExplainer({
  scale,
  criteria,
  className,
}: {
  scale: Scale
  criteria: readonly { name: string; weight: number; bonus?: boolean }[]
  className?: string
}) {
  const s = scoring(scale, criteria)

  return (
    <div className={className}>
      <ul className="border-t border-border text-sm">
        {s.criteria.map((c) => (
          <Row
            key={c.name}
            label={c.name}
            value={s.equalWeights ? 'zählt gleich' : `${Math.round(c.share * 100)} %`}
            width={c.share}
          />
        ))}
      </ul>

      <div className="mt-3 grid gap-2 text-sm text-muted-foreground">
        {s.criteria.length === 1 ? (
          <p>Die Note sind deine Sterne, danach wird über alle Gäste gemittelt. Ergebnis von 5.</p>
        ) : (
          <p>
            {s.equalWeights
              ? 'Jedes Kriterium zählt gleich viel. Deine Note ist der Durchschnitt deiner Sterne, '
              : 'Kriterien mit größerem Anteil zählen mehr. Deine Note ist der gewichtete Durchschnitt deiner Sterne, '}
            danach wird über alle Gäste gemittelt. Ergebnis von 5.
          </p>
        )}
        {s.bonus && (
          <p>
            Zusatzpunkte sind freiwillig: Jeder Stern bei {s.bonus.names.map((n) => `„${n}“`).join(' und ')} bringt +
            {bonusPoints(s.bonus.perStar)} obendrauf, höchstens +{bonusPoints(s.bonus.max)}. Dadurch kann die Note über{' '}
            {s.max} liegen.
          </p>
        )}
      </div>
    </div>
  )
}

/** "0,1" / "1,0" */
const bonusPoints = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function Row({ label, value, width, muted }: { label: string; value: string; width: number; muted?: boolean }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-b border-border py-2.5">
      <span className={cn('truncate', muted && 'text-muted-foreground')}>{label}</span>
      <span className="text-muted-foreground">{value}</span>
      {/* Weight bar – decorative, the value next to it carries the information */}
      <span aria-hidden className="col-span-2 h-1 overflow-hidden rounded-full bg-secondary">
        <span
          className={cn('block h-full rounded-full', muted ? 'bg-muted-foreground/40' : 'bg-fir')}
          style={{ width: `${Math.max(width * 100, 2)}%` }}
        />
      </span>
    </li>
  )
}

'use client'

import type { ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Scatter,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart'
import { formatTime } from '@/lib/format-date'
import { timeTicks } from '@/lib/time-ticks'
import { formatScore } from '@/lib/runde/results'
import type { Stats } from '@/lib/runde/stats'

/*
 * The charts of "Zahlen & Diagramme" (Recharts via shadcn/ui's ChartContainer). Loaded on demand and only
 * on the finished results page. Colours only from the role tokens, so light and dark both work. To screen
 * readers each chart is one image with a text summary (rendered by the server around it) – hence no
 * keyboard layer here.
 */

export type StatsChartKind = 'stars' | 'criteria' | 'ranges' | 'drinks'

const config = {
  count: { label: 'Anzahl', color: 'var(--star)' },
  average: { label: 'Ø Sterne', color: 'var(--fir)' },
  range: { label: 'Spanne', color: 'var(--fir)' },
  mean: { label: 'Note', color: 'var(--gold-ink)' },
  beer: { label: 'Bier', color: 'var(--gold)' },
  schnaps: { label: 'Schnaps', color: 'var(--fir)' },
} satisfies ChartConfig

const count = (n: number) => n.toLocaleString('de-DE')
const axis = { tickLine: false, axisLine: false, tickMargin: 8 } as const

/** Small tooltip card; values in the app's sans, never mono */
function Tip({ active, children }: { active?: boolean; children: ReactNode }) {
  if (!active) return null
  return <div className="rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground shadow-md">{children}</div>
}

type Payload<T> = { payload?: { payload: T }[]; active?: boolean }

function StarsChart({ data }: { data: Stats['starDistribution'] }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-52 w-full">
      <BarChart data={data} accessibilityLayer={false} margin={{ top: 24, right: 4, left: 4, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="stars" {...axis} tickFormatter={(s: number) => `${s} ★`} />
        <YAxis hide allowDecimals={false} />
        <Bar dataKey="count" fill="var(--color-count)" radius={[6, 6, 0, 0]} isAnimationActive={false}>
          <LabelList dataKey="count" position="top" offset={8} className="fill-foreground" formatter={(v: unknown) => count(Number(v))} />
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

/** Horizontal bars with the criterion's name above each bar: long names stay readable on phones. */
function CriteriaChart({ data }: { data: Stats['criterionAverages'] }) {
  const rows = data.map((c) => ({ ...c, average: c.average ?? 0 }))
  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height: rows.length * 52 + 8 }}>
      <BarChart data={rows} layout="vertical" accessibilityLayer={false} barSize={14} margin={{ top: 22, right: 40, left: 0, bottom: 0 }}>
        <XAxis type="number" domain={[0, 5]} hide />
        <YAxis type="category" dataKey="name" hide />
        <Bar dataKey="average" fill="var(--color-average)" radius={7} background={{ fill: 'var(--secondary)', radius: 7 }} isAnimationActive={false}>
          <LabelList
            dataKey="name"
            content={({ x, y, value }) => (
              <text x={Number(x)} y={Number(y) - 7} className="fill-foreground text-xs">
                {String(value)}
              </text>
            )}
          />
          <LabelList
            dataKey="average"
            position="right"
            offset={8}
            className="fill-muted-foreground"
            formatter={(v: unknown) => formatScore(Number(v))}
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

type RangeRow = Stats['treeRanges'][number] & { range: [number, number]; label: string }

function RangeTip({ active, payload }: Payload<RangeRow>) {
  const row = payload?.[0]?.payload
  if (!row) return null
  return (
    <Tip active={active}>
      <p className="font-medium">
        Platz {row.rank} · Baum #{row.position}
      </p>
      <p className="max-w-48 truncate">{row.name}</p>
      <p className="mt-1 tabular-nums text-muted-foreground">
        {formatScore(row.min)} bis {formatScore(row.max)} · Ø {formatScore(row.mean)}
      </p>
    </Tip>
  )
}

/** Per tree, by place: the line from the lowest to the highest guest's score, the dot is the tree's score. */
function RangesChart({ data }: { data: Stats['treeRanges'] }) {
  const rows: RangeRow[] = data.map((t) => ({ ...t, range: [t.min, t.max], label: `#${t.position}` }))
  const top = Math.max(5, Math.ceil(Math.max(...data.map((t) => t.max))))
  return (
    <ChartContainer config={config} className="aspect-auto h-60 w-full">
      <ComposedChart data={rows} accessibilityLayer={false} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" {...axis} interval={0} />
        <YAxis domain={[1, top]} ticks={Array.from({ length: top }, (_, i) => i + 1)} {...axis} />
        <ChartTooltip cursor={false} content={<RangeTip />} />
        <Bar dataKey="range" fill="var(--color-range)" fillOpacity={0.35} barSize={10} radius={5} isAnimationActive={false} />
        <Scatter dataKey="mean" fill="var(--color-mean)" isAnimationActive={false} />
      </ComposedChart>
    </ChartContainer>
  )
}

type DrinkRow = NonNullable<Stats['drinksTimeline']>[number]

function DrinksTip({ active, payload }: Payload<DrinkRow>) {
  const row = payload?.[0]?.payload
  if (!row) return null
  return (
    <Tip active={active}>
      <p className="font-medium">{formatTime(row.time)} Uhr</p>
      <p className="tabular-nums text-muted-foreground">
        {count(row.beer)} Bier · {count(row.schnaps)} Schnaps
      </p>
    </Tip>
  )
}

/** The group's drinks so far, stacked: beer below, schnaps on top. */
function DrinksChart({ data }: { data: NonNullable<Stats['drinksTimeline']> }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-52 w-full">
      <AreaChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 12, left: -24, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="time"
          type="number"
          scale="time"
          domain={['dataMin', 'dataMax']}
          // Own ticks on whole minutes / quarter hours – the time scale's own ticks repeat "20:31" many times
          ticks={timeTicks(data[0].time, data[data.length - 1].time)}
          tickFormatter={(t: number) => formatTime(t)}
          {...axis}
        />
        <YAxis allowDecimals={false} {...axis} />
        <ChartTooltip content={<DrinksTip />} />
        <Area dataKey="beer" type="stepAfter" stackId="drinks" fill="var(--color-beer)" fillOpacity={0.5} stroke="var(--color-beer)" isAnimationActive={false} />
        <Area dataKey="schnaps" type="stepAfter" stackId="drinks" fill="var(--color-schnaps)" fillOpacity={0.35} stroke="var(--color-schnaps)" isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  )
}

export type StatsChartProps =
  | { kind: 'stars'; data: Stats['starDistribution'] }
  | { kind: 'criteria'; data: Stats['criterionAverages'] }
  | { kind: 'ranges'; data: Stats['treeRanges'] }
  | { kind: 'drinks'; data: NonNullable<Stats['drinksTimeline']> }

export function StatsChart(props: StatsChartProps) {
  switch (props.kind) {
    case 'stars':
      return <StarsChart data={props.data} />
    case 'criteria':
      return <CriteriaChart data={props.data} />
    case 'ranges':
      return <RangesChart data={props.data} />
    case 'drinks':
      return <DrinksChart data={props.data} />
  }
}

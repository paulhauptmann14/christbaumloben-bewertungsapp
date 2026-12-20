const MINUTE = 60_000
/** Tick steps from one minute to two hours; the first that gives at most `max` ticks wins */
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120].map((m) => m * MINUTE)

/**
 * Ticks for a clock-time axis from `min` to `max` (ms): on whole steps (minutes, quarter or half hours …),
 * at most `max` of them, so labels like "20:30" never repeat or overlap.
 */
export function timeTicks(min: number, max: number, maxTicks = 5): number[] {
  if (!(max > min)) return [min]
  const step = STEPS.find((s) => Math.floor(max / s) - Math.ceil(min / s) + 1 <= maxTicks) ?? STEPS.at(-1)!
  const ticks: number[] = []
  for (let t = Math.ceil(min / step) * step; t <= max; t += step) ticks.push(t)
  return ticks.length > 0 ? ticks : [min]
}

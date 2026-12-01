import type { Tier } from './api'

export const TIER_COLOR: Record<Tier, string> = {
  high: 'var(--color-high)',
  watch: 'var(--color-watch)',
  ok: 'var(--color-ok)',
}
export const TIER_LABEL: Record<Tier, string> = { high: 'High risk', watch: 'Watch', ok: 'On track' }
/** The student's own page never labels them: it says what to do instead. */
export const STUDENT_TIER_LABEL: Record<Tier, string> = { high: 'Needs a plan', watch: 'Worth a look', ok: 'On track' }
export const TIER_BLURB: Record<Tier, string> = {
  high: '70%+ chance of a poor final result',
  watch: '30–70%: worth a friendly nudge',
  ok: 'Under 30%: doing fine for now',
}

export function tierOf(risk: number): Tier {
  return risk >= 0.7 ? 'high' : risk >= 0.3 ? 'watch' : 'ok'
}

export const REASON_LABEL: Record<string, string> = {
  overload: 'Overload', topic_gap: 'Topic gap', health: 'Health', personal: 'Personal', other: 'Other',
}

export function fmtDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function fmtLongDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

export const pct = (x: number) => Math.round(x * 100)

export function initials(name: string) {
  return name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
}

export const TOUR_KEY = 'midsem-radar.tour.v1'

/** Motion tokens (mirrors --ease-out in index.css). */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const

import { useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ClassStudent, Tier } from './api'
import { EASE_OUT, TIER_COLOR, TIER_LABEL, pct } from './lib'

const SIZE = 400
const C = SIZE / 2
const R = 184
const CORE = 16
const SWEEP_S = 6
const GOLDEN = 137.508
const LABEL_GAP = 24

/** Distance from the centre: the higher the risk, the closer to the middle. */
const rOf = (risk: number) => CORE + (1 - risk) * (R - CORE)

/** Zone labels on the 12 o'clock spoke, and the boxes they occupy (blips are kept out of these). */
const ZONE_LABELS = ([['On track', R], ['Watch', rOf(0.3)], ['High risk', rOf(0.7)]] as const).map(([label, r]) => {
  const w = label.length * 6.2 + 14
  return { label, r, w, x: C - w / 2, y: C - r + 5, h: 17 }
})
const BLIP_CLEARANCE = 10 // blip radius plus its white ring, with a little air

const hitsLabel = (x: number, y: number) => ZONE_LABELS.some(b =>
  x > b.x - BLIP_CLEARANCE && x < b.x + b.w + BLIP_CLEARANCE && y > b.y - BLIP_CLEARANCE && y < b.y + b.h + BLIP_CLEARANCE)

/** Place a blip at its bearing; if that lands on a label, swing it sideways (away from 12 o'clock) until clear. */
function place(bearingDeg: number, r: number) {
  const away = bearingDeg < 180 ? 1 : -1
  let deg = bearingDeg
  for (let i = 0; i < 90; i++) {
    const th = (deg * Math.PI) / 180
    const x = C + r * Math.sin(th), y = C - r * Math.cos(th)
    if (!hitsLabel(x, y)) return { x, y, deg }
    deg += away * 2
  }
  const th = (deg * Math.PI) / 180
  return { x: C + r * Math.sin(th), y: C - r * Math.cos(th), deg }
}

/**
 * Signature view: every student is a blip. Closer to the centre = more likely to struggle.
 * A slow sweep passes over the class and each blip glints as it is swept.
 * Blips keep their bearing across courses and glide to their new distance when the course changes.
 */
export function RadarScope({ students, highlight, onOpen }: {
  students: ClassStudent[]; highlight: Tier | 'all'; onOpen: (id: string) => void
}) {
  const reduce = useReducedMotion()
  const [hover, setHover] = useState<string | null>(null)

  // Stable bearing per student (by id), spread with the golden angle so blips never stack
  const bearing = useMemo(() => {
    // Keep a ±LABEL_GAP° wedge at 12 o'clock free of blips: the zone labels live there
    const ids = [...students].map(s => s.id).sort()
    return Object.fromEntries(ids.map((id, i) => [id, LABEL_GAP + ((i * GOLDEN) % 360) * ((360 - 2 * LABEL_GAP) / 360)]))
  }, [students])

  const pos = (s: ClassStudent) => place(bearing[s.id], rOf(s.risk))

  const hovered = students.find(s => s.id === hover)
  const hp = hovered ? pos(hovered) : null
  const counts = { high: 0, watch: 0, ok: 0 } as Record<Tier, number>
  students.forEach(s => { counts[s.tier] += 1 })

  return (
    <div className="relative w-full aspect-square select-none">
      {/* sweep (decorative) */}
      <div className="absolute pointer-events-none overflow-hidden rounded-full" aria-hidden
        style={{ inset: `${((C - R) / SIZE) * 100}%` }}>
        <div className="radar-sweep" style={{
          background: 'conic-gradient(from 0deg, transparent 0deg, transparent 280deg, rgb(0 113 227 / 0.04) 310deg, rgb(0 113 227 / 0.16) 359deg, transparent 360deg)',
          animationDuration: `${SWEEP_S}s`,
        }}>
          <div className="radar-sweep-line" style={{ width: '50%', transform: 'rotate(-90deg)' }} />
        </div>
      </div>

      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 w-full h-full overflow-visible" role="img"
        aria-label={`Class radar: ${counts.high} high risk, ${counts.watch} to watch, ${counts.ok} on track. Closer to the centre means more likely to struggle.`}>
        {/* zones: soft tint for high and watch */}
        <circle cx={C} cy={C} r={R} fill="#fff" stroke="var(--color-line-strong)" />
        <circle cx={C} cy={C} r={rOf(0.3)} fill="color-mix(in oklab, var(--color-watch) 6%, white)" stroke="color-mix(in oklab, var(--color-watch) 28%, white)" strokeDasharray="3 5" />
        <circle cx={C} cy={C} r={rOf(0.7)} fill="color-mix(in oklab, var(--color-high) 8%, white)" stroke="color-mix(in oklab, var(--color-high) 32%, white)" strokeDasharray="3 5" />

        {/* instrument ticks */}
        {Array.from({ length: 72 }, (_, i) => {
          const th = (i * 5 * Math.PI) / 180
          const long = i % 6 === 0
          const r1 = R + 4, r2 = R + (long ? 11 : 7)
          return <line key={i} x1={C + r1 * Math.sin(th)} y1={C - r1 * Math.cos(th)} x2={C + r2 * Math.sin(th)} y2={C - r2 * Math.cos(th)}
            stroke={long ? 'var(--color-ink-4)' : 'rgb(0 0 0 / 0.1)'} strokeWidth={1} />
        })}
        <line x1={C - R} x2={C + R} y1={C} y2={C} stroke="var(--color-line)" />
        <line y1={C - R} y2={C + R} x1={C} x2={C} stroke="var(--color-line)" />

        {/* blips */}
        {students.map((s, i) => {
          const p = pos(s)
          const dim = highlight !== 'all' && s.tier !== highlight
          const delay = (((p.deg % 360) + 360) % 360 / 360) * SWEEP_S
          return (
            <motion.g key={s.id} className="blip cursor-pointer"
              data-active={hover === s.id}
              initial={{ x: C, y: C, opacity: 0 }}
              animate={{ x: p.x, y: p.y, opacity: dim ? 0.18 : 1 }}
              transition={{
                x: { duration: reduce ? 0 : 0.9, ease: EASE_OUT, delay: reduce ? 0 : Math.min(i * 0.012, 0.6) },
                y: { duration: reduce ? 0 : 0.9, ease: EASE_OUT, delay: reduce ? 0 : Math.min(i * 0.012, 0.6) },
                opacity: { duration: 0.25 },
              }}
              onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover(h => (h === s.id ? null : h))}
              onClick={() => onOpen(s.id)} aria-hidden>
              <circle r={14} fill="transparent" />
              <circle className="blip-ping" r={s.tier === 'high' ? 6 : 5} fill="none" stroke={TIER_COLOR[s.tier]} strokeWidth={1.5}
                style={{ animationDelay: `${delay}s`, animationDuration: `${SWEEP_S}s` }} />
              <circle className="blip-dot" r={s.tier === 'high' ? 6.5 : 5} fill={TIER_COLOR[s.tier]} stroke="#fff" strokeWidth={2.5} />
            </motion.g>
          )
        })}
        {/* zone labels on the 12 o'clock spoke */}
        {ZONE_LABELS.map(b => (
          <g key={b.label} pointerEvents="none">
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={b.h / 2} fill="#fff" stroke="var(--color-line)" />
            <text x={C} y={b.y + 12} textAnchor="middle" fontSize={11} fontWeight={500} fill="var(--color-ink-3)">{b.label}</text>
          </g>
        ))}

        <circle cx={C} cy={C} r={3.5} fill="var(--color-accent)" />
      </svg>

      {/* hover card */}
      <AnimatePresence>
        {hovered && hp && (
          <div key={hovered.id} className="absolute z-10 pointer-events-none w-[230px]"
            style={{
              left: `${(hp.x / SIZE) * 100}%`, top: `${(hp.y / SIZE) * 100}%`,
              transform: hp.y > C ? 'translate(-50%, calc(-100% - 14px))' : 'translate(-50%, 14px)',
            }}>
          <motion.div
            className="p-3.5 rounded-2xl bg-surface shadow-[var(--shadow-raised)]"
            style={{ transformOrigin: hp.y > C ? '50% 100%' : '50% 0%' }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ duration: 0.14, ease: EASE_OUT }}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-ink">{hovered.name}</span>
              <span className="num font-semibold text-ink">{pct(hovered.risk)}%</span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 text-[12px] text-ink-3">
              <span className="w-2 h-2 rounded-full" style={{ background: TIER_COLOR[hovered.tier] }} />
              {TIER_LABEL[hovered.tier]} · click to open
            </div>
            {hovered.reasons[0] && <p className="m-0 mt-2 text-[12px] leading-snug text-ink-2 line-clamp-3">{hovered.reasons[0]}</p>}
          </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}

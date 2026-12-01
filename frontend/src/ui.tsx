import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { Info, X } from '@phosphor-icons/react'
import type { Tier } from './api'
import { EASE_OUT, TIER_COLOR, TIER_LABEL, initials } from './lib'

/* ───────────────────────────── text helpers */

/** Small "i" that explains a term in plain English on hover or keyboard focus. */
export function InfoTip({ text, label = 'What does this mean?' }: { text: ReactNode; label?: string }) {
  const id = useId()
  return (
    <span className="tip align-middle">
      <button type="button" aria-label={label} aria-describedby={id}
        className="relative inline-flex items-center justify-center w-5 h-5 rounded-full cursor-help bg-transparent border-0 p-0 text-ink-4 hover:text-ink-2 transition-colors before:absolute before:-inset-2.5 before:content-['']">
        <Info size={16} weight="regular" />
      </button>
      <span role="tooltip" id={id} className="tip-body">{text}</span>
    </span>
  )
}

/** A white card. Title and a one-line plain-English hint, so first-timers know what they are looking at. */
export function Card({ title, hint, info, right, children, className = '', delay = 0 }: {
  title: ReactNode; hint?: ReactNode; info?: ReactNode; right?: ReactNode
  children: ReactNode; className?: string; delay?: number
}) {
  const reduce = useReducedMotion()
  return (
    <motion.section
      initial={{ opacity: 0, y: reduce ? 0 : 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -60px 0px' }}
      transition={{ duration: 0.55, ease: EASE_OUT, delay }}
      className={`card p-6 sm:p-7 flex flex-col min-w-0 ${className}`}>
      <header className="flex items-start gap-4 mb-6">
        <div className="flex-1 min-w-0">
          <h3 className="m-0 text-[19px] font-semibold tracking-[-0.02em] text-ink flex items-center gap-2">
            {title} {info && <InfoTip text={info} />}
          </h3>
          {hint && <p className="m-0 mt-1 text-[14.5px] text-ink-3 leading-snug max-w-[52ch]">{hint}</p>}
        </div>
        {right}
      </header>
      {children}
    </motion.section>
  )
}

/** Section heading: a quiet step marker, a large title and a grey line. Pages read as a short journey. */
export function StepHeading({ n, of, title, hint }: { n: number; of: number; title: string; hint?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div className="mt-20 mb-7 max-w-[720px]"
      initial={{ opacity: 0, y: reduce ? 0 : 10 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -40px 0px' }} transition={{ duration: 0.55, ease: EASE_OUT }}>
      <div className="text-[14px] font-medium text-accent-ink num">Step {n} of {of}</div>
      <h2 className="title-lg m-0 mt-1.5">{title}</h2>
      {hint && <p className="m-0 mt-2 text-[17px] text-ink-3 leading-relaxed">{hint}</p>}
    </motion.div>
  )
}

/* ───────────────────────────── status */

/** Tier is never colour alone: a dot plus a label, in text ink. */
export function TierBadge({ tier, className = '' }: { tier: Tier; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2 ${className}`}>
      <span className="w-2 h-2 rounded-full" style={{ background: TIER_COLOR[tier] }} />
      {TIER_LABEL[tier]}
    </span>
  )
}

/** Quiet capsule: soft tint, text stays in ink. */
export function Pill({ children, tone = 'neutral', className = '' }: {
  children: ReactNode; tone?: 'neutral' | 'accent' | 'high' | 'watch' | 'ok'; className?: string
}) {
  const c = tone === 'neutral' ? null : tone === 'accent' ? 'var(--color-accent)' : TIER_COLOR[tone]
  return (
    <span className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-[13px] font-medium whitespace-nowrap ${tone === 'accent' ? 'text-accent-ink' : 'text-ink-2'} ${className}`}
      style={{ background: c ? `color-mix(in oklab, ${c} 11%, white)` : 'var(--color-fill)' }}>
      {c && tone !== 'accent' && <span className="w-1.5 h-1.5 rounded-full" style={{ background: c }} />}
      {children}
    </span>
  )
}

/** Horizontal meter; the number stays in text ink, the bar carries the tier. */
export function RiskMeter({ risk, tier, width = 120 }: { risk: number; tier: Tier; width?: number }) {
  const reduce = useReducedMotion()
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-[5px] rounded-full overflow-hidden" style={{ width, background: `color-mix(in oklab, ${TIER_COLOR[tier]} 14%, white)` }}>
        <motion.div className="absolute inset-y-0 left-0 w-full rounded-full origin-left"
          style={{ background: TIER_COLOR[tier] }}
          initial={{ scaleX: reduce ? risk : 0 }} animate={{ scaleX: risk }}
          transition={{ duration: 0.8, ease: EASE_OUT }} />
      </div>
      <span className="num font-semibold text-ink w-10 text-right text-[15px]">{Math.round(risk * 100)}%</span>
    </div>
  )
}

/** Activity-ring gauge: tinted track, round-capped arc that draws in, number counts up. */
export function RiskRing({ risk, tier, size = 96, stroke = 10, caption }: {
  risk: number; tier: Tier; size?: number; stroke?: number; caption?: string
}) {
  const reduce = useReducedMotion()
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}
      role="img" aria-label={`${Math.round(risk * 100)}% chance of a poor final result`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`color-mix(in oklab, ${TIER_COLOR[tier]} 16%, white)`} strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TIER_COLOR[tier]} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: reduce ? c * (1 - risk) : c }}
          animate={{ strokeDashoffset: c * (1 - risk) }}
          transition={{ duration: 1.1, ease: EASE_OUT }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="figure text-ink" style={{ fontSize: size * 0.25 }}>
          <CountUp value={Math.round(risk * 100)} /><span style={{ fontSize: '0.62em' }}>%</span>
        </span>
        {caption && <span className="mt-1 text-ink-3 font-medium" style={{ fontSize: Math.max(11, size * 0.1) }}>{caption}</span>}
      </div>
    </div>
  )
}

/** Animated integer. Retargets smoothly when the value changes (what-if sliders). */
export function CountUp({ value, duration = 0.8 }: { value: number; duration?: number }) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(reduce ? value : 0)
  const shown = useTransform(mv, v => Math.round(v))
  useEffect(() => {
    if (reduce) { mv.set(value); return }
    const controls = animate(mv, value, { duration, ease: EASE_OUT })
    return () => controls.stop()
  }, [mv, value, duration, reduce])
  return <motion.span className="num">{shown}</motion.span>
}

/** Contacts-style squircle with initials on a soft grey gradient. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span className="inline-flex items-center justify-center shrink-0 font-semibold text-white select-none"
      style={{
        width: size, height: size, fontSize: size * 0.38, borderRadius: size * 0.32, letterSpacing: '0.01em',
        background: 'linear-gradient(180deg, #b6b6bc 0%, #8e8e93 100%)',
      }} aria-hidden>
      {initials(name)}
    </span>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />
}

/* ───────────────────────────── small charts */

/** Weekly trend: one series, 2px line, soft area, per-week hover readout. */
export function Sparkline({ values, w = 220, h = 56, format = (v: number) => `${Math.round(v * 100)}%`, label = 'weekly trend' }:
  { values: number[]; w?: number; h?: number; format?: (v: number) => string; label?: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const gid = useId()
  const px = (i: number) => 6 + (i * (w - 12)) / Math.max(values.length - 1, 1)
  const py = (v: number) => h - 8 - v * (h - 20)
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ')
  const area = `${line} L${px(values.length - 1)},${h} L${px(0)},${h} Z`
  return (
    <svg width={w} height={h} role="img" aria-label={label} className="overflow-visible max-w-full"
      onMouseLeave={() => setHover(null)}
      onMouseMove={e => {
        const x = e.clientX - e.currentTarget.getBoundingClientRect().left
        setHover(Math.max(0, Math.min(values.length - 1, Math.round((x - 6) / ((w - 12) / Math.max(values.length - 1, 1))))))
      }}>
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-accent)" stopOpacity={0.16} />
          <stop offset="1" stopColor="var(--color-accent)" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke="var(--color-accent)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {hover !== null && (
        <g>
          <line x1={px(hover)} x2={px(hover)} y1={4} y2={h} stroke="var(--color-line-strong)" />
          <circle cx={px(hover)} cy={py(values[hover])} r={4.5} fill="var(--color-accent)" stroke="#fff" strokeWidth={2} />
          <rect x={Math.min(Math.max(px(hover) - 36, 0), w - 72)} y={-22} width={72} height={20} rx={10} fill="var(--color-ink)" />
          <text x={Math.min(Math.max(px(hover), 36), w - 36)} y={-8} textAnchor="middle" fontSize={11} fontWeight={500} fill="#fff">
            {`Wk ${hover + 1} · ${format(values[hover])}`}
          </text>
        </g>
      )}
    </svg>
  )
}

/** Predicted score: 10th–90th band with the median marked and labelled. */
export function RangeBar({ range, w = 220 }: { range: [number, number, number]; w?: number }) {
  const [lo, mid, hi] = range
  const x = (v: number) => (v / 100) * (w - 24) + 12
  return (
    <svg width={w} height={46} role="img" aria-label={`predicted average ${mid}, likely between ${lo} and ${hi}`} className="max-w-full">
      <line x1={12} x2={w - 12} y1={25} y2={25} stroke="var(--color-fill-2)" strokeWidth={6} strokeLinecap="round" />
      <motion.line y1={25} y2={25} stroke="var(--color-accent)" strokeOpacity={0.3} strokeWidth={6} strokeLinecap="round"
        initial={false} animate={{ x1: x(lo), x2: x(hi) }} transition={{ duration: 0.45, ease: EASE_OUT }} />
      <motion.circle cy={25} r={7} fill="#fff" stroke="var(--color-accent)" strokeWidth={3}
        initial={false} animate={{ cx: x(mid) }} transition={{ duration: 0.45, ease: EASE_OUT }} />
      <text x={x(lo)} y={44} textAnchor="middle" fontSize={11} fill="var(--color-ink-3)" className="num">{lo}</text>
      <text x={x(mid)} y={11} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--color-ink)" className="num">{mid}</text>
      <text x={x(hi)} y={44} textAnchor="middle" fontSize={11} fill="var(--color-ink-3)" className="num">{hi}</text>
    </svg>
  )
}

/* ───────────────────────────── overlay */

/** Centered sheet. Render inside <AnimatePresence> so it can animate out. Escape closes it. */
export function Modal({ onClose, title, eyebrow, children, width = 760 }: {
  onClose: () => void; title: ReactNode; eyebrow?: ReactNode; children: ReactNode; width?: number
}) {
  const reduce = useReducedMotion()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <motion.div className="absolute inset-0 bg-[rgb(20_20_30/0.28)] backdrop-blur-[8px]" onClick={onClose}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} />
      <motion.div ref={panel} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} tabIndex={-1}
        className="relative w-full max-h-[88dvh] overflow-auto scroll-thin rounded-[28px] bg-surface outline-none"
        style={{ maxWidth: width, boxShadow: 'var(--shadow-overlay)' }}
        initial={{ opacity: 0, scale: reduce ? 1 : 0.96, y: reduce ? 0 : 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: reduce ? 1 : 0.98, transition: { duration: 0.15 } }}
        transition={{ type: 'spring', duration: 0.45, bounce: 0.12 }}>
        <div className="sticky top-0 z-10 flex items-start gap-4 px-7 pt-7 pb-4 bg-surface">
          <div className="flex-1">
            {eyebrow && <div className="text-[13px] font-medium text-ink-3 mb-1 num">{eyebrow}</div>}
            <h2 className="title-md m-0">{title}</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="btn btn-secondary btn-sm w-8 h-8 px-0"><X size={15} weight="bold" /></button>
        </div>
        <div className="px-7 pb-7">{children}</div>
      </motion.div>
    </div>
  )
}

import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, WarningCircle, GraduationCap, Envelope, PhoneCall, SlidersHorizontal, TrendDown, Users } from '@phosphor-icons/react'
import { Modal } from './ui'
import { RadarMark } from './Brand'
import { EASE_OUT, TOUR_KEY } from './lib'

type Step = { eyebrow: string; title: string; body: ReactNode; art: ReactNode }

/** Mini radar for the tour: rings, a sweep and a few blips. */
function MiniRadar() {
  const blips: [number, number, string][] = [[0.18, 40, 'var(--color-high)'], [0.3, 200, 'var(--color-high)'], [0.52, 120, 'var(--color-watch)'],
    [0.6, 300, 'var(--color-watch)'], [0.82, 20, 'var(--color-ok)'], [0.86, 160, 'var(--color-ok)'], [0.78, 250, 'var(--color-ok)']]
  return (
    <div className="relative w-[168px] h-[168px] overflow-hidden rounded-full">
      <div className="radar-sweep" style={{ background: 'conic-gradient(from 0deg, transparent 0deg, transparent 280deg, rgb(0 113 227 / 0.08) 320deg, rgb(0 113 227 / 0.3) 359deg, transparent 360deg)' }} />
      <svg viewBox="0 0 168 168" className="absolute inset-0">
        <circle cx={84} cy={84} r={80} fill="none" stroke="var(--color-line-strong)" />
        <circle cx={84} cy={84} r={54} fill="color-mix(in oklab, var(--color-watch) 5%, transparent)" stroke="var(--color-line)" strokeDasharray="2 4" />
        <circle cx={84} cy={84} r={28} fill="color-mix(in oklab, var(--color-high) 10%, transparent)" stroke="var(--color-line)" strokeDasharray="2 4" />
        {blips.map(([d, a, c], i) => {
          const th = (a * Math.PI) / 180
          return (
            <motion.circle key={i} r={4.5} fill={c} stroke="var(--color-surface)" strokeWidth={2}
              cx={84 + d * 80 * Math.sin(th)} cy={84 - d * 80 * Math.cos(th)}
              initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.15 + i * 0.06, duration: 0.3, ease: EASE_OUT }} />
          )
        })}
      </svg>
    </div>
  )
}

function ReasonsArt() {
  const rows: [typeof WarningCircle, string][] = [
    [WarningCircle, 'Midsem 22/50: lost most marks on pipelining'],
    [TrendDown, 'Attendance dropped after week 4'],
    [WarningCircle, '4 of 8 tutorials missed'],
  ]
  return (
    <div className="w-full max-w-[320px] flex flex-col gap-2">
      {rows.map(([Icon, text], i) => (
        <motion.div key={text} className="card-raised flex items-center gap-2.5 px-3 py-2.5 text-[13px] text-ink-2"
          initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1 + i * 0.08, duration: 0.35, ease: EASE_OUT }}>
          <Icon size={15} className="text-watch shrink-0" /> {text}
        </motion.div>
      ))}
    </div>
  )
}

function ActArt() {
  const items: [typeof PhoneCall, string][] = [[PhoneCall, 'AI check-in call'], [SlidersHorizontal, 'What-if planner'], [Envelope, 'Polite email draft']]
  return (
    <div className="flex items-center gap-3">
      {items.map(([Icon, label], i) => (
        <motion.div key={label} className="card-raised flex flex-col items-center gap-2 w-[96px] py-4 text-[12px] text-ink-2 text-center"
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 + i * 0.08, duration: 0.35, ease: EASE_OUT }}>
          <span className="relative flex items-center justify-center w-10 h-10 rounded-full bg-[rgb(0_113_227/0.14)] text-accent-ink">
            {i === 0 && <span className="ring-out absolute inset-0 rounded-full bg-[rgb(0_113_227/0.3)]" />}
            <Icon size={18} className="relative" />
          </span>
          {label}
        </motion.div>
      ))}
    </div>
  )
}

const STEPS: Step[] = [
  {
    eyebrow: 'Welcome', title: 'Help students before the end-sem, not after',
    body: <>Midsem Radar runs right after the midsems, when a third of the grade is decided and two thirds can still change.
      It spots who may struggle, finds out <em>why</em>, and helps fix the weeks that are left.</>,
    art: <RadarMark size={96} />,
  },
  {
    eyebrow: 'Step 1 · Spot', title: 'Every student is a dot on the radar',
    body: <>The closer a dot is to the centre, the more likely a poor final result.
      <span className="text-high font-medium"> Red</span> is high risk, <span className="text-watch font-medium">amber</span> is worth a nudge,
      <span className="text-ok font-medium"> green</span> is on track. Hover a dot to see who it is.</>,
    art: <MiniRadar />,
  },
  {
    eyebrow: 'Step 2 · Understand', title: 'Plain-English reasons, not just a score',
    body: <>Open any student to see what the midsem says topic by topic, how their attendance is trending, and what they are predicted to score on the rest.</>,
    art: <ReasonsArt />,
  },
  {
    eyebrow: 'Step 3 · Act', title: 'Then do something about it',
    body: <>Start a short, friendly AI phone call that finds the real reason and books the right help. Students get a what-if planner and a ready-to-send email asking for flexibility.</>,
    art: <ActArt />,
  },
]

export function Tour({ onClose, onPick }: { onClose: () => void; onPick: (v: 'class' | 'student') => void }) {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  const [dir, setDir] = useState(1)
  const last = STEPS.length // the "pick your view" screen
  const go = (n: number) => { setDir(n > i ? 1 : -1); setI(Math.max(0, Math.min(last, n))) }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(i + 1)
      if (e.key === 'ArrowLeft') go(i - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const finish = (v?: 'class' | 'student') => {
    try { localStorage.setItem(TOUR_KEY, '1') } catch { /* private mode */ }
    if (v) onPick(v)
    onClose()
  }

  const step = STEPS[i]
  const slide = reduce ? 0 : 28

  return (
    <Modal onClose={() => finish()} title="How Midsem Radar works" eyebrow={`${Math.min(i + 1, last + 1)} of ${last + 1}`} width={600}>
      <div className="relative overflow-hidden min-h-[360px]">
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={i}
            initial={{ opacity: 0, x: dir * slide }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -dir * slide }}
            transition={{ duration: 0.26, ease: EASE_OUT }}>
            {step ? (
              <>
                <div className="flex items-center justify-center h-[200px] rounded-2xl bg-canvas/60 shadow-[inset_0_0_0_1px_var(--color-line)]">
                  {step.art}
                </div>
                <div className="mt-7 text-[14px] font-medium text-accent-ink">{step.eyebrow}</div>
                <h3 className="title-md m-0 mt-1.5 text-[28px]">{step.title}</h3>
                <p className="mt-2 mb-0 text-[15px] text-ink-2 leading-relaxed">{step.body}</p>
              </>
            ) : (
              <>
                <div className="text-[14px] font-medium text-accent-ink">Last step</div>
                <h3 className="title-md m-0 mt-1.5 text-[28px]">Who are you today?</h3>
                <p className="mt-2 mb-5 text-[15px] text-ink-2">You can switch at any time from the top bar.</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {([['class', Users, 'I teach a class', 'See every student ranked, with reasons, and start check-in calls.'],
                    ['student', GraduationCap, "I'm a student", 'See only your own courses, the busy weeks ahead and a plan.']] as const)
                    .map(([v, Icon, title, text]) => (
                      <button key={v} onClick={() => finish(v)}
                        className="group text-left p-5 rounded-2xl bg-fill border-0 cursor-pointer text-ink shadow-[0_0_0_1px_var(--color-line-strong)] transition-[box-shadow,background-color,transform] duration-200 hover:bg-fill-2 hover:shadow-[0_0_0_1px_var(--color-accent)] active:scale-[0.98]">
                        <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-[rgb(0_113_227/0.14)] text-accent-ink"><Icon size={20} /></span>
                        <div className="mt-4 font-semibold text-[16px]">{title}</div>
                        <div className="mt-1 text-[13px] text-ink-3 leading-snug">{text}</div>
                      </button>
                    ))}
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-between mt-6">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Tour steps">
          {Array.from({ length: last + 1 }, (_, n) => (
            <button key={n} role="tab" aria-selected={n === i} aria-label={`Step ${n + 1}`} onClick={() => go(n)}
              className="relative w-2 h-2 rounded-full border-0 cursor-pointer p-0 transition-colors duration-200 before:absolute before:-inset-2 before:content-['']"
              style={{ background: n === i ? 'var(--color-accent)' : n < i ? 'var(--color-ink-4)' : 'var(--color-fill-2)' }} />
          ))}
        </div>
        <div className="flex gap-2">
          {i > 0 && <button className="btn btn-ghost" onClick={() => go(i - 1)}><ArrowLeft size={16} /> Back</button>}
          {i < last
            ? <button className="btn btn-primary" onClick={() => go(i + 1)}>{i === 0 ? 'Show me' : 'Next'} <ArrowRight size={16} /></button>
            : <button className="btn btn-secondary" onClick={() => finish()}>Just look around</button>}
        </div>
      </div>
    </Modal>
  )
}

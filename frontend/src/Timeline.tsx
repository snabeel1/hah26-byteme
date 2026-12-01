import { motion, useReducedMotion } from 'motion/react'
import type { Clash } from './api'
import { EASE_OUT, fmtDate } from './lib'

const DAY = 86400000
const t = (iso: string) => new Date(iso + 'T00:00:00').getTime()

const kindOf = (name: string): 'exam' | 'quiz' | 'other' =>
  /end-sem|midsem|compre/i.test(name) ? 'exam' : /quiz/i.test(name) ? 'quiz' : 'other'

/**
 * A heavy window drawn as a strip of days, with each evaluation pinned to its date.
 * Makes "4 exams in 9 days" something you can see at a glance.
 */
export function ClashTimeline({ clash, tone = 'high' }: { clash: Clash; tone?: 'high' | 'watch' }) {
  const reduce = useReducedMotion()
  const start = t(clash.window_start) - DAY
  const end = t(clash.window_end) + DAY
  const days = Math.round((end - start) / DAY)
  const x = (iso: string) => ((t(iso) - start) / (end - start)) * 100
  const color = tone === 'high' ? 'var(--color-high)' : 'var(--color-watch)'
  const events = [...clash.events].sort((a, b) => a.date.localeCompare(b.date))

  return (
    <div className="relative h-[108px] mx-3" role="img"
      aria-label={`${clash.label}: ${events.map(e => `${e.course} ${e.name} on ${fmtDate(e.date)}`).join(', ')}`}>
      {/* the window itself */}
      <div className="absolute left-0 right-0 top-[28px] h-1.5 rounded-full bg-fill-2" />
      <motion.div className="absolute top-[28px] h-1.5 rounded-full origin-left"
        style={{
          left: `${x(clash.window_start)}%`, width: `${x(clash.window_end) - x(clash.window_start)}%`,
          background: `color-mix(in oklab, ${color} 55%, transparent)`,
        }}
        initial={{ scaleX: reduce ? 1 : 0 }} animate={{ scaleX: 1 }}
        transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.1 }} />

      {/* day ticks */}
      {Array.from({ length: days + 1 }, (_, i) => (
        <span key={i} className="absolute top-[38px] w-px h-1.5 bg-line-strong" style={{ left: `${(i / days) * 100}%` }} />
      ))}

      {events.map((e, i) => {
        const below = i % 2 === 1
        const k = kindOf(e.name)
        return (
          <motion.div key={e.course + e.name} className="absolute -translate-x-1/2 flex flex-col items-center"
            style={{ left: `${x(e.date)}%`, top: 0 }}
            initial={{ opacity: 0, y: reduce ? 0 : -6 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT, delay: 0.25 + i * 0.07 }}>
            <span className="num h-4 leading-4 text-[11px] font-semibold text-ink-2 whitespace-nowrap">{e.weight_pct}%</span>
            <span className="mt-2 w-3.5 h-3.5 rounded-full shadow-[0_0_0_3px_var(--color-surface)]"
              style={{ background: k === 'exam' ? color : 'var(--color-accent)' }} />
            <span className={`text-[11.5px] font-medium text-ink whitespace-nowrap ${below ? 'mt-[34px]' : 'mt-3'}`}>
              {e.course.replace(' F', ' ')}
            </span>
            <span className="num text-[10.5px] text-ink-3 whitespace-nowrap">{fmtDate(e.date)}</span>
          </motion.div>
        )
      })}
    </div>
  )
}

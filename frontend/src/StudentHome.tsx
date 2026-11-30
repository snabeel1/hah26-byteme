import { useEffect, useState } from 'react'
import { CalendarDays, Sparkles } from 'lucide-react'
import { api, type CalendarEvent, type Clash, type GradeForecast, type MarksAtStake, type StudentView } from './api'
import { Section, TIER_COLOR } from './ui'
import { Advocate, Checkin, Forecast, Marks, MidsemCard, WhatIf, tierOf } from './StudentDetail'
import { fmtDate } from './Dashboard'

/** The student's own dashboard: only their data, written to "you". */
export function StudentHome({ id, course, asOf, demoMode, defaultPhoneHint, onCourse }: {
  id: string; course: string; asOf: string; demoMode: boolean; defaultPhoneHint: string | null
  onCourse: (c: string) => void
}) {
  const [sv, setSv] = useState<StudentView | null>(null)
  const [marks, setMarks] = useState<MarksAtStake | null>(null)
  const [forecast, setForecast] = useState<GradeForecast | null>(null)
  const [cal, setCal] = useState<{ clashes: Clash[]; events: CalendarEvent[] } | null>(null)

  useEffect(() => { api.clashes().then(setCal) }, [])
  useEffect(() => {
    setSv(null)
    api.student(id).then(setSv)
  }, [id])
  useEffect(() => {
    api.marks(id, course).then(setMarks).catch(() => setMarks(null))
    api.forecast(id, course).then(setForecast)
  }, [id, course])

  if (!sv || !cal) return <div className="p-8" style={{ color: 'var(--text-muted)' }}>Loading your dashboard…</div>
  const c = sv.courses[course]
  const titles = Object.fromEntries(cal.events.map(e => [e.course, e.title]))
  const ahead = cal.events.filter(e => e.date > asOf)
  const left = forecast ? forecast.remaining_weight_pct : null

  return (
    <div className="max-w-6xl mx-auto px-6 pb-16 fade-up">
      {/* hero */}
      <div className="card p-6 mt-6" style={{
        background: 'linear-gradient(120deg, color-mix(in oklab, var(--series-1) 22%, var(--surface-1)), var(--surface-1) 60%)',
      }}>
        <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--series-1)' }}>Your dashboard · only you can see this</div>
        <h1 className="m-0 mt-1 text-3xl font-bold">Hi {sv.name}.</h1>
        <p className="mt-2 mb-4 text-[15px]" style={{ color: 'var(--text-secondary)' }}>
          Your midsems are marked. {left !== null && <><b style={{ color: 'var(--text-primary)' }}>{left}% of your {course} grade</b> is still to play for, </>}
          and here is a plan for the weeks that are left.
        </p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(sv.courses).map(([code, cd]) => {
            const mid = cd.graded.find(g => g.kind === 'midsem')
            const t = tierOf(cd.risk)
            const on = code === course
            return (
              <button key={code} onClick={() => onCourse(code)} className="text-left p-3 rounded-xl cursor-pointer"
                style={{
                  background: on ? 'var(--surface-2)' : 'color-mix(in oklab, var(--surface-0) 70%, transparent)',
                  border: on ? `1px solid ${TIER_COLOR[t]}` : '1px solid var(--border)', color: 'var(--text-primary)',
                }}>
                <div className="font-bold">{code}</div>
                <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{titles[code]}</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold tabular-nums" style={{ color: TIER_COLOR[t] }}>{Math.round(cd.risk * 100)}%</span>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>chance of a poor finish</span>
                </div>
                {mid && <div className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>Midsem {mid.score}/{mid.out_of}</div>}
              </button>
            )
          })}
        </div>
      </div>

      {/* weeks ahead across all courses */}
      <WeeksAhead events={ahead} clashes={cal.clashes} />

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
        <MidsemCard c={c} title={`What your ${course} midsem tells us`} />
        <WhatIf id={id} course={course} baseRisk={c.risk} baseRange={c.score_range}
          graded={c.graded.find(g => g.kind === 'midsem') ?? c.graded[0]} />
        {marks && <Marks marks={marks} />}
        {forecast && <Forecast f={forecast} />}
        <Advocate id={id} course={course} audience="student" />
        <Checkin id={id} course={course} demoMode={demoMode} defaultPhoneHint={defaultPhoneHint}
          existing={sv.checkin} audience="student" />
      </div>
    </div>
  )
}

const KIND_COLOR = (name: string) =>
  name.startsWith('End-sem') ? 'var(--status-critical)'
    : name.toLowerCase().startsWith('quiz') ? 'var(--status-warning)'
      : 'var(--series-1)'

function WeeksAhead({ events, clashes }: { events: CalendarEvent[]; clashes: Clash[] }) {
  if (!events.length) return null
  const windows = [...clashes].sort((a, b) => a.window_start.localeCompare(b.window_start))
  const inWindow = new Set(windows.flatMap(w => w.events.map(e => e.course + e.name)))
  const loose = events.filter(e => !inWindow.has(e.course + e.name))
  return (
    <div className="mt-4">
      <Section title="Your weeks ahead, across all your courses" right={<CalendarDays size={15} style={{ color: 'var(--series-1)' }} />}>
        <div className="grid md:grid-cols-2 gap-3">
          {windows.map(w => {
            const col = KIND_COLOR(w.events[0].name)
            return (
              <div key={w.window_start} className="rounded-xl p-3"
                style={{ background: `color-mix(in oklab, ${col} 10%, var(--surface-1))`, border: `1px solid color-mix(in oklab, ${col} 45%, transparent)` }}>
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <span className="font-bold" style={{ color: col }}>{w.label}</span>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>{fmtDate(w.window_start)} – {fmtDate(w.window_end)}</span>
                </div>
                {w.events.map(e => (
                  <div key={e.course + e.name} className="flex items-center gap-3 py-1 text-sm" style={{ borderTop: '1px solid #2a2a28' }}>
                    <span className="tabular-nums font-semibold" style={{ width: 56, color: 'var(--text-primary)' }}>{fmtDate(e.date)}</span>
                    <span className="flex-1" style={{ color: 'var(--text-secondary)' }}>{e.course} · {e.name}</span>
                    <span className="tabular-nums text-xs" style={{ color: 'var(--text-muted)' }}>{e.weight_pct}% of grade</span>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
        {loose.length > 0 && (
          <div className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
            Also coming up: {loose.map(e => `${fmtDate(e.date)} ${e.course} ${e.name}`).join(' · ')}
          </div>
        )}
        <div className="mt-3 flex items-center gap-1 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Sparkles size={12} /> These are the weeks to plan around. The cards below show where your marks are.
        </div>
      </Section>
    </div>
  )
}

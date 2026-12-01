import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Lock } from '@phosphor-icons/react'
import { api, type CalendarEvent, type Clash, type StudentView } from './api'
import { useCourseData } from './useCourseData'
import { Card, RiskRing, Skeleton, StepHeading } from './ui'
import { Advocate, Checkin, Forecast, Marks, MidsemCard, NoPapers, WhatIf } from './StudentDetail'
import { ClashTimeline } from './Timeline'
import { EASE_OUT, STUDENT_TIER_LABEL, TIER_COLOR, fmtDate, tierOf } from './lib'

/** The student's own dashboard: only their data, written to "you". */
export function StudentHome({ id, course, asOf, demoMode, defaultPhoneHint, onCourse, titles }: {
  id: string; course: string; asOf: string; demoMode: boolean; defaultPhoneHint: string | null
  onCourse: (c: string) => void; titles: Record<string, string>
}) {
  const reduce = useReducedMotion()
  const [sv, setSv] = useState<StudentView | null>(null)
  const { marks, forecast, loading } = useCourseData(id, course)
  const [cal, setCal] = useState<{ clashes: Clash[]; events: CalendarEvent[] } | null>(null)

  useEffect(() => { api.clashes().then(setCal).catch(() => setCal({ clashes: [], events: [] })) }, [])
  useEffect(() => { setSv(null); api.student(id).then(setSv) }, [id])

  if (!sv || !cal) return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12 pt-10">
      <Skeleton className="h-5 w-56" /><Skeleton className="h-14 w-72 mt-3" /><Skeleton className="h-5 w-[32rem] max-w-full mt-4" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-8">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[132px] rounded-2xl" />)}</div>
    </div>
  )

  const c = sv.courses[course]
  const ahead = cal.events.filter(e => e.date > asOf)
  const midsem = c.graded.find(g => g.kind === 'midsem') ?? c.graded[0]
  const first = sv.name.split(' ')[0]
  const steps = ahead.length > 0 ? 4 : 3

  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12 pb-8">
      {/* hero */}
      <motion.div className="pt-12 sm:pt-16" initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE_OUT }}>
        <div className="text-[13px] font-medium text-ink-3 flex items-center gap-1.5"><Lock size={11} /> Your dashboard · only you can see this</div>
        <h1 className="title-xl m-0 mt-4">Hi {first}.</h1>
        <p className="m-0 mt-6 max-w-[58ch] text-[18px] text-ink-3 leading-relaxed">
          Your midsems are marked.{' '}
          {forecast && <>In {forecast.course}, <b className="text-ink font-semibold">{forecast.remaining_weight_pct}% of your grade is still to play for</b>. </>}
          Here's where you stand, the busy weeks ahead, and a plan for the time that's left.
        </p>
      </motion.div>

      {/* courses at a glance */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mt-12" role="tablist" aria-label="Your courses">
        {Object.entries(sv.courses).map(([code, cd], i) => {
          const t = tierOf(cd.risk)
          const on = code === course
          const mid = cd.graded.find(g => g.kind === 'midsem')
          return (
            <motion.button key={code} role="tab" aria-selected={on} onClick={() => onCourse(code)}
              className="relative text-left p-5 rounded-[22px] border-0 cursor-pointer text-ink bg-surface shadow-[var(--shadow-card)] transition-shadow duration-200 hover:shadow-[var(--shadow-raised)]"
              initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT, delay: 0.08 + i * 0.05 }}>
              <span aria-hidden className={`absolute inset-0 rounded-[22px] pointer-events-none shadow-[inset_0_0_0_2px_var(--color-accent),0_8px_28px_-8px_rgb(0_113_227/0.35)] transition-opacity duration-200 ${on ? 'opacity-100' : 'opacity-0'}`} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[17px] font-semibold tracking-[-0.015em]">{code}</div>
                  <div className="text-[13.5px] text-ink-3 truncate">{titles[code] ?? ''}</div>
                </div>
                <RiskRing risk={cd.risk} tier={t} size={64} stroke={7} />
              </div>
              <div className="mt-4 flex items-center gap-1.5 text-[13px] text-ink-2">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: TIER_COLOR[t] }} />
                {STUDENT_TIER_LABEL[t]}{mid && <span className="text-ink-3"> · midsem {mid.score}/{mid.out_of}</span>}
              </div>
            </motion.button>
          )
        })}
      </div>
      <p className="m-0 mt-4 text-[13.5px] text-ink-3">The ring is your chance of a poor finish in each course, if nothing changes. Pick a course to see its details below.</p>

      <StepHeading n={1} of={steps} title={`Where you stand in ${course}`} hint="What your midsem says, and which end-sem topics matter most." />
      <div className={`grid lg:grid-cols-2 gap-4 transition-opacity duration-200 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        <MidsemCard c={c} audience="student" />
        {marks === undefined ? <Skeleton className="min-h-[420px] rounded-[22px]" /> : marks ? <Marks marks={marks} audience="student" /> : <NoPapers course={course} />}
      </div>

      {ahead.length > 0 && (
        <>
          <StepHeading n={2} of={steps} title="The busy weeks ahead" hint="Across all your courses, so nothing sneaks up on you." />
          <WeeksAhead events={ahead} clashes={cal.clashes} />
        </>
      )}

      <StepHeading n={ahead.length > 0 ? 3 : 2} of={steps} title="Make a plan" hint="Try a plan and see what grade is still within reach." />
      <div className={`grid lg:grid-cols-2 gap-4 transition-opacity duration-200 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        <WhatIf id={id} course={course} baseRisk={c.risk} baseRange={c.score_range} graded={midsem} audience="student" />
        {forecast === undefined ? <Skeleton className="min-h-[420px] rounded-[22px]" /> : forecast && <Forecast f={forecast} audience="student" />}
      </div>

      <StepHeading n={ahead.length > 0 ? 4 : 3} of={steps} title="Get help" hint="Private, optional, and you stay in control." />
      <div className="grid lg:grid-cols-2 gap-4">
        <Checkin key={course} id={id} course={course} demoMode={demoMode} defaultPhoneHint={defaultPhoneHint}
          existing={sv.checkin && (!sv.checkin.course || sv.checkin.course === course) ? sv.checkin : null} audience="student" />
        <Advocate id={id} course={course} audience="student" />
      </div>
    </div>
  )
}

function WeeksAhead({ events, clashes }: { events: CalendarEvent[]; clashes: Clash[] }) {
  const windows = [...clashes].sort((a, b) => a.window_start.localeCompare(b.window_start))
  const inWindow = new Set(windows.flatMap(w => w.events.map(e => e.course + e.name)))
  const loose = events.filter(e => !inWindow.has(e.course + e.name))
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {windows.map((w, i) => {
        const exams = /end-sem|midsem|compre/i.test(w.events[0].name)
        return (
          <Card key={w.window_start} delay={i * 0.05}
            title={w.label} hint={`${fmtDate(w.window_start)} – ${fmtDate(w.window_end)} · each worth ${w.weight_range} of its course grade`}>
            <ClashTimeline clash={w} tone={exams ? 'high' : 'watch'} />
            <ul className="m-0 p-0 list-none">
              {[...w.events].sort((a, b) => a.date.localeCompare(b.date)).map(e => (
                <li key={e.course + e.name} className="grid grid-cols-[64px_1fr_auto] gap-3 py-2 text-[13px] shadow-[inset_0_1px_0_var(--color-line)]">
                  <span className="num font-semibold">{fmtDate(e.date)}</span>
                  <span className="text-ink-2 truncate">{e.course} · {e.name}</span>
                  <span className="num text-ink-3">{e.weight_pct}%</span>
                </li>
              ))}
            </ul>
          </Card>
        )
      })}
      {loose.length > 0 && (
        <p className="lg:col-span-2 m-0 text-[12.5px] text-ink-3">
          Also coming up: {loose.map(e => `${fmtDate(e.date)} ${e.course} ${e.name}`).join(' · ')}
        </p>
      )}
    </div>
  )
}

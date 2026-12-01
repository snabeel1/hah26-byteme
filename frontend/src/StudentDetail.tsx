import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, CheckCircle, CaretDown, Copy, Envelope, GraduationCap, PhoneCall, PhoneSlash, PhoneOutgoing, Target, TrendDown } from '@phosphor-icons/react'
import {
  api, type CheckinResult, type CourseDetail, type GradeForecast, type MarksAtStake,
  type StudentView, type WhatIfResult,
} from './api'
import { Avatar, Card, CountUp, Pill, RangeBar, RiskRing, Skeleton, Sparkline, StepHeading, TierBadge } from './ui'
import { useCourseData } from './useCourseData'
import { EASE_OUT, REASON_LABEL, TIER_COLOR, pct, tierOf } from './lib'
import { AfterCall, AgreedForStudent } from './AfterCall'

type Audience = 'staff' | 'student'

/* ═════════════════════════════════════════════ professor's view of one student */

export function StudentDetail({ id, course, demoMode, defaultPhoneHint, onBack, onOpenStudentView, onCourse, titles }: {
  id: string; course: string; demoMode: boolean; defaultPhoneHint: string | null; onBack: () => void
  onOpenStudentView?: () => void; onCourse: (c: string) => void; titles: Record<string, string>
}) {
  const reduce = useReducedMotion()
  const [sv, setSv] = useState<StudentView | null>(null)
  const { marks, forecast, loading } = useCourseData(id, course)

  const [call, setCall] = useState<CheckinResult | null>(null)

  useEffect(() => { api.student(id).then(setSv) }, [id])
  useEffect(() => { setCall(sv?.checkin && (!sv.checkin.course || sv.checkin.course === course) ? sv.checkin : null) }, [sv, course])

  if (!sv) return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12 pt-8">
      <Skeleton className="h-8 w-32" /><Skeleton className="h-[180px] mt-5 rounded-2xl" />
      <div className="grid md:grid-cols-2 gap-4 mt-12"><Skeleton className="h-[360px] rounded-2xl" /><Skeleton className="h-[360px] rounded-2xl" /></div>
    </div>
  )
  const c = sv.courses[course]
  const tier = tierOf(c.risk)
  const midsem = c.graded.find(g => g.kind === 'midsem') ?? c.graded[0]

  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12 pb-8">
      <button onClick={onBack} className="btn btn-ghost btn-sm mt-6 -ml-3"><ArrowLeft size={16} /> Back to class</button>

      {/* profile */}
      <motion.section className="card mt-4 p-7 sm:p-9 relative overflow-hidden"
        initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE_OUT }}>
        <div className="relative flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <Avatar name={sv.name} size={72} />
            <div className="min-w-0">
              <div className="text-[14px] font-medium text-ink-3">{course}{titles[course] ? ` · ${titles[course]}` : ''}</div>
              <h1 className="title-lg m-0 mt-1">{sv.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <TierBadge tier={tier} />
                {midsem && <Pill>Midsem {midsem.score}/{midsem.out_of}</Pill>}
                {call && <Pill tone="ok"><PhoneCall size={12} /> Checked in</Pill>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <div className="flex flex-col items-center">
              <RiskRing risk={c.risk} tier={tier} size={128} stroke={13} caption="risk" />
              <span className="mt-1.5 text-[11.5px] text-ink-3 text-center max-w-[130px] leading-tight">chance of a poor final result</span>
            </div>
          </div>
        </div>

        <div className="relative mt-6 pt-5 shadow-[inset_0_1px_0_var(--color-line)] flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-ink-3 mr-1">All {sv.name}'s courses:</span>
          {Object.entries(sv.courses).map(([code, cd]) => {
            const t = tierOf(cd.risk)
            const on = code === course
            return (
              <button key={code} onClick={() => onCourse(code)} aria-current={on ? 'true' : undefined}
                className={`inline-flex items-center gap-2 h-8 px-3 rounded-lg border-0 cursor-pointer text-[12.5px] transition-colors duration-150 ${on ? 'bg-fill-2 text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]' : 'bg-fill text-ink-2 hover:bg-fill-2'}`}>
                <span className="w-2 h-2 rounded-full" style={{ background: TIER_COLOR[t] }} />
                <span className="font-medium">{code}</span>
                <span className="num text-ink-3">{pct(cd.risk)}%</span>
              </button>
            )
          })}
          {onOpenStudentView && (
            <button onClick={onOpenStudentView} className="btn btn-secondary btn-sm sm:ml-auto">
              <GraduationCap size={15} /> See what {sv.name} sees
            </button>
          )}
        </div>
      </motion.section>

      <StepHeading n={1} of={3} title="Why they're flagged" hint="What the midsem and the weeks so far are saying." />
      <div className={`grid lg:grid-cols-2 gap-4 transition-opacity duration-200 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        <MidsemCard c={c} audience="staff" />
        {marks === undefined ? <Skeleton className="min-h-[420px] rounded-[22px]" /> : marks ? <Marks marks={marks} audience="staff" /> : <NoPapers course={course} />}
      </div>

      <StepHeading n={2} of={3} title="What could change it" hint="Try a plan and see the risk move. Two thirds of the grade is still open." />
      <div className={`grid lg:grid-cols-2 gap-4 transition-opacity duration-200 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
        <WhatIf id={id} course={course} baseRisk={c.risk} baseRange={c.score_range} graded={midsem} audience="staff" />
        {forecast === undefined ? <Skeleton className="min-h-[420px] rounded-[22px]" /> : forecast && <Forecast f={forecast} audience="staff" />}
      </div>

      <StepHeading n={3} of={3} title="Reach out" hint="Support first. Nothing is sent or scheduled without the student's say." />
      <div className="grid lg:grid-cols-2 gap-4">
        <Checkin key={course} id={id} course={course} demoMode={demoMode} defaultPhoneHint={defaultPhoneHint} existing={call}
          audience="staff" onResult={setCall} />
        <Advocate id={id} course={course} audience="staff" />
      </div>
      {call?.followup && (
        <AfterCall id={id} name={sv.name} result={call}
          onChange={f => setCall(c => (c ? { ...c, followup: f } : c))} />
      )}
    </div>
  )
}

export function NoPapers({ course }: { course: string }) {
  return (
    <Card title="End-sem marks at stake" hint="Which topics are worth the most in the end-sem exam.">
      <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-ink-3">
        <Target size={28} className="text-ink-4" />
        <p className="m-0 mt-3 max-w-[300px] text-[13px]">No past end-sem papers for {course} yet, so there's nothing to weigh topics against. Add one and this card fills in.</p>
      </div>
    </Card>
  )
}

/* ═════════════════════════════════════════════ 1 · what the midsem says */

export function MidsemCard({ c, audience }: { c: CourseDetail; audience: Audience }) {
  const you = audience === 'student'
  const reduce = useReducedMotion()
  const topics = [...(c.midsem_by_topic ?? [])].sort((a, b) => a.marks / a.out_of - b.marks / b.out_of)
  return (
    <Card title={you ? 'What your midsem tells you' : 'What the midsem tells us'}
      hint={you ? 'Where the marks went, topic by topic, and how your weeks have gone.' : 'The reasons behind the score, weakest topic first.'}
      info={you ? 'These come from your own marks, attendance and hand-ins so far. Nothing else is used.' : "Reasons come straight from the model's inputs: midsem marks per topic, the other scores so far, attendance and its trend, and missed or late work."}>
      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {c.reasons.map((r, i) => (
          <motion.li key={r} className="flex items-start gap-3 text-[13.5px] text-ink-2 leading-snug"
            initial={{ opacity: 0, x: reduce ? 0 : -6 }} animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT, delay: 0.1 + i * 0.05 }}>
            <span className="mt-0.5 flex items-center justify-center w-5 h-5 rounded-md bg-fill text-[11px] num font-semibold text-ink-3 shrink-0 shadow-[inset_0_0_0_1px_var(--color-line)]">{i + 1}</span>
            {r}
          </motion.li>
        ))}
      </ul>

      {topics.length > 0 && (
        <div className="mt-6">
          <div className="text-[13px] font-medium text-ink-3 mb-3">Midsem marks by topic</div>
          <div className="flex flex-col gap-2.5">
            {topics.map((t, i) => {
              const p = t.marks / t.out_of
              const tone = p < 0.45 ? 'var(--color-high)' : p < 0.6 ? 'var(--color-watch)' : 'var(--color-accent)'
              return (
                <div key={t.topic} className="grid grid-cols-[minmax(0,170px)_1fr_auto] items-center gap-3 text-[12.5px]">
                  <span className="truncate text-ink-2" title={t.topic}>{t.topic}</span>
                  <div className="h-2 rounded-full bg-fill-2 overflow-hidden">
                    <motion.div className="h-full w-full rounded-full origin-left" style={{ background: tone }}
                      initial={{ scaleX: reduce ? p : 0 }} animate={{ scaleX: p }}
                      transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.15 + i * 0.05 }} />
                  </div>
                  <span className="num text-ink w-[74px] text-right">
                    {t.marks}/{t.out_of}{p < 0.45 && <span className="ml-1 text-[11px] text-high">weak</span>}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="mt-6 pt-5 shadow-[inset_0_1px_0_var(--color-line)] grid sm:grid-cols-2 gap-5">
        <div>
          <div className="text-[13px] font-medium text-ink-3 mb-2 flex items-center gap-1.5"><TrendDown size={12} /> Attendance by week</div>
          <Sparkline values={c.attendance_weekly} w={230} label="attendance by week" />
        </div>
        <div>
          <div className="text-[13px] font-medium text-ink-3 mb-2">Predicted avg on the rest</div>
          <RangeBar range={c.score_range} w={230} />
          <div className="text-[11.5px] text-ink-3 -mt-0.5">Most likely {c.score_range[1]}, probably {c.score_range[0]}–{c.score_range[2]}</div>
        </div>
      </div>
    </Card>
  )
}

/* ═════════════════════════════════════════════ 2 · what-if */

export function WhatIf({ id, course, baseRisk, baseRange, graded, audience }: {
  id: string; course: string; baseRisk: number; baseRange: [number, number, number]
  graded?: { name: string; out_of: number; score: number }; audience: Audience
}) {
  const you = audience === 'student'
  const [att, setAtt] = useState(80)
  const [quiz, setQuiz] = useState(60)
  const [onTime, setOnTime] = useState(true)
  const [lms, setLms] = useState(1.0)
  const [res, setRes] = useState<WhatIfResult | null>(null)
  const timer = useRef<number>(0)

  useEffect(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      api.whatif(id, { course, future_attendance_pct: att, next_quiz_pct: quiz, submissions_on_time: onTime, lms_activity: lms })
        .then(setRes).catch(() => {})
    }, 160)
    return () => window.clearTimeout(timer.current)
  }, [id, course, att, quiz, onTime, lms])

  const after = res?.risk_after ?? baseRisk
  const range = res?.range_after ?? baseRange
  const delta = pct(after) - pct(baseRisk)

  return (
    <Card title="What-if planner"
      hint={you ? 'Drag the sliders to try a plan for the next three weeks.' : 'Try a plan for the next three weeks and watch the risk move.'}
      info={you ? 'Every change re-runs the prediction live with your numbers. Nothing here is pre-baked.' : 'Every change re-runs the same risk model live, against the whole class. Nothing here is pre-baked.'}>
      <div className="flex flex-col gap-5">
        <Slider label={you ? 'Classes you attend' : 'Classes attended'} value={att} display={`${att}%`} onChange={setAtt} />
        <Slider label="Next quiz or lab score" value={quiz} display={`${Math.round(quiz)}%`} onChange={setQuiz} />
        <Slider label="Time on the course website" value={lms * 50} display={`×${lms.toFixed(1)}`}
          onChange={v => setLms(Math.round(v / 5) / 10)} />
        <button type="button" onClick={() => setOnTime(v => !v)} aria-pressed={onTime}
          className="flex items-center justify-between gap-3 w-full p-0 bg-transparent border-0 cursor-pointer text-left text-[13.5px] text-ink-2">
          Hand in the next three tutorials on time
          <span className="switch" data-on={onTime} />
        </button>
      </div>

      <div className="mt-6 p-4 rounded-xl bg-canvas/50 shadow-[inset_0_0_0_1px_var(--color-line)] flex flex-wrap items-center gap-x-5 gap-y-4">
        <div>
          <div className="text-[13px] font-medium text-ink-3">Now</div>
          <div className="num text-[26px] font-semibold text-ink-3 leading-tight">{pct(baseRisk)}%</div>
        </div>
        <ArrowRight size={18} className="text-ink-4" />
        <div>
          <div className="text-[13px] font-medium text-ink-3">With this plan</div>
          <div className="flex items-baseline gap-2">
            <span className="text-[34px] font-semibold leading-tight" style={{ color: 'var(--color-ink)' }}>
              <CountUp value={pct(after)} duration={0.45} />%
            </span>
            {delta !== 0 && (
              <Pill tone={delta < 0 ? 'ok' : 'high'} className="num">{delta < 0 ? '' : '+'}{delta} pts</Pill>
            )}
          </div>
        </div>
        <div className="sm:ml-auto">
          <div className="text-[13px] font-medium text-ink-3 mb-0.5">Predicted avg, rest</div>
          <RangeBar range={range} w={190} />
        </div>
      </div>
      <p className="m-0 mt-3 text-[12px] text-ink-3">
        {graded ? <>The midsem ({graded.score}/{graded.out_of}) is done. </> : null}{you ? 'The % is your chance of a poor finish. Lower is better.' : 'Risk is the chance of a poor final result.'}
      </p>
    </Card>
  )
}

function Slider({ label, value, display, onChange }:
  { label: string; value: number; display: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-1.5 text-[13.5px]">
        <span className="text-ink-2">{label}</span>
        <span className="num font-semibold text-ink">{display}</span>
      </div>
      <input type="range" min={0} max={100} value={value} onChange={e => onChange(Number(e.target.value))}
        className="slider" style={{ ['--p' as string]: value }} />
    </label>
  )
}

/* ═════════════════════════════════════════════ 1 · marks at stake */

export function Marks({ marks, audience }: { marks: MarksAtStake; audience: Audience }) {
  const you = audience === 'student'
  const reduce = useReducedMotion()
  const ranked = marks.topics.filter(t => t.marks_at_stake !== null)
  const max = Math.max(...ranked.map(t => t.marks_at_stake!), 1)
  return (
    <Card title="End-sem marks at stake"
      hint={you ? 'Topics worth the most in the end-sem, where your scores say you could lose marks.' : 'Topics worth the most in the end-sem, where this student could lose marks.'}
      info={<>How often each topic came up in past end-sem papers × {you ? 'your' : 'the student\'s'} own midsem or tutorial score on it. Based on {marks.based_on.join(', ')}.</>}>
      <div className="flex items-baseline gap-2">
        <span className="text-[44px] font-semibold leading-none tracking-[-0.02em] text-ink"><CountUp value={Math.round(marks.at_stake_total)} /></span>
        <span className="text-[13.5px] text-ink-2">of {marks.compre_total_marks} end-sem marks {you ? 'you can still win on topics already taught' : 'at risk on topics already taught'}</span>
      </div>

      <div className="mt-5 flex flex-col gap-3.5">
        {ranked.slice(0, 5).map((t, i) => (
          <div key={t.topic}>
            <div className="flex justify-between gap-3 text-[13px] mb-1.5">
              <span className="text-ink-2 truncate">{t.topic}</span>
              <span className="num font-semibold text-ink shrink-0">{t.marks_at_stake} marks</span>
            </div>
            <div className="h-1.5 rounded-full bg-fill-2 overflow-hidden">
              <motion.div className="h-full w-full rounded-full origin-left bg-accent"
                initial={{ scaleX: reduce ? t.marks_at_stake! / max : 0 }} animate={{ scaleX: t.marks_at_stake! / max }}
                transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.1 + i * 0.06 }} />
            </div>
            <div className="text-[11.5px] mt-1 text-ink-3">
              {t.avg_share_pct}% of past papers · {you ? 'your' : 'their'} {t.assessed_in === 'midsem' ? 'midsem' : 'tutorial'} score {pct(t.proficiency ?? 0)}%
            </div>
          </div>
        ))}
      </div>

      {marks.still_to_learn.length > 0 && (
        <div className="mt-5 p-4 rounded-xl bg-fill shadow-[inset_0_0_0_1px_var(--color-line)]">
          <div className="text-[13.5px]">
            <b className="font-semibold">{Math.round(marks.still_to_learn_marks)} more marks</b>
            <span className="text-ink-2"> ({Math.round(marks.still_to_learn_share_pct)}% of past papers) are on topics taught after the midsem:</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {marks.still_to_learn.map(t => <Pill key={t.topic}>{t.topic} · {Math.round(t.avg_share_pct)}%</Pill>)}
          </div>
        </div>
      )}
    </Card>
  )
}

/* ═════════════════════════════════════════════ 2 · grade forecaster */

const STATUS_TONE: Record<string, 'ok' | 'watch' | 'high' | 'neutral'> = {
  'on track': 'ok', stretch: 'watch', 'big jump': 'high', 'out of reach': 'neutral',
}

export function Forecast({ f, audience }: { f: GradeForecast; audience: Audience }) {
  const you = audience === 'student'
  const reduce = useReducedMotion()
  const done = f.completed_weight_pct
  return (
    <Card title="Grade forecaster"
      hint={you ? 'The average you need on the rest for each grade, next to what you are predicted to get.' : 'Average needed on the remaining work for each grade, against the prediction.'}
      info={<>BITS grades on a curve, so bands are estimates. {f.method_note}</>}>
      {/* how much of the grade is decided */}
      <div className="flex items-baseline justify-between text-[12.5px] mb-2">
        <span className="text-ink-2"><b className="num text-ink font-semibold">{done}%</b> of the grade decided</span>
        <span className="text-ink-2"><b className="num text-ink font-semibold">{f.remaining_weight_pct}%</b> still to play for</span>
      </div>
      <div className="flex gap-0.5 h-2.5">
        <motion.div className="h-full rounded-l-full bg-ink-4 origin-left" style={{ width: `${done}%` }}
          initial={{ scaleX: reduce ? 1 : 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, ease: EASE_OUT }} />
        <motion.div className="h-full rounded-r-full bg-accent origin-left" style={{ width: `${100 - done}%` }}
          initial={{ scaleX: reduce ? 1 : 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, ease: EASE_OUT, delay: 0.35 }} />
      </div>
      <div className="mt-2 text-[12px] text-ink-3 leading-snug">
        Still to come: {f.remaining.map(r => r.name).join(', ')}
        {f.predicted_remaining_pct && <> · predicted average on those: <b className="num text-ink font-semibold">{f.predicted_remaining_pct[1]}%</b></>}
      </div>

      <div className="mt-5 grid grid-cols-[44px_1fr_auto] gap-x-3 text-[12.5px] font-medium text-ink-3 pb-2">
        <span>Grade</span><span>Needed avg on the rest</span><span>Verdict</span>
      </div>
      <div className="flex flex-col">
        {f.bands.map((b, i) => (
          <motion.div key={b.grade} className="grid grid-cols-[44px_1fr_auto] gap-x-3 items-center py-2 shadow-[inset_0_1px_0_var(--color-line)]"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, delay: 0.2 + i * 0.03 }}>
            <span className={`flex items-center justify-center w-8 h-8 rounded-lg text-[13px] font-semibold ${b.reachable ? 'bg-fill-2 text-ink' : 'bg-fill text-ink-4'}`}>{b.grade}</span>
            <span className={`num text-[14px] ${b.reachable ? 'text-ink' : 'text-ink-4'}`}>
              {b.reachable ? `${b.needed_avg_pct_remaining}%` : 'not reachable'}
            </span>
            {b.status ? <Pill tone={STATUS_TONE[b.status] ?? 'neutral'}>{b.status}</Pill> : <span />}
          </motion.div>
        ))}
        <div className="grid grid-cols-[44px_1fr_auto] gap-x-3 items-center py-2.5 shadow-[inset_0_1px_0_var(--color-line)]">
          <span className="flex items-center justify-center w-8 h-8 rounded-lg text-[11px] font-semibold bg-[rgb(224_49_91/0.14)] text-high">NC</span>
          <span className="text-[13px] text-ink-2">Fail line: stay above <b className="num text-ink font-semibold">{f.nc_floor_avg_pct_remaining}%</b></span>
          <span />
        </div>
      </div>
    </Card>
  )
}

/** Card footer: pinned to the bottom so actions line up across cards in a row; button, then a short note. */
function CardActions({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="mt-auto pt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
      {children}
      {note && <span className="text-[13px] text-ink-3">{note}</span>}
    </div>
  )
}

/* ═════════════════════════════════════════════ 3 · AI check-in call */

const PHONE_KEY = 'midsem-radar.call-number'
function loadPhone(): string {
  try { return localStorage.getItem(PHONE_KEY) ?? '' } catch { return '' }
}

export function Checkin({ id, course, demoMode, defaultPhoneHint, existing, audience, onResult }: {
  id: string; course: string; demoMode: boolean; defaultPhoneHint: string | null
  existing: CheckinResult | null; audience: Audience; onResult?: (r: CheckinResult) => void
}) {
  const you = audience === 'student'
  const reduce = useReducedMotion()
  const [state, setState] = useState<'idle' | 'ringing' | 'done' | 'failed'>(existing ? 'done' : 'idle')
  const [result, setResult] = useState<CheckinResult | null>(existing)
  useEffect(() => { if (existing) { setResult(existing); setState(s => (s === 'ringing' ? s : 'done')) } }, [existing])
  const [showTranscript, setShowTranscript] = useState(false)
  const [phone, setPhone] = useState(loadPhone)
  const [calling, setCalling] = useState('')
  const [error, setError] = useState('')
  const [secs, setSecs] = useState(0)
  const poll = useRef<number>(0)
  const clock = useRef<number>(0)

  const stop = () => { window.clearInterval(poll.current); window.clearInterval(clock.current) }

  const start = async () => {
    setError('')
    try { localStorage.setItem(PHONE_KEY, phone.trim()) } catch { /* private mode */ }
    setState('ringing'); setSecs(0)
    clock.current = window.setInterval(() => setSecs(s => s + 1), 1000)
    try {
      const r = await api.checkinStart(id, course, phone)
      setCalling(r.to ?? '')
      poll.current = window.setInterval(async () => {
        try {
          const r = await api.checkinResult(id)
          if (r.status === 'done' && r.result) { stop(); setResult(r.result); setState('done'); onResult?.(r.result) }
          else if (r.status === 'failed') { stop(); setError('The call did not connect.'); setState('failed') }
        } catch { /* keep polling */ }
      }, 2000)
    } catch (e) {
      stop()
      setError(e instanceof Error ? e.message : 'Call failed')
      setState('failed')
    }
  }
  useEffect(() => stop, [])

  const numberField = (
    <label className="block">
      <span className="block text-[13.5px] font-medium text-ink-2 mb-2">{you ? 'Your phone number' : 'Number to call'}{demoMode && <span className="font-normal text-ink-3"> (optional in demo mode)</span>}</span>
      <input type="tel" inputMode="tel" autoComplete="off" value={phone} className="field num"
        onChange={e => setPhone(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') start() }}
        placeholder={defaultPhoneHint ? `Leave blank for ${defaultPhoneHint}` : '+971 50 123 4567'} />
    </label>
  )
  const mmss = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`

  return (
    <Card title={you ? 'Talk it through' : 'AI check-in call'}
      hint={you ? 'A short, private call from your course team\'s assistant.' : 'A short, optional call that finds the reason behind the numbers.'}
      info={you ? 'A voice assistant from your course team asks how things are going and lines up help. Only you and your course team see what was agreed.' : 'An ElevenLabs voice agent asks how things are going, sorts the reason (overload, topic gap, health, personal, other) and suggests the right help. It is framed as support, never a score.'}
      right={you ? undefined : demoMode ? <Pill tone="watch">Demo</Pill> : <Pill tone="ok">Live</Pill>}>
      <AnimatePresence mode="wait" initial={false}>
        {(state === 'idle' || state === 'failed') && (
          <motion.div key="idle" className="flex-1 flex flex-col"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {state === 'failed' && (
              <div className="mb-4 flex items-start gap-2.5 p-3 rounded-xl text-[13px] text-ink-2 bg-[rgb(224_49_91/0.1)] shadow-[inset_0_0_0_1px_rgb(224_49_91/0.35)]">
                <PhoneSlash size={15} className="text-high mt-0.5 shrink-0" /> {error || 'Call failed.'}
              </div>
            )}
            <ol className="m-0 mb-6 p-0 list-none flex flex-col gap-3 text-[14.5px] leading-[22px] text-ink-2">
              {(you
                ? ['It asks how the course is going for you', 'You say what is getting in the way', 'It lines up the right help: a TA slot, a tutor, a counsellor or an extension']
                : ['Asks how the course is going', 'Finds the reason: overload, a topic gap, health, personal', 'Suggests the right help and logs it here']
              ).map((s, i) => (
                <li key={s} className="grid grid-cols-[22px_1fr] gap-3">
                  <span className="flex items-center justify-center w-[22px] h-[22px] rounded-full text-[12px] leading-none num font-semibold text-accent-ink bg-accent-soft">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
            {numberField}
            <CardActions note={demoMode ? 'Demo mode: no phone will ring.' : 'Takes about two minutes.'}>
              <button onClick={start} className="btn btn-primary h-11 px-6 text-[15px]">
                <PhoneOutgoing size={17} weight="bold" /> {state === 'failed' ? 'Try again' : you ? 'Call me now' : 'Start check-in call'}
              </button>
            </CardActions>
          </motion.div>
        )}

        {state === 'ringing' && (
          <motion.div key="ringing" className="flex-1 flex flex-col items-center justify-center text-center py-6"
            initial={{ opacity: 0, scale: reduce ? 1 : 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: EASE_OUT }}>
            <span className="relative flex items-center justify-center w-20 h-20">
              <span className="ring-out absolute inset-0 rounded-full bg-[rgb(0_113_227/0.35)]" />
              <span className="ring-out absolute inset-0 rounded-full bg-[rgb(0_113_227/0.35)]" style={{ animationDelay: '0.7s' }} />
              <span className="relative flex items-center justify-center w-16 h-16 rounded-full bg-accent text-white shadow-[0_8px_30px_rgb(0_113_227/0.45)]">
                <PhoneCall size={24} />
              </span>
            </span>
            <div className="mt-5 font-semibold text-[16px]">Calling{calling ? ` ${calling}` : ''}…</div>
            <div className="num text-[13px] text-ink-3 mt-0.5">{mmss}</div>
            <div className="flex items-center gap-[3px] h-7 mt-4" aria-hidden>
              {Array.from({ length: 18 }, (_, i) => (
                <span key={i} className="wave-bar w-[3px] h-full rounded-full bg-accent-ink/70"
                  style={{ animationDelay: `${(i * 0.13) % 1.1}s`, animationDuration: `${0.8 + ((i * 7) % 5) / 10}s` }} />
              ))}
            </div>
            <p className="m-0 mt-4 text-[12.5px] text-ink-3 max-w-[300px]">
              {demoMode ? 'Demo mode: no phone rings. A recorded result arrives in a few seconds.' : 'Live call in progress. Put it on speaker.'}
            </p>
          </motion.div>
        )}

        {state === 'done' && result && (
          <motion.div key="done" initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}>
            {you ? (
              result.followup
                ? <AgreedForStudent f={result.followup} />
                : <p className="m-0 text-[14.5px] text-ink-2 leading-relaxed">Thanks for talking to us. Your course team will be in touch with the help you asked for.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] text-ink-3">Reason found:</span>
                  <Pill tone="accent">{REASON_LABEL[result.reason_category] ?? result.reason_category}</Pill>
                  {(result.secondary ?? []).map(s => <Pill key={s}>+ {REASON_LABEL[s] ?? s}</Pill>)}
                  {result.urgent && <Pill tone="high">Urgent · escalated</Pill>}
                </div>
                <p className="mt-3 mb-4 text-[14px] text-ink-2 leading-relaxed">{result.summary}</p>
                <div className="flex items-start gap-3 p-4 rounded-xl bg-[rgb(14_156_110/0.1)] shadow-[inset_0_0_0_1px_rgb(14_156_110/0.35)]">
                  <CheckCircle size={18} className="text-ok mt-0.5 shrink-0" />
                  <div className="text-[13.5px] flex-1">
                    {result.followup ? (
                      <>
                        <div className="font-semibold text-ink">What happens next</div>
                        <div className="text-ink-2 mt-0.5">{result.followup.actions.length} things to do, with dates and who does each.</div>
                        <button className="btn btn-link btn-sm px-0 mt-1"
                          onClick={() => document.getElementById('after-call')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })}>
                          Open the follow-up plan <ArrowRight size={13} weight="bold" />
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold text-ink">Suggested next step</div>
                        <div className="text-ink-2 mt-0.5">{result.next_action}</div>
                      </>
                    )}
                  </div>
                </div>
              </>
            )}

            {result.transcript && result.transcript.length > 0 && (
              <>
                <button onClick={() => setShowTranscript(v => !v)} aria-expanded={showTranscript} className="btn btn-ghost btn-sm mt-3 -ml-3">
                  <CaretDown size={15} className="transition-transform duration-200" style={{ transform: showTranscript ? 'rotate(180deg)' : undefined }} />
                  {showTranscript ? 'Hide' : 'Read'} {you ? 'what we said' : 'the call transcript'}
                </button>
                <AnimatePresence initial={false}>
                  {showTranscript && (
                    <motion.div className="overflow-hidden" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: EASE_OUT }}>
                      <div className="mt-2 flex flex-col gap-2 max-h-60 overflow-auto scroll-thin pr-1">
                        {result.transcript.map((t, i) => (
                          <div key={i} className={`max-w-[85%] px-3 py-2 rounded-2xl text-[12.5px] leading-snug ${t.role === 'agent' ? 'self-start bg-fill text-ink-2 rounded-bl-md' : 'self-end bg-[rgb(0_113_227/0.18)] text-ink rounded-br-md'}`}>
                            {t.text}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            )}
            <button onClick={() => { setState('idle'); setShowTranscript(false) }} className="btn btn-secondary btn-sm mt-4">
              <PhoneOutgoing size={14} /> Call again
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

/* ═════════════════════════════════════════════ 3 · Self-Advocate */

export function Advocate({ id, course, audience }: { id: string; course: string; audience: Audience }) {
  const you = audience === 'student'
  const reduce = useReducedMotion()
  const [draft, setDraft] = useState('')
  const [method, setMethod] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState('')

  const gen = async () => {
    setBusy(true); setErr('')
    try {
      const r = await api.advocate(id, course)
      setDraft(r.draft); setMethod(r.method)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not draft the email') }
    finally { setBusy(false) }
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(draft); setCopied(true); window.setTimeout(() => setCopied(false), 1600) } catch { /* no clipboard */ }
  }

  return (
    <Card title="Self-Advocate"
      hint={you ? 'A polite email asking your professor for a little flexibility.' : 'Drafts a polite, evidence-backed request for flexibility.'}
      info={you ? 'It uses the exam dates from the official handouts as evidence. You edit it and send it yourself; nothing goes out automatically.' : 'It uses the clash dates from the official handouts as evidence. The student edits it and sends it themselves; nothing goes out automatically.'}>
      {!draft ? (
        <div className="flex-1 flex flex-col">
          <div className="flex-1 flex flex-col p-5 rounded-2xl bg-fill" aria-label="Preview of the email">
            <div className="flex items-baseline gap-2 pb-3 shadow-[0_1px_0_var(--color-line)] text-[14px] min-w-0">
              <span className="text-ink-3 shrink-0">Subject</span>
              <span className="text-ink font-medium truncate">Request about the end-sem exam week</span>
            </div>
            <p className="m-0 mt-3 text-[14px] text-ink-2 leading-relaxed">Dear Professor,</p>
            <p className="m-0 mt-1 text-[14px] text-ink-3 leading-relaxed line-clamp-2">
              I am writing about the evaluation schedule in the handouts. I have four end-sem exams within nine days, and I would like to ask about some flexibility.
            </p>
            <div className="mt-auto pt-4 flex flex-col gap-2" aria-hidden>
              <span className="h-2 w-[88%] rounded-full bg-fill-2" /><span className="h-2 w-[72%] rounded-full bg-fill-2" /><span className="h-2 w-[54%] rounded-full bg-fill-2" />
            </div>
          </div>
          {err && <p className="m-0 mt-3 text-[13px] text-high">{err}</p>}
          <CardActions note={you ? 'You review it and send it yourself.' : 'The student reviews and sends it.'}>
            <button onClick={gen} disabled={busy} className="btn btn-primary h-11 px-6 text-[15px]">
              {busy ? <><span className="typing-dot" /><span className="typing-dot" style={{ animationDelay: '.15s' }} /><span className="typing-dot" style={{ animationDelay: '.3s' }} /> Drafting</> : <><Envelope size={17} weight="bold" /> Draft the email</>}
            </button>
          </CardActions>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE_OUT }}>
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={12} aria-label="Email draft"
            className="field h-auto py-3 text-[13px] leading-relaxed resize-y scroll-thin" />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] text-ink-3">Drafted by {method}. Edit freely before sending.</span>
            <button className="btn btn-primary btn-sm" onClick={copy}>
              {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy email</>}
            </button>
          </div>
        </motion.div>
      )}
    </Card>
  )
}

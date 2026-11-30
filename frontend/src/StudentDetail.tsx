import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, CheckCircle2, Clock, FileWarning, GraduationCap, Mail,
  PhoneCall, PhoneOutgoing, Sparkles, Target,
} from 'lucide-react'
import {
  api, type CheckinResult, type CourseDetail, type GradeForecast, type MarksAtStake,
  type StudentView, type WhatIfResult,
} from './api'
import { RangeBar, Section, Sparkline, TierChip, TIER_COLOR } from './ui'

const REASON_LABEL: Record<string, string> = {
  overload: 'Overload', topic_gap: 'Topic gap', health: 'Health', personal: 'Personal', other: 'Other',
}

export function tierOf(risk: number): 'high' | 'watch' | 'ok' {
  return risk >= 0.7 ? 'high' : risk >= 0.3 ? 'watch' : 'ok'
}

export function StudentDetail({ id, course, demoMode, defaultPhoneHint, onBack, onOpenStudentView }:
  { id: string; course: string; demoMode: boolean; defaultPhoneHint: string | null; onBack: () => void
    onOpenStudentView?: () => void }) {
  const [sv, setSv] = useState<StudentView | null>(null)
  const [marks, setMarks] = useState<MarksAtStake | null>(null)
  const [forecast, setForecast] = useState<GradeForecast | null>(null)

  useEffect(() => {
    api.student(id).then(setSv)
    api.marks(id, course).then(setMarks).catch(() => setMarks(null))
    api.forecast(id, course).then(setForecast)
  }, [id, course])

  if (!sv) return <div className="p-8" style={{ color: 'var(--text-muted)' }}>Loading…</div>
  const c = sv.courses[course]
  const tier = tierOf(c.risk)

  return (
    <div className="max-w-6xl mx-auto px-6 pb-16">
      <button onClick={onBack} className="flex items-center gap-2 mt-5 mb-3 cursor-pointer text-sm"
        style={{ color: 'var(--text-secondary)', background: 'none', border: 'none' }}>
        <ArrowLeft size={16} /> Back to class
      </button>

      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="m-0 text-2xl font-bold">{sv.name}</h1>
          <div className="mt-1 flex items-center gap-3">
            <TierChip tier={tier} />
            <span style={{ color: 'var(--text-muted)' }}>{course} · risk of a poor final result {Math.round(c.risk * 100)}%</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenStudentView && (
            <button onClick={onOpenStudentView} className="cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold"
              style={{ background: 'color-mix(in oklab, var(--series-1) 18%, var(--surface-2))', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
              <GraduationCap size={15} /> See {sv.name}'s own dashboard
            </button>
          )}
          {Object.entries(sv.courses).map(([code, cd]) => (
            <span key={code} className="chip" style={{
              background: 'var(--surface-2)',
              color: TIER_COLOR[tierOf(cd.risk)],
              outline: code === course ? '1px solid var(--border)' : 'none',
            }}>
              {code.replace(' F', ' ')} {Math.round(cd.risk * 100)}%
            </span>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 mt-5">
        <MidsemCard c={c} title="What the midsem tells us" />

        <WhatIf id={id} course={course} baseRisk={c.risk} baseRange={c.score_range}
          graded={c.graded.find(g => g.kind === 'midsem') ?? c.graded[0]} />
        <Checkin id={id} course={course} demoMode={demoMode} defaultPhoneHint={defaultPhoneHint} existing={sv.checkin} />
        <Advocate id={id} course={course} />
        {marks && <Marks marks={marks} />}
        {forecast && <Forecast f={forecast} />}
      </div>
    </div>
  )
}

/* ------------------------------------------------ why: midsem marks, attendance, prediction */
export function MidsemCard({ c, title }: { c: CourseDetail; title: string }) {
  return (
    <Section title={title}>
      <ul className="m-0 pl-0 list-none flex flex-col gap-2">
        {c.reasons.map(r => (
          <li key={r} className="flex items-start gap-2" style={{ color: 'var(--text-secondary)' }}>
            <FileWarning size={15} style={{ color: 'var(--status-warning)', marginTop: 2, flexShrink: 0 }} /> {r}
          </li>
        ))}
      </ul>
      <MidsemTopics topics={c.midsem_by_topic} />
      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <div className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>Attendance by week</div>
          <Sparkline values={c.attendance_weekly} />
        </div>
        <div>
          <div className="text-xs mb-1 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>Predicted avg, rest of course</div>
          <RangeBar range={c.score_range} />
        </div>
      </div>
    </Section>
  )
}

/* ------------------------------------------------ what-if simulator */
export function WhatIf({ id, course, baseRisk, baseRange, graded }: {
  id: string; course: string; baseRisk: number
  baseRange: [number, number, number]
  graded: { name: string; out_of: number; score: number }
}) {
  const [att, setAtt] = useState(80)
  const [quiz, setQuiz] = useState(60)
  const [onTime, setOnTime] = useState(true)
  const [lms, setLms] = useState(1.0)
  const [res, setRes] = useState<WhatIfResult | null>(null)
  const timer = useRef<number>(0)

  useEffect(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      api.whatif(id, {
        course, future_attendance_pct: att, next_quiz_pct: quiz,
        submissions_on_time: onTime, lms_activity: lms,
      }).then(setRes)
    }, 180)
    return () => window.clearTimeout(timer.current)
  }, [id, course, att, quiz, onTime, lms])

  const after = res?.risk_after ?? baseRisk
  const range = res?.range_after ?? baseRange
  return (
    <Section title="What-if simulator" right={<Sparkles size={15} style={{ color: 'var(--series-1)' }} />}>
      <div className="flex flex-col gap-3">
        <Slider label={`Attend ${att}% of classes for the next three weeks`} value={att} min={0} max={100} onChange={setAtt} />
        <Slider label={`Next quiz or lab: ${Math.round(quiz)}%`} value={quiz} min={0} max={100} onChange={setQuiz} />
        <Slider label={`Time on the course website ×${lms.toFixed(1)}`} value={lms * 50} min={0} max={100}
          onChange={v => setLms(Math.round(v / 5) / 10)} />
        <label className="flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
          <input type="checkbox" checked={onTime} onChange={e => setOnTime(e.target.checked)} />
          Submit the next three tutorials on time
        </label>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="text-center">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>now</div>
          <div className="text-2xl font-bold tabular-nums" style={{ color: TIER_COLOR[tierOf2(baseRisk)] }}>
            {Math.round(baseRisk * 100)}%
          </div>
        </div>
        <div className="flex-1 h-px" style={{ background: 'var(--surface-3)' }} />
        <div className="text-center">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>with this plan</div>
          <div className="text-3xl font-bold tabular-nums" style={{ color: TIER_COLOR[tierOf2(after)], transition: 'color .3s' }}>
            {Math.round(after * 100)}%
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>predicted avg, rest</div>
          <RangeBar range={range} w={170} />
        </div>
      </div>
      <div className="mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        Re-scored live by the same model, against the whole class. The midsem ({graded.score}/{graded.out_of}) is done; the rest is still open.
      </div>
    </Section>
  )
}

const STATUS_COLOR: Record<string, string> = {
  'on track': 'var(--status-good)', stretch: 'var(--status-warning)',
  'big jump': 'var(--status-serious)', 'out of reach': 'var(--text-muted)',
}

/** Midsem marks per topic: thin bars, weakest first, so the weak topics are obvious. */
export function MidsemTopics({ topics }: { topics: { topic: string; marks: number; out_of: number }[] }) {
  if (!topics?.length) return null
  const sorted = [...topics].sort((a, b) => a.marks / a.out_of - b.marks / b.out_of)
  return (
    <div className="mt-4">
      <div className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>Midsem marks by topic</div>
      <div className="flex flex-col gap-1.5">
        {sorted.map(t => {
          const pct = t.marks / t.out_of
          return (
            <div key={t.topic} className="flex items-center gap-2 text-xs" title={`${t.marks}/${t.out_of}`}>
              <span className="truncate" style={{ width: 150, color: 'var(--text-secondary)' }}>{t.topic}</span>
              <div className="flex-1" style={{ height: 6, borderRadius: 4, background: 'var(--surface-3)' }}>
                <div style={{ width: `${pct * 100}%`, height: 6, borderRadius: 4,
                  background: pct < 0.45 ? 'var(--status-critical)' : pct < 0.6 ? 'var(--status-warning)' : 'var(--series-1)' }} />
              </div>
              <span className="tabular-nums" style={{ width: 52, textAlign: 'right', color: 'var(--text-primary)' }}>{t.marks}/{t.out_of}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function tierOf2(r: number) { return r >= 0.7 ? 'high' as const : r >= 0.3 ? 'watch' as const : 'ok' as const }

function Slider({ label, value, min, max, onChange }:
  { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="mb-1" style={{ color: 'var(--text-secondary)' }}>{label}</div>
      <input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} />
    </label>
  )
}

/* ------------------------------------------------ AI check-in call */
const PHONE_KEY = 'midsem-radar.call-number'

function loadPhone(): string {
  try { return localStorage.getItem(PHONE_KEY) ?? '' } catch { return '' }
}

export function Checkin({ id, course, demoMode, defaultPhoneHint, existing, audience = 'staff' }:
  { id: string; course: string; demoMode: boolean; defaultPhoneHint: string | null; existing: CheckinResult | null
    audience?: 'staff' | 'student' }) {
  const forStudent = audience === 'student'
  const [state, setState] = useState<'idle' | 'ringing' | 'done' | 'failed'>(existing ? 'done' : 'idle')
  const [result, setResult] = useState<CheckinResult | null>(existing)
  const [showTranscript, setShowTranscript] = useState(false)
  const [phone, setPhone] = useState(loadPhone)
  const [calling, setCalling] = useState('')
  const [error, setError] = useState('')
  const poll = useRef<number>(0)

  const start = async () => {
    setError('')
    try { localStorage.setItem(PHONE_KEY, phone.trim()) } catch { /* private mode */ }
    setState('ringing')
    try {
      const r = await api.checkinStart(id, course, phone)
      setCalling(r.to ?? '')
      poll.current = window.setInterval(async () => {
        const r = await api.checkinResult(id)
        if (r.status === 'done' && r.result) {
          window.clearInterval(poll.current)
          setResult(r.result); setState('done')
        } else if (r.status === 'failed') {
          window.clearInterval(poll.current)
          setState('failed')
        }
      }, 2000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Call failed')
      setState('failed')
    }
  }
  useEffect(() => () => window.clearInterval(poll.current), [])

  const numberField = (
    <label className="block mb-3">
      <div className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>{forStudent ? 'Your phone number' : 'Number to call'}</div>
      <input type="tel" inputMode="tel" autoComplete="off" value={phone}
        onChange={e => setPhone(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') start() }}
        placeholder={defaultPhoneHint ? `Blank = default (${defaultPhoneHint})` : '+971 50 123 4567'}
        className="w-full px-3 py-2 rounded-xl text-sm outline-none tabular-nums"
        style={{ background: 'var(--surface-0)', color: 'var(--text-primary)', border: '1px solid var(--border)' }} />
    </label>
  )

  return (
    <Section title={forStudent ? 'Talk it through' : 'AI check-in call'}
      right={demoMode
        ? <span className="chip" style={{ background: 'var(--surface-2)', color: 'var(--status-warning)' }}>DEMO MODE</span>
        : <span className="chip" style={{ background: 'var(--surface-2)', color: 'var(--series-3)' }}>LIVE</span>}>
      {state === 'idle' && (
        <>
          <p className="mt-0" style={{ color: 'var(--text-secondary)' }}>
            {forStudent
              ? <>Get a short, private call from your course team's assistant. Tell it what's getting in the way,
                  and it lines up the right help: a TA slot, a tutor, a counsellor or an extension request.</>
              : <>Places a short, optional phone call. The agent asks how things are going, finds the
                  <em> reason</em> behind the numbers, and offers the right help. Framed as support, never a score.</>}
          </p>
          {numberField}
          <button onClick={start} className="cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold"
            style={{ background: 'var(--series-1)', color: '#fff', border: 'none' }}>
            <PhoneOutgoing size={16} /> {forStudent ? 'Call me now' : 'Check in with a call'}
          </button>
        </>
      )}
      {state === 'ringing' && (
        <div className="flex items-center gap-4 py-4">
          <span className="relative flex">
            <span className="ringing absolute inline-flex h-10 w-10 rounded-full" style={{ background: 'var(--series-1)' }} />
            <span className="relative inline-flex items-center justify-center h-10 w-10 rounded-full" style={{ background: 'var(--series-1)' }}>
              <PhoneCall size={18} color="#fff" />
            </span>
          </span>
          <div>
            <div className="font-semibold">Calling{calling ? ` ${calling}` : ''}…</div>
            <div style={{ color: 'var(--text-muted)' }}>{demoMode ? 'Demo mode: no real call, seeded result incoming' : 'Live call in progress — take it on speaker'}</div>
          </div>
        </div>
      )}
      {state === 'failed' && (
        <div>
          <div className="mb-3 text-sm" style={{ color: 'var(--status-critical)' }}>{error || 'Call failed.'}</div>
          {numberField}
          <button onClick={start} className="cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold"
            style={{ background: 'var(--series-1)', color: '#fff', border: 'none' }}>
            <PhoneOutgoing size={16} /> Try again
          </button>
        </div>
      )}
      {state === 'done' && result && (
        <div className="fade-up">
          <div className="flex flex-wrap gap-2">
          <span className="chip" style={{ background: 'color-mix(in oklab, var(--series-2) 20%, var(--surface-2))', color: 'var(--text-primary)' }}>
              {REASON_LABEL[result.reason_category] ?? result.reason_category}
            </span>
            {(result.secondary ?? []).map(s => (
              <span key={s} className="chip" style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}>
                + {REASON_LABEL[s] ?? s}
              </span>
            ))}
            {result.urgent && <span className="chip" style={{ background: 'var(--status-critical)', color: '#fff' }}>URGENT — escalated</span>}
          </div>
          <p style={{ color: 'var(--text-secondary)' }}>{result.summary}</p>
          <div className="flex items-start gap-2 p-3 rounded-lg" style={{ background: 'var(--surface-2)' }}>
            <CheckCircle2 size={16} style={{ color: 'var(--status-good)', marginTop: 2, flexShrink: 0 }} />
            <div><span className="font-semibold">Suggested next step:</span> <span style={{ color: 'var(--text-secondary)' }}>{result.next_action}</span></div>
          </div>
          {result.transcript && result.transcript.length > 0 && (
            <button onClick={() => setShowTranscript(v => !v)} className="mt-2 cursor-pointer text-xs underline"
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)' }}>
              {showTranscript ? 'Hide transcript' : 'Show transcript'}
            </button>
          )}
          {showTranscript && (
            <div className="mt-2 flex flex-col gap-1.5 max-h-44 overflow-auto pr-1">
              {result.transcript!.map((t, i) => (
                <div key={i} className="text-xs p-2 rounded-lg"
                  style={{
                    background: t.role === 'agent' ? 'var(--surface-2)' : 'color-mix(in oklab, var(--series-1) 14%, var(--surface-2))',
                    color: 'var(--text-secondary)', alignSelf: t.role === 'agent' ? 'flex-start' : 'flex-end', maxWidth: '85%',
                  }}>
                  {t.text}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Section>
  )
}

/* ------------------------------------------------ Self-Advocate */
export function Advocate({ id, course, audience = 'staff' }: { id: string; course: string; audience?: 'staff' | 'student' }) {
  const [draft, setDraft] = useState('')
  const [method, setMethod] = useState('')
  const [busy, setBusy] = useState(false)
  const gen = async () => {
    setBusy(true)
    const r = await api.advocate(id, course)
    setDraft(r.draft); setMethod(r.method); setBusy(false)
  }
  return (
    <Section title="Self-Advocate" right={<Mail size={15} style={{ color: 'var(--series-1)' }} />}>
      {!draft ? (
        <>
          <p className="mt-0" style={{ color: 'var(--text-secondary)' }}>
            {audience === 'student'
              ? <>Writes a polite email to your professor asking for a little flexibility, with the clash dates as
                  evidence. You edit it and send it yourself; nothing goes out automatically.</>
              : <>Drafts a polite, evidence-backed extension or make-up request from the clash data.
                  The student reviews and sends it; nothing goes out automatically.</>}
          </p>
          <button onClick={gen} disabled={busy} className="cursor-pointer px-4 py-2.5 rounded-xl font-semibold"
            style={{ background: 'var(--surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
            {busy ? 'Drafting…' : 'Draft the request'}
          </button>
        </>
      ) : (
        <div className="fade-up">
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={11}
            className="w-full p-3 rounded-lg text-[12.5px] leading-relaxed"
            style={{ background: 'var(--surface-0)', color: 'var(--text-secondary)', border: '1px solid var(--border)', resize: 'vertical', fontFamily: 'inherit' }} />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Drafted by {method} · review before sending</span>
            <button className="cursor-pointer px-3 py-1.5 rounded-lg text-sm font-semibold"
              style={{ background: 'var(--series-1)', color: '#fff', border: 'none' }}
              onClick={() => navigator.clipboard.writeText(draft)}>
              Copy to clipboard
            </button>
          </div>
        </div>
      )}
    </Section>
  )
}

/* ------------------------------------------------ Marks at Stake */
export function Marks({ marks }: { marks: MarksAtStake }) {
  const ranked = marks.topics.filter(t => t.marks_at_stake !== null)
  const max = Math.max(...ranked.map(t => t.marks_at_stake!), 1)
  return (
    <Section title="End-sem exam marks at stake" right={<Target size={15} style={{ color: 'var(--series-2)' }} />}>
      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-3xl font-bold tabular-nums" style={{ color: 'var(--series-2)' }}>{Math.round(marks.at_stake_total)}</span>
        <span style={{ color: 'var(--text-secondary)' }}>of {marks.compre_total_marks} end-sem exam marks at stake on topics already taught</span>
      </div>
      <div className="flex flex-col gap-2.5">
        {ranked.slice(0, 5).map(t => (
          <div key={t.topic}>
            <div className="flex justify-between text-xs mb-1">
              <span style={{ color: 'var(--text-secondary)' }}>{t.topic}</span>
              <span className="tabular-nums font-semibold">{t.marks_at_stake} marks</span>
            </div>
            <div style={{ height: 8, borderRadius: 4, background: 'var(--surface-3)' }}>
              <div style={{
                width: `${(t.marks_at_stake! / max) * 100}%`, height: 8, borderRadius: 4,
                background: 'var(--series-2)',
              }} />
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {t.avg_share_pct}% of past end-sem exams · your {t.assessed_in === 'midsem' ? 'midsem' : 'tutorial'} score {Math.round((t.proficiency ?? 0) * 100)}%
            </div>
          </div>
        ))}
      </div>
      {marks.still_to_learn.length > 0 && (
        <div className="mt-3 p-3 rounded-lg" style={{ background: 'var(--surface-2)' }}>
          <div className="text-sm"><b>Still to come: {Math.round(marks.still_to_learn_marks)} marks</b>
            <span style={{ color: 'var(--text-secondary)' }}> ({Math.round(marks.still_to_learn_share_pct)}% of past end-sem exams) on topics taught after the midsem:</span>
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {marks.still_to_learn.map(t => `${t.topic} (${Math.round(t.avg_share_pct)}%)`).join(' · ')}
          </div>
        </div>
      )}
      <div className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
        Weightage in past end-sem exams ({marks.based_on.join(', ')}) × this student's own midsem and tutorial scores per topic, out of {marks.compre_total_marks}.
      </div>
    </Section>
  )
}

/* ------------------------------------------------ Grade forecaster */
export function Forecast({ f }: { f: GradeForecast }) {
  return (
    <Section title="Grade forecaster" right={<GraduationCap size={15} style={{ color: 'var(--series-3)' }} />}>
      <div className="flex items-start gap-2 mb-3" style={{ color: 'var(--text-secondary)' }}>
        <Clock size={14} style={{ marginTop: 3, flexShrink: 0 }} />
        <span>
          {f.completed_weight_pct}% of the grade done · {f.remaining_weight_pct}% still to play for
          ({f.remaining.map(r => r.name).join(', ')}){f.predicted_remaining_pct && <> · predicted avg on the rest: <b style={{ color: 'var(--text-primary)' }}>{f.predicted_remaining_pct[1]}%</b></>}
        </span>
      </div>
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr style={{ color: 'var(--text-muted)', fontSize: 11, textTransform: 'uppercase' }}>
            <th className="text-left py-1 font-semibold">Grade band*</th>
            <th className="text-right py-1 font-semibold">Needed avg on the rest</th>
            <th className="text-right py-1 font-semibold">vs predicted</th>
          </tr>
        </thead>
        <tbody>
          {f.bands.map(b => (
            <tr key={b.grade} style={{ borderTop: '1px solid #262624' }}>
              <td className="py-1.5 font-semibold">{b.grade}</td>
              <td className="py-1.5 text-right tabular-nums"
                style={{ color: b.reachable ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {b.reachable ? `${b.needed_avg_pct_remaining}%` : '—'}
              </td>
              <td className="py-1.5 pl-3 text-right">
                {b.status && (
                  <span className="chip" style={{ background: 'var(--surface-2)', color: STATUS_COLOR[b.status] ?? 'var(--text-muted)' }}>
                    {b.status}
                  </span>
                )}
              </td>
            </tr>
          ))}
          <tr style={{ borderTop: '1px solid #262624' }}>
            <td className="py-1.5 font-semibold" style={{ color: 'var(--status-critical)' }}>Fail line (NC)</td>
            <td className="py-1.5 text-right tabular-nums" style={{ color: 'var(--status-critical)' }}>
              stay above {f.nc_floor_avg_pct_remaining}%
            </td>
            <td />
          </tr>
        </tbody>
      </table>
      <div className="mt-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
        *{f.method_note}
      </div>
    </Section>
  )
}

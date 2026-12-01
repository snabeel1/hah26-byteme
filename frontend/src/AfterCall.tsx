import { useEffect, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import {
  ArrowRight, CaretRight, ChatCircleText, CheckCircle, Circle, Clock, Handshake, Info, Quotes, Warning,
} from '@phosphor-icons/react'
import { api, type CheckinResult, type FollowAction, type FollowUp, type InboxItem } from './api'
import { Avatar, Pill } from './ui'
import { EASE_OUT, REASON_LABEL, fmtDate, pct } from './lib'

/* ───────────────────────────────────────────── helpers */

const SHORT: Record<string, string> = {
  'MIPS ISA (programming, encoding, addressing)': 'MIPS assembly programming',
  'Pipeline data hazards & forwarding': 'Pipeline hazards',
  'Pipelining design & timing': 'Pipelining',
  'Finite automata (DFA/NFA, conversion, minimisation)': 'Finite automata',
}
const shortTopic = (t: string) => SHORT[t] ?? t.replace(/\s*\(.*?\)/, '')

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dayDiff(iso: string) {
  return Math.round((new Date(iso + 'T00:00:00').getTime() - new Date(todayIso() + 'T00:00:00').getTime()) / 86400000)
}

function dueLabel(a: FollowAction): { text: string; late: boolean } {
  if (a.status === 'done') return { text: a.done_at ? `Done ${fmtDate(a.done_at)}` : 'Done', late: false }
  if (!a.due) return { text: 'No date', late: false }
  const d = dayDiff(a.due)
  if (d < 0) return { text: `Overdue by ${-d} day${d === -1 ? '' : 's'}`, late: true }
  if (d === 0) return { text: 'Due today', late: false }
  if (d === 1) return { text: 'Due tomorrow', late: false }
  return { text: `Due ${weekday(a.due)} ${fmtDate(a.due)}`, late: false }
}

const weekday = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short' })

function calledLabel(r: CheckinResult) {
  const bits: string[] = []
  if (r.called_at) {
    const d = new Date(r.called_at)
    bits.push(`Called ${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`)
  }
  if (r.duration_secs) bits.push(`${Math.floor(r.duration_secs / 60)} min ${r.duration_secs % 60} s`)
  bits.push(r.mode === 'live' ? 'Live call' : 'Demo call')
  return bits.join(' · ')
}

function SubHead({ children }: { children: ReactNode }) {
  return <div className="text-[12.5px] font-semibold uppercase tracking-[0.04em] text-ink-3 mb-2.5">{children}</div>
}

/* ───────────────────────────────────────────── teacher: after the call */

export function AfterCall({ id, name, result, onChange }: {
  id: string; name: string; result: CheckinResult; onChange: (f: FollowUp) => void
}) {
  const reduce = useReducedMotion()
  const f = result.followup!
  const done = f.actions.filter(a => a.status === 'done').length
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')

  const update = async (a: FollowAction, body: { status?: 'todo' | 'done'; note?: string }) => {
    setBusy(a.id); setErr('')
    try { onChange(await api.updateAction(id, a.id, body)) }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save') }
    finally { setBusy('') }
  }

  return (
    <motion.section id="after-call" className="card mt-4 p-6 sm:p-8 scroll-mt-24"
      initial={{ opacity: 0, y: reduce ? 0 : 14 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -60px 0px' }} transition={{ duration: 0.55, ease: EASE_OUT }}>
      {/* headline */}
      <header className="flex flex-col md:flex-row md:items-start gap-5">
        <div className="flex-1 min-w-0">
          <p className="m-0 text-[14px] font-medium text-accent-ink">After the call</p>
          <h3 className="m-0 mt-1.5 text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] leading-tight text-ink max-w-[44ch]">{f.headline}</h3>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-ink-3 mr-1">{calledLabel(result)}</span>
            <Pill tone="accent">{REASON_LABEL[result.reason_category] ?? result.reason_category}</Pill>
            {result.urgent && <Pill tone="high">Urgent</Pill>}
          </div>
        </div>
        <Progress done={done} total={f.actions.length} />
      </header>

      <div className="mt-8 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-x-10 gap-y-8">
        {/* left: what we learned */}
        <div className="flex flex-col gap-7 min-w-0">
          <div>
            <SubHead>What {name} wants</SubHead>
            <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
              {f.student_wants.map(w => (
                <li key={w} className="flex items-start gap-2.5 text-[15px] text-ink leading-snug">
                  <ArrowRight size={14} weight="bold" className="text-accent mt-1 shrink-0" />{w.charAt(0).toUpperCase() + w.slice(1)}
                </li>
              ))}
            </ul>
          </div>

          {f.key_quote && (
            <figure className="m-0 p-4 rounded-xl bg-fill">
              <Quotes size={18} weight="fill" className="text-ink-4" />
              <blockquote className="m-0 mt-1 text-[15px] text-ink leading-relaxed">{f.key_quote}</blockquote>
              <figcaption className="mt-2 text-[12.5px] text-ink-3">{name}, on the call · mood: {f.how_they_feel.toLowerCase()}</figcaption>
            </figure>
          )}

          {f.topics.length > 0 && (
            <div>
              <SubHead>Topics, in the course's words</SubHead>
              <ul className="m-0 p-0 list-none flex flex-col gap-2.5">
                {f.topics.map(t => (
                  <li key={t.topic} className="grid grid-cols-[1fr_auto] gap-3 items-baseline text-[14px]">
                    <span className="min-w-0">
                      {t.said
                        ? <><span className="text-ink-3">said “{t.said.replace(/[.“”"]/g, '').trim()}” →</span> <b className="font-semibold text-ink">{shortTopic(t.topic)}</b></>
                        : <><b className="font-semibold text-ink">{shortTopic(t.topic)}</b> <span className="text-ink-3">· {t.source === 'assistant' ? 'raised by the assistant, not the student' : 'from the midsem data'}</span></>}
                    </span>
                    <span className="num text-[13px] text-ink-3 whitespace-nowrap">
                      {t.proficiency != null && <>{pct(t.proficiency)}% so far</>}
                      {t.endsem_marks ? <> · ~{Math.round(t.endsem_marks)} end-sem marks</> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {f.promises.length > 0 && (
            <div>
              <SubHead>Promised on the call</SubHead>
              <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                {f.promises.map(p => (
                  <li key={p} className="flex items-start gap-2.5 text-[14px] text-ink-2 leading-snug">
                    <Handshake size={16} className="text-ok mt-0.5 shrink-0" />{p}
                  </li>
                ))}
              </ul>
              <p className="m-0 mt-2 text-[12.5px] text-ink-3">The assistant said these out loud, so each one is on the to-do list.</p>
            </div>
          )}

          {f.call_notes.length > 0 && (
            <div>
              <SubHead>About the call</SubHead>
              <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                {f.call_notes.map(n => (
                  <li key={n} className="flex items-start gap-2.5 text-[13.5px] text-ink-3 leading-snug">
                    <Info size={15} className="mt-0.5 shrink-0" />{n}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.mode === 'live' && result.has_audio !== false && (
            <div>
              <SubHead>Recording</SubHead>
              <audio controls preload="none" src={api.audioUrl(id)} className="w-full h-10" />
            </div>
          )}
        </div>

        {/* right: to-do */}
        <div className="min-w-0">
          <SubHead>To do</SubHead>
          <ul className="m-0 p-0 list-none flex flex-col gap-2.5">
            {f.actions.map(a => <ActionRow key={a.id} a={a} name={name} busy={busy === a.id} onUpdate={b => update(a, b)} />)}
          </ul>
          {err && <p className="m-0 mt-2 text-[13px] text-high">{err}</p>}
          <p className="m-0 mt-4 flex items-start gap-2 text-[12.5px] text-ink-3">
            <ChatCircleText size={15} className="mt-0.5 shrink-0" />
            {name} sees each item on their own dashboard, with its status and the slot you add. Notes about the call stay with you.
          </p>
          <p className="m-0 mt-1.5 text-[11.5px] text-ink-4">Read from the transcript by {f.method}.</p>
        </div>
      </div>
    </motion.section>
  )
}

function Progress({ done, total }: { done: number; total: number }) {
  const r = 22, c = 2 * Math.PI * r
  return (
    <div className="flex items-center gap-3 shrink-0">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-fill-2)" strokeWidth="6" />
        <motion.circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-ok)" strokeWidth="6" strokeLinecap="round"
          transform="rotate(-90 28 28)" strokeDasharray={c}
          initial={false} animate={{ strokeDashoffset: c * (1 - (total ? done / total : 0)) }} transition={{ duration: 0.5, ease: EASE_OUT }} />
      </svg>
      <div>
        <div className="num text-[22px] font-semibold leading-none">{done}<span className="text-ink-3 text-[15px]"> / {total}</span></div>
        <div className="text-[12.5px] text-ink-3 mt-1">{done === total ? 'All done' : 'done'}</div>
      </div>
    </div>
  )
}

function ActionRow({ a, name, busy, onUpdate }: {
  a: FollowAction; name: string; busy: boolean; onUpdate: (b: { status?: 'todo' | 'done'; note?: string }) => void
}) {
  const done = a.status === 'done'
  const due = dueLabel(a)
  const [note, setNote] = useState(a.note)
  useEffect(() => setNote(a.note), [a.note])
  const wantsNote = a.kind === 'book_ta' || a.kind === 'follow_up'
  return (
    <li className={`rounded-xl p-4 transition-colors duration-200 ${done ? 'bg-[rgb(14_156_110/0.07)]' : 'bg-canvas/60 shadow-[inset_0_0_0_1px_var(--color-line)]'}`}>
      <div className="grid grid-cols-[28px_1fr] gap-3">
        <button onClick={() => onUpdate({ status: done ? 'todo' : 'done' })} disabled={busy}
          aria-label={done ? `Mark "${a.title}" as not done` : `Mark "${a.title}" as done`} aria-pressed={done}
          className="w-7 h-7 -mt-0.5 flex items-center justify-center rounded-full border-0 bg-transparent p-0 cursor-pointer disabled:opacity-50">
          {done ? <CheckCircle size={26} weight="fill" className="text-ok" /> : <Circle size={26} className="text-ink-4 hover:text-ink-3" />}
        </button>
        <div className="min-w-0">
          <div className={`text-[15px] font-semibold leading-snug ${done ? 'text-ink-2' : 'text-ink'}`}>{a.title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px]">
            <span className="text-ink-3">{a.owner}</span>
            <span className="text-ink-4">·</span>
            <span className={due.late ? 'text-high font-medium' : done ? 'text-ok font-medium' : 'text-ink-3'}>{due.text}</span>
          </div>
          <p className="m-0 mt-2 text-[13.5px] text-ink-2 leading-snug">{a.detail}</p>
          {wantsNote && (
            <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); onUpdate({ note, ...(note.trim() && a.kind === 'book_ta' ? { status: 'done' } : {}) }) }}>
              <input value={note} onChange={e => setNote(e.target.value)} maxLength={200}
                aria-label={a.kind === 'book_ta' ? 'Booked slot' : 'Follow-up note'}
                placeholder={a.kind === 'book_ta' ? 'Slot booked, e.g. Thu 3 Dec, 4 pm, TA room 2' : 'e.g. Called back: the TA slot helped'}
                className="field h-9 flex-1 min-w-0 text-[13.5px]" />
              <button type="submit" disabled={busy || note === a.note} className="btn btn-secondary btn-sm h-9 shrink-0">Save</button>
            </form>
          )}
          {a.note && !wantsNote && <p className="m-0 mt-2 text-[13px] text-ink-2">Note: {a.note}</p>}
          <p className="m-0 mt-2 text-[12px] text-ink-4">{name} sees: “{a.student_sees}{a.note && a.kind === 'book_ta' ? `: ${a.note}` : ''}”</p>
        </div>
      </div>
    </li>
  )
}

/* ───────────────────────────────────────────── student: what we agreed */

export function AgreedForStudent({ f }: { f: FollowUp }) {
  const reduce = useReducedMotion()
  return (
    <div>
      <p className="m-0 text-[14.5px] text-ink-2 leading-relaxed">{f.student_message}</p>
      <ul className="m-0 mt-4 p-0 list-none flex flex-col gap-2">
        {f.actions.map((a, i) => {
          const done = a.status === 'done'
          return (
            <motion.li key={a.id} className={`grid grid-cols-[22px_1fr] gap-3 p-3.5 rounded-xl ${done ? 'bg-[rgb(14_156_110/0.08)]' : 'bg-fill'}`}
              initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE_OUT, delay: i * 0.05 }}>
              {done ? <CheckCircle size={22} weight="fill" className="text-ok" /> : <Clock size={22} className="text-ink-3" />}
              <div className="min-w-0">
                <div className="text-[14.5px] font-medium text-ink leading-snug">{a.student_sees}</div>
                <div className="mt-0.5 text-[13px] text-ink-3">
                  {done
                    ? (a.note ? <span className="text-ink-2 font-medium">{a.kind === 'book_ta' ? 'Booked: ' : ''}{a.note}</span> : 'Done')
                    : <>Your course team is on it{a.due ? <>, by {weekday(a.due)} {fmtDate(a.due)}</> : null}</>}
                </div>
                {done && (a.kind === 'share_practice' || a.kind === 'study_plan') && (
                  <p className="m-0 mt-1.5 text-[13px] text-ink-2 leading-snug">{a.detail}</p>
                )}
              </div>
            </motion.li>
          )
        })}
      </ul>
    </div>
  )
}

/* ───────────────────────────────────────────── class dashboard: inbox */

export function CallsInbox({ course, onOpenStudent }: { course: string; onOpenStudent: (id: string) => void }) {
  const reduce = useReducedMotion()
  const [calls, setCalls] = useState<InboxItem[] | null>(null)
  useEffect(() => { setCalls(null); api.inbox(course).then(r => setCalls(r.calls)).catch(() => setCalls([])) }, [course])
  if (calls === null) return null
  const open = calls.reduce((n, c) => n + c.n_open, 0)

  return (
    <motion.section className="card mt-6 overflow-hidden"
      initial={{ opacity: 0, y: reduce ? 0 : 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -60px 0px' }}
      transition={{ duration: 0.6, ease: EASE_OUT }}>
      <header className="px-6 sm:px-8 pt-7 pb-5 flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[240px]">
          <h2 className="title-md m-0">After the calls</h2>
          <p className="m-0 mt-1.5 text-[15px] text-ink-3">
            {calls.length === 0
              ? 'No check-in calls yet. Open a student and start one: what they say, and what to do next, lands here.'
              : <>What each student said, and what's still to do. <span className="text-ink font-medium">{open} open {open === 1 ? 'item' : 'items'}</span> across {calls.length} {calls.length === 1 ? 'call' : 'calls'}.</>}
          </p>
        </div>
      </header>
      {calls.length > 0 && (
        <ul className="m-0 p-0 list-none">
          {calls.map(c => {
            const late = c.next?.due ? dayDiff(c.next.due) < 0 : false
            return (
              <li key={c.student_id} className="shadow-[inset_0_1px_0_var(--color-line)]">
                <button onClick={() => onOpenStudent(c.student_id)}
                  className="group w-full text-left grid grid-cols-[auto_1fr_auto] md:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_20px] gap-x-5 gap-y-2 items-center px-6 sm:px-8 py-4 border-0 bg-transparent cursor-pointer text-ink transition-colors duration-150 hover:bg-[rgb(0_0_0/0.025)]">
                  <Avatar name={c.name} size={40} />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[16px] font-semibold tracking-[-0.015em]">{c.name}</span>
                      <Pill tone="accent" className="h-6 text-[12px]">{REASON_LABEL[c.reason_category] ?? c.reason_category}</Pill>
                      {c.urgent && <Pill tone="high" className="h-6 text-[12px]"><Warning size={12} /> Urgent</Pill>}
                      {c.called_at && <span className="text-[12.5px] text-ink-3">{fmtDate(c.called_at.slice(0, 10))}</span>}
                    </span>
                    <span className="block mt-1 text-[14px] text-ink-2 leading-snug line-clamp-2">{c.headline}</span>
                  </span>
                  <span className="col-span-3 md:col-span-1 text-[13px] leading-snug">
                    {c.n_open === 0
                      ? <span className="inline-flex items-center gap-1.5 text-ok font-medium"><CheckCircle size={15} weight="fill" /> All {c.n_actions} done</span>
                      : <>
                          <span className="font-medium text-ink">{c.n_open} of {c.n_actions} to do</span>
                          {c.next && <span className={`block ${late ? 'text-high' : 'text-ink-3'}`}>Next: {c.next.title}{c.next.due ? `, ${late ? 'overdue' : `by ${fmtDate(c.next.due)}`}` : ''}</span>}
                        </>}
                  </span>
                  <CaretRight size={16} weight="bold" className="hidden md:block text-ink-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </motion.section>
  )
}

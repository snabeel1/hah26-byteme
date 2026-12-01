import { ChalkboardTeacher, ChatsCircle, ShieldCheck } from '@phosphor-icons/react'
import type { Clash, CourseDetail, MarksAtStake } from './api'
import { Card } from './ui'
import { fmtDate, pct } from './lib'

/* Cards only the course team sees. The student's own dashboard has its own, different set. */

const SHORT: Record<string, string> = {
  'MIPS ISA (programming, encoding, addressing)': 'MIPS assembly programming',
  'Finite automata (DFA/NFA, conversion, minimisation)': 'Finite automata',
}
const shortTopic = (t: string) => SHORT[t] ?? t

/** What to go over with this student (a TA slot, office hours): topics ranked by end-sem marks they can win back. */
export function TeachingFocus({ name, c, marks }: { name: string; c: CourseDetail; marks: MarksAtStake | null }) {
  const ranked = marks ? marks.topics.filter(t => t.marks_at_stake !== null).slice(0, 3) : []
  // Without past papers, fall back to the weakest topics from the midsem and tutorials
  const rows = ranked.length > 0
    ? ranked.map(t => ({ topic: t.topic, score: t.proficiency, where: t.assessed_in, marks: t.marks_at_stake }))
    : c.weak_topics.map(t => ({ topic: t.topic, score: t.proficiency, where: null as string | null, marks: null as number | null }))
  return (
    <Card title={`What to cover with ${name}`}
      hint="The topics to put on the agenda of a TA slot or office hours, most marks first."
      info={marks ? <>Ranked by end-sem marks the student could win back: how often a topic came up in past end-sem papers ({marks.based_on.join(', ')}) × the marks they lost on it so far.</> : 'Weakest topics from the midsem and tutorials.'}>
      <ol className="m-0 p-0 list-none flex flex-col gap-3">
        {rows.map((r, i) => (
          <li key={r.topic} className="grid grid-cols-[28px_1fr_auto] gap-3 items-start p-3.5 rounded-xl bg-fill">
            <span className="w-7 h-7 flex items-center justify-center rounded-full bg-surface num text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)]">{i + 1}</span>
            <span className="min-w-0">
              <span className="block text-[14.5px] font-semibold text-ink leading-snug">{shortTopic(r.topic)}</span>
              <span className="block text-[12.5px] text-ink-3 mt-0.5">
                {r.score != null ? `${pct(r.score)}% on it${r.where ? ` in the ${r.where === 'midsem' ? 'midsem' : 'tutorials'}` : ''}` : 'not assessed yet'}
              </span>
            </span>
            {r.marks != null && (
              <span className="text-right">
                <span className="block num text-[17px] font-semibold text-ink leading-none">+{Math.round(r.marks)}</span>
                <span className="block text-[11.5px] text-ink-3 mt-1">end-sem marks</span>
              </span>
            )}
          </li>
        ))}
      </ol>
      {marks && marks.still_to_learn.length > 0 && (
        <p className="m-0 mt-4 flex items-start gap-2 text-[13px] text-ink-3 leading-snug">
          <ChalkboardTeacher size={16} className="mt-0.5 shrink-0" />
          Another {Math.round(marks.still_to_learn_marks)} end-sem marks are on topics taught after the midsem
          ({marks.still_to_learn.slice(0, 2).map(t => shortTopic(t.topic)).join(', ')}). Check {name} is keeping up with these too.
        </p>
      )}
    </Card>
  )
}

/** What the voice assistant will bring up, so the teacher knows before starting a call. */
export function CallBrief({ name, c, clash }: { name: string; c: CourseDetail; clash: Clash | undefined }) {
  const reasons = c.reasons.slice(0, 2).map(r => r.replace(/\s*\([^)]*\)/g, ''))
  const weak = c.weak_topics[0]?.topic
  return (
    <Card title="Before you call" hint={`What the assistant will bring up with ${name}, and what it won't.`}>
      <div className="flex flex-col gap-5">
        <div>
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink"><ChatsCircle size={17} className="text-accent" /> It will ask about</div>
          <ul className="m-0 mt-2 pl-[25px] flex flex-col gap-1.5 text-[14px] text-ink-2 leading-snug">
            {reasons.map(r => <li key={r}>{r}</li>)}
            {weak && <li>Whether {shortTopic(weak)} has clicked yet</li>}
            {clash && <li>The heavy weeks ahead: {clash.label}, {fmtDate(clash.window_start)} to {fmtDate(clash.window_end)}</li>}
          </ul>
        </div>
        <div>
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink"><ShieldCheck size={17} className="text-ok" /> It will not</div>
          <ul className="m-0 mt-2 pl-[25px] flex flex-col gap-1.5 text-[14px] text-ink-2 leading-snug">
            <li>Mention a score, a percentage or the word "risk"</li>
            <li>Promise anything except help: a TA slot, a counsellor or help asking for an extension</li>
            <li>Keep going if {name} would rather not talk: the call is optional</li>
          </ul>
        </div>
        <p className="m-0 text-[13px] text-ink-3 leading-snug">
          When the call ends, what {name} said and a to-do list appear on this page under <b className="font-semibold text-ink-2">After the call</b>.
        </p>
      </div>
    </Card>
  )
}

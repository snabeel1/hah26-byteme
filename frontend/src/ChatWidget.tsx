import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowUp, Sparkle, X } from '@phosphor-icons/react'
import { EASE_OUT } from './lib'

type Msg = { role: 'user' | 'assistant'; content: string; method?: string }

const CLASS_PROMPTS = [
  'Who needs help first this week?',
  'What is the most common reason students are struggling?',
  'How heavy is the end-sem exam window for my class?',
]
// A course team member looking at one student: why, what to cover, what happened on the call
const STUDENT_PROMPTS = [
  'Why is this student flagged?',
  'What should the TA slot cover?',
  'What did they say on the check-in call?',
  'What is still to do after the call?',
]
// The student, on their own dashboard: never "risk", always "you"
const MY_PROMPTS = [
  'Where do I stand in this course?',
  'What should I revise first for the end-sem exam?',
  'What do I need on the rest for a B?',
  'Should I ask for an extension?',
]

/** Tiny, safe markdown: **bold**, bullet lines, paragraphs. No HTML injection. */
function Rich({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let bullets: string[] = []
  const inline = (s: string, k: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**')
        ? <b key={k + i} className="text-ink font-semibold">{part.slice(2, -2)}</b>
        : <span key={k + i}>{part}</span>)
  const flush = (key: string) => {
    if (bullets.length) {
      blocks.push(<ul key={key} className="my-1 pl-4 list-disc marker:text-ink-4">{bullets.map((b, i) => <li key={i}>{inline(b, key + i)}</li>)}</ul>)
      bullets = []
    }
  }
  text.split('\n').forEach((line, i) => {
    const m = line.match(/^\s*[-*•]\s+(.*)/)
    if (m) { bullets.push(m[1]); return }
    flush('u' + i)
    if (line.trim()) blocks.push(<p key={'p' + i} className="my-1">{inline(line, 'p' + i)}</p>)
  })
  flush('end')
  return <>{blocks}</>
}

export function ChatWidget({ course, studentId, studentName, audience = 'staff' }:
  { course: string; studentId: string | null; studentName?: string; audience?: 'staff' | 'student' }) {
  const reduce = useReducedMotion()
  const mine = audience === 'student' && !!studentId
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)

  // New context (course or student) = new conversation
  useEffect(() => { setMsgs([]) }, [course, studentId, audience])
  useEffect(() => { scroller.current?.scrollTo({ top: 1e9, behavior: reduce ? 'auto' : 'smooth' }) }, [msgs, busy, reduce])
  useEffect(() => {
    if (!open) return
    field.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const send = async (text: string) => {
    const q = text.trim()
    if (!q || busy) return
    const next: Msg[] = [...msgs, { role: 'user', content: q }]
    setMsgs(next); setInput(''); setBusy(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          course, student_id: studentId, audience: mine ? 'student' : 'staff',
          messages: next.map(m => ({ role: m.role, content: m.content })),
        }),
      })
      const data = await res.json()
      setMsgs([...next, { role: 'assistant', content: data.reply ?? 'Sorry, something went wrong.', method: data.method }])
    } catch {
      setMsgs([...next, { role: 'assistant', content: 'I could not reach the server. Is the backend running?' }])
    } finally { setBusy(false) }
  }

  const prompts = mine ? MY_PROMPTS : studentId ? STUDENT_PROMPTS : CLASS_PROMPTS
  const subject = mine ? `your ${course} data` : studentId ? `${studentName ?? 'this student'} · ${course}` : `the ${course} class`

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button key="fab" onClick={() => setOpen(true)} aria-label="Open Radar Assistant"
            className="btn fixed bottom-5 right-5 z-40 h-12 pl-4 pr-5 rounded-full bg-ink text-white font-semibold shadow-[0_12px_32px_-6px_rgb(20_20_40/0.35)] hover:bg-black"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.1 } }}
            transition={{ duration: 0.22, ease: EASE_OUT }}>
            <Sparkle size={17} /> Ask Radar
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.div key="panel" role="dialog" aria-label="Radar Assistant"
            className="fixed z-50 bottom-5 right-5 left-5 sm:left-auto sm:w-[400px] h-[min(580px,calc(100vh-120px))] flex flex-col rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--color-line-strong),0_30px_80px_rgb(20_20_40/0.16)] overflow-hidden"
            style={{ transformOrigin: '100% 100%' }}
            initial={{ opacity: 0, scale: reduce ? 1 : 0.95 }} animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: reduce ? 1 : 0.97, transition: { duration: 0.15 } }}
            transition={{ duration: 0.24, ease: EASE_OUT }}>
            <div className="flex items-center gap-3 px-4 py-3.5 shadow-[0_1px_0_var(--color-line)]">
              <span className="flex items-center justify-center w-8 h-8 rounded-[10px] bg-[rgb(0_113_227/0.16)] text-accent-ink">
                <Sparkle size={16} />
              </span>
              <div className="flex-1 min-w-0 leading-tight">
                <div className="font-semibold">Radar Assistant</div>
                <div className="text-[12px] text-ink-3 truncate">Answers from {subject}</div>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close assistant" className="btn btn-ghost btn-sm w-9 px-0"><X size={18} /></button>
            </div>

            <div ref={scroller} className="flex-1 overflow-auto scroll-thin px-4 py-4 flex flex-col gap-3">
              {msgs.length === 0 && (
                <div>
                  <p className="m-0 mb-4 text-[13.5px] text-ink-2 leading-relaxed">
                    Ask in plain English about {mine ? 'your' : studentId ? `${studentName ?? 'this student'}'s` : "your class's"} risk,
                    the heavy weeks, what to revise or which grade is still reachable. Try one:
                  </p>
                  <div className="flex flex-col gap-2">
                    {prompts.map((p, i) => (
                      <motion.button key={p} onClick={() => send(p)}
                        className="text-left text-[13px] px-3.5 py-2.5 rounded-xl border-0 cursor-pointer bg-fill text-ink shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors duration-150 hover:bg-fill-2"
                        initial={{ opacity: 0, y: reduce ? 0 : 4 }} animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, ease: EASE_OUT, delay: 0.08 + i * 0.04 }}>
                        {p}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => (
                <motion.div key={i}
                  className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-[13.5px] leading-relaxed ${m.role === 'user' ? 'self-end bg-accent text-white rounded-br-md' : 'self-start bg-[#e9e9eb] text-ink rounded-bl-md'}`}
                  initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: EASE_OUT }}>
                  {m.role === 'assistant' ? <Rich text={m.content} /> : m.content}
                  {m.method && <div className="mt-1.5 text-[10.5px] text-ink-4">{m.method}</div>}
                </motion.div>
              ))}
              {busy && (
                <div className="self-start flex gap-1 px-3.5 py-3.5 rounded-2xl rounded-bl-md bg-[#e9e9eb] text-ink-3" aria-label="Thinking">
                  {[0, 1, 2].map(i => <span key={i} className="typing-dot" style={{ animationDelay: `${i * 0.15}s` }} />)}
                </div>
              )}
            </div>

            <form onSubmit={e => { e.preventDefault(); send(input) }} className="p-3 shadow-[0_-1px_0_var(--color-line)]">
              <div className="relative">
                <input ref={field} value={input} onChange={e => setInput(e.target.value)} aria-label="Your question"
                  placeholder={mine ? 'Ask about your marks, topics, grades…' : 'Ask about risk, topics, grades…'}
                  className="field h-11 pr-12" />
                <button type="submit" disabled={busy || !input.trim()} aria-label="Send"
                  className="btn absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 px-0 rounded-lg bg-accent text-white disabled:bg-fill-2 disabled:text-ink-4 disabled:opacity-100">
                  <ArrowUp size={16} />
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

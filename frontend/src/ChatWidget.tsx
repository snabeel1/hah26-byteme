import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MessageCircle, Send, Sparkles, X } from 'lucide-react'

type Msg = { role: 'user' | 'assistant'; content: string; method?: string }

const CLASS_PROMPTS = [
  'Who needs help first this week?',
  'What is the most common reason students are struggling?',
  'How heavy is the end-sem exam window for my class?',
]
const STUDENT_PROMPTS = [
  'Why is the risk this high?',
  'Which topics cost the most marks in the end-sem exam?',
  'What do I need in the remaining work for a B?',
  'Should I ask for an extension?',
]
const MY_PROMPTS = [
  'Why is my risk this high?',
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
        ? <b key={k + i} style={{ color: 'var(--text-primary)' }}>{part.slice(2, -2)}</b>
        : <span key={k + i}>{part}</span>)
  const flush = (key: string) => {
    if (bullets.length) {
      blocks.push(<ul key={key} className="my-1 pl-4 list-disc">{bullets.map((b, i) => <li key={i}>{inline(b, key + i)}</li>)}</ul>)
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
  const mine = audience === 'student' && !!studentId
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  // New context (course or student) = new conversation
  useEffect(() => { setMsgs([]) }, [course, studentId, audience])
  useEffect(() => { scroller.current?.scrollTo({ top: 1e9, behavior: 'smooth' }) }, [msgs, busy])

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
  const subject = mine ? `your ${course} data` : studentId ? `${studentName ?? 'this student'} · ${course}` : `${course} class`

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} aria-label="Open Radar Assistant"
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2 pl-4 pr-5 py-3 rounded-full font-semibold cursor-pointer fade-up"
          style={{ background: 'var(--series-1)', color: '#fff', border: 'none', boxShadow: '0 8px 30px rgba(57,135,229,.35)' }}>
          <MessageCircle size={18} /> Ask Radar
        </button>
      )}
      {open && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col card fade-up"
          style={{ width: 400, height: 560, maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 100px)', boxShadow: '0 20px 60px rgba(0,0,0,.55)' }}>
          <div className="flex items-center gap-2 px-4 py-3" style={{ borderBottom: '1px solid #2e2e2c' }}>
            <span className="flex items-center justify-center rounded-full" style={{ width: 28, height: 28, background: 'var(--series-1)' }}>
              <Sparkles size={15} color="#fff" />
            </span>
            <div className="flex-1 leading-tight">
              <div className="font-bold">Radar Assistant</div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Answers from {subject}</div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close" className="cursor-pointer p-1 rounded"
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)' }}><X size={18} /></button>
          </div>

          <div ref={scroller} className="flex-1 overflow-auto px-4 py-3 flex flex-col gap-2.5">
            {msgs.length === 0 && (
              <div className="fade-up">
                <p className="mt-1 mb-3" style={{ color: 'var(--text-secondary)' }}>
                  Ask anything about {mine ? 'your' : studentId ? `${studentName ?? 'this student'}'s` : 'your class\''} risk, the heavy week, what to revise or what grade is still reachable.
                </p>
                <div className="flex flex-col gap-2">
                  {prompts.map(p => (
                    <button key={p} onClick={() => send(p)} className="text-left text-sm px-3 py-2 rounded-xl cursor-pointer"
                      style={{ background: 'var(--surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className="fade-up text-[13.5px] leading-relaxed px-3 py-2 rounded-2xl"
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%',
                  background: m.role === 'user' ? 'var(--series-1)' : 'var(--surface-2)',
                  color: m.role === 'user' ? '#fff' : 'var(--text-secondary)',
                  borderBottomRightRadius: m.role === 'user' ? 6 : undefined,
                  borderBottomLeftRadius: m.role === 'assistant' ? 6 : undefined,
                }}>
                {m.role === 'assistant' ? <Rich text={m.content} /> : m.content}
                {m.method && <div className="mt-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>{m.method}</div>}
              </div>
            ))}
            {busy && (
              <div className="flex gap-1 px-3 py-3 rounded-2xl" style={{ background: 'var(--surface-2)', alignSelf: 'flex-start' }}>
                {[0, 1, 2].map(i => (
                  <span key={i} className="typing-dot" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            )}
          </div>

          <form onSubmit={e => { e.preventDefault(); send(input) }} className="flex gap-2 p-3" style={{ borderTop: '1px solid #2e2e2c' }}>
            <input value={input} onChange={e => setInput(e.target.value)} placeholder={mine ? 'Ask about your marks, topics, grades…' : 'Ask about risk, topics, grades…'}
              className="flex-1 px-3 py-2 rounded-xl text-sm outline-none"
              style={{ background: 'var(--surface-0)', color: 'var(--text-primary)', border: '1px solid var(--border)' }} />
            <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="px-3 rounded-xl cursor-pointer"
              style={{ background: input.trim() ? 'var(--series-1)' : 'var(--surface-3)', color: '#fff', border: 'none' }}>
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  )
}

import { useEffect, useState } from 'react'
import { Radar } from 'lucide-react'
import { api, type Meta } from './api'
import { Dashboard } from './Dashboard'
import { StudentDetail } from './StudentDetail'
import { AboutModel } from './AboutModel'
import { ChatWidget } from './ChatWidget'

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null)
  const params = new URLSearchParams(window.location.search)
  const [course, setCourse] = useState(params.get('course') ?? 'CS F342')
  const [student, setStudent] = useState<string | null>(params.get('student'))
  const [studentName, setStudentName] = useState<string | undefined>(undefined)
  const [about, setAbout] = useState(params.get('about') === '1')

  // Keep the URL in sync so any view can be linked or screenshotted
  useEffect(() => {
    const q = new URLSearchParams({ course })
    if (student) q.set('student', student)
    window.history.replaceState(null, '', `?${q.toString()}`)
  }, [course, student])
  useEffect(() => {
    if (!student) { setStudentName(undefined); return }
    api.student(student).then(s => setStudentName(s.name)).catch(() => {})
  }, [student])
  const [err, setErr] = useState('')

  useEffect(() => { api.meta().then(setMeta).catch(e => setErr(String(e))) }, [])

  if (err) return (
    <div className="p-10 text-center" style={{ color: 'var(--text-secondary)' }}>
      <b>Backend not reachable.</b> Start it with <code>uvicorn backend.app:app</code> — {err}
    </div>
  )
  if (!meta) return null

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 px-6 py-3 flex items-center gap-4"
        style={{ background: 'color-mix(in oklab, var(--surface-0) 88%, transparent)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #262624' }}>
        <div className="flex items-center gap-2 font-bold text-[17px]">
          <Radar size={20} style={{ color: 'var(--series-1)' }} /> Midsem Radar
        </div>
        <nav className="flex gap-1">
          {meta.courses.map(c => (
            <button key={c} onClick={() => { setCourse(c); setStudent(null) }}
              className="cursor-pointer px-3 py-1.5 rounded-lg text-sm font-semibold"
              style={{
                background: c === course ? 'var(--surface-2)' : 'transparent',
                color: c === course ? 'var(--text-primary)' : 'var(--text-muted)',
                border: c === course ? '1px solid var(--border)' : '1px solid transparent',
              }}>
              {c}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {meta.demo_mode && (
            <span className="chip" style={{ background: 'var(--surface-2)', color: 'var(--status-warning)' }}>
              DEMO MODE — seeded calls
            </span>
          )}
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>as of {meta.as_of}</span>
          <button onClick={() => setAbout(true)} className="cursor-pointer px-3 py-1.5 rounded-lg text-sm"
            style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
            About the model
          </button>
        </div>
      </header>

      <main className="flex-1">
        {student
          ? <StudentDetail id={student} course={course} demoMode={meta.demo_mode} defaultPhoneHint={meta.default_phone_hint} onBack={() => setStudent(null)} />
          : <Dashboard course={course} onOpenStudent={setStudent} />}
      </main>

      <footer className="px-6 py-4 text-center text-xs" style={{ color: 'var(--text-muted)', borderTop: '1px solid #1f1f1e' }}>
        Synthetic demo class — no real student data. Risk model trained on OULAD (Kuzilek et al. 2017, CC BY 4.0).
        Students opt in; risk is an offer of help, never a label. Team ByteMe · Hack After Hours 2026.
      </footer>
      {about && <AboutModel onClose={() => setAbout(false)} />}
      {params.get('nochat') !== '1' && <ChatWidget course={course} studentId={student} studentName={studentName} />}
    </div>
  )
}

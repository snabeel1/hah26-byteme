import { useEffect, useState } from 'react'
import { GraduationCap, Radar, Users } from 'lucide-react'
import { api, type Meta } from './api'
import { Dashboard } from './Dashboard'
import { StudentDetail } from './StudentDetail'
import { StudentHome } from './StudentHome'
import { AboutModel } from './AboutModel'
import { ChatWidget } from './ChatWidget'

type View = 'class' | 'student'

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null)
  const params = new URLSearchParams(window.location.search)
  const [view, setView] = useState<View>(params.get('view') === 'student' ? 'student' : 'class')
  const [course, setCourse] = useState(params.get('course') ?? 'CS F342')
  // class view: the student the professor has opened; student view: who is "signed in"
  const [student, setStudent] = useState<string | null>(params.get('view') === 'student' ? null : params.get('student'))
  const [me, setMe] = useState<string>(params.get('view') === 'student' ? (params.get('student') ?? 's01') : 's01')
  const [roster, setRoster] = useState<{ id: string; name: string }[]>([])
  const [about, setAbout] = useState(params.get('about') === '1')
  const [err, setErr] = useState('')

  // Keep the URL in sync so any view can be linked or screenshotted
  useEffect(() => {
    const q = new URLSearchParams({ course })
    if (view === 'student') { q.set('view', 'student'); q.set('student', me) }
    else if (student) q.set('student', student)
    window.history.replaceState(null, '', `?${q.toString()}`)
  }, [course, student, me, view])

  useEffect(() => { api.meta().then(setMeta).catch(e => setErr(String(e))) }, [])
  useEffect(() => {
    api.classView('CS F342').then(v => setRoster(
      v.students.map(s => ({ id: s.id, name: s.name })).sort((a, b) => a.id.localeCompare(b.id))))
      .catch(() => {})
  }, [])

  if (err) return (
    <div className="p-10 text-center" style={{ color: 'var(--text-secondary)' }}>
      <b>Backend not reachable.</b> Start it with <code>uvicorn backend.app:app</code> — {err}
    </div>
  )
  if (!meta) return null

  const nameOf = (id: string | null) => roster.find(r => r.id === id)?.name
  const chatStudent = view === 'student' ? me : student

  const openStudentView = (id: string) => { setMe(id); setStudent(null); setView('student') }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 px-6 py-3 flex flex-wrap items-center gap-x-4 gap-y-2"
        style={{ background: 'color-mix(in oklab, var(--surface-0) 88%, transparent)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #262624' }}>
        <div className="flex items-center gap-2 font-bold text-[17px]">
          <Radar size={20} style={{ color: 'var(--series-1)' }} /> Midsem Radar
        </div>

        {/* who is using it */}
        <div className="flex p-1 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
          {([['class', 'Class dashboard', Users], ['student', 'Student dashboard', GraduationCap]] as const).map(([v, label, Icon]) => (
            <button key={v} onClick={() => { setView(v); if (v === 'class') setStudent(null) }}
              className="cursor-pointer flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold"
              style={{
                background: view === v ? 'var(--series-1)' : 'transparent',
                color: view === v ? '#fff' : 'var(--text-muted)', border: 'none',
              }}>
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>

        <nav className="flex gap-1">
          {meta.courses.map(c => (
            <button key={c} onClick={() => { setCourse(c); if (view === 'class') setStudent(null) }}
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
          {view === 'student' && (
            <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              Signed in as
              <select value={me} onChange={e => setMe(e.target.value)} aria-label="Demo: choose which student is signed in"
                className="px-2 py-1.5 rounded-lg text-sm font-semibold cursor-pointer"
                style={{ background: 'var(--surface-2)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
                {roster.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
          )}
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
        {view === 'student'
          ? <StudentHome id={me} course={course} asOf={meta.as_of} demoMode={meta.demo_mode}
              defaultPhoneHint={meta.default_phone_hint} onCourse={setCourse} />
          : student
            ? <StudentDetail id={student} course={course} demoMode={meta.demo_mode} defaultPhoneHint={meta.default_phone_hint}
                onBack={() => setStudent(null)} onOpenStudentView={() => openStudentView(student)} />
            : <Dashboard course={course} onOpenStudent={setStudent} />}
      </main>

      <footer className="px-6 py-4 text-center text-xs" style={{ color: 'var(--text-muted)', borderTop: '1px solid #1f1f1e' }}>
        Synthetic demo class — no real student data. Risk model trained on OULAD (Kuzilek et al. 2017, CC BY 4.0).
        Students opt in; risk is an offer of help, never a label. Team ByteMe · Hack After Hours 2026.
      </footer>
      {about && <AboutModel onClose={() => setAbout(false)} />}
      {params.get('nochat') !== '1' && (
        <ChatWidget course={course} studentId={chatStudent} studentName={nameOf(chatStudent)}
          audience={view === 'student' ? 'student' : 'staff'} />
      )}
    </div>
  )
}

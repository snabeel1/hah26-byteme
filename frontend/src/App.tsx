import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowClockwise, Flask, Question } from '@phosphor-icons/react'
import { api, type Meta } from './api'
import { Dashboard } from './Dashboard'
import { StudentDetail } from './StudentDetail'
import { StudentHome } from './StudentHome'
import { AboutModel } from './AboutModel'
import { ChatWidget } from './ChatWidget'
import { Tour } from './Tour'
import { RadarMark } from './Brand'
import { EASE_OUT, TOUR_KEY, fmtLongDate } from './lib'

type View = 'class' | 'student'

function tourSeen() {
  try { return localStorage.getItem(TOUR_KEY) === '1' } catch { return true }
}

export default function App() {
  const reduce = useReducedMotion()
  const [meta, setMeta] = useState<Meta | null>(null)
  const params = new URLSearchParams(window.location.search)
  const [view, setView] = useState<View>(params.get('view') === 'student' ? 'student' : 'class')
  const [course, setCourse] = useState(params.get('course') ?? 'CS F342')
  // class view: the student the professor has opened; student view: who is "signed in"
  const [student, setStudent] = useState<string | null>(params.get('view') === 'student' ? null : params.get('student'))
  const [me, setMe] = useState<string>(params.get('view') === 'student' ? (params.get('student') ?? 's01') : 's01')
  const [roster, setRoster] = useState<{ id: string; name: string }[]>([])
  const [titles, setTitles] = useState<Record<string, string>>({})
  const [about, setAbout] = useState(params.get('about') === '1')
  // Publish the header's live height as --header-h, so a page hero can fill exactly one screen below it
  const headerRef = useCallback((el: HTMLElement | null) => {
    if (!el) return
    const set = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const [tour, setTour] = useState(params.get('tour') === '1' || (params.get('tour') !== '0' && !tourSeen()))
  const [err, setErr] = useState('')
  const [retry, setRetry] = useState(0)

  // Keep the URL in sync so any view can be linked or screenshotted
  useEffect(() => {
    const q = new URLSearchParams({ course })
    if (view === 'student') { q.set('view', 'student'); q.set('student', me) }
    else if (student) q.set('student', student)
    window.history.replaceState(null, '', `?${q.toString()}`)
  }, [course, student, me, view])

  useEffect(() => {
    setErr('')
    api.meta().then(setMeta).catch(e => setErr(e instanceof Error ? e.message : String(e)))
  }, [retry])
  useEffect(() => {
    if (!meta) return
    api.classView(meta.courses[0]).then(v => setRoster(
      v.students.map(s => ({ id: s.id, name: s.name })).sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => {})
    api.clashes().then(c => setTitles(Object.fromEntries(c.events.map(e => [e.course, e.title])))).catch(() => {})
  }, [meta])

  // New page = start at the top
  useEffect(() => { window.scrollTo({ top: 0 }) }, [view, student])

  if (err) return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="card p-8 max-w-md text-center">
        <div className="flex justify-center"><RadarMark size={48} /></div>
        <h1 className="mt-5 mb-1 text-[20px] font-semibold">Can't reach the Radar server</h1>
        <p className="m-0 text-ink-3">Start the backend, then try again:</p>
        <code className="block mt-3 px-3 py-2 rounded-lg bg-field text-[13px] text-ink-2">uvicorn backend.app:app --port 8000</code>
        <button className="btn btn-primary mt-5" onClick={() => setRetry(r => r + 1)}><ArrowClockwise size={15} /> Try again</button>
        <p className="mt-4 mb-0 text-[12px] text-ink-4 break-words">{err}</p>
      </div>
    </div>
  )
  if (!meta) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-ink-3">
      <RadarMark size={56} />
      <span className="text-[14px]">Scanning the class…</span>
    </div>
  )

  const nameOf = (id: string | null) => roster.find(r => r.id === id)?.name
  const chatStudent = view === 'student' ? me : student
  const openStudentView = (id: string) => { setMe(id); setStudent(null); setView('student') }
  const pageKey = view === 'student' ? `me-${me}` : student ? `s-${student}` : 'class'

  return (
    <div className="min-h-screen flex flex-col">
      <header ref={headerRef} className="sticky top-0 z-40 bg-surface shadow-[0_1px_0_var(--color-line)]">
        {/* one row on wide screens; below 2xl the course switcher wraps onto its own line */}
        <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12 flex flex-wrap items-center gap-x-4 sm:gap-x-7">
          <button onClick={() => { setView('class'); setStudent(null) }} aria-label="Midsem Radar home"
            className="h-[60px] flex items-center gap-2.5 bg-transparent border-0 p-0 cursor-pointer text-ink">
            <RadarMark size={28} />
            <span className="hidden sm:inline font-semibold text-[16px] tracking-[-0.02em]">Midsem Radar</span>
          </button>

          <div className="segmented" role="tablist" aria-label="Choose a view">
            {([['class', 'Professor'], ['student', 'Student']] as const).map(([v, label]) => (
              <button key={v} role="tab" aria-selected={view === v}
                onClick={() => { setView(v); if (v === 'class') setStudent(null) }}>
                {view === v && (
                  <motion.span layoutId="role-thumb" className="seg-thumb" style={{ borderRadius: 8 }}
                    transition={reduce ? { duration: 0 } : { type: 'spring', duration: 0.4, bounce: 0.15 }} />
                )}
                <span className="relative">{label}<span className="hidden md:inline"> view</span></span>
              </button>
            ))}
          </div>

          <span aria-hidden className="hidden 2xl:block w-px h-5 bg-line-strong" />

          <div className="order-last w-full pb-3 2xl:order-none 2xl:w-auto 2xl:pb-0">
            <nav className="segmented max-w-full overflow-x-auto no-scrollbar" aria-label="Courses">
              {meta.courses.map(c => {
                const on = c === course
                return (
                  <button key={c} aria-pressed={on} aria-current={on ? 'page' : undefined}
                    title={titles[c]} aria-label={titles[c] ? `${c}, ${titles[c]}` : c}
                    onClick={() => { setCourse(c); if (view === 'class') setStudent(null) }}
                    className="shrink-0 px-2.5 sm:px-4 hover:text-ink">
                    {on && (
                      <motion.span layoutId="course-thumb" className="seg-thumb" style={{ borderRadius: 8 }}
                        transition={reduce ? { duration: 0 } : { type: 'spring', duration: 0.35, bounce: 0.1 }} />
                    )}
                    <span className="relative">{c}</span>
                  </button>
                )
              })}
            </nav>
          </div>

          <div className="ml-auto h-[60px] flex items-center gap-4 sm:gap-6">
            {view === 'student' && (
              <label className="hidden md:flex items-center gap-2 text-[13px] text-ink-3">
                Signed in as
                <select value={me} onChange={e => setMe(e.target.value)} aria-label="Demo: choose which student is signed in"
                  className="field h-8 w-auto pr-8 text-[13.5px] font-medium cursor-pointer">
                  {roster.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
            )}
            {meta.demo_mode && (
              <span className="hidden lg:inline-flex items-center gap-1.5 text-[13px] text-ink-3"
                title="Calls return a pre-recorded result; no phone rings.">
                <span className="w-1.5 h-1.5 rounded-full bg-watch" /> Demo mode
              </span>
            )}
            <div className="flex items-center gap-2">
              <button className="btn btn-secondary btn-sm w-8 sm:w-auto px-0 sm:px-3.5" onClick={() => setTour(true)} aria-label="How it works">
                <Question size={17} weight="bold" /><span className="hidden sm:inline">How it works</span>
              </button>
              {view === 'class' && (
                <button className="btn btn-dark btn-sm w-8 sm:w-auto px-0 sm:px-3.5" onClick={() => setAbout(true)} aria-label="About the model">
                  <Flask size={17} weight="bold" /><span className="hidden sm:inline">About the model</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {view === 'student' && (
        <div className="md:hidden max-w-[1680px] w-full mx-auto px-4 pt-4">
          <label className="flex items-center gap-2 text-[12px] text-ink-3">
            Signed in as
            <select value={me} onChange={e => setMe(e.target.value)} className="field h-9 flex-1 text-[13px] font-medium">
              {roster.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
        </div>
      )}

      <main className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={pageKey}
            initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}>
            {view === 'student'
              ? <StudentHome id={me} course={course} asOf={meta.as_of} demoMode={meta.demo_mode}
                  defaultPhoneHint={meta.default_phone_hint} onCourse={setCourse} titles={titles} />
              : student
                ? <StudentDetail id={student} course={course} demoMode={meta.demo_mode} defaultPhoneHint={meta.default_phone_hint}
                    onBack={() => setStudent(null)} onOpenStudentView={() => openStudentView(student)} onCourse={setCourse} titles={titles} />
                : <Dashboard course={course} title={titles[course]} onOpenStudent={setStudent} />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="mt-24 shadow-[0_-1px_0_var(--color-line)]">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12 py-8 flex flex-col md:flex-row gap-2 md:items-center justify-between text-[12.5px] text-ink-3">
          {view === 'student' ? (
            <>
              <span><span className="num">Updated {fmtLongDate(meta.as_of)}.</span> Only you and your course team can see this page. Demo data: no real students.</span>
              <span>Calls and emails are optional, and nothing is sent without you. · Team ByteMe · Hack After Hours 2026</span>
            </>
          ) : (
            <>
              <span><span className="num">Data as of {fmtLongDate(meta.as_of)}.</span> Synthetic demo class: no real student data. Risk model trained on OULAD (Kuzilek et al. 2017, CC BY 4.0).</span>
              <span>Students opt in. Risk is an offer of help, never a label. · Team ByteMe · Hack After Hours 2026</span>
            </>
          )}
        </div>
      </footer>

      <AnimatePresence>
        {about && <AboutModel key="about" onClose={() => setAbout(false)} />}
        {tour && <Tour key="tour" onClose={() => setTour(false)} onPick={v => { setView(v); setStudent(null) }} />}
      </AnimatePresence>
      {params.get('nochat') !== '1' && (
        <ChatWidget course={course} studentId={chatStudent} studentName={nameOf(chatStudent)}
          audience={view === 'student' ? 'student' : 'staff'} />
      )}
    </div>
  )
}

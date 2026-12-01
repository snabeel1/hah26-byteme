import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowRight, CaretRight, MagnifyingGlass, PhoneCall, X } from '@phosphor-icons/react'
import { api, type ClassView, type Tier } from './api'
import { Avatar, CountUp, InfoTip, RiskMeter, Skeleton, TierBadge } from './ui'
import { RadarScope } from './RadarScope'
import { CallsInbox } from './AfterCall'
import { ClashTimeline } from './Timeline'
import { EASE_OUT, TIER_BLURB, TIER_COLOR, TIER_LABEL, fmtDate } from './lib'

type Filter = Tier | 'all'

/** Gap above the caption plus the caption row (same height as the button row it lines up with). */
const CAPTION_ROW = 24 + 44

export function Dashboard({ course, title, onOpenStudent }:
  { course: string; title?: string; onOpenStudent: (id: string) => void }) {
  const reduce = useReducedMotion()
  const [view, setView] = useState<ClassView | null>(null)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const listRef = useRef<HTMLElement>(null)
  // The radar takes its size from the text column, so both columns share top and bottom edges exactly
  const textRef = useRef<HTMLDivElement>(null)
  const [radarW, setRadarW] = useState<number | null>(null)
  useEffect(() => {
    const el = textRef.current
    if (!el) return
    const wide = window.matchMedia('(min-width: 1024px)')
    const fit = () => setRadarW(wide.matches ? Math.round(Math.min(640, Math.max(380, el.offsetHeight - CAPTION_ROW))) : null)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    wide.addEventListener('change', fit)
    return () => { ro.disconnect(); wide.removeEventListener('change', fit) }
  }, [view])

  useEffect(() => {
    setErr('')
    api.classView(course).then(setView).catch(e => setErr(e instanceof Error ? e.message : String(e)))
  }, [course])

  const shown = useMemo(() => {
    if (!view) return []
    const needle = q.trim().toLowerCase()
    return view.students.filter(s => (filter === 'all' || s.tier === filter) && (!needle || s.name.toLowerCase().includes(needle)))
  }, [view, filter, q])

  if (err) return <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12 py-16"><div className="card p-8 text-ink-2">Couldn't score this class: {err}</div></div>
  if (!view) return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12 pt-16 grid lg:grid-cols-2 gap-12">
      <div><Skeleton className="h-5 w-56" /><Skeleton className="h-16 w-full mt-5" /><Skeleton className="h-16 w-4/5 mt-3" /><Skeleton className="h-28 w-full mt-10" /></div>
      <Skeleton className="aspect-square max-w-[540px] w-full mx-auto rounded-full" />
    </div>
  )

  const tiers: Record<Tier, number> = { high: 0, watch: 0, ok: 0 }
  view.students.forEach(s => { tiers[s.tier] += 1 })
  const clash = view.clash
  const first = view.students[0]
  const headline = tiers.high === 0 ? 'No one is in the red zone.' : tiers.high === 1 ? '1 student needs you this week.' : `${tiers.high} students need you this week.`
  const sub = tiers.watch > 0 ? ` ${tiers.watch} more could use a nudge.` : ' Everyone else is on track.'
  const rise = (d: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 16 }, animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, ease: EASE_OUT, delay: d },
  })

  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-8 2xl:px-12">
      {/* ── hero: headline + stats beside the radar */}
      <section className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-x-16 gap-y-12 lg:items-start lg:content-center pt-12 sm:pt-16 lg:py-10 lg:min-h-[calc(100dvh-var(--header-h,73px))]">
        {/* left column sets the height; the radar column matches it (top edge = top edge, button row = caption row) */}
        <div ref={textRef}>
          <motion.p {...rise(0)} className="m-0 text-[15px] font-medium text-ink-3">
            {course}{title ? ` · ${title}` : ''} · after the midsems
          </motion.p>
          <motion.h1 {...rise(0.06)} className="title-xl m-0 mt-4">
            {headline}<span className="text-ink-4">{sub}</span>
          </motion.h1>
          <motion.p {...rise(0.12)} className="m-0 mt-6 text-[18px] 2xl:text-[20px] text-ink-3 leading-relaxed max-w-[50ch]">
            Every student is ranked by their chance of a poor final result, with the reasons spelled out.
            One friendly call now can change the next eight weeks.
          </motion.p>

          {/* stats double as filters */}
          <motion.div {...rise(0.18)} className="mt-10 grid grid-cols-3 max-w-[560px] 2xl:max-w-[640px]" role="group" aria-label="Focus on a group">
            {(['high', 'watch', 'ok'] as const).map((t, i) => {
              const on = filter === t
              return (
                <button key={t} onClick={() => setFilter(on ? 'all' : t)} aria-pressed={on}
                  className={`group text-left pr-4 bg-transparent border-0 cursor-pointer text-ink ${i ? 'pl-5 shadow-[inset_1px_0_0_var(--color-line)]' : 'pl-0'}`}>
                  <span className="figure block text-[44px] sm:text-[56px] 2xl:text-[64px] transition-opacity duration-200" style={{ opacity: filter === 'all' || on ? 1 : 0.35 }}>
                    <CountUp value={tiers[t]} />
                  </span>
                  <span className="mt-2 flex items-center gap-1.5 text-[14px] font-medium">
                    <span className="w-2 h-2 rounded-full" style={{ background: TIER_COLOR[t] }} />
                    {TIER_LABEL[t]}
                  </span>
                  <span className="hidden sm:block mt-0.5 text-[13px] text-ink-3 leading-snug">{TIER_BLURB[t]}</span>
                  <span className={`block mt-2 h-[2px] rounded-full origin-left transition-transform duration-300 ${on ? 'scale-x-100' : 'scale-x-0'}`} style={{ background: TIER_COLOR[t], transitionTimingFunction: 'var(--ease-out)' }} />
                </button>
              )
            })}
          </motion.div>

          <motion.div {...rise(0.24)} className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
            {first && (
              <button className="btn btn-primary h-11 px-6 text-[15px]" onClick={() => onOpenStudent(first.id)}>
                Start with {first.name} <ArrowRight size={16} weight="bold" />
              </button>
            )}
            <button className="btn btn-link text-[15px]" onClick={() => listRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })}>
              See the full list <CaretRight size={14} weight="bold" />
            </button>
          </motion.div>
        </div>

        {/* signature: the radar, open on the canvas */}
        {/* right column hugs the right edge; sized by screen height so it never overflows the first screen */}
        <motion.figure className="m-0 w-full max-w-[520px] mx-auto lg:mx-0 lg:max-w-[42vw] lg:self-stretch flex flex-col justify-between gap-6"
          style={radarW ? { width: radarW } : undefined}
          initial={{ opacity: 0, scale: reduce ? 1 : 0.96 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.1 }}>
          <RadarScope students={view.students} highlight={filter} onOpen={onOpenStudent} />
          <figcaption className="lg:h-11 flex items-center justify-center text-center text-[13.5px] text-ink-3 leading-snug">
            Each dot is a student. Closer to the centre means more likely to struggle.<span className="hidden sm:inline">&nbsp;Hover to see who.</span>
          </figcaption>
        </motion.figure>
      </section>

      {/* ── the clash */}
      <motion.section className="card mt-20 lg:mt-6 p-6 sm:p-8 grid lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] gap-x-14 gap-y-6 items-center"
        initial={{ opacity: 0, y: reduce ? 0 : 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -60px 0px' }}
        transition={{ duration: 0.6, ease: EASE_OUT }}>
        <div>
          <p className="m-0 text-[14px] font-medium text-high">Heavy window ahead</p>
          <h2 className="title-md m-0 mt-1.5">{clash.label.charAt(0).toUpperCase() + clash.label.slice(1)}</h2>
          <p className="m-0 mt-3 text-[15px] text-ink-3 leading-relaxed">
            {fmtDate(clash.window_start)} to {fmtDate(clash.window_end)}. <span className="text-ink font-medium">{clash.class_share_pct}% of this class</span> sits all {clash.n_events}, each worth {clash.weight_range} of its course grade.
            {view.past_clash && <> They just came through {view.past_clash.label}.</>}
          </p>
          {view.clashes.slice(1, 2).map(c => (
            <p key={c.window_start} className="m-0 mt-3 text-[13.5px] text-ink-3">
              Also ahead: {c.label}, {fmtDate(c.window_start)} to {fmtDate(c.window_end)}.
            </p>
          ))}
        </div>
        <ClashTimeline clash={clash} />
      </motion.section>

      {/* ── after the calls: what students said and what is still to do */}
      <CallsInbox course={course} onOpenStudent={onOpenStudent} />

      {/* ── the ranked list */}
      <motion.section ref={listRef} className="card mt-6 overflow-hidden scroll-mt-32"
        initial={{ opacity: 0, y: reduce ? 0 : 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -60px 0px' }}
        transition={{ duration: 0.6, ease: EASE_OUT }}>
        <header className="flex flex-wrap items-end gap-4 px-6 sm:px-8 pt-7 pb-5">
          <div className="flex-1 min-w-[240px]">
            <h2 className="title-md m-0 flex items-center gap-2">
              Who to reach out to first
              <InfoTip text="Predicted average is the model's estimate for this student's marks on the work that's left: the most likely value, then a likely range." />
            </h2>
            <p className="m-0 mt-1.5 text-[15px] text-ink-3">Sorted by risk. Open anyone to see why, try a plan, and start a check-in call.</p>
          </div>
          <div className="segmented" role="tablist" aria-label="Filter by group">
            {(['all', 'high', 'watch', 'ok'] as const).map(f => (
              <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
                {filter === f && <motion.span layoutId="list-thumb" className="seg-thumb" style={{ borderRadius: 8 }} transition={reduce ? { duration: 0 } : { type: 'spring', duration: 0.4, bounce: 0.15 }} />}
                <span className="relative">{f === 'all' ? 'All' : TIER_LABEL[f]}</span>
              </button>
            ))}
          </div>
          <label className="relative w-full sm:w-60">
            <MagnifyingGlass size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search students" aria-label="Search students"
              className="field h-9 pl-10 pr-9 rounded-full text-[14px]" />
            {q && (
              <button onClick={() => setQ('')} aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full border-0 bg-ink-4 text-white cursor-pointer">
                <X size={11} weight="bold" />
              </button>
            )}
          </label>
        </header>

        <div className="hidden md:grid grid-cols-[minmax(220px,1.1fr)_190px_minmax(0,2fr)_150px_20px] gap-6 px-8 py-2.5 text-[12.5px] font-medium text-ink-3 bg-fill shadow-[inset_0_1px_0_var(--color-line),inset_0_-1px_0_var(--color-line)]">
          <span>Student</span><span>Chance of a poor result</span><span>Why</span><span>Predicted average</span><span />
        </div>

        <ul className="m-0 p-0 list-none">
          {shown.map((s, i) => (
            <motion.li key={s.id} className="relative"
              initial={{ opacity: 0, y: reduce ? 0 : 6 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: EASE_OUT, delay: Math.min(i, 12) * 0.03 }}>
              {i > 0 && <span className="absolute top-0 right-0 left-6 sm:left-[88px] h-px bg-line" aria-hidden />}
              <button onClick={() => onOpenStudent(s.id)}
                className="group w-full text-left grid grid-cols-[1fr_auto] md:grid-cols-[minmax(220px,1.1fr)_190px_minmax(0,2fr)_150px_20px] gap-x-6 gap-y-2 items-center px-6 sm:px-8 py-4 border-0 bg-transparent cursor-pointer text-ink transition-colors duration-150 hover:bg-[rgb(0_0_0/0.025)] active:bg-[rgb(0_0_0/0.04)]">
                <span className="flex items-center gap-3.5 min-w-0">
                  <Avatar name={s.name} size={40} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-[16px] font-semibold tracking-[-0.015em]">
                      {s.name}
                      {s.checkin && <span title="Check-in call done" className="inline-flex text-ok"><PhoneCall size={14} weight="fill" /></span>}
                    </span>
                    <TierBadge tier={s.tier} className="mt-0.5" />
                  </span>
                </span>
                <span className="justify-self-end md:justify-self-start"><RiskMeter risk={s.risk} tier={s.tier} /></span>
                <span className="col-span-2 md:col-span-1 text-[14px] text-ink-2 leading-snug line-clamp-2">{s.reasons.slice(0, 2).join(' · ') || '—'}</span>
                <span className="hidden md:flex items-baseline gap-2">
                  <span className="num text-[17px] font-semibold">{s.score_range[1]}</span>
                  <span className="num text-[13px] text-ink-3">{s.score_range[0]}–{s.score_range[2]}</span>
                </span>
                <CaretRight size={16} weight="bold" className="hidden md:block text-ink-4 transition-[transform,color] duration-200 group-hover:translate-x-0.5 group-hover:text-ink-3" />
              </button>
            </motion.li>
          ))}
        </ul>
        {shown.length === 0 && (
          <div className="px-8 py-16 text-center shadow-[inset_0_1px_0_var(--color-line)]">
            <p className="m-0 text-[17px] font-semibold">No matches</p>
            <p className="m-0 mt-1 text-[15px] text-ink-3">No students match{q ? <> “{q}”</> : ' this filter'}.</p>
            <button className="btn btn-secondary btn-sm mt-5" onClick={() => { setQ(''); setFilter('all') }}>Show everyone</button>
          </div>
        )}
      </motion.section>
    </div>
  )
}

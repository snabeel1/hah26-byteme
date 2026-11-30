import { useEffect, useState } from 'react'
import { AlertTriangle, CalendarRange, ChevronRight, PhoneCall } from 'lucide-react'
import { api, type ClassView } from './api'
import { RiskBar, TierChip, TIER_COLOR } from './ui'

export function Dashboard({ course, onOpenStudent }:
  { course: string; onOpenStudent: (id: string) => void }) {
  const [view, setView] = useState<ClassView | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    setView(null)
    api.classView(course).then(setView).catch(e => setErr(String(e)))
  }, [course])

  if (err) return <div className="p-8 text-red-400">{err}</div>
  if (!view) return <div className="p-8" style={{ color: 'var(--text-muted)' }}>Scoring class…</div>

  const clash = view.clash
  const tiers = { high: 0, watch: 0, ok: 0 }
  view.students.forEach(s => { tiers[s.tier] += 1 })

  return (
    <div className="max-w-6xl mx-auto px-6 pb-16 fade-up">
      {/* clash alert — the demo's opening hook */}
      <div className="card p-4 mt-6 flex items-start gap-4"
        style={{ borderColor: 'var(--status-serious)', background: 'color-mix(in oklab, var(--status-serious) 8%, var(--surface-1))' }}>
        <AlertTriangle size={22} style={{ color: 'var(--status-serious)', marginTop: 2 }} />
        <div className="flex-1">
          <div className="font-bold text-[15px]" style={{ color: 'var(--text-primary)' }}>
            Heavy window ahead: {clash.label} ({fmtDate(clash.window_start)} – {fmtDate(clash.window_end)})
          </div>
          <div className="mt-1" style={{ color: 'var(--text-secondary)' }}>
            {clash.class_share_pct}% of this class sits all {clash.n_events}, each worth {clash.weight_range} of its course grade.
            {view.past_clash && <> They just came through {view.past_clash.label}, and the midsem results are in.</>}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {clash.events.map(e => (
              <span key={e.course + e.name} className="chip" style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)' }}>
                <CalendarRange size={12} /> {e.course} {e.name} · {e.weight_pct}% · {fmtDate(e.date)}
              </span>
            ))}
            {view.clashes.slice(1, 2).map(c => (
              <span key={c.window_start} className="chip" style={{ background: 'var(--surface-2)', color: 'var(--status-warning)' }}>
                Also ahead: {c.label} ({fmtDate(c.window_start)} – {fmtDate(c.window_end)})
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* summary tiles */}
      <div className="grid grid-cols-3 gap-4 mt-4">
        {([['high', 'students need attention'], ['watch', 'worth keeping an eye on'], ['ok', 'on track']] as const)
          .map(([tier, caption]) => (
            <div key={tier} className="card p-4">
              <div className="text-3xl font-bold tabular-nums" style={{ color: TIER_COLOR[tier] }}>{tiers[tier]}</div>
              <div style={{ color: 'var(--text-secondary)' }}>{caption}</div>
            </div>
          ))}
      </div>

      {/* risk radar table */}
      <div className="card mt-4 overflow-hidden">
        <table className="w-full border-collapse">
          <thead>
            <tr style={{ color: 'var(--text-muted)', fontSize: 12, textTransform: 'uppercase', letterSpacing: '.04em' }}>
              <th className="text-left px-4 py-3 font-semibold">Student</th>
              <th className="text-left px-4 py-3 font-semibold">Risk of a poor final result</th>
              <th className="text-left px-4 py-3 font-semibold hidden md:table-cell">Why</th>
              <th className="text-left px-4 py-3 font-semibold">Predicted avg, rest of course</th>
              <th className="px-2" />
            </tr>
          </thead>
          <tbody>
            {view.students.map(s => (
              <tr key={s.id} onClick={() => onOpenStudent(s.id)}
                className="cursor-pointer transition-colors"
                style={{ borderTop: '1px solid #262624' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-2)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2 font-semibold">
                    {s.name}
                    {s.checkin && <PhoneCall size={13} style={{ color: 'var(--series-3)' }} />}
                  </div>
                  <TierChip tier={s.tier} />
                </td>
                <td className="px-4 py-2.5"><RiskBar risk={s.risk} tier={s.tier} /></td>
                <td className="px-4 py-2.5 hidden md:table-cell" style={{ color: 'var(--text-secondary)', maxWidth: 420 }}>
                  {s.reasons.slice(0, 2).join(' · ')}
                </td>
                <td className="px-4 py-2.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {s.score_range[1]} <span style={{ color: 'var(--text-muted)' }}>({s.score_range[0]}–{s.score_range[2]})</span>
                </td>
                <td className="px-2"><ChevronRight size={16} style={{ color: 'var(--text-muted)' }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function fmtDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

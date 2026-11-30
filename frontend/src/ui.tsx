import { useState, type ReactNode } from 'react'
import type { Tier } from './api'

export const TIER_COLOR: Record<Tier, string> = {
  high: 'var(--status-critical)',
  watch: 'var(--status-warning)',
  ok: 'var(--status-good)',
}
export const TIER_LABEL: Record<Tier, string> = { high: 'High risk', watch: 'Watch', ok: 'On track' }

export function TierChip({ tier }: { tier: Tier }) {
  return (
    <span className="chip" style={{ background: 'var(--surface-2)', color: TIER_COLOR[tier] }}>
      <span style={{ width: 8, height: 8, borderRadius: 999, background: TIER_COLOR[tier] }} />
      {TIER_LABEL[tier]}
    </span>
  )
}

export function RiskBar({ risk, tier }: { risk: number; tier: Tier }) {
  return (
    <div className="flex items-center gap-2">
      <div style={{ width: 120, height: 6, borderRadius: 4, background: 'var(--surface-3)' }}>
        <div style={{
          width: `${Math.round(risk * 100)}%`, height: 6, borderRadius: 4,
          background: TIER_COLOR[tier], transition: 'width .4s ease',
        }} />
      </div>
      <span className="tabular-nums font-semibold" style={{ color: TIER_COLOR[tier], width: 38 }}>
        {Math.round(risk * 100)}%
      </span>
    </div>
  )
}

/** Weekly attendance sparkline: single series, 2px line, hover tooltip per week. */
export function Sparkline({ values, w = 180, h = 44, format = (v: number) => `${Math.round(v * 100)}%` }:
  { values: number[]; w?: number; h?: number; format?: (v: number) => string }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = 1, min = 0
  const px = (i: number) => 6 + (i * (w - 12)) / Math.max(values.length - 1, 1)
  const py = (v: number) => h - 8 - ((v - min) / (max - min)) * (h - 16)
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ')
  return (
    <svg width={w} height={h} role="img" aria-label="weekly trend"
      onMouseLeave={() => setHover(null)}
      onMouseMove={e => {
        const x = e.clientX - e.currentTarget.getBoundingClientRect().left
        setHover(Math.max(0, Math.min(values.length - 1, Math.round((x - 6) / ((w - 12) / (values.length - 1))))))
      }}>
      <path d={path} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinecap="round" />
      {values.map((v, i) => (
        <circle key={i} cx={px(i)} cy={py(v)} r={hover === i ? 4 : 2.5}
          fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={hover === i ? 2 : 1} />
      ))}
      {hover !== null && (
        <g>
          <rect x={Math.min(px(hover) + 6, w - 64)} y={2} width={60} height={16} rx={4} fill="var(--surface-3)" />
          <text x={Math.min(px(hover) + 36, w - 34)} y={13.5} textAnchor="middle" fontSize={10.5}
            fill="var(--text-primary)">{`W${hover + 1}: ${format(values[hover])}`}</text>
        </g>
      )}
    </svg>
  )
}

/** Predicted score range: 10th-90th band with the median marked and labelled. */
export function RangeBar({ range, w = 220 }: { range: [number, number, number]; w?: number }) {
  const [lo, mid, hi] = range
  const x = (v: number) => (v / 100) * (w - 36) + 18
  return (
    <svg width={w} height={46} role="img" aria-label={`predicted score ${lo} to ${hi}, median ${mid}`}>
      <line x1={18} x2={w - 18} y1={26} y2={26} stroke="var(--surface-3)" strokeWidth={4} strokeLinecap="round" />
      <line x1={x(lo)} x2={x(hi)} y1={26} y2={26} stroke="var(--series-1)" strokeWidth={6} strokeLinecap="round" opacity={0.45} />
      <circle cx={x(mid)} cy={26} r={6} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
      <text x={x(lo)} y={43} textAnchor="middle" fontSize={10.5} fill="var(--text-muted)">{lo}</text>
      <text x={x(mid)} y={10} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--text-primary)">{mid}</text>
      <text x={x(hi)} y={43} textAnchor="middle" fontSize={10.5} fill="var(--text-muted)">{hi}</text>
    </svg>
  )
}

export function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="card p-4 fade-up">
      <div className="flex items-center justify-between mb-3">
        <h3 className="m-0 text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>{title}</h3>
        {right}
      </div>
      {children}
    </div>
  )
}

export function Modal({ onClose, title, children }: { onClose: () => void; title: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6"
      style={{ background: 'rgba(0,0,0,.6)' }} onClick={onClose}>
      <div className="card p-6 max-w-3xl w-full max-h-[85vh] overflow-auto fade-up" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="m-0 text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="cursor-pointer text-sm px-3 py-1 rounded-lg"
            style={{ background: 'var(--surface-2)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

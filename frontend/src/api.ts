export type Tier = 'high' | 'watch' | 'ok'

export interface ClassStudent {
  id: string
  name: string
  risk: number
  at_risk: boolean
  tier: Tier
  score_range: [number, number, number]
  reasons: string[]
  checkin: CheckinResult | null
}

export interface Clash {
  window_start: string
  window_end: string
  events: { course: string; name: string; date: string; weight_pct: number }[]
  n_events: number
  total_weight_pct: number
  class_share_pct: number
  note: string
}

export interface ClassView {
  course: string
  students: ClassStudent[]
  n_at_risk: number
  clash: Clash
}

export interface CourseDetail {
  risk: number
  at_risk: boolean
  score_range: [number, number, number]
  reasons: string[]
  attendance_weekly: number[]
  lms_weekly: number[]
  graded: { name: string; weight_pct: number; out_of: number; score: number }[]
  on_time: number
  missed: number
  n_submissions_due: number
  weak_topics: { topic: string; proficiency: number }[]
}

export interface StudentView {
  id: string
  name: string
  courses: Record<string, CourseDetail>
  checkin: CheckinResult | null
  clashes: Clash[]
}

export interface WhatIfResult {
  risk_before: number
  risk_after: number
  range_before: [number, number, number]
  range_after: [number, number, number]
  at_risk_after: boolean
}

export interface CheckinResult {
  reason_category: string
  secondary?: string[]
  weak_topics?: string[]
  requested_help?: string
  summary: string
  urgent: boolean
  transcript?: { role: string; text: string }[]
  mode: string
  next_action: string
}

export interface MarksAtStake {
  course: string
  midsem_total_marks: number
  midsem_weight_pct: number
  based_on: string[]
  headline: string | null
  topics: {
    topic: string; avg_share_pct: number; expected_marks: number
    proficiency: number | null; marks_at_stake: number | null; n_papers: number
  }[]
}

export interface GradeForecast {
  course: string
  earned_weighted_pct: number
  completed_weight_pct: number
  remaining: { name: string; weight_pct: number; date: string | null }[]
  remaining_weight_pct: number
  projected_class_median_total: number
  bands: { grade: string; needed_avg_pct_remaining: number; reachable: boolean }[]
  nc_floor_avg_pct_remaining: number
  nc_rule: string
  method_note: string
}

async function j<T>(r: Promise<Response>): Promise<T> {
  const res = await r
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  return res.json()
}

export const api = {
  meta: () => j<{ as_of: string; courses: string[]; demo_mode: boolean; threshold: number }>(
    fetch('/api/meta')),
  classView: (course: string) => j<ClassView>(fetch(`/api/class/${encodeURIComponent(course)}`)),
  student: (id: string) => j<StudentView>(fetch(`/api/student/${id}`)),
  whatif: (id: string, body: object) => j<WhatIfResult>(
    fetch(`/api/whatif/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })),
  checkinStart: (id: string, course: string) => j<{ mode: string; status: string }>(
    fetch(`/api/checkin/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ course }) })),
  checkinResult: (id: string) => j<{ status: string; result?: CheckinResult }>(
    fetch(`/api/checkin/${id}/result`)),
  advocate: (id: string, course: string) => j<{ draft: string; method: string; note: string }>(
    fetch(`/api/advocate/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ course }) })),
  marks: (id: string, course: string) => j<MarksAtStake>(
    fetch(`/api/marks-at-stake/${id}/${encodeURIComponent(course)}`)),
  forecast: (id: string, course: string) => j<GradeForecast>(
    fetch(`/api/grade-forecast/${id}/${encodeURIComponent(course)}`)),
  metrics: () => j<Record<string, unknown>>(fetch('/api/metrics')),
}

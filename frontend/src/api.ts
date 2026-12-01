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
  span_days: number
  label: string
  kind_label: string
  weight_range: string
  total_weight_pct: number
  class_share_pct: number
  note: string
}

export interface ClassView {
  course: string
  students: ClassStudent[]
  n_at_risk: number
  clash: Clash
  clashes: Clash[]
  past_clash: Clash | null
}

export interface CourseDetail {
  risk: number
  at_risk: boolean
  score_range: [number, number, number]
  reasons: string[]
  attendance_weekly: number[]
  lms_weekly: number[]
  graded: { name: string; weight_pct: number; out_of: number; score: number; kind: string }[]
  midsem_by_topic: { topic: string; marks: number; out_of: number }[]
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
  course?: string
  called_at?: string
  duration_secs?: number
  has_audio?: boolean
  followup?: FollowUp
}

export interface FollowAction {
  id: string
  kind: 'escalate' | 'book_ta' | 'share_practice' | 'study_plan' | 'advocate' | 'support' | 'follow_up'
  title: string
  detail: string
  owner: string
  due: string | null
  status: 'todo' | 'done'
  note: string
  student_sees: string
  done_at?: string | null
}

export interface FollowUp {
  headline: string
  student_wants: string[]
  how_they_feel: string
  key_quote: string
  topics: { topic: string; said: string | null; source: 'student' | 'assistant' | 'radar'; proficiency: number | null; endsem_marks: number | null }[]
  promises: string[]
  actions: FollowAction[]
  call_notes: string[]
  student_message: string
  called_on: string
  endsem: string | null
  method: string
}

export interface InboxItem {
  student_id: string
  name: string
  called_at: string | null
  mode: string
  reason_category: string
  urgent: boolean
  headline: string
  how_they_feel: string | null
  n_actions: number
  n_open: number
  next: { title: string; due: string | null } | null
}

export interface MarksAtStake {
  course: string
  compre_total_marks: number
  compre_weight_pct: number
  compre_date: string | null
  based_on: string[]
  headline: string | null
  at_stake_total: number
  still_to_learn_marks: number
  still_to_learn_share_pct: number
  topics: MarksTopic[]
  still_to_learn: MarksTopic[]
}

export interface MarksTopic {
  topic: string; avg_share_pct: number; expected_marks: number; assessed_in: string | null
  proficiency: number | null; marks_at_stake: number | null; n_papers: number
}

export interface GradeForecast {
  course: string
  earned_weighted_pct: number
  completed_weight_pct: number
  remaining: { name: string; weight_pct: number; date: string | null }[]
  remaining_weight_pct: number
  projected_class_median_total: number
  predicted_remaining_pct: [number, number, number] | null
  bands: { grade: string; needed_avg_pct_remaining: number; reachable: boolean; status: string | null }[]
  nc_floor_avg_pct_remaining: number
  nc_rule: string
  method_note: string
}

async function j<T>(r: Promise<Response>): Promise<T> {
  const res = await r
  if (!res.ok) {
    const body = await res.text()
    let detail = body
    try { detail = JSON.parse(body).detail ?? body } catch { /* not JSON */ }
    throw new Error(detail)
  }
  return res.json()
}

export interface Meta {
  as_of: string; courses: string[]; demo_mode: boolean; threshold: number
  default_phone_hint: string | null
}

export interface CalendarEvent {
  course: string; title: string; name: string; date: string; weight_pct: number; mode: string | null
}

export const api = {
  meta: () => j<Meta>(fetch('/api/meta')),
  clashes: () => j<{ clashes: Clash[]; events: CalendarEvent[] }>(fetch('/api/clashes')),
  classView: (course: string) => j<ClassView>(fetch(`/api/class/${encodeURIComponent(course)}`)),
  student: (id: string) => j<StudentView>(fetch(`/api/student/${id}`)),
  whatif: (id: string, body: object) => j<WhatIfResult>(
    fetch(`/api/whatif/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })),
  checkinStart: (id: string, course: string, toNumber?: string) => j<{ mode: string; status: string; to?: string }>(
    fetch(`/api/checkin/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ course, to_number: toNumber?.trim() || null }) })),
  checkinResult: (id: string) => j<{ status: string; result?: CheckinResult }>(
    fetch(`/api/checkin/${id}/result`)),
  updateAction: (id: string, aid: string, body: { status?: 'todo' | 'done'; note?: string }) => j<FollowUp>(
    fetch(`/api/checkin/${id}/actions/${aid}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })),
  inbox: (course: string) => j<{ course: string; calls: InboxItem[] }>(fetch(`/api/checkins?course=${encodeURIComponent(course)}`)),
  audioUrl: (id: string) => `/api/checkin/${id}/audio`,
  advocate: (id: string, course: string) => j<{ draft: string; method: string; note: string }>(
    fetch(`/api/advocate/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ course }) })),
  marks: (id: string, course: string) => j<MarksAtStake>(
    fetch(`/api/marks-at-stake/${id}/${encodeURIComponent(course)}`)),
  forecast: (id: string, course: string) => j<GradeForecast>(
    fetch(`/api/grade-forecast/${id}/${encodeURIComponent(course)}`)),
  metrics: () => j<Record<string, unknown>>(fetch('/api/metrics')),
}

import { useEffect, useState } from 'react'
import { api, type GradeForecast, type MarksAtStake } from './api'

type CourseData = {
  /** undefined = not loaded yet; null = the course has no data (e.g. no past papers) */
  marks: MarksAtStake | null | undefined
  forecast: GradeForecast | null | undefined
  /** true while a newer course is loading; the previous course's data stays on screen meanwhile */
  loading: boolean
}

/**
 * Marks-at-stake and grade forecast for one student in one course.
 * Switching course keeps the old cards in place (dimmed) until the new data arrives, so nothing
 * collapses, flashes an empty state or jumps; late answers for a course you already left are ignored.
 */
export function useCourseData(id: string, course: string): CourseData {
  const [state, setState] = useState<CourseData>({ marks: undefined, forecast: undefined, loading: true })

  useEffect(() => {
    let current = true
    setState(s => ({ ...s, loading: true }))
    Promise.allSettled([api.marks(id, course), api.forecast(id, course)]).then(([m, f]) => {
      if (!current) return
      setState({
        marks: m.status === 'fulfilled' ? m.value : null,
        forecast: f.status === 'fulfilled' ? f.value : null,
        loading: false,
      })
    })
    return () => { current = false }
  }, [id, course])

  return state
}

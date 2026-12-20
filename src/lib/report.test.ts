import { describe, expect, it } from 'vitest'
import { buildReport } from './report'
import type { Task } from './types'

const t = (o: Partial<Task>): Task => ({
  id: Math.random().toString(), project_id: 'p', title: 'x', description: '', start_date: null, due_at: null, priority: 'medium', status: 'todo', position: 0,
  created_by: null, created_at: '', updated_at: '', task_assignees: [], subtasks: [], blocked_reason: null, blocked_at: null, blocked_by: null, done_at: null, repeat_every: null, ...o,
})

describe('buildReport', () => {
  const now = new Date('2027-03-10T12:00:00Z')
  it('compte terminées, ouvertes, en retard, bloquées', () => {
    const r = buildReport([
      t({ status: 'done', due_at: '2027-02-01T10:00:00Z', done_at: '2027-02-01T09:00:00Z' }),
      t({ status: 'done', due_at: '2027-02-01T10:00:00Z', done_at: '2027-02-03T09:00:00Z' }),
      t({ status: 'todo', due_at: '2027-03-01T10:00:00Z' }),
      t({ status: 'in_progress', blocked_reason: 'attente' }),
    ], now)
    expect(r).toMatchObject({ total: 4, done: 2, open: 2, overdue: 1, blocked: 1, pctDone: 50, onTime: 1, doneWithDue: 2, onTimePct: 50 })
  })
  it('semaine la plus productive', () => {
    const r = buildReport([
      t({ status: 'done', done_at: '2027-02-02T09:00:00Z' }), t({ status: 'done', done_at: '2027-02-04T09:00:00Z' }),
      t({ status: 'done', done_at: '2027-02-10T09:00:00Z' }),
    ], now)
    expect(r.bestWeek).toEqual({ start: '2027-02-01', count: 2 })
    expect(r.activeWeeks).toBe(2)
  })
  it('liste vide', () => {
    expect(buildReport([], now)).toMatchObject({ total: 0, pctDone: 0, onTimePct: null, bestWeek: null })
  })
})

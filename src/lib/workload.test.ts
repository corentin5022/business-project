import { describe, expect, it } from 'vitest'
import { teamWorkload } from './workload'
import type { Task } from './types'

const NOW = new Date('2027-01-10T10:00:00Z')
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString()
const task = (o: Partial<Task> & { who?: [string, boolean][] }): Task => ({
  id: Math.random().toString(), project_id: 'p', title: 't', description: '', start_date: null, due_at: null, priority: 'medium',
  status: 'todo', position: 0, created_by: null, created_at: '', updated_at: '', subtasks: [],
  task_assignees: (o.who ?? []).map(([user_id, done]) => ({ user_id, done_at: done ? day(-1) : null, done_note: '' })), ...o,
} as Task)

describe('teamWorkload', () => {
  it('compte les parts ouvertes, en retard et de la semaine', () => {
    const tasks = [
      task({ who: [['a', false]], due_at: day(-2) }),
      task({ who: [['a', false], ['b', false]], due_at: day(3) }),
      task({ who: [['a', false]], due_at: day(20) }),
    ]
    const { rows } = teamWorkload(tasks, ['a', 'b'], NOW)
    expect(rows[0]).toEqual({ userId: 'a', open: 3, late: 1, week: 1 })
    expect(rows[1]).toEqual({ userId: 'b', open: 1, late: 0, week: 1 })
  })
  it('ignore les tâches terminées et les parts déjà cochées', () => {
    const tasks = [task({ who: [['a', false]], status: 'done' }), task({ who: [['a', true], ['b', false]] })]
    const { rows } = teamWorkload(tasks, ['a', 'b'], NOW)
    expect(rows.find((r) => r.userId === 'a')!.open).toBe(0)
    expect(rows.find((r) => r.userId === 'b')!.open).toBe(1)
  })
  it('compte les tâches sans responsable', () => {
    expect(teamWorkload([task({}), task({ status: 'done' }), task({ who: [['a', false]] })], ['a'], NOW).unassigned).toBe(1)
  })
  it('trie par charge décroissante', () => {
    const tasks = [task({ who: [['b', false]] }), task({ who: [['b', false]] }), task({ who: [['a', false]] })]
    expect(teamWorkload(tasks, ['a', 'b'], NOW).rows.map((r) => r.userId)).toEqual(['b', 'a'])
  })
})

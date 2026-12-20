import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { daysFromToday, formatDue, isOverdue, timeAgo } from './dates'
import type { Task } from './types'

describe('dates (heure de Paris)', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2027-01-12T11:00:00Z')) }) // 12 h à Paris
  afterEach(() => { vi.useRealTimers() })

  it('affiche l\'heure de Paris, pas l\'heure UTC', () => {
    expect(formatDue('2027-01-12T11:00:00Z')).toBe('Auj. 12:00')
    expect(formatDue('2027-01-13T11:00:00Z')).toBe('Demain 12:00')
  })
  it('gère « sans date »', () => {
    expect(formatDue(null)).toBe('Sans date')
    expect(daysFromToday(null)).toBeNull()
  })
  it('compte les jours entiers selon la date de Paris', () => {
    expect(daysFromToday('2027-01-12T22:30:00Z')).toBe(0) // 23 h 30 à Paris : encore le 12
    expect(daysFromToday('2027-01-12T23:30:00Z')).toBe(1) // 0 h 30 à Paris : déjà le 13
    expect(daysFromToday('2027-01-15T11:00:00Z')).toBe(3)
    expect(daysFromToday('2027-01-10T11:00:00Z')).toBe(-2)
  })
  it('repère une tâche en retard seulement si elle n\'est pas terminée', () => {
    const late = { due_at: '2027-01-11T11:00:00Z', status: 'todo' } as Task
    expect(isOverdue(late)).toBe(true)
    expect(isOverdue({ ...late, status: 'done' })).toBe(false)
    expect(isOverdue({ ...late, due_at: '2027-01-20T11:00:00Z' })).toBe(false)
    expect(isOverdue({ ...late, due_at: null })).toBe(false)
  })
  it('dit « il y a » en français', () => {
    expect(timeAgo('2027-01-12T10:59:30Z')).toBe('à l\'instant')
    expect(timeAgo('2027-01-12T09:00:00Z')).toBe('il y a 2 heures')
  })
})

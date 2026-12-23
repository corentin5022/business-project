import { describe, expect, it, vi } from 'vitest'
import { closeRead, isSeenOn } from './notifRead'

describe('notifications consultées', () => {
  it('reconnaît la page d’une notification', () => {
    expect(isSeenOn('/actualite', '/actualite', '')).toBe(true)
    expect(isSeenOn('/chat/abc?msg=12', '/chat/abc', '')).toBe(true)
    expect(isSeenOn('/chat/abc?msg=12', '/chat/autre', '')).toBe(false)
    expect(isSeenOn('/projets/p?tache=t1', '/projets/p', '?tache=t1')).toBe(true)
    expect(isSeenOn('/projets/p?tache=t1', '/projets/p', '')).toBe(false) // le projet seul ne montre pas la tâche
    expect(isSeenOn(null, '/', '')).toBe(false)
  })
  it('ne retire que les notifications lues', () => {
    const lue = { tag: 'a', close: vi.fn() }
    const nonLue = { tag: 'b', close: vi.fn() }
    closeRead([lue, nonLue], [{ id: 'a', read_at: '2026-12-23' }, { id: 'b', read_at: null }])
    expect(lue.close).toHaveBeenCalledOnce()
    expect(nonLue.close).not.toHaveBeenCalled()
  })
})

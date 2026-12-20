import { describe, expect, it } from 'vitest'
import { tallyPoll, type PollData } from './polls'

const poll = (votes: [string, string][], multiple = false): PollData => ({
  id: 'p', question: 'Quand ?', multiple, closed: false, created_by: null,
  poll_options: [{ id: 'o2', label: 'Mardi', position: 1 }, { id: 'o1', label: 'Lundi', position: 0 }],
  poll_votes: votes.map(([option_id, user_id]) => ({ option_id, user_id })),
})

describe('tallyPoll', () => {
  it('compte les voix, trie par position et marque la tête', () => {
    const t = tallyPoll(poll([['o1', 'a'], ['o1', 'b'], ['o2', 'c']]), 'a')
    expect(t.voters).toBe(3)
    expect(t.options.map((o) => o.label)).toEqual(['Lundi', 'Mardi'])
    expect(t.options[0]).toMatchObject({ count: 2, pct: 67, mine: true, leading: true })
    expect(t.options[1]).toMatchObject({ count: 1, pct: 33, mine: false, leading: false })
  })
  it('sans vote : rien en tête, 0 %', () => {
    const t = tallyPoll(poll([]), 'a')
    expect(t.voters).toBe(0)
    expect(t.options.every((o) => o.pct === 0 && !o.leading)).toBe(true)
  })
  it('choix multiples : une personne = un votant', () => {
    const t = tallyPoll(poll([['o1', 'a'], ['o2', 'a']], true), 'a')
    expect(t.voters).toBe(1)
    expect(t.options.map((o) => o.pct)).toEqual([100, 100])
  })
  it('égalité : les deux sont en tête', () => {
    const t = tallyPoll(poll([['o1', 'a'], ['o2', 'b']]), 'z')
    expect(t.options.every((o) => o.leading)).toBe(true)
  })
})

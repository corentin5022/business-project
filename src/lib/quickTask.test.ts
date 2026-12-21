import { describe, expect, it } from 'vitest'
import { evening, presetDay } from './quickTask'

describe('raccourcis de deadline', () => {
  const wed = new Date(2027, 0, 6, 10, 0) // mercredi 6 janvier 2027
  it('calcule les jours', () => {
    expect(presetDay('today', wed)).toBe('2027-01-06')
    expect(presetDay('tomorrow', wed)).toBe('2027-01-07')
    expect(presetDay('friday', wed)).toBe('2027-01-08')
    expect(presetDay('week', wed)).toBe('2027-01-13')
  })
  it('vendredi : jamais aujourd’hui', () => {
    expect(presetDay('friday', new Date(2027, 0, 8))).toBe('2027-01-15')
    expect(presetDay('friday', new Date(2027, 0, 9))).toBe('2027-01-15') // samedi
  })
  it('passe le mois et l’année', () => {
    expect(presetDay('tomorrow', new Date(2026, 11, 31))).toBe('2027-01-01')
  })
  it('met 18 h', () => expect(evening('2027-02-10')).toBe('2027-02-10T18:00'))
})

import { describe, expect, it } from 'vitest'
import { inOneHour, toLocalInput, tomorrowAtNine } from './reminders'

describe('rappels', () => {
  it('demain à 9 h, même en fin de mois', () => {
    const d = tomorrowAtNine(new Date(2027, 0, 31, 22, 15))
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2027, 1, 1, 9, 0])
  })
  it('dans une heure', () => {
    expect(inOneHour(new Date(2027, 0, 4, 10, 0)).getHours()).toBe(11)
  })
  it('format du champ datetime-local', () => {
    expect(toLocalInput(new Date(2027, 2, 5, 7, 4))).toBe('2027-03-05T07:04')
  })
})

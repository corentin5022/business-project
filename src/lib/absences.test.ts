import { describe, expect, it } from 'vitest'
import { absentOn, isAbsentOn, nextDay, rangeLabel, upcomingAbsences, type Absence } from './absences'

const a = (id: string, user: string, s: string, e: string): Absence => ({ id, workspace_id: 'w', user_id: user, starts_on: s, ends_on: e, reason: 'examens', note: '', created_at: '' })
const list = [a('1', 'u1', '2027-02-01', '2027-02-07'), a('2', 'u2', '2027-01-10', '2027-01-10')]

describe('absences', () => {
  it('détecte une absence un jour donné (bornes comprises)', () => {
    expect(isAbsentOn(list, 'u1', '2027-02-01')).toBe(true)
    expect(isAbsentOn(list, 'u1', '2027-02-07')).toBe(true)
    expect(isAbsentOn(list, 'u1', '2027-02-08')).toBe(false)
    expect(isAbsentOn(list, 'u2', '2027-02-03')).toBe(false)
  })
  it('liste les absents d\'un jour', () => {
    expect([...absentOn(list, '2027-02-03').keys()]).toEqual(['u1'])
  })
  it('garde seulement les absences non terminées, triées', () => {
    expect(upcomingAbsences(list, '2027-01-11').map((x) => x.id)).toEqual(['1'])
    expect(upcomingAbsences(list, '2027-01-01').map((x) => x.id)).toEqual(['2', '1'])
  })
  it('jour suivant (fin de mois et d\'année)', () => {
    expect(nextDay('2027-02-28')).toBe('2027-03-01')
    expect(nextDay('2027-12-31')).toBe('2028-01-01')
  })
  it('libellé de période', () => {
    expect(rangeLabel(list[1])).toMatch(/10/)
    expect(rangeLabel(list[0])).toContain('→')
  })
})

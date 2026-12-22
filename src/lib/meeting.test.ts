import { describe, expect, it } from 'vitest'
import { docText, meetingDoc, meetingTitle } from './meeting'

const names = new Map([['a', 'Ana'], ['b', 'Bob']])

describe('compte rendu de réunion', () => {
  it('donne un titre avec la date en français', () => {
    expect(meetingTitle('2027-01-05')).toBe('Réunion du 05/01/2027')
  })
  it('liste les présents, les décisions et les actions remplies', () => {
    const text = docText(meetingDoc({
      date: '2027-01-05', present: ['a', 'b'], decisions: '- Nom choisi\n\nBudget validé',
      actions: [{ what: 'Trouver un local', who: 'b', due: '2027-01-12' }, { what: '  ', who: 'a', due: '' }],
    }, names))
    expect(text).toBe('Présents\nAna, Bob\nDécisions\nNom choisi\nBudget validé\nActions à faire\nTrouver un local — Bob — pour le 12/01/2027')
  })
  it('reste lisible quand rien n’est rempli', () => {
    expect(docText(meetingDoc({ date: '2027-01-05', present: [], decisions: '', actions: [] }, names))).toContain('Aucune.')
  })
})

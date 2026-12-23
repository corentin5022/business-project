import { describe, expect, it } from 'vitest'
import { badgeText, countFor, sectionOfPage, sumFor } from './badges'
import { SECTIONS } from './nav'

const counts = new Map([['actualite', 2], ['notes', 4], ['fichiers', 1], ['idees', 3]])

describe('pastilles', () => {
  it('rattache chaque page à sa section, sous-pages comprises', () => {
    expect(sectionOfPage('/notes/123')).toBe('notes')
    expect(sectionOfPage('/mes-taches')).toBe('taches')
    expect(sectionOfPage('/')).toBeNull()
    expect(sectionOfPage('/gantt')).toBeNull() // le Gantt ne montre pas les nouveaux événements
  })
  it('additionne les onglets d’une entrée du menu', () => {
    expect(sumFor(SECTIONS.fichiers, counts, 0)).toBe(5)
    expect(sumFor(SECTIONS.chat, counts, 7)).toBe(10)
    expect(sumFor(SECTIONS.accueil, counts, 7)).toBe(2)
    expect(countFor('/calendrier', counts, 7)).toBe(0)
  })
  it('reste lisible au-delà de 99', () => {
    expect(badgeText(8)).toBe('8')
    expect(badgeText(250)).toBe('99+')
  })
})

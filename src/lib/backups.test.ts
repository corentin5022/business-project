import { describe, expect, it } from 'vitest'
import { backupFileName, backupIsStale, backupSummary } from './backups'

describe('sauvegardes', () => {
  it('construit un nom de fichier sans accents ni espaces', () => {
    expect(backupFileName('Équipe démo !', '2027-01-10T03:00:00Z')).toBe('sauvegarde-equipe-demo-2027-01-10.json')
  })
  it('garde un nom valide si le nom d\'espace est vide', () => {
    expect(backupFileName('???', '2027-01-10T03:00:00Z')).toBe('sauvegarde-equipe-2027-01-10.json')
  })
  it('résume les compteurs avec les bons pluriels', () => {
    expect(backupSummary({ projets: 1, taches: 12, messages: 0, notes: 2 })).toBe('1 projet · 12 tâches · 0 message · 2 notes')
  })
  it('signale l\'absence de sauvegarde', () => {
    expect(backupIsStale([])).toBe(true)
  })
  it('juge récente une sauvegarde de moins de 9 jours', () => {
    const now = Date.parse('2027-01-12T12:00:00Z')
    expect(backupIsStale([{ created_at: '2027-01-10T03:00:00Z' }], now)).toBe(false)
    expect(backupIsStale([{ created_at: '2027-01-01T03:00:00Z' }], now)).toBe(true)
  })
  it('regarde la plus récente de la liste', () => {
    const now = Date.parse('2027-01-12T12:00:00Z')
    expect(backupIsStale([{ created_at: '2026-12-01T00:00:00Z' }, { created_at: '2027-01-11T03:00:00Z' }], now)).toBe(false)
  })
})

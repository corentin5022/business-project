import { describe, expect, it } from 'vitest'
import { readShare } from './share'

const q = (o: Record<string, string>) => '?' + new URLSearchParams(o).toString()

describe('partage depuis le téléphone', () => {
  it('rassemble titre, texte et lien sans répétition', () => {
    expect(readShare(q({ titre_partage: 'Un lieu', lien_partage: 'https://exemple.fr' }))).toBe('Un lieu\nhttps://exemple.fr')
    expect(readShare(q({ texte_partage: 'Regarde https://exemple.fr', lien_partage: 'https://exemple.fr' }))).toBe('Regarde https://exemple.fr')
    expect(readShare(q({ texte_partage: 'x'.repeat(5000) }))).toHaveLength(4000)
  })
  it('ne fait rien sur une adresse normale', () => {
    expect(readShare('')).toBeNull()
    expect(readShare('?autre=1')).toBeNull()
  })
})

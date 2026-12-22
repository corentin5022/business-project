import { describe, expect, it } from 'vitest'
import { normalizeLink } from './drive'

describe('liens dans les Fichiers', () => {
  it('complète une adresse sans https', () => {
    expect(normalizeLink('docs.google.com/presentation/d/abc')).toBe('https://docs.google.com/presentation/d/abc')
    expect(normalizeLink('  https://www.canva.com/design/x  ')).toBe('https://www.canva.com/design/x')
  })

  it('refuse ce qui n’est pas une adresse web', () => {
    for (const bad of ['', 'bonjour', 'javascript:alert(1)', 'file:///c:/a', 'deux mots.fr ici', 'data:text/html,x'])
      expect(normalizeLink(bad)).toBeNull()
  })
})

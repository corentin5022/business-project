import { describe, expect, it } from 'vitest'
import { isNew, readersOf, type Fresh } from './fresh'

const fresh: Fresh = { section: 'idees', since: '2026-12-23T10:00:00+00:00' }

describe('étiquette Nouveau', () => {
  it('ne marque que ce que les autres ont ajouté depuis ma dernière visite', () => {
    expect(isNew(fresh, 'idees', '2026-12-23T11:00:00Z', 'ben', 'ana')).toBe(true)
    expect(isNew(fresh, 'idees', '2026-12-23T09:00:00Z', 'ben', 'ana')).toBe(false)
    expect(isNew(fresh, 'idees', '2026-12-23T11:00:00Z', 'ana', 'ana')).toBe(false)
    expect(isNew(fresh, 'notes', '2026-12-23T11:00:00Z', 'ben', 'ana')).toBe(false)
    expect(isNew(null, 'idees', '2026-12-23T11:00:00Z', 'ben', 'ana')).toBe(false)
  })
})

describe('vu par', () => {
  const reads = new Map([['ben', '2026-12-23T12:00:00Z'], ['cle', '2026-12-23T08:00:00Z'], ['ana', '2026-12-23T12:00:00Z']])
  it('liste les lecteurs sans l’auteur', () => {
    expect(readersOf('2026-12-23T10:00:00Z', 'ana', reads, ['ana', 'ben', 'cle'])).toEqual({ seen: ['ben'], all: false })
    expect(readersOf('2026-12-23T07:00:00Z', 'ana', reads, ['ana', 'ben', 'cle'])).toEqual({ seen: ['ben', 'cle'], all: true })
    expect(readersOf('2026-12-23T07:00:00Z', 'ana', reads, ['ana'])).toEqual({ seen: [], all: false })
  })
})

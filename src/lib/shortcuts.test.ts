import { describe, expect, it } from 'vitest'
import { GO_SHORTCUTS, goTarget } from './shortcuts'

describe('raccourcis', () => {
  it('trouve la destination, sans tenir compte de la casse', () => {
    expect(goTarget('t')).toBe('/mes-taches')
    expect(goTarget('T')).toBe('/mes-taches')
    expect(goTarget('z')).toBeNull()
  })
  it('chaque lettre est unique', () => {
    const keys = GO_SHORTCUTS.map((s) => s.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

import { describe, expect, it } from 'vitest'
import { cleanResetCode } from './passwordReset'

describe('cleanResetCode', () => {
  it('garde les chiffres seulement', () => expect(cleanResetCode('1234 5678')).toBe('12345678'))
  it('coupe à 8 chiffres', () => expect(cleanResetCode('123456789012')).toBe('12345678'))
  it('ignore les lettres', () => expect(cleanResetCode('ab12-cd34')).toBe('1234'))
})

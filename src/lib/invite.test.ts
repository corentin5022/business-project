import { describe, expect, it } from 'vitest'
import { cleanCode, inviteLink, inviteMessage } from './invite'

describe('invitation par lien', () => {
  it('nettoie le code et refuse ce qui n’en est pas un', () => {
    expect(cleanCode(' ab12cd ')).toBe('AB12CD')
    expect(cleanCode('a b')).toBe('')
    expect(cleanCode('<script>')).toBe('')
  })
  it('met le code après le #, jamais dans la partie envoyée au serveur', () => {
    const url = new URL(inviteLink('AB12CD'))
    expect(url.search).toBe('')
    expect(url.pathname).toBe('/')
    expect(url.hash).toBe('#/rejoindre/AB12CD')
  })
  it('prépare un message complet', () => {
    const m = inviteMessage('Business Plan', 'AB12CD')
    expect(m).toContain(inviteLink('AB12CD'))
    expect(m).toContain('le code AB12CD est déjà rempli')
  })
})

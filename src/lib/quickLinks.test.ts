import { describe, expect, it } from 'vitest'
import { embedUrl, firstUrl, linkKind } from './quickLinks'

describe('icône des raccourcis', () => {
  it('reconnaît Canva, Google et Microsoft', () => {
    expect(linkKind('https://www.canva.com/design/abc/edit')).toBe('canva')
    expect(linkKind('https://docs.google.com/document/d/abc')).toBe('doc')
    expect(linkKind('https://docs.google.com/spreadsheets/d/abc')).toBe('sheet')
    expect(linkKind('https://docs.google.com/presentation/d/abc')).toBe('slides')
    expect(linkKind('https://1drv.ms/x/s!abc')).toBe('sheet')
    expect(linkKind('https://ecole.sharepoint.com/:w:/s/equipe/abc')).toBe('doc')
    expect(linkKind('https://drive.google.com/drive/folders/abc')).toBe('drive')
  })

  it('ne se laisse pas tromper par un faux nom de domaine', () => {
    expect(linkKind('https://faux-canva.com.exemple.fr/')).toBe('other')
    expect(linkKind('n’importe quoi')).toBe('other')
  })
})

describe('aperçus dans le fil', () => {
  it('fabrique une adresse d’aperçu pour Google, Canva et YouTube', () => {
    expect(embedUrl('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKl/edit#gid=0')).toBe('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKl/preview')
    expect(embedUrl('https://www.canva.com/design/DAF123/tok456/edit')).toBe('https://www.canva.com/design/DAF123/tok456/view?embed')
    expect(embedUrl('https://youtu.be/dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  })

  it('ne met dans un cadre que les sites prévus', () => {
    expect(embedUrl('https://exemple.fr/page')).toBeNull()
    expect(embedUrl('https://docs.google.com.piege.fr/document/d/1AbCdEfGhIjKl')).toBeNull()
    expect(embedUrl('javascript:alert(1)')).toBeNull()
  })

  it('repère un lien écrit dans le message', () => {
    expect(firstUrl('Regardez https://exemple.fr/a, c’est top')).toBe('https://exemple.fr/a')
    expect(firstUrl('rien ici')).toBeNull()
  })
})

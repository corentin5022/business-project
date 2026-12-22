import { describe, expect, it } from 'vitest'
import { bpProject, sectionTabs } from './nav'

describe('onglets des sections', () => {
  it('regroupe le Gantt avec le calendrier et les idées avec le chat', () => {
    expect(sectionTabs('/gantt')?.map((t) => t.label)).toEqual(['Calendrier', 'Gantt'])
    expect(sectionTabs('/chat/abc')?.map((t) => t.label)).toEqual(['Discussions', 'Idées'])
    expect(sectionTabs('/notes/abc')?.map((t) => t.label)).toEqual(['Fichiers', 'Notes'])
  })
  it('ne met pas d’onglets ailleurs', () => {
    expect(sectionTabs('/mes-taches')).toBeNull()
    expect(sectionTabs('/projets/abc')).toBeNull()
  })
})

describe('projet du Dossier BP', () => {
  const p = (name: string, created_at = '2026-01-01', archived_at: string | null = null) => ({ name, created_at, archived_at })
  it('reconnaît Business Project et Business Plan, pas Business Game', () => {
    expect(bpProject([p('Business Game'), p('Business Project')])?.name).toBe('Business Project')
    expect(bpProject([p('business plan')])?.name).toBe('business plan')
    expect(bpProject([p('Business Game')])).toBeUndefined()
  })
  it('préfère un projet actif, puis le plus ancien', () => {
    expect(bpProject([p('Business Plan', '2026-02-01'), p('Business Project', '2026-01-01')])?.name).toBe('Business Project')
    expect(bpProject([p('Business Project', '2026-01-01', '2026-03-01'), p('Business Plan', '2026-02-01')])?.name).toBe('Business Plan')
  })
})

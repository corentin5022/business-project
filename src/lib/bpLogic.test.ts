import { describe, expect, it } from 'vitest'
import { BP_DATES, checkProgress, countdownLabel, daysUntil, ORAL_CHECKS, WRITTEN_CHECKS } from './bp'
import { biggestGaps, ECRIT, GRIDS, ORAL, totals } from './bpGrid'
import { balanceAlerts, fmtClock, shares } from './oralTimer'
import { TEMPLATE_PROJECT, TEMPLATE_TASKS } from './bpTemplate'

describe('grilles', () => {
  it('chaque grille fait 200 points avec le bonus', () => {
    for (const k of ['ecrit', 'oral'] as const) expect(GRIDS[k].reduce((s, c) => s + c.max, 0) + 10).toBe(200)
  })
  it('calcule le total et la note sur 20', () => {
    const v = Object.fromEntries(ECRIT.map((c) => [c.key, String(c.max)]))
    expect(totals('ecrit', { ...v, bonus: '10' })).toMatchObject({ total: 200, outOf20: 20 })
    expect(totals('ecrit', { ...v, malus: '40' }).total).toBe(150)
  })
  it('borne les valeurs et ne descend pas sous zéro', () => {
    expect(totals('oral', { concept: '99', malus: '999' })).toMatchObject({ fond: 10, malus: 20, total: 0 })
    expect(totals('oral', { concept: '-5' }).total).toBe(0)
  })
  it('classe les plus gros écarts', () => {
    const v = Object.fromEntries(ORAL.map((c) => [c.key, String(c.max)]))
    const gaps = biggestGaps('oral', { ...v, argumentation: '10', originalite: '15' })
    expect(gaps.map((g) => g.key)).toEqual(['argumentation', 'originalite'])
  })
})

describe('échéances', () => {
  it('compte les jours à Paris', () => {
    expect(daysUntil(BP_DATES.written, new Date('2027-02-03T10:00:00Z'))).toBe(7)
    expect(daysUntil(BP_DATES.written, new Date('2027-02-10T23:30:00Z'))).toBe(-1) // déjà le 11 à Paris
    expect(countdownLabel(0)).toBe('c’est aujourd’hui')
    expect(countdownLabel(1)).toBe('demain')
    expect(countdownLabel(-3)).toBe('passé')
  })
  it('progression de checklist', () => {
    expect(checkProgress(WRITTEN_CHECKS, { 'w-cover': '1', 'w-toc': '1', 'w-pages': '' })).toMatchObject({ done: 2, total: WRITTEN_CHECKS.length })
    expect(new Set([...WRITTEN_CHECKS, ...ORAL_CHECKS].map((c) => c.key)).size).toBe(WRITTEN_CHECKS.length + ORAL_CHECKS.length)
  })
})

describe('minuteur', () => {
  it('formate et répartit', () => {
    expect(fmtClock(1200)).toBe('20:00')
    expect(fmtClock(65)).toBe('01:05')
    expect(shares({ a: 60, b: 180 }, ['a', 'b', 'c']).map((s) => s.pct)).toEqual([25, 75, 0])
  })
  it('alerte sur un déséquilibre', () => {
    expect(balanceAlerts({ a: 100, b: 10 }, ['a', 'b'])).toEqual([]) // pas assez de temps écoulé
    expect(balanceAlerts({ a: 300, b: 60, c: 60 }, ['a', 'b', 'c'])).toEqual([{ id: 'a', kind: 'too-much' }])
    expect(balanceAlerts({ a: 300, b: 280, c: 20 }, ['a', 'b', 'c'])).toEqual([{ id: 'c', kind: 'too-little' }])
  })
})

describe('modèle de projet', () => {
  it('dates cohérentes et dans la période', () => {
    for (const t of TEMPLATE_TASKS) {
      expect(t.due >= TEMPLATE_PROJECT.start_date && t.due <= TEMPLATE_PROJECT.end_date).toBe(true)
      expect(t.subtasks.length).toBeGreaterThan(0)
    }
    expect(TEMPLATE_TASKS.at(-1)!.due).toBe(BP_DATES.defense)
    expect(TEMPLATE_TASKS.find((t) => t.title === 'RENDU ÉCRIT')!.due).toBe(BP_DATES.written)
  })
  it('dépendances valides : vers une tâche antérieure et plus tôt dans le temps', () => {
    TEMPLATE_TASKS.forEach((t, i) => {
      for (const j of t.after ?? []) {
        expect(j).toBeLessThan(i)
        expect(TEMPLATE_TASKS[j].due <= t.due).toBe(true)
      }
    })
  })
})

import { estimates } from './bpFigures'
describe('chiffres clés', () => {
  it('estime le CA et les investissements', () => {
    const e = estimates({ ticket: '25', couverts_midi: '30', couverts_soir: '40', jours: '300', fonds: '100000', travaux: '50000', masse_salariale: '200000' })
    expect(e.ca).toBe(525000)
    expect(e.investissements).toBe(150000)
    expect(e.partSalaires).toBe(42)
  })
  it('ne calcule rien sans données', () => {
    expect(estimates({})).toEqual({ ca: null, investissements: null, partSalaires: null, loyerAnnuel: null })
    expect(estimates({ ticket: 'abc', jours: '300' }).ca).toBeNull()
    expect(estimates({ loyer: '2 500' }).loyerAnnuel).toBeNull()
    expect(estimates({ loyer: '2500,5' }).loyerAnnuel).toBe(30006)
  })
})

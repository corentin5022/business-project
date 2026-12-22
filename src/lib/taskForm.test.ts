import { describe, expect, it } from 'vitest'
import { assigneeDelta, changedColumns, fieldsFromTask, isDirty, rebase, type TaskFields } from './taskForm'

const base: TaskFields = { title: 'Budget', description: '', start: '', due: '2027-01-20T18:00', priority: 'medium', status: 'todo', repeat: '', assignees: ['a'] }

describe('formulaire de tâche à plusieurs', () => {
  it("n'envoie que ce que j'ai changé", () => {
    expect(changedColumns(base, { ...base, description: 'Détail' })).toEqual({ description: 'Détail' })
    expect(changedColumns(base, base)).toEqual({})
    expect(isDirty(base, base)).toBe(false)
  })

  it("ne défait pas le statut ni l'ajout d'un collègue", () => {
    const mine = { ...base, description: 'Ma note' }
    const theirs: TaskFields = { ...base, status: 'done', assignees: ['a', 'b'] }
    const { form, conflicts } = rebase(base, mine, theirs)
    expect(form).toMatchObject({ description: 'Ma note', status: 'done', assignees: ['a', 'b'] })
    expect(conflicts).toEqual([])
    expect(changedColumns(theirs, form)).toEqual({ description: 'Ma note' })
    expect(assigneeDelta(theirs, form)).toEqual({ add: [], remove: [] })
  })

  it('signale quand on a modifié le même champ', () => {
    const { form, conflicts } = rebase(base, { ...base, title: 'Le mien' }, { ...base, title: 'Le sien' })
    expect(form.title).toBe('Le mien')
    expect(conflicts).toEqual(['title'])
  })

  it('garde mes retraits et mes ajouts de responsables', () => {
    const { form } = rebase(base, { ...base, assignees: ['c'] }, { ...base, assignees: ['a', 'b'] })
    expect(form.assignees).toEqual(['b', 'c'])
  })

  it('part d’un formulaire vide pour une nouvelle tâche', () => {
    expect(fieldsFromTask(undefined)).toMatchObject({ title: '', status: 'todo', assignees: [] })
  })
})

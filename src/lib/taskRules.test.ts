import { describe, expect, it } from 'vitest'
import { blockedMessage, unfinishedPrerequisites } from './taskRules'
import type { Dependency, Task } from './types'

const t = (id: string, title: string, status: Task['status']) => ({ id, title, status }) as Task
const tasks = [t('a', 'Étude', 'done'), t('b', 'Questionnaire', 'in_progress'), t('c', 'Analyse', 'todo')]
const deps: Dependency[] = [
  { task_id: 'c', depends_on_task_id: 'a' },
  { task_id: 'c', depends_on_task_id: 'b' },
]

describe('règles de dépendance entre tâches', () => {
  it('ne liste que les prérequis pas encore terminés', () => {
    expect(unfinishedPrerequisites('c', deps, tasks).map((x) => x.id)).toEqual(['b'])
  })
  it('une tâche sans prérequis n\'est jamais bloquée', () => {
    expect(unfinishedPrerequisites('a', deps, tasks)).toEqual([])
  })
  it('bloque le passage en cours ou terminé tant qu\'un prérequis n\'est pas fait', () => {
    const blockers = unfinishedPrerequisites('c', deps, tasks)
    expect(blockedMessage('in_progress', blockers)).toContain('Questionnaire')
    expect(blockedMessage('done', blockers)).toContain('Questionnaire')
  })
  it('autorise toujours de remettre une tâche « à faire »', () => {
    expect(blockedMessage('todo', unfinishedPrerequisites('c', deps, tasks))).toBeNull()
  })
  it('n\'affiche aucun message quand rien ne bloque', () => {
    expect(blockedMessage('done', [])).toBeNull()
  })
})

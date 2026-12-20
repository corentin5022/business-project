import { describe, expect, it } from 'vitest'
import { breadcrumb, canMoveTo, descendants, listLocation, sortFiles } from './explorerModel'
import type { FileRow, FolderRow, Project } from '../../lib/types'

const file = (o: Partial<FileRow>) => ({ id: 'f', project_id: null, task_id: null, message_id: null, folder_id: null, name: 'x.txt', mime_type: 'text/plain', size_bytes: 1, created_at: '2027-01-05T10:00:00Z', ...o }) as FileRow
const folder = (o: Partial<FolderRow>) => ({ id: 'd', project_id: null, parent_id: null, name: 'Dossier', ...o }) as FolderRow
const projects = [{ id: 'p1', name: 'Business plan' }] as Project[]

describe('explorateur de fichiers', () => {
  const folders = [folder({ id: 'd1', name: 'Admin' }), folder({ id: 'd2', name: 'Factures', parent_id: 'd1' }), folder({ id: 'd3', name: 'Plan', project_id: 'p1' })]
  const files = [
    file({ id: 'a', name: 'racine.txt' }),
    file({ id: 'b', name: 'facture.pdf', folder_id: 'd2' }),
    file({ id: 'c', name: 'projet.docx', project_id: 'p1' }),
    file({ id: 'd', name: 'piece-tache.png', project_id: 'p1', task_id: 't1' }),
    file({ id: 'e', name: 'piece-chat.png', message_id: 'm1' }),
  ]

  it('liste le contenu du dossier Général', () => {
    const r = listLocation({ area: 'general', folderId: null }, files, folders)
    expect(r.files.map((f) => f.id)).toEqual(['a'])
    expect(r.folders.map((f) => f.id)).toEqual(['d1'])
  })
  it('entre dans un sous-dossier', () => {
    const r = listLocation({ area: 'general', folderId: 'd2' }, files, folders)
    expect(r.files.map((f) => f.id)).toEqual(['b'])
  })
  it('sépare les fichiers du projet des pièces jointes de tâches et du chat', () => {
    const r = listLocation({ area: 'project', projectId: 'p1', folderId: null }, files, folders)
    expect(r.files.map((f) => f.id)).toEqual(['c'])
    expect(r.taskFiles).toBe(1)
    expect(listLocation({ area: 'chat' }, files, folders).files.map((f) => f.id)).toEqual(['e'])
  })
  it('construit le fil d\'Ariane', () => {
    const crumbs = breadcrumb({ area: 'general', folderId: 'd2' }, folders, projects)
    expect(crumbs.map((c) => c.label)).toEqual(['Fichiers', 'Général', 'Admin', 'Factures'])
    expect(breadcrumb({ area: 'project', projectId: 'p1', folderId: 'd3' }, folders, projects).map((c) => c.label)).toEqual(['Fichiers', 'Business plan', 'Plan'])
  })
  it('ne déplace un fichier que dans le même projet', () => {
    expect(canMoveTo(files[2], 'p1')).toBe(true)
    expect(canMoveTo(files[2], null)).toBe(false)
    expect(canMoveTo(files[3], 'p1')).toBe(false) // pièce jointe de tâche : fixe
  })
  it('trouve tous les sous-dossiers', () => {
    expect(descendants('d1', folders)).toEqual(['d2'])
    expect(descendants('d2', folders)).toEqual([])
  })
  it('trie par nom en comprenant les nombres', () => {
    const list = [file({ id: '1', name: 'doc10.txt' }), file({ id: '2', name: 'doc2.txt' })]
    expect(sortFiles(list, 'name', true).map((f) => f.id)).toEqual(['2', '1'])
    expect(sortFiles(list, 'name', false).map((f) => f.id)).toEqual(['1', '2'])
  })
  it('trie par taille', () => {
    const list = [file({ id: '1', size_bytes: 50 }), file({ id: '2', size_bytes: 5 })]
    expect(sortFiles(list, 'size', true).map((f) => f.id)).toEqual(['2', '1'])
  })
})

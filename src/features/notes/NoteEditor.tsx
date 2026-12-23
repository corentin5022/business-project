import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, EditorContent, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Collaboration from '@tiptap/extension-collaboration'
import CollaborationCaret from '@tiptap/extension-collaboration-caret'
import Placeholder from '@tiptap/extension-placeholder'
import { TaskList } from '@tiptap/extension-task-list'
import { TaskItem } from '@tiptap/extension-task-item'
import * as Y from 'yjs'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { fromB64, SupabaseYProvider, toB64 } from '../../lib/yjsSupabase'
import type { NoteFull, Profile } from '../../lib/types'

type SaveState = 'saved' | 'dirty' | 'saving' | 'error'

const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6']
const colorFor = (id: string) => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length]

// Éditeur de note : texte enrichi, édition simultanée (Yjs + Supabase Realtime), sauvegarde automatique.
export default function NoteEditor(props: {
  note: NoteFull
  me: Profile | undefined
  onSaveState: (s: SaveState, error?: string) => void
  onTaskFromText?: (text: string) => void
}) {
  // Le document et la connexion temps réel sont créés dans un effet (et détruits à la sortie) :
  // indispensable pour que React.StrictMode (qui monte deux fois en développement) ne casse rien.
  const note = props.note
  const [ctx, setCtx] = useState<{ doc: Y.Doc; provider: SupabaseYProvider } | null>(null)
  useEffect(() => {
    const doc = new Y.Doc()
    if (note.ydoc) Y.applyUpdate(doc, fromB64(note.ydoc))
    const provider = new SupabaseYProvider(doc, note.id)
    setCtx({ doc, provider })
    return () => { provider.destroy(); setCtx(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id])
  if (!ctx) return <p className="text-sm text-slate-400">Ouverture de la note…</p>
  return <Inner key={note.id} {...props} doc={ctx.doc} provider={ctx.provider} />
}

function Inner({ note, me, onSaveState, onTaskFromText, doc, provider }: {
  note: NoteFull
  me: Profile | undefined
  onSaveState: (s: SaveState, error?: string) => void
  onTaskFromText?: (text: string) => void
  doc: Y.Doc
  provider: SupabaseYProvider
}) {
  const [others, setOthers] = useState<{ name: string; color: string }[]>([])
  const editorRef = useRef<Editor | null>(null)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const saving = useRef(false)

  const user = useMemo(() => ({
    name: me ? (me.first_name || 'Moi') : 'Moi',
    color: colorFor(me?.id ?? note.id),
  }), [me, note.id])

  async function save() {
    if (saving.current || !dirty.current) return
    saving.current = true
    dirty.current = false
    onSaveState('saving')
    try {
      // On fusionne d'abord ce qui est déjà en base (au cas où un collègue a enregistré entre-temps).
      const { data: remote } = await supabase.from('notes').select('ydoc').eq('id', note.id).maybeSingle()
      if (remote?.ydoc) Y.applyUpdate(doc, fromB64(remote.ydoc), 'merge')
      const text = editorRef.current?.getText({ blockSeparator: '\n' }) ?? ''
      const { error } = await supabase.from('notes')
        .update({ ydoc: toB64(Y.encodeStateAsUpdate(doc)), text_content: text.slice(0, 200_000) }).eq('id', note.id)
      if (error) throw new Error(frenchError(error.message))
      onSaveState(dirty.current ? 'dirty' : 'saved')
    } catch (e) {
      dirty.current = true
      onSaveState('error', (e as Error).message)
    }
    saving.current = false
    if (dirty.current) schedule(3000)
  }
  function schedule(ms: number) {
    clearTimeout(timer.current)
    timer.current = setTimeout(save, ms)
  }

  useEffect(() => {
    const onUpdate = (_u: Uint8Array, origin: unknown) => {
      if (origin === 'merge') return
      dirty.current = true
      onSaveState('dirty')
      schedule(origin === provider ? 5000 : 1500) // modifications reçues d'un collègue : on laisse d'abord son navigateur enregistrer
    }
    doc.on('update', onUpdate)
    const flush = () => { clearTimeout(timer.current); void save() }
    window.addEventListener('beforeunload', flush)
    return () => {
      doc.off('update', onUpdate)
      window.removeEventListener('beforeunload', flush)
      clearTimeout(timer.current)
      void save() // dernière sauvegarde en quittant la note
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, provider])

  useEffect(() => {
    const refresh = () => {
      const list: { name: string; color: string }[] = []
      provider.awareness.getStates().forEach((s, id) => {
        const u = (s as { user?: { name: string; color: string } }).user
        if (id !== doc.clientID && u) list.push(u)
      })
      setOthers(list)
    }
    provider.awareness.on('change', refresh)
    return () => provider.awareness.off('change', refresh)
  }, [provider, doc])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ undoRedo: false, link: { openOnClick: false, autolink: true } }),
      Placeholder.configure({ placeholder: 'Écris ici… (la barre du haut propose titres, listes, cases à cocher)' }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Collaboration.configure({ document: doc }),
      CollaborationCaret.configure({ provider, user }),
    ],
    editorProps: { attributes: { class: 'note-editor', 'aria-label': 'Contenu de la note' } },
  }, [doc, provider])
  editorRef.current = editor

  return (
    <div>
      <div className="mb-2 flex min-h-6 flex-wrap items-center gap-2 text-xs text-slate-500">
        {others.length > 0 && (
          <span aria-live="polite" className="flex items-center gap-1">
            {others.map((o, i) => <span key={i} className="rounded-full px-2 py-0.5 text-white" style={{ background: o.color }}>{o.name}</span>)}
            {others.length > 1 ? 'modifient' : 'modifie'} cette note
          </span>
        )}
      </div>
      <Toolbar editor={editor} onTask={onTaskFromText} />
      <div className="relative rounded-b-xl border border-t-0 border-slate-200 bg-white px-5 py-4 dark:border-slate-700 dark:bg-slate-800">
        <EditorContent editor={editor} />
        <LinkBubble editor={editor} />
      </div>
    </div>
  )
}

// Un clic dans un lien place le curseur (pour écrire) : cette bulle, sous le lien, permet de l’ouvrir.
function LinkBubble({ editor }: { editor: Editor | null }) {
  const anchor = useRef<HTMLDivElement>(null)
  const [link, setLink] = useState<{ href: string; top: number; left: number } | null>(null)
  useEffect(() => {
    if (!editor) return
    const update = () => {
      const href = String(editor.getAttributes('link').href ?? '')
      const box = anchor.current?.parentElement
      if (!box || !editor.isActive('link') || !/^https?:\/\//i.test(href)) return setLink(null)
      const at = editor.view.coordsAtPos(editor.state.selection.from)
      const r = box.getBoundingClientRect()
      setLink({ href, top: at.bottom - r.top + 6, left: Math.max(8, Math.min(at.left - r.left, r.width - 160)) })
    }
    editor.on('selectionUpdate', update)
    editor.on('update', update)
    return () => { editor.off('selectionUpdate', update); editor.off('update', update) }
  }, [editor])
  return (
    <div ref={anchor}>
      {link && (
        <a href={link.href} target="_blank" rel="noreferrer" style={{ top: link.top, left: link.left }}
          className="absolute z-10 whitespace-nowrap rounded-md bg-indigo-600 px-2.5 py-1.5 text-sm font-medium text-white shadow-lg hover:bg-indigo-500">Ouvrir le lien ↗</a>
      )}
    </div>
  )
}

function Toolbar({ editor, onTask }: { editor: Editor | null; onTask?: (text: string) => void }) {
  const [, force] = useState(0)
  useEffect(() => {
    if (!editor) return
    const r = () => force((n) => n + 1)
    editor.on('transaction', r)
    return () => { editor.off('transaction', r) }
  }, [editor])
  if (!editor) return <div className="h-10" />
  const c = () => editor.chain().focus()
  const btn = (label: string, title: string, active: boolean, run: () => void, disabled = false) => (
    <button key={title} type="button" title={title} aria-label={title} aria-pressed={active} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} onClick={run}
      className={'min-w-8 rounded-md px-2 py-1 text-sm disabled:opacity-40 ' + (active ? 'bg-indigo-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-700')}>{label}</button>
  )
  const sep = <span className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-600" aria-hidden />
  return (
    <div role="toolbar" aria-label="Mise en forme" className="flex flex-wrap items-center gap-0.5 rounded-t-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-900">
      {btn('↶', 'Annuler', false, () => c().undo().run(), !editor.can().undo())}
      {btn('↷', 'Rétablir', false, () => c().redo().run(), !editor.can().redo())}
      {sep}
      {btn('H1', 'Titre 1', editor.isActive('heading', { level: 1 }), () => c().toggleHeading({ level: 1 }).run())}
      {btn('H2', 'Titre 2', editor.isActive('heading', { level: 2 }), () => c().toggleHeading({ level: 2 }).run())}
      {btn('H3', 'Titre 3', editor.isActive('heading', { level: 3 }), () => c().toggleHeading({ level: 3 }).run())}
      {sep}
      {btn('G', 'Gras', editor.isActive('bold'), () => c().toggleBold().run())}
      {btn('I', 'Italique', editor.isActive('italic'), () => c().toggleItalic().run())}
      {btn('S', 'Souligné', editor.isActive('underline'), () => c().toggleUnderline().run())}
      {btn('B̶', 'Barré', editor.isActive('strike'), () => c().toggleStrike().run())}
      {btn('</>', 'Code', editor.isActive('code'), () => c().toggleCode().run())}
      {sep}
      {btn('• Liste', 'Liste à puces', editor.isActive('bulletList'), () => c().toggleBulletList().run())}
      {btn('1. Liste', 'Liste numérotée', editor.isActive('orderedList'), () => c().toggleOrderedList().run())}
      {btn('☑ Tâches', 'Cases à cocher', editor.isActive('taskList'), () => c().toggleTaskList().run())}
      {btn('❝', 'Citation', editor.isActive('blockquote'), () => c().toggleBlockquote().run())}
      {sep}
      {btn('🔗', 'Lien', editor.isActive('link'), () => {
        const prev = editor.getAttributes('link').href as string | undefined
        const url = window.prompt('Adresse du lien (laisse vide pour retirer)', prev ?? 'https://')
        if (url === null) return
        if (url.trim() === '' || url.trim() === 'https://') c().extendMarkRange('link').unsetLink().run()
        else c().extendMarkRange('link').setLink({ href: /^https?:\/\//i.test(url.trim()) ? url.trim() : 'https://' + url.trim() }).run()
      })}
      {btn('―', 'Ligne de séparation', false, () => c().setHorizontalRule().run())}
      {onTask && sep}
      {onTask && btn('➕ Tâche', 'Créer une tâche à partir du texte sélectionné (ou de la ligne où tu écris)', false, () => {
        const { from, to, empty, $from } = editor.state.selection
        const text = (empty ? $from.parent.textContent : editor.state.doc.textBetween(from, to, ' ')).trim()
        onTask(text)
      })}
    </div>
  )
}

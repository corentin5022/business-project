// Compte rendu de réunion : construit le contenu de la note à partir du formulaire.
export type Action = { what: string; who: string; due: string } // who = id d'un membre ou '' ; due = AAAA-MM-JJ ou ''
export type Meeting = { date: string; present: string[]; decisions: string; actions: Action[] }

type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string }

const fr = (day: string) => day.split('-').reverse().join('/')
export const meetingTitle = (date: string) => `Réunion du ${fr(date)}`

const paragraph = (text: string): Node => (text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' })
const heading = (text: string): Node => ({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] })
const list = (lines: string[]): Node => ({ type: 'bulletList', content: lines.map((l) => ({ type: 'listItem', content: [paragraph(l)] })) })

export const filledActions = (actions: Action[]) => actions.filter((a) => a.what.trim())

export function meetingDoc(m: Meeting, names: Map<string, string>): Node {
  const decisions = m.decisions.split('\n').map((l) => l.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean)
  const actions = filledActions(m.actions).map((a) =>
    [a.what.trim(), a.who && names.get(a.who), a.due && `pour le ${fr(a.due)}`].filter(Boolean).join(' — '))
  return {
    type: 'doc',
    content: [
      heading('Présents'), paragraph(m.present.map((id) => names.get(id)).filter(Boolean).join(', ') || 'Non renseigné'),
      heading('Décisions'), decisions.length ? list(decisions) : paragraph('Aucune.'),
      heading('Actions à faire'), actions.length ? list(actions) : paragraph('Aucune.'),
    ],
  }
}

/** Version texte (aperçu de la note et recherche). */
export function docText(node: Node): string {
  if (node.text) return node.text
  const parts = (node.content ?? []).map(docText)
  return node.type === 'paragraph' || node.type === 'heading' ? parts.join('') : parts.filter(Boolean).join('\n')
}

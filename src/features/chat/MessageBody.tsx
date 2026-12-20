import { Fragment } from 'react'
import type { Profile } from '../../lib/types'

// Affiche le texte d'un message : @prénom en surbrillance, liens cliquables.
export default function MessageBody({ body, people }: { body: string; people: Map<string, Profile> }) {
  const names = new Set([...people.values()].map((p) => p.first_name.toLowerCase()).filter(Boolean))
  for (const w of ['tous', 'toutes', 'équipe', 'equipe', 'everyone']) names.add(w)
  const parts = body.split(/(@[\p{L}-]+|https?:\/\/[^\s<]+)/gu)
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('@') && names.has(part.slice(1).toLowerCase()))
          return <span key={i} className="rounded bg-indigo-100 px-1 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">{part}</span>
        if (/^https?:\/\//.test(part))
          return <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="text-indigo-600 underline dark:text-indigo-400">{part}</a>
        return <Fragment key={i}>{part}</Fragment>
      })}
    </>
  )
}

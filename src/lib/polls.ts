export type PollData = {
  id: string
  question: string
  multiple: boolean
  closed: boolean
  created_by: string | null
  poll_options: { id: string; label: string; position: number }[]
  poll_votes: { option_id: string; user_id: string }[]
}

export type PollTally = {
  voters: number
  options: { id: string; label: string; count: number; pct: number; mine: boolean; leading: boolean }[]
}

/** Résultats d'un sondage : nombre de voix, pourcentage de votants, mon vote, option(s) en tête. */
export function tallyPoll(p: PollData, uid: string): PollTally {
  const voters = new Set(p.poll_votes.map((v) => v.user_id)).size
  const counts = new Map<string, number>()
  for (const v of p.poll_votes) counts.set(v.option_id, (counts.get(v.option_id) ?? 0) + 1)
  const max = Math.max(0, ...counts.values())
  const options = [...p.poll_options].sort((a, b) => a.position - b.position).map((o) => {
    const count = counts.get(o.id) ?? 0
    return {
      id: o.id, label: o.label, count,
      pct: voters ? Math.round((count / voters) * 100) : 0,
      mine: p.poll_votes.some((v) => v.option_id === o.id && v.user_id === uid),
      leading: max > 0 && count === max,
    }
  })
  return { voters, options }
}

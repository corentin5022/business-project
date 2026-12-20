import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { frenchError } from '../../lib/errors'
import { tallyPoll, type PollData } from '../../lib/polls'
import { ghostBtn } from '../../lib/ui'

/** Un sondage dans le chat : on clique sur un choix pour voter (re-cliquer retire son vote). */
export default function PollCard({ poll, uid, canClose, onChanged }: { poll: PollData; uid: string; canClose: boolean; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const t = tallyPoll(poll, uid)

  async function vote(optionId: string, on: boolean) {
    if (poll.closed || busy) return
    setBusy(true); setError(null)
    const { error } = await supabase.rpc('vote_poll', { p_option: optionId, p_on: on })
    setBusy(false)
    if (error) return setError(frenchError(error.message))
    onChanged()
  }
  async function toggleClosed() {
    setError(null)
    const { error } = await supabase.rpc('close_poll', { p_poll: poll.id, p_closed: !poll.closed })
    if (error) return setError(frenchError(error.message))
    onChanged()
  }

  return (
    <div className="mt-1 max-w-md rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-600 dark:bg-slate-800" role="group" aria-label={`Sondage : ${poll.question}`}>
      <p className="text-sm font-semibold">📊 {poll.question}</p>
      <p className="mb-2 text-xs text-slate-400">
        {poll.closed ? 'Sondage clos' : poll.multiple ? 'Plusieurs choix possibles' : 'Un seul choix'} · {t.voters} votant{t.voters > 1 ? 's' : ''}
      </p>
      <ul className="flex flex-col gap-1.5">
        {t.options.map((o) => (
          <li key={o.id}>
            <button type="button" disabled={poll.closed || busy} aria-pressed={o.mine} onClick={() => vote(o.id, !o.mine)}
              className={'relative block w-full overflow-hidden rounded-lg border px-3 py-1.5 text-left text-sm disabled:cursor-default ' +
                (o.mine ? 'border-indigo-500' : 'border-slate-200 hover:border-slate-300 dark:border-slate-600')}>
              <span aria-hidden className={'absolute inset-y-0 left-0 ' + (o.leading ? 'bg-indigo-200/70 dark:bg-indigo-500/30' : 'bg-slate-100 dark:bg-slate-700/60')} style={{ width: o.pct + '%' }} />
              <span className="relative flex items-center justify-between gap-2">
                <span className="truncate">{o.mine ? '✓ ' : ''}{o.label}</span>
                <span className="tnum shrink-0 text-xs text-slate-500">{o.count} · {o.pct} %</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {canClose && (
        <button type="button" className={ghostBtn + ' mt-2 !px-2 !py-1 text-xs'} onClick={toggleClosed}>{poll.closed ? 'Rouvrir le sondage' : 'Clore le sondage'}</button>
      )}
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}

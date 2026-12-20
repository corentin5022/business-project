import { useId, type ReactNode } from 'react'
import { CalendarClock, CircleCheck, CircleDashed, CircleDot, Eye, Flag } from 'lucide-react'
import type { Priority, Profile, Status, Task } from '../lib/types'
import { PRIORITY_LABELS, STATUS_LABELS } from '../lib/labels'
import { daysFromToday, formatDue, isOverdue } from '../lib/dates'
import type { Health } from '../lib/health'
import { HEALTH_LABEL } from '../lib/health'
import Avatar from './layout/Avatar'

/* ---------- Logo : trois barres de Gantt en cascade ---------- */
export function Logo({ size = 32 }: { size?: number }) {
  const gid = 'bp-g' + useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="Business Project">
      <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5a43e8" /><stop offset="1" stopColor="#8b5cf6" /></linearGradient></defs>
      <rect width="512" height="512" rx="116" fill={`url(#${gid})`} />
      <rect x="120" y="145" width="170" height="50" rx="25" fill="#fff" />
      <rect x="190" y="231" width="170" height="50" rx="25" fill="#fff" />
      <rect x="260" y="317" width="132" height="50" rx="25" fill="#fff" fillOpacity=".62" />
    </svg>
  )
}

/* ---------- Statuts ---------- */
export const STATUS_STYLE: Record<Status, { icon: typeof CircleDot; text: string; bg: string; bar: string; dot: string }> = {
  todo: { icon: CircleDashed, text: 'text-slate-500 dark:text-slate-400', bg: 'bg-slate-100 dark:bg-slate-700/60', bar: 'bg-slate-300 dark:bg-slate-600', dot: 'bg-slate-400' },
  in_progress: { icon: CircleDot, text: 'text-blue-600 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-500/15', bar: 'bg-blue-500', dot: 'bg-blue-500' },
  in_review: { icon: Eye, text: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-50 dark:bg-amber-500/15', bar: 'bg-amber-400', dot: 'bg-amber-500' },
  done: { icon: CircleCheck, text: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-500/15', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
}

export function StatusPill({ status }: { status: Status }) {
  const s = STATUS_STYLE[status]
  const Icon = s.icon
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${s.bg} ${s.text}`}><Icon size={13} strokeWidth={2.2} />{STATUS_LABELS[status]}</span>
}

/* ---------- Priorité : un drapeau, la couleur dit l'urgence ---------- */
const FLAG: Record<Priority, string> = {
  low: 'text-slate-400', medium: 'text-sky-500', high: 'text-amber-500', urgent: 'text-red-500',
}
export function PriorityFlag({ priority, label = false }: { priority: Priority; label?: boolean }) {
  return (
    <span className={'inline-flex items-center gap-1 text-xs font-medium ' + FLAG[priority]} title={`Priorité ${PRIORITY_LABELS[priority].toLowerCase()}`}>
      <Flag size={13} strokeWidth={2.4} fill={priority === 'urgent' || priority === 'high' ? 'currentColor' : 'none'} />
      {label && PRIORITY_LABELS[priority]}
      <span className="sr-only">{!label && `Priorité ${PRIORITY_LABELS[priority].toLowerCase()}`}</span>
    </span>
  )
}

/* ---------- Échéance : la couleur dit l'urgence ---------- */
export function DueChip({ task, className = '' }: { task: Pick<Task, 'due_at' | 'status'>; className?: string }) {
  if (!task.due_at) return null
  const done = task.status === 'done'
  const late = isOverdue(task)
  const d = daysFromToday(task.due_at) ?? 99
  const tone = done ? 'text-slate-400 dark:text-slate-500'
    : late ? 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
    : d === 0 ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
    : 'text-slate-500 dark:text-slate-400'
  const text = late ? (d < 0 ? `${-d} j de retard` : 'En retard aujourd’hui') : formatDue(task.due_at)
  return (
    <span className={`tnum inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ${tone} ${className}`} title={task.due_at ? new Date(task.due_at).toLocaleString('fr-FR') : undefined}>
      <CalendarClock size={13} strokeWidth={2.2} />{text}
    </span>
  )
}

/* ---------- Santé d'un projet ---------- */
const HEALTH_STYLE: Record<Health, string> = {
  empty: 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300',
  done: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  ontrack: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  risk: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  late: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
}
const HEALTH_DOT: Record<Health, string> = { empty: 'bg-slate-400', done: 'bg-emerald-500', ontrack: 'bg-emerald-500', risk: 'bg-amber-500', late: 'bg-red-500' }
export function HealthBadge({ health, reason }: { health: Health; reason?: string }) {
  return (
    <span title={reason} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${HEALTH_STYLE[health]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${HEALTH_DOT[health]}`} />{HEALTH_LABEL[health]}
    </span>
  )
}

/* ---------- Barres de progression ---------- */
export function ProgressBar({ pct, color, h = 6 }: { pct: number; color?: string; h?: number }) {
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ height: h }} className="w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color ?? 'var(--color-indigo-600)' }} />
    </div>
  )
}

export function StackedStatusBar({ byStatus, total }: { byStatus: Record<Status, number>; total: number }) {
  if (!total) return <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-700" />
  const order: Status[] = ['done', 'in_review', 'in_progress', 'todo']
  return (
    <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
      {order.map((s) => byStatus[s] > 0 && <div key={s} className={STATUS_STYLE[s].bar} style={{ width: `${(byStatus[s] / total) * 100}%` }} title={`${STATUS_LABELS[s]} : ${byStatus[s]}`} />)}
    </div>
  )
}

/* Petit anneau de progression (menu latéral) */
export function Ring({ pct, color, size = 16 }: { pct: number; color: string; size?: number }) {
  const r = (size - 3) / 2, c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="3" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
    </svg>
  )
}

export function AvatarStack({ ids, people, size = 24, max = 3 }: { ids: string[]; people: Map<string, Profile>; size?: number; max?: number }) {
  if (!ids.length) return null
  return (
    <div className="flex -space-x-1.5">
      {ids.slice(0, max).map((id) => <span key={id} className="rounded-full ring-2 ring-white dark:ring-slate-800"><Avatar profile={people.get(id)} size={size} /></span>)}
      {ids.length > max && <span style={{ width: size, height: size }} className="flex items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-600 ring-2 ring-white dark:bg-slate-600 dark:text-slate-200 dark:ring-slate-800">+{ids.length - max}</span>}
    </div>
  )
}

/* ---------- Mise en page ---------- */
export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-x-4 gap-y-3">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">{eyebrow}</p>}
        <h1 className="text-2xl font-bold leading-tight md:text-[1.75rem]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Stat({ label, value, hint, tone, icon, onClick }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'red' | 'amber' | 'green' | 'brand'; icon?: ReactNode; onClick?: () => void }) {
  const toneCls = tone === 'red' ? 'text-red-600 dark:text-red-400' : tone === 'amber' ? 'text-amber-600 dark:text-amber-400' : tone === 'green' ? 'text-emerald-600 dark:text-emerald-400' : tone === 'brand' ? 'text-indigo-600 dark:text-indigo-300' : ''
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={'card p-4 text-left ' + (onClick ? 'transition hover:border-slate-300 dark:hover:border-white/20' : '')}>
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">{icon}{label}</div>
      <div className={`tnum mt-1.5 text-3xl font-bold leading-none ${toneCls}`}>{value}</div>
      {hint && <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{hint}</div>}
    </Tag>
  )
}

export function Section({ title, count, action, children, className = '' }: { title: ReactNode; count?: number; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={'card ' + className}>
      <header className="flex items-center gap-2 px-5 pb-1 pt-4">
        <h2 className="text-sm font-semibold">{title}</h2>
        {count !== undefined && <span className="tnum rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-300">{count}</span>}
        {action && <div className="ml-auto text-xs">{action}</div>}
      </header>
      <div className="px-2 pb-3 pt-1">{children}</div>
    </section>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="px-3 py-4 text-sm text-slate-400">{children}</p>

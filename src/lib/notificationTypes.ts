export type NotifType =
  | 'reminder_7d' | 'reminder_48h' | 'reminder_day_of'
  | 'task_assigned' | 'deadline_changed' | 'task_comment' | 'mention'
  | 'channel_message' | 'file_uploaded' | 'daily_digest' | 'task_blocked' | 'personal_reminder'
  | 'feed_post' | 'feed_comment'

export type Channels = { in_app: boolean; desktop: boolean; email: boolean; push: boolean }

// ATTENTION : ces valeurs par défaut doivent rester identiques à celles de la fonction SQL notify().
const mailDefault: NotifType[] = ['reminder_7d', 'reminder_48h', 'reminder_day_of', 'task_assigned', 'deadline_changed', 'mention']

export const NOTIF_TYPES: { type: NotifType; label: string; hint: string }[] = [
  { type: 'reminder_7d', label: 'Rappel : deadline dans 7 jours', hint: 'Automatique, 7 jours avant' },
  { type: 'reminder_48h', label: 'Rappel : deadline dans 48 h', hint: 'Automatique, 48 heures avant' },
  { type: 'reminder_day_of', label: 'Rappel : deadline aujourd’hui', hint: 'Le jour J à 8 h (heure de Paris)' },
  { type: 'task_assigned', label: 'Tâche assignée à moi', hint: '' },
  { type: 'deadline_changed', label: 'Deadline modifiée', hint: 'Sur mes tâches et mes projets' },
  { type: 'task_comment', label: 'Commentaire sur ma tâche', hint: '' },
  { type: 'mention', label: 'Mention @moi', hint: 'Dans un commentaire ou un message' },
  { type: 'channel_message', label: 'Message dans un canal suivi', hint: 'Disponible avec le chat' },
  { type: 'file_uploaded', label: 'Nouveau fichier déposé', hint: 'Disponible avec les fichiers' },
  { type: 'task_blocked', label: 'Collègue bloqué sur une tâche', hint: 'Quand quelqu’un signale « je suis bloqué »' },
  { type: 'personal_reminder', label: 'Mes rappels personnels', hint: 'Les « rappelle-moi » que je programme' },
  { type: 'feed_post', label: 'Nouvelle publication dans l’Actualité', hint: 'Quand un collègue publie' },
  { type: 'feed_comment', label: 'Commentaire sur une publication', hint: 'La tienne, ou une que tu as commentée' },
  { type: 'daily_digest', label: 'Récapitulatif quotidien', hint: 'Email : tâches de la semaine' },
]

export function defaultChannels(type: NotifType): Channels {
  if (type === 'daily_digest') return { in_app: false, desktop: false, email: false, push: false }
  return { in_app: true, desktop: true, email: mailDefault.includes(type), push: true }
}

export type AppNotification = {
  id: string
  type: string
  title: string
  body: string
  link: string | null
  read_at: string | null
  created_at: string
  desktop: boolean
}

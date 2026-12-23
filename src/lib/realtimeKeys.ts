// Temps réel : pour chaque table de la base, les données à recharger quand elle change.
// Recharger seulement ce qui est concerné (un message de chat ne relance pas les tâches, les fichiers, etc.).
export const LIVE_KEYS: Record<string, string[]> = {
  files: ['files', 'drive-quota', 'posts', 'messages', 'activity', 'search', 'section-unread'],
  file_folders: ['folders', 'files'],
  calendar_events: ['calendar-events', 'activity', 'section-unread'],
  notes: ['notes', 'activity', 'search', 'section-unread'],
  canva_links: ['canva'],
  projects: ['projects', 'tasks', 'channels', 'activity', 'notes', 'files', 'search'],
  project_members: ['project-members'],
  tasks: ['tasks', 'task', 'deps', 'activity', 'history', 'report-moves', 'messages', 'search'],
  task_assignees: ['tasks', 'task', 'activity', 'section-unread'],
  task_dependencies: ['deps', 'tasks'],
  subtasks: ['subtasks', 'tasks', 'task'],
  task_comments: ['comments', 'activity', 'search'],
  task_deadline_history: ['history', 'report-moves'],
  channels: ['channels', 'unread', 'messages'],
  channel_follows: ['follows', 'unread', 'channel-readers'],
  messages: ['messages', 'unread', 'activity', 'search'],
  message_reactions: ['messages'],
  polls: ['messages'],
  poll_options: ['messages'],
  poll_votes: ['messages'],
  absences: ['absences'],
  ideas: ['ideas', 'section-unread'],
  idea_votes: ['ideas'],
  reminders: ['reminders'],
  trash: ['trash'],
  bp_data: ['bp-data'],
  bp_questions: ['bp-questions'],
  posts: ['posts', 'activity', 'section-unread'],
  post_comments: ['posts', 'section-unread'],
  post_likes: ['posts'],
  section_seen: ['section-unread'], // vu sur un autre appareil
}

/** Données volontairement non rechargées par le temps réel (réglages, ou écoute séparée). */
export const NOT_LIVE = ['backups', 'members', 'note-doc', 'notif-prefs', 'notifications', 'profile', 'push-members', 'schedule', 'workspace']

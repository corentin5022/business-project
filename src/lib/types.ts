export type Profile = {
  id: string
  email: string | null
  first_name: string
  last_name: string
  avatar_url: string | null
  quiet_start?: number | null
  quiet_end?: number | null
}

export type Workspace = {
  id: string
  name: string
  invite_code: string
}

export type Member = {
  user_id: string
  role: 'admin' | 'member'
  created_at?: string
  profiles: Profile | null
}

export type Status = 'todo' | 'in_progress' | 'in_review' | 'done'
export type Priority = 'low' | 'medium' | 'high' | 'urgent'

export type Project = {
  archived_at?: string | null // archivé : caché des listes, rien n’est supprimé
  id: string
  workspace_id: string
  name: string
  color: string
  description: string
  start_date: string | null
  end_date: string | null
}

export type Task = {
  id: string
  project_id: string
  title: string
  description: string
  start_date: string | null
  due_at: string | null
  priority: Priority
  status: Status
  position: number
  created_by: string | null
  created_at: string
  updated_at: string
  blocked_reason: string | null
  blocked_at: string | null
  blocked_by: string | null
  done_at: string | null
  repeat_every: 'weekly' | 'biweekly' | 'monthly' | null
  task_assignees: { user_id: string; done_at: string | null; done_note: string; created_at?: string | null; assigned_by?: string | null }[]
  subtasks: { id: string; done: boolean }[]
}

export type Dependency = { task_id: string; depends_on_task_id: string }
export type Subtask = { id: string; task_id: string; title: string; done: boolean; position: number }
export type Comment = { id: string; task_id: string; author_id: string; body: string; created_at: string }
export type HistoryEntry = {
  id: string
  task_id: string
  changed_by: string | null
  old_due_at: string | null
  new_due_at: string | null
  old_start: string | null
  new_start: string | null
  source: string
  changed_at: string
}

export type Channel = {
  id: string
  workspace_id: string
  project_id: string | null
  name: string
  kind: 'general' | 'project' | 'topic'
  created_by: string | null
  created_at: string
}
export type Reaction = { user_id: string; emoji: string }
export type ChatMessage = {
  id: string
  channel_id: string
  author_id: string
  body: string
  parent_id: string | null
  task_id: string | null
  edited_at: string | null
  created_at: string
  message_reactions: Reaction[]
  task: { id: string; project_id: string } | null
  files: FileChipData[]
  poll: import('./polls').PollData | null
  pinned_at: string | null
}

export type FileRow = {
  id: string
  workspace_id: string
  project_id: string | null
  task_id: string | null
  message_id: string | null
  name: string
  mime_type: string | null
  size_bytes: number
  drive_file_id: string | null
  uploaded_by: string | null
  folder_id: string | null
  created_at: string
  url?: string | null // lien externe (pas de fichier dans Drive)
}
export type FolderRow = {
  id: string
  workspace_id: string
  project_id: string | null
  parent_id: string | null
  name: string
  created_by: string | null
  created_at: string
}
export type FileChipData = Pick<FileRow, 'id' | 'name' | 'mime_type' | 'size_bytes' | 'url'>

export type NoteRow = {
  id: string
  workspace_id: string
  project_id: string | null
  title: string
  text_content: string
  created_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}
export type NoteFull = NoteRow & { ydoc: string }

export type CanvaLink = {
  id: string
  workspace_id: string
  project_id: string
  task_id: string | null
  title: string
  url: string
  created_by: string | null
  created_at: string
}

export type CalendarEventRow = {
  id: string
  workspace_id: string
  project_id: string | null
  title: string
  note: string
  starts_at: string
  ends_at: string | null
  all_day: boolean
  is_milestone: boolean
  created_by: string | null
  created_at: string
}

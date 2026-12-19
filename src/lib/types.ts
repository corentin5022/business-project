export type Profile = {
  id: string
  email: string | null
  first_name: string
  last_name: string
  avatar_url: string | null
}

export type Workspace = {
  id: string
  name: string
  invite_code: string
}

export type Member = {
  user_id: string
  role: 'admin' | 'member'
  profiles: Profile | null
}

import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Member, Profile, Workspace } from '../lib/types'
import { useAuth } from '../features/auth/AuthProvider'

export function useProfile() {
  const { session } = useAuth()
  const uid = session?.user.id
  return useQuery({
    queryKey: ['profile', uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', uid!).single()
      if (error) throw error
      return data as Profile
    },
  })
}

export type WorkspaceInfo = { workspace: Workspace; role: 'admin' | 'member' } | null

export function useWorkspace() {
  const { session } = useAuth()
  const uid = session?.user.id
  return useQuery({
    queryKey: ['workspace', uid],
    enabled: !!uid,
    queryFn: async (): Promise<WorkspaceInfo> => {
      const { data, error } = await supabase
        .from('workspace_members')
        .select('role, workspaces(id, name, invite_code)')
        .eq('user_id', uid!)
        .limit(1)
      if (error) throw error
      const row = data?.[0] as unknown as { role: 'admin' | 'member'; workspaces: Workspace } | undefined
      return row ? { workspace: row.workspaces, role: row.role } : null
    },
  })
}

export function useMembers(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ['members', workspaceId],
    enabled: !!workspaceId,
    queryFn: async () => {
      // La table des membres et celle des profils sont liées via auth.users : on fait deux requêtes.
      const { data: members, error } = await supabase
        .from('workspace_members')
        .select('user_id, role, created_at')
        .eq('workspace_id', workspaceId!)
      if (error) throw error
      const { data: profiles, error: e2 } = await supabase
        .from('profiles')
        .select('*')
        .in('id', members.map((m) => m.user_id))
      if (e2) throw e2
      return members.map((m) => ({
        user_id: m.user_id,
        role: m.role,
        created_at: m.created_at as string,
        profiles: (profiles as Profile[]).find((p) => p.id === m.user_id) ?? null,
      })) as Member[]
    },
  })
}

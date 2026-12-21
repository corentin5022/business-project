import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { supabase } from '../lib/supabase'

export type BpKind = 'ecrit' | 'oral' | 'check' | 'carte' | 'chiffre'
export type BpRow = { kind: BpKind; key: string; value: string; updated_by: string | null; updated_at: string }
export type BpQuestion = {
  id: string; workspace_id: string; theme: string; question: string; answer: string
  answered_by: string | null; created_by: string | null; created_at: string
}

export function useBpData(ws: string | undefined) {
  return useQuery({
    queryKey: ['bp-data', ws ?? ''],
    enabled: !!ws,
    queryFn: async () => {
      const { data, error } = await supabase.from('bp_data').select('kind, key, value, updated_by, updated_at').eq('workspace_id', ws!).limit(2000)
      if (error) throw error
      return data as BpRow[]
    },
  })
}

/** Regroupe les lignes par type : { ecrit: {cle: valeur}, ... } */
export function groupBp(rows: BpRow[]) {
  const out: Record<BpKind, Record<string, string>> = { ecrit: {}, oral: {}, check: {}, carte: {}, chiffre: {} }
  for (const r of rows) out[r.kind][r.key] = r.value
  return out
}

export function useBpSave(ws: string, uid: string) {
  const qc = useQueryClient()
  return useCallback(async (kind: BpKind, key: string, value: string) => {
    const { error } = await supabase.from('bp_data').upsert(
      { workspace_id: ws, kind, key, value, updated_by: uid },
      { onConflict: 'workspace_id,kind,key' },
    )
    if (error) throw error
    await qc.invalidateQueries({ queryKey: ['bp-data'] })
  }, [ws, uid, qc])
}

export function useBpQuestions(ws: string | undefined) {
  return useQuery({
    queryKey: ['bp-questions', ws ?? ''],
    enabled: !!ws,
    queryFn: async () => {
      const { data, error } = await supabase.from('bp_questions').select('*').eq('workspace_id', ws!).order('created_at').limit(500)
      if (error) throw error
      return data as BpQuestion[]
    },
  })
}

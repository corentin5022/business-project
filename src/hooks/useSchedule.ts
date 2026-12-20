import { useQuery } from '@tanstack/react-query'
import { getSchedule } from '../lib/schedule'

// Emploi du temps synchronisé (lien iCal) : la fonction serveur met en cache 10 minutes.
export function useSchedule() {
  return useQuery({ queryKey: ['schedule'], queryFn: getSchedule, staleTime: 10 * 60_000, retry: false })
}

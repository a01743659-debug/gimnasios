// Tipos que reflejan las tablas de supabase/migrations/20261211000000_esquema_inicial.sql.
export type Role = 'admin' | 'head_coach' | 'coach' | 'student' | 'pending'
export type Group = 'A' | 'B' | 'C'
export type Measure = 'weight_reps' | 'reps' | 'time' | 'distance'
export type PendingReason = 'removed' | 'coach_inactive' | null

export type Profile = {
  id: string
  full_name: string
  role: Role
  team_id: string | null
  coach_id: string | null
  group_code: Group | null
  active: boolean
  pending_reason: PendingReason
}

export const GROUP_LABEL: Record<Group, string> = { A: 'Clase', B: 'Gimnasio', C: 'En casa' }

export const MEASURE_LABEL: Record<Measure, string> = {
  weight_reps: 'Peso y repeticiones',
  reps: 'Solo repeticiones',
  time: 'Tiempo',
  distance: 'Distancia',
}
export const GROUPS: Group[] = ['A', 'B', 'C']

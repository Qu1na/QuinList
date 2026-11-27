import { getMatuClient, isMatuConfigured } from '@/lib/matu'
import { generateId } from '@/utils/permissions'

/**
 * Registro de sesiones de uso: cuándo entra cada persona y cuánto tiempo
 * permanece activa. Un "latido" por minuto mientras la pestaña está visible;
 * si se ausenta más de 5 minutos, la próxima actividad abre una sesión nueva.
 */
const HEARTBEAT_MS = 60_000
const IDLE_GAP_MS = 5 * 60_000

let sessionId: string | null = null
let userIdRef: string | null = null
let lastBeat = 0
let timer: ReturnType<typeof setInterval> | null = null
let started = false

async function openSession() {
  if (!userIdRef) return
  const now = new Date().toISOString()
  sessionId = generateId()
  lastBeat = Date.now()
  const { error } = await getMatuClient()
    .from('user_sessions')
    .insert({
      id: sessionId,
      user_id: userIdRef,
      started_at: now,
      last_seen_at: now,
      user_agent: navigator.userAgent.slice(0, 200),
    })
  if (error) {
    console.warn('[sessions] no se pudo registrar la sesión:', error.message)
    sessionId = null
  }
}

async function beat() {
  if (!userIdRef || document.visibilityState !== 'visible') return
  if (!sessionId || Date.now() - lastBeat > IDLE_GAP_MS) {
    await openSession()
    return
  }
  lastBeat = Date.now()
  await getMatuClient()
    .from('user_sessions')
    .eq('id', sessionId)
    .update({ last_seen_at: new Date().toISOString() })
}

function onVisibility() {
  void beat().catch(() => undefined)
}

export function startSessionTracking(userId: string) {
  if (!isMatuConfigured() || !userId) return
  if (started && userIdRef === userId) return
  stopSessionTracking()
  started = true
  userIdRef = userId
  void openSession().catch(() => undefined)
  timer = setInterval(() => void beat().catch(() => undefined), HEARTBEAT_MS)
  document.addEventListener('visibilitychange', onVisibility)
}

export function stopSessionTracking() {
  if (timer) clearInterval(timer)
  timer = null
  document.removeEventListener('visibilitychange', onVisibility)
  started = false
  sessionId = null
  userIdRef = null
}

export interface UserSession {
  id: string
  startedAt: string
  lastSeenAt: string
  minutes: number
}

export async function loadUserSessions(userId: string, sinceDays = 30): Promise<UserSession[]> {
  if (!isMatuConfigured()) return []
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString()
  const { data, error } = await getMatuClient()
    .from('user_sessions')
    .select('id, started_at, last_seen_at')
    .eq('user_id', userId)
    .gte('started_at', since)
    .order('started_at', { ascending: false })
    .limit(500)
  if (error) return []
  return ((data as Array<{ id: string; started_at: string; last_seen_at: string }>) ?? []).map((r) => {
    const minutes = Math.max(
      1,
      Math.round((new Date(r.last_seen_at).getTime() - new Date(r.started_at).getTime()) / 60_000),
    )
    return { id: r.id, startedAt: r.started_at, lastSeenAt: r.last_seen_at, minutes }
  })
}

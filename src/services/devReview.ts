import { sessionToken } from '@/services/devConnections'

async function api(path: string, body: Record<string, unknown>) {
  const token = sessionToken()
  if (!token) return { ok: false, message: 'Inicia sesión para avisar al administrador.' }
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) return { ok: false, message: String(json.error || 'No se pudo completar la revisión.') }
  return { ok: true, message: String(json.message || ''), mailed: Boolean(json.mailed) }
}

export async function notifyReview(workspaceId: string, identifier: string, kind: 'requested' | 'accepted') {
  return api('/api/dev/review/notify', { workspaceId, identifier, kind })
}

export async function mergePullRequest(workspaceId: string, url: string) {
  if (!sessionToken()) return { ok: true, message: '' }
  return api('/api/dev/review/merge', { workspaceId, url })
}

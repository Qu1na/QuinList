import { isMatuConfigured } from '@/lib/matu'

export interface DevGithubConnection {
  oauthReady: boolean
  connected: boolean
  repo: string
  url: string
}

export interface DevSlackConnection {
  oauthReady: boolean
  connected: boolean
  channel: string
}

export interface DevConnectionsStatus {
  github: DevGithubConnection
  slack: DevSlackConnection
  gitlab: { oauthReady: boolean; connected: boolean; repo: string }
  discord: { oauthReady: boolean; connected: boolean; channel: string }
  chat: { slackReady: boolean; discordReady: boolean; slackUrl: string; discordUrl: string }
  serverUp: boolean
  localPractice: boolean
}

interface LocalConnections {
  githubRepo: string
  slackChannel: string
}

function localKey(workspaceId: string) {
  return `quinlist_dev_conn_${workspaceId}`
}

export function sessionToken() {
  try {
    const raw = localStorage.getItem('matudb_session')
    if (!raw) return ''
    return (JSON.parse(raw) as { access_token?: string }).access_token ?? ''
  } catch {
    return ''
  }
}

function readLocal(workspaceId: string): LocalConnections {
  try {
    const raw = localStorage.getItem(localKey(workspaceId))
    if (!raw) return { githubRepo: '', slackChannel: '' }
    const parsed = JSON.parse(raw) as Partial<LocalConnections>
    return {
      githubRepo: parsed.githubRepo ?? '',
      slackChannel: parsed.slackChannel ?? '',
    }
  } catch {
    return { githubRepo: '', slackChannel: '' }
  }
}

function writeLocal(workspaceId: string, next: LocalConnections) {
  localStorage.setItem(localKey(workspaceId), JSON.stringify(next))
}

function localStatus(workspaceId: string, serverUp: boolean): DevConnectionsStatus {
  const local = readLocal(workspaceId)
  return {
    serverUp,
    localPractice: true,
    github: {
      oauthReady: false,
      connected: Boolean(local.githubRepo),
      repo: local.githubRepo,
      url: local.githubRepo ? `https://github.com/${local.githubRepo}` : '',
    },
    slack: {
      oauthReady: false,
      connected: Boolean(local.slackChannel),
      channel: local.slackChannel,
    },
    gitlab: { oauthReady: false, connected: false, repo: '' },
    discord: { oauthReady: false, connected: false, channel: '' },
    chat: {
      slackReady: false,
      discordReady: false,
      slackUrl: `${typeof window !== 'undefined' ? window.location.origin : ''}/api/dev/slack/commands`,
      discordUrl: `${typeof window !== 'undefined' ? window.location.origin : ''}/api/dev/discord/interactions`,
    },
  }
}

async function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  const token = sessionToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const res = await fetch(path, { ...init, headers })
  const json = await res.json().catch(() => ({}))
  return { res, json }
}

export async function loadConnections(workspaceId: string): Promise<DevConnectionsStatus> {
  if (!workspaceId) return localStatus('', false)
  try {
    const health = await fetch('/api/dev/health')
    if (!health.ok) throw new Error('down')
    if (!sessionToken()) return localStatus(workspaceId, true)
    const { res, json } = await api(`/api/dev/connections?workspaceId=${encodeURIComponent(workspaceId)}`)
    if (!res.ok) {
      if (!isMatuConfigured()) return localStatus(workspaceId, true)
      throw new Error(json.error || 'No se pudieron leer las conexiones.')
    }
    const local = readLocal(workspaceId)
    const githubReady = Boolean(json.github?.oauthReady)
    const slackReady = Boolean(json.slack?.oauthReady)
    const githubRepo = String(json.github?.repo || '') || (!githubReady ? local.githubRepo : '')
    const slackChannel = String(json.slack?.channel || '') || (!slackReady ? local.slackChannel : '')
    return {
      serverUp: true,
      localPractice: !githubReady || !slackReady,
      github: {
        oauthReady: githubReady,
        connected: Boolean(json.github?.connected) || Boolean(githubRepo),
        repo: githubRepo,
        url: githubRepo ? `https://github.com/${githubRepo}` : '',
      },
      slack: {
        oauthReady: slackReady,
        connected: Boolean(json.slack?.connected) || Boolean(slackChannel),
        channel: slackChannel || (json.slack?.connected ? 'Canal autorizado' : ''),
      },
      gitlab: {
        oauthReady: Boolean(json.gitlab?.oauthReady),
        connected: Boolean(json.gitlab?.connected),
        repo: String(json.gitlab?.repo || ''),
      },
      discord: {
        oauthReady: Boolean(json.discord?.oauthReady),
        connected: Boolean(json.discord?.connected),
        channel: String(json.discord?.channel || ''),
      },
      chat: {
        slackReady: Boolean(json.chat?.slackReady),
        discordReady: Boolean(json.chat?.discordReady),
        slackUrl: String(json.chat?.slackUrl || `${window.location.origin}/api/dev/slack/commands`),
        discordUrl: String(json.chat?.discordUrl || `${window.location.origin}/api/dev/discord/interactions`),
      },
    }
  } catch {
    return localStatus(workspaceId, false)
  }
}

export async function startGithubConnect(workspaceId: string) {
  const origin = window.location.origin
  const { res, json } = await api(
    `/api/dev/github/start?workspaceId=${encodeURIComponent(workspaceId)}&origin=${encodeURIComponent(origin)}`,
  )
  if (!res.ok) {
    const error = new Error(json.error || 'No se pudo abrir GitHub.') as Error & { oauthReady?: boolean; callback?: string }
    error.oauthReady = json.oauthReady
    error.callback = json.callback
    throw error
  }
  window.location.href = json.url
}

export async function listGithubRepos(ticket: string) {
  const { res, json } = await api(`/api/dev/github/repos?ticket=${encodeURIComponent(ticket)}`)
  if (!res.ok) throw new Error(json.error || 'No se pudieron leer los repositorios.')
  return (json.repos || []) as { fullName: string; private: boolean; url: string }[]
}

export async function selectGithubRepo(ticket: string, repo: string) {
  const { res, json } = await api('/api/dev/github/select', {
    method: 'POST',
    body: JSON.stringify({ ticket, repo }),
  })
  if (!res.ok) throw new Error(json.error || 'No se pudo guardar el repositorio.')
  return json as { repo: string; url: string; webhookCreated: boolean; webhookUrl: string; webhookError: string | null }
}

export async function disconnectGithub(workspaceId: string, localPractice: boolean) {
  if (localPractice || !sessionToken()) {
    const local = readLocal(workspaceId)
    writeLocal(workspaceId, { ...local, githubRepo: '' })
    return
  }
  const { res, json } = await api('/api/dev/github/disconnect', {
    method: 'POST',
    body: JSON.stringify({ workspaceId }),
  })
  if (!res.ok) throw new Error(json.error || 'No se pudo desconectar GitHub.')
}

export async function startSlackConnect(workspaceId: string) {
  const origin = window.location.origin
  const { res, json } = await api(
    `/api/dev/slack/start?workspaceId=${encodeURIComponent(workspaceId)}&origin=${encodeURIComponent(origin)}`,
  )
  if (!res.ok) {
    const error = new Error(json.error || 'No se pudo abrir Slack.') as Error & { oauthReady?: boolean; callback?: string }
    error.oauthReady = json.oauthReady
    error.callback = json.callback
    throw error
  }
  window.location.href = json.url
}

export async function disconnectSlack(workspaceId: string, localPractice: boolean) {
  if (localPractice || !sessionToken()) {
    const local = readLocal(workspaceId)
    writeLocal(workspaceId, { ...local, slackChannel: '' })
    return
  }
  const { res, json } = await api('/api/dev/slack/disconnect', {
    method: 'POST',
    body: JSON.stringify({ workspaceId }),
  })
  if (!res.ok) throw new Error(json.error || 'No se pudo desconectar Slack.')
}

export function connectLocalGithub(workspaceId: string, repo: string) {
  const local = readLocal(workspaceId)
  writeLocal(workspaceId, { ...local, githubRepo: repo })
}

export function connectLocalSlack(workspaceId: string, channel: string) {
  const local = readLocal(workspaceId)
  writeLocal(workspaceId, { ...local, slackChannel: channel })
}

export async function startGitlabConnect(workspaceId: string) {
  const origin = window.location.origin
  const { res, json } = await api(
    `/api/dev/gitlab/start?workspaceId=${encodeURIComponent(workspaceId)}&origin=${encodeURIComponent(origin)}`,
  )
  if (!res.ok) throw new Error(json.error || 'No se pudo abrir GitLab.')
  window.location.href = json.url
}

export async function listGitlabRepos(ticket: string) {
  const { res, json } = await api(`/api/dev/gitlab/repos?ticket=${encodeURIComponent(ticket)}`)
  if (!res.ok) throw new Error(json.error || 'No se pudieron leer los proyectos de GitLab.')
  return (json.repos || []) as { fullName: string; private: boolean; url: string }[]
}

export async function selectGitlabRepo(ticket: string, repo: string) {
  const { res, json } = await api('/api/dev/gitlab/select', {
    method: 'POST',
    body: JSON.stringify({ ticket, repo }),
  })
  if (!res.ok) throw new Error(json.error || 'No se pudo guardar GitLab.')
  return json as { repo: string; url: string }
}

export async function disconnectGitlab(workspaceId: string) {
  const { res, json } = await api('/api/dev/gitlab/disconnect', {
    method: 'POST',
    body: JSON.stringify({ workspaceId }),
  })
  if (!res.ok) throw new Error(json.error || 'No se pudo desconectar GitLab.')
}

export async function disconnectDiscord(workspaceId: string) {
  const { res, json } = await api('/api/dev/discord/disconnect', {
    method: 'POST',
    body: JSON.stringify({ workspaceId }),
  })
  if (!res.ok) throw new Error(json.error || 'No se pudo desconectar Discord.')
}

export async function startDiscordConnect(workspaceId: string) {
  const origin = window.location.origin
  const { res, json } = await api(
    `/api/dev/discord/start?workspaceId=${encodeURIComponent(workspaceId)}&origin=${encodeURIComponent(origin)}`,
  )
  if (!res.ok) throw new Error(json.error || 'No se pudo abrir Discord.')
  window.location.href = json.url
}

export const LOCAL_GITHUB_REPOS = [
  { fullName: 'quinlist/app', url: 'https://github.com/quinlist/app', private: true },
  { fullName: 'quinlist/api', url: 'https://github.com/quinlist/api', private: true },
]

export const LOCAL_SLACK_CHANNELS = ['#desarrollo', '#producto', '#alertas']

import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto'
import { getServerDb, userFromAccessToken } from './matu.mjs'
import { sendMail } from './mail.mjs'

const KEY_RE = /\b([A-Z][A-Z0-9]{1,9}-\d+)\b/g

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function bearer(req) {
  const header = req.get('authorization') || ''
  return header.startsWith('Bearer ') ? header.slice(7).trim() : ''
}

function extractKeys(text) {
  const found = new Set()
  for (const match of String(text || '').matchAll(KEY_RE)) {
    if (match[1]) found.add(match[1].toUpperCase())
  }
  return [...found]
}

function nowIso() {
  return new Date().toISOString()
}

function newId() {
  return `${Date.now()}-${randomBytes(4).toString('hex')}`
}

async function memberWorkspaceIds(userId) {
  const db = getServerDb()
  const { data, error } = await db.from('workspace_members').select('workspace_id').eq('user_id', userId)
  if (error) throw new Error(error.message)
  return new Set((data || []).map((row) => row.workspace_id))
}

async function memberRole(workspaceId, userId) {
  const db = getServerDb()
  const { data } = await db.from('workspace_members').select('role').eq('workspace_id', workspaceId).eq('user_id', userId).maybeSingle()
  return String(data?.role || '')
}

function canAcceptReview(role) {
  return role === 'owner' || role === 'admin'
}

async function adminEmails(workspaceId) {
  const db = getServerDb()
  const { data: members } = await db.from('workspace_members').select('user_id, role').eq('workspace_id', workspaceId)
  const ids = (members || []).filter((row) => canAcceptReview(String(row.role || ''))).map((row) => row.user_id)
  const emails = []
  for (const id of ids) {
    const { data } = await db.from('profiles').select('email').eq('id', id).maybeSingle()
    if (data?.email) emails.push(String(data.email))
  }
  return emails
}

async function notifyAdmins(workspaceId, subject, text) {
  try {
    return await sendMail({ to: await adminEmails(workspaceId), subject, text })
  } catch (error) {
    return { sent: false, reason: error instanceof Error ? error.message : 'No se pudo enviar el correo.' }
  }
}

async function requireSession(req, res) {
  const user = await userFromAccessToken(bearer(req))
  if (!user) {
    res.status(401).json({ error: 'Inicia sesión para continuar.' })
    return null
  }
  return user
}

async function requireAgent(req, res) {
  const token = bearer(req)
  if (!token.startsWith('ql_')) {
    res.status(401).json({ error: 'Falta el token de QuinList.' })
    return null
  }
  const db = getServerDb()
  const { data, error } = await db.from('dev_api_tokens').select('*').eq('token_hash', sha256(token)).maybeSingle()
  if (error) {
    res.status(503).json({ error: 'Ejecuta docs/migration-developer.sql en MatuDB.' })
    return null
  }
  if (!data) {
    res.status(401).json({ error: 'Token inválido o revocado.' })
    return null
  }
  await db.from('dev_api_tokens').eq('id', data.id).update({ last_used_at: nowIso() })
  return data
}

async function loadTeam(workspaceId) {
  const db = getServerDb()
  const { data, error } = await db.from('dev_teams').select('*').eq('workspace_id', workspaceId).limit(1)
  if (error) throw new Error(error.message)
  return data?.[0] ?? null
}

async function listIssues(workspaceId) {
  const db = getServerDb()
  const { data, error } = await db.from('dev_issues').select('*').eq('workspace_id', workspaceId)
  if (error) throw new Error(error.message)
  return data || []
}

function publicIssue(row) {
  return {
    id: row.id,
    identifier: row.identifier,
    title: row.title,
    description: row.description || '',
    status: row.status,
    priority: row.priority,
    assigneeId: row.assignee_id,
    projectId: row.project_id,
    applicationId: row.application_id || null,
    source: row.source || 'user',
    cycleId: row.cycle_id,
    parentId: row.parent_id,
    estimate: row.estimate,
    updatedAt: row.updated_at,
  }
}

function publicApplication(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    repo: row.repo || '',
    color: row.color || '',
  }
}

function openApiSpec(origin) {
  const bearer = [{ bearerAuth: [] }]
  const json = (schema) => ({ 'application/json': { schema } })
  return {
    openapi: '3.1.0',
    info: {
      title: 'QuinList para cualquier IA',
      version: '1.0.0',
      description: 'API para que ChatGPT, OpenCode u otra herramienta lea y actualice issues, aplicaciones, notas y tableros. Usa el acceso ql_ como Bearer.',
    },
    servers: [{ url: origin }],
    security: bearer,
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'ql_' },
      },
    },
    paths: {
      '/api/dev/v1/summary': {
        get: { operationId: 'workspaceSummary', summary: 'Resumen de avance, lo hecho y lo pendiente', responses: { 200: { description: 'Resumen', content: json({ type: 'object' }) } } },
      },
      '/api/dev/v1/applications': {
        get: { operationId: 'listApplications', summary: 'Lista las aplicaciones. Si repo está vacío, es local.', responses: { 200: { description: 'Aplicaciones', content: json({ type: 'object' }) } } },
      },
      '/api/dev/v1/issues': {
        get: {
          operationId: 'listIssues',
          summary: 'Lista los issues. Pasa applicationId de la aplicación que indicó el usuario.',
          parameters: [{ name: 'applicationId', in: 'query', schema: { type: 'string' } }],
          responses: { 200: { description: 'Issues', content: json({ type: 'object' }) } },
        },
        post: {
          operationId: 'createIssue',
          summary: 'Crea un issue en la aplicación indicada.',
          requestBody: { required: true, content: json({ type: 'object', required: ['title'], properties: { title: { type: 'string' }, description: { type: 'string' }, priority: { type: 'string' }, status: { type: 'string' }, applicationId: { type: 'string' }, projectId: { type: 'string' } } }) },
          responses: { 201: { description: 'Issue creado', content: json({ type: 'object' }) } },
        },
      },
      '/api/dev/v1/issues/{identifier}': {
        patch: {
          operationId: 'updateIssue',
          summary: 'Actualiza estado, título o descripción. Usa status done al terminar.',
          parameters: [{ name: 'identifier', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { content: json({ type: 'object', properties: { status: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, note: { type: 'string' } } }) },
          responses: { 200: { description: 'Issue actualizado', content: json({ type: 'object' }) } },
        },
      },
      '/api/dev/v1/issues/{identifier}/comments': {
        post: {
          operationId: 'commentIssue',
          summary: 'Deja un comentario con lo que se hizo.',
          parameters: [{ name: 'identifier', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: json({ type: 'object', required: ['body'], properties: { body: { type: 'string' } } }) },
          responses: { 201: { description: 'Comentario guardado', content: json({ type: 'object' }) } },
        },
      },
      '/api/dev/v1/projects': {
        get: { operationId: 'listProjects', summary: 'Lista los proyectos del espacio.', responses: { 200: { description: 'Proyectos', content: json({ type: 'object' }) } } },
        post: {
          operationId: 'createProject',
          summary: 'Crea un proyecto manual, sin repositorio.',
          requestBody: { required: true, content: json({ type: 'object', required: ['name'], properties: { name: { type: 'string' }, description: { type: 'string' }, applicationId: { type: 'string' } } }) },
          responses: { 201: { description: 'Proyecto creado', content: json({ type: 'object' }) } },
        },
      },
      '/api/dev/v1/notes': {
        get: {
          operationId: 'listNotes',
          summary: 'Lee la bitácora.',
          parameters: [{ name: 'applicationId', in: 'query', schema: { type: 'string' } }],
          responses: { 200: { description: 'Notas', content: json({ type: 'object' }) } },
        },
        post: {
          operationId: 'createNote',
          summary: 'Deja una nota en la bitácora.',
          requestBody: { required: true, content: json({ type: 'object', required: ['title'], properties: { title: { type: 'string' }, content: { type: 'string' }, applicationId: { type: 'string' } } }) },
          responses: { 201: { description: 'Nota guardada', content: json({ type: 'object' }) } },
        },
      },
      '/api/dev/v1/boards': {
        get: { operationId: 'listBoards', summary: 'Lista los tableros y sus listas.', responses: { 200: { description: 'Tableros', content: json({ type: 'object' }) } } },
      },
      '/api/dev/v1/boards/{boardId}/cards': {
        get: {
          operationId: 'listCards',
          summary: 'Lista las tarjetas de un tablero.',
          parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Tarjetas', content: json({ type: 'object' }) } },
        },
        post: {
          operationId: 'createCard',
          summary: 'Crea una tarjeta en un tablero.',
          parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { required: true, content: json({ type: 'object', required: ['title'], properties: { title: { type: 'string' }, description: { type: 'string' }, listTitle: { type: 'string' } } }) },
          responses: { 201: { description: 'Tarjeta creada', content: json({ type: 'object' }) } },
        },
      },
      '/api/dev/v1/cards/{cardId}': {
        patch: {
          operationId: 'updateCard',
          summary: 'Actualiza una tarjeta o la marca como completada.',
          parameters: [{ name: 'cardId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: { content: json({ type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, completed: { type: 'boolean' } } }) },
          responses: { 200: { description: 'Tarjeta actualizada', content: json({ type: 'object' }) } },
        },
      },
    },
  }
}

async function addActivity(issue, message, actorName) {
  const db = getServerDb()
  await db.from('dev_issue_activity').insert({
    id: newId(),
    issue_id: issue.id,
    workspace_id: issue.workspace_id,
    actor_id: null,
    actor_name: actorName,
    kind: 'agent',
    message,
    created_at: nowIso(),
  })
}

const STATUS_LABELS = {
  triage: 'Triage',
  backlog: 'Backlog',
  todo: 'Por hacer',
  in_progress: 'En curso',
  in_review: 'En revisión',
  done: 'Hecho',
  canceled: 'Cancelado',
}

async function applicationLabel(applicationId) {
  if (!applicationId) return ''
  try {
    const db = getServerDb()
    const { data } = await db.from('dev_applications').select('name').eq('id', applicationId).maybeSingle()
    return data?.name || ''
  } catch {
    return ''
  }
}

function actorLabel(source) {
  if (source === 'cursor') return 'Cursor'
  if (source === 'claude') return 'Claude'
  if (source === 'api') return 'Un agente'
  if (source === 'github') return 'GitHub'
  if (source === 'app') return 'La aplicación'
  if (source === 'automation') return 'Una automatización'
  return 'El equipo'
}

async function notifySlack(workspaceId, text) {
  const team = await loadTeam(workspaceId)
  const url = team?.slack_webhook
  if (url) {
    try {
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
    } catch (error) {
      console.error('[dev] slack', error instanceof Error ? error.message : error)
    }
  }
  try {
    const discord = await readExtraConnection(workspaceId, 'discord')
    const db = getServerDb()
    const { data } = await db.from('dev_connections').select('secret').eq('workspace_id', workspaceId).eq('provider', 'discord').maybeSingle()
    const webhook = data?.secret
    if (discord && webhook) {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text }),
      })
    }
  } catch (error) {
    console.error('[dev] discord', error instanceof Error ? error.message : error)
  }
}

async function runAutomations(workspaceId, trigger, issue) {
  const db = getServerDb()
  try {
    const { data, error } = await db.from('dev_automations').select('*').eq('workspace_id', workspaceId)
    if (error || !data?.length) return
    for (const rule of data) {
      if (!rule.enabled || rule.trigger_kind !== trigger) continue
      if (rule.action_kind === 'write_note') {
        await db.from('dev_notes').insert({
          id: newId(),
          workspace_id: workspaceId,
          application_id: issue.application_id || null,
          issue_id: issue.id,
          title: `${issue.identifier} · ${rule.name}`,
          content: `${issue.title}\nEstado: ${issue.status}`,
          color: '#fef08a',
          style: 'pin-single',
          rotation: 0,
          source: 'automation',
          created_by: null,
          created_at: nowIso(),
          updated_at: nowIso(),
        })
      }
      if (rule.action_kind === 'notify_slack') {
        await notifySlack(workspaceId, `${rule.name}: ${issue.identifier} ${issue.title}`)
      }
      if (rule.action_kind === 'move_review' && issue.status !== 'in_review' && issue.status !== 'done') {
        await updateIssue(workspaceId, issue.identifier, { status: 'in_review', note: `${rule.name} movió ${issue.identifier} a revisión` }, 'automation')
      }
      if (rule.action_kind === 'move_done' && issue.status !== 'done') {
        await updateIssue(workspaceId, issue.identifier, { status: 'done', note: `${rule.name} marcó ${issue.identifier} como hecho` }, 'automation')
      }
    }
  } catch (error) {
    console.error('[dev] automation', error instanceof Error ? error.message : error)
  }
}

async function createIssue(workspaceId, input, source) {
  const db = getServerDb()
  const team = await loadTeam(workspaceId)
  if (!team) throw new Error('Este espacio todavía no tiene equipo de desarrollo.')
  const number = Number(team.next_number || 1)
  const stamp = nowIso()
  const issue = {
    id: newId(),
    team_id: team.id,
    workspace_id: workspaceId,
    number,
    identifier: `${team.key}-${number}`,
    title: String(input.title || '').trim(),
    description: String(input.description || ''),
    status: input.status || 'todo',
    priority: input.priority || 'medium',
    estimate: input.estimate ?? null,
    assignee_id: input.assigneeId || null,
    project_id: input.projectId || null,
    application_id: input.applicationId || null,
    cycle_id: input.cycleId || null,
    parent_id: input.parentId || null,
    label_ids: '[]',
    source,
    created_at: stamp,
    updated_at: stamp,
  }
  if (!issue.title) throw new Error('El issue necesita un título.')
  const { error } = await db.from('dev_issues').insert(issue)
  if (error) throw new Error(error.message)
  await db.from('dev_teams').eq('id', team.id).update({ next_number: number + 1, updated_at: stamp })
  await addActivity(issue, `Creó ${issue.identifier}`, source)
  const appName = await applicationLabel(issue.application_id)
  await notifySlack(workspaceId, `${actorLabel(source)} creó ${issue.identifier}${appName ? ` en ${appName}` : ''}: ${issue.title}`)
  await runAutomations(workspaceId, 'issue_created', issue)
  return issue
}

async function updateIssue(workspaceId, identifier, patch, source) {
  const db = getServerDb()
  const { data, error } = await db
    .from('dev_issues')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('identifier', String(identifier).toUpperCase())
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error(`No existe ${identifier}.`)
  const update = { updated_at: nowIso() }
  if (patch.title) update.title = String(patch.title)
  if (patch.description != null) update.description = String(patch.description)
  if (patch.status) update.status = patch.status
  if (patch.priority) update.priority = patch.priority
  if (patch.assigneeId !== undefined) update.assignee_id = patch.assigneeId
  if (patch.status === 'done') update.completed_at = nowIso()
  const saved = await db.from('dev_issues').eq('id', data.id).update(update)
  if (saved.error) throw new Error(saved.error.message)
  await addActivity(data, patch.note || `Actualizó ${data.identifier}`, source)
  if (patch.status) await notifySlack(workspaceId, `${data.identifier} pasó a ${STATUS_LABELS[patch.status] || patch.status}: ${data.title}`)
  const savedIssue = { ...data, ...update }
  if (patch.status === 'done' && data.status !== 'done') await runAutomations(workspaceId, 'issue_done', savedIssue)
  if (patch.status === 'in_review' && data.status !== 'in_review') await runAutomations(workspaceId, 'pr_opened', savedIssue)
  return savedIssue
}

async function addComment(workspaceId, identifier, body, source) {
  const db = getServerDb()
  const { data } = await db
    .from('dev_issues')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('identifier', String(identifier).toUpperCase())
    .maybeSingle()
  if (!data) throw new Error(`No existe ${identifier}.`)
  const comment = {
    id: newId(),
    issue_id: data.id,
    workspace_id: workspaceId,
    user_id: null,
    author_name: source,
    body: String(body || '').trim(),
    source,
    created_at: nowIso(),
  }
  if (!comment.body) throw new Error('El comentario está vacío.')
  const { error } = await db.from('dev_issue_comments').insert(comment)
  if (error) throw new Error(error.message)
  if (source && source !== 'user') {
    await notifySlack(workspaceId, `${actorLabel(source)} comentó ${data.identifier}: ${comment.body.slice(0, 180)}`)
  }
  return comment
}

function summaryOf(issues) {
  const active = issues.filter((issue) => issue.status !== 'canceled')
  const done = active.filter((issue) => issue.status === 'done').length
  const percent = active.length ? Math.round((done / active.length) * 100) : 0
  const pending = active
    .filter((issue) => issue.status !== 'done')
    .slice(0, 20)
    .map((issue) => `- ${issue.identifier} ${issue.title} [${issue.status}]`)
  return {
    total: active.length,
    done,
    open: active.length - done,
    percent,
    text: [`Avance: ${done}/${active.length} (${percent}%).`, 'Pendientes:', ...pending].join('\n'),
  }
}

const oauthTickets = new Map()

function publicOrigin(req) {
  const forwarded = String(req.get('x-forwarded-host') || '').split(',')[0].trim()
  const host = forwarded || req.get('host') || ''
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim()
  if (host) return `${proto}://${host}`.replace(/\/$/, '')
  return (process.env.APP_PUBLIC_URL || '').replace(/\/$/, '')
}

function allowedFrontendOrigin(value) {
  try {
    const url = new URL(String(value || ''))
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return url.origin
    const published = process.env.APP_PUBLIC_URL
    if (published && new URL(published).origin === url.origin) return url.origin
    return null
  } catch {
    return null
  }
}

function oauthStateSecret() {
  return process.env.DEV_OAUTH_STATE_SECRET || process.env.GITHUB_CLIENT_SECRET || process.env.SLACK_CLIENT_SECRET || 'quinlist-local-oauth'
}

function signState(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = createHmac('sha256', oauthStateSecret()).update(body).digest('base64url')
  return `${body}.${sig}`
}

function readState(value) {
  const [body, sig] = String(value || '').split('.')
  if (!body || !sig) return null
  const expected = createHmac('sha256', oauthStateSecret()).update(body).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    if (!payload?.exp || payload.exp < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

function putTicket(data) {
  const id = randomBytes(16).toString('hex')
  oauthTickets.set(id, { ...data, exp: Date.now() + 10 * 60 * 1000 })
  return id
}

function takeTicket(id, userId) {
  const ticket = oauthTickets.get(id)
  if (!ticket || ticket.exp < Date.now()) {
    oauthTickets.delete(id)
    return null
  }
  if (userId && ticket.userId !== userId) return null
  return ticket
}

function githubOauthReady() {
  return Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET)
}

function slackOauthReady() {
  return Boolean(process.env.SLACK_CLIENT_ID && process.env.SLACK_CLIENT_SECRET)
}

function gitlabOauthReady() {
  return Boolean(process.env.GITLAB_CLIENT_ID && process.env.GITLAB_CLIENT_SECRET)
}

function discordOauthReady() {
  return Boolean(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET)
}

async function readExtraConnection(workspaceId, provider) {
  try {
    const db = getServerDb()
    const { data } = await db.from('dev_connections').select('label, meta').eq('workspace_id', workspaceId).eq('provider', provider).maybeSingle()
    return data || null
  } catch {
    return null
  }
}

async function saveExtraConnection({ workspaceId, provider, label, secret, meta, userId }) {
  const db = getServerDb()
  const stamp = nowIso()
  const { data: existing } = await db.from('dev_connections').select('id').eq('workspace_id', workspaceId).eq('provider', provider).maybeSingle()
  const row = {
    workspace_id: workspaceId,
    provider,
    label,
    secret: secret || '',
    meta: meta || {},
    connected_by: userId,
    updated_at: stamp,
  }
  if (existing?.id) {
    const saved = await db.from('dev_connections').eq('id', existing.id).update(row)
    if (saved.error) throw new Error(saved.error.message)
    return
  }
  const inserted = await db.from('dev_connections').insert({ id: newId(), ...row, created_at: stamp })
  if (inserted.error) throw new Error(inserted.error.message)
}

async function saveGithubConnection({ workspaceId, repo, token, userId, origin }) {
  const check = await githubFetch(token, `/repos/${repo}`)
  if (!check.res.ok) throw new Error('GitHub rechazó el acceso o el repositorio.')
  const secret = randomBytes(18).toString('hex')
  const webhookUrl = `${origin}/api/dev/github/webhook/${workspaceId}`
  const hook = await githubFetch(token, `/repos/${repo}/hooks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'web',
      active: true,
      events: ['create', 'pull_request', 'check_suite', 'push'],
      config: { url: webhookUrl, content_type: 'json', secret, insecure_ssl: '0' },
    }),
  })
  const db = getServerDb()
  const { data: existing } = await db
    .from('dev_github_connections')
    .select('id')
    .eq('workspace_id', workspaceId)
    .eq('repo', repo)
    .maybeSingle()
  const row = {
    workspace_id: workspaceId,
    repo,
    token,
    webhook_secret: secret,
    connected_by: userId,
    updated_at: nowIso(),
  }
  if (existing?.id) await db.from('dev_github_connections').eq('id', existing.id).update(row)
  else await db.from('dev_github_connections').insert({ id: newId(), ...row, created_at: nowIso() })
  const team = await loadTeam(workspaceId)
  if (team) await db.from('dev_teams').eq('id', team.id).update({ github_repo: repo, updated_at: nowIso() })
  return {
    repo,
    webhookUrl,
    webhookCreated: hook.res.ok,
    webhookError: hook.res.ok ? null : hook.json?.message || 'GitHub no creó el webhook. Revisa que la URL pública sea alcanzable.',
  }
}

async function githubFetch(token, path, options = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'QuinList',
      ...(options.headers || {}),
    },
  })
  const json = await res.json().catch(() => ({}))
  return { res, json }
}

async function linkIssue(issue, link) {
  const db = getServerDb()
  const { data: existing } = await db
    .from('dev_issue_links')
    .select('id')
    .eq('issue_id', issue.id)
    .eq('url', link.url)
    .maybeSingle()
  const stamp = nowIso()
  if (existing?.id) {
    await db.from('dev_issue_links').eq('id', existing.id).update({
      state: link.state,
      checks_state: link.checksState || '',
      title: link.title,
      updated_at: stamp,
    })
    return
  }
  await db.from('dev_issue_links').insert({
    id: newId(),
    issue_id: issue.id,
    workspace_id: issue.workspace_id,
    kind: link.kind,
    title: link.title,
    url: link.url,
    repo: link.repo,
    ref: link.ref,
    state: link.state,
    checks_state: link.checksState || '',
    created_at: stamp,
    updated_at: stamp,
  })
}

async function applyGithubText(workspaceId, text, link, nextStatus) {
  const keys = extractKeys(text)
  if (!keys.length) return []
  const issues = await listIssues(workspaceId)
  const touched = []
  for (const key of keys) {
    const issue = issues.find((row) => row.identifier === key)
    if (!issue) continue
    await linkIssue(issue, link)
    if (nextStatus && issue.status !== 'done' && issue.status !== 'canceled') {
      await updateIssue(workspaceId, issue.identifier, { status: nextStatus, note: `GitHub: ${link.title}` }, 'github')
    }
    if (link.state === 'merged') await runAutomations(workspaceId, 'pr_merged', { ...issue, status: 'done' })
    touched.push(issue.identifier)
  }
  return touched
}

function rawText(req) {
  return Buffer.isBuffer(req.body) ? req.body.toString('utf8') : ''
}

function verifySlackRequest(req) {
  const secret = process.env.SLACK_SIGNING_SECRET || ''
  const timestamp = String(req.get('x-slack-request-timestamp') || '')
  const signature = String(req.get('x-slack-signature') || '')
  if (!secret || !timestamp || !signature) return false
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 60 * 5) return false
  const digest = `v0=${createHmac('sha256', secret).update(`v0:${timestamp}:${rawText(req)}`).digest('hex')}`
  const left = Buffer.from(digest)
  const right = Buffer.from(signature)
  return left.length === right.length && timingSafeEqual(left, right)
}

function discordKey() {
  const hex = String(process.env.DISCORD_PUBLIC_KEY || '').trim()
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return null
  return createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(hex, 'hex')]),
    format: 'der',
    type: 'spki',
  })
}

function verifyDiscordRequest(req) {
  const key = discordKey()
  const signature = String(req.get('x-signature-ed25519') || '')
  const timestamp = String(req.get('x-signature-timestamp') || '')
  if (!key || !signature || !timestamp || !Buffer.isBuffer(req.body)) return false
  try {
    return verify(null, Buffer.concat([Buffer.from(timestamp), req.body]), key, Buffer.from(signature, 'hex'))
  } catch {
    return false
  }
}

async function workspaceFromMeta(provider, field, value) {
  if (!value) return ''
  const db = getServerDb()
  const { data } = await db.from('dev_connections').select('workspace_id, meta').eq('provider', provider)
  const row = (data || []).find((item) => String(item.meta?.[field] || '') === String(value))
  return row?.workspace_id || ''
}

async function chatReply(workspaceId, text) {
  const query = String(text || '').trim().toLowerCase()
  const issues = await listIssues(workspaceId)
  if (!query || query === 'ayuda' || query === 'help') return 'Puedes pedir: resumen, issues o aplicaciones.'
  if (query.includes('resumen') || query.includes('avance')) return summaryOf(issues).text
  if (query.includes('aplicacion') || query.includes('aplicación')) {
    const db = getServerDb()
    const { data } = await db.from('dev_applications').select('name, repo').eq('workspace_id', workspaceId)
    const lines = (data || []).map((app) => `- ${app.name}${app.repo ? ` · ${app.repo}` : ' · local'}`)
    return lines.join('\n') || 'Todavía no hay aplicaciones.'
  }
  if (query.includes('issue')) {
    const open = issues.filter((issue) => issue.status !== 'done' && issue.status !== 'canceled').slice(0, 12)
    return open.map((issue) => `- ${issue.identifier} ${issue.title} · ${STATUS_LABELS[issue.status] || issue.status}`).join('\n') || 'No hay issues abiertos.'
  }
  return 'No entendí. Pide resumen, issues o aplicaciones.'
}

export async function registerDiscordChatCommand(guildId) {
  const token = process.env.DISCORD_BOT_TOKEN
  const appId = process.env.DISCORD_CLIENT_ID
  if (!token || !appId || !guildId) return
  const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' }
  const existing = await fetch(`https://discord.com/api/v10/applications/${appId}/guilds/${guildId}/commands`, { headers })
  const commands = existing.ok ? await existing.json() : []
  if (Array.isArray(commands) && commands.some((command) => command.name === 'quinlist')) return
  await fetch(`https://discord.com/api/v10/applications/${appId}/guilds/${guildId}/commands`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'quinlist',
      description: 'Pregunta a QuinList por el resumen, los issues o las aplicaciones',
      options: [{ name: 'pedido', description: 'resumen, issues o aplicaciones', type: 3, required: false }],
    }),
  })
}

export function registerDevWebhook(app, express) {
  app.post('/api/dev/slack/commands', express.raw({ type: '*/*' }), async (req, res) => {
    try {
      const raw = rawText(req)
      const json = raw.startsWith('{') ? JSON.parse(raw) : null
      if (json?.type === 'url_verification') return res.json({ challenge: json.challenge })
      if (!verifySlackRequest(req)) return res.status(401).json({ error: 'Slack no pudo firmar este pedido.' })
      const params = new URLSearchParams(raw)
      const teamId = json?.team_id || params.get('team_id') || ''
      const workspaceId = await workspaceFromMeta('slack', 'teamId', teamId)
      if (!workspaceId) return res.json({ response_type: 'ephemeral', text: 'Vuelve a conectar Slack en QuinList para que el chat sepa de qué espacio hablar.' })
      const text = json?.event?.text || params.get('text') || ''
      if (json?.event?.bot_id) return res.json({ ok: true })
      return res.json({ response_type: 'ephemeral', text: await chatReply(workspaceId, text) })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.post('/api/dev/discord/interactions', express.raw({ type: '*/*' }), async (req, res) => {
    try {
      if (!verifyDiscordRequest(req)) return res.status(401).json({ error: 'Discord no pudo firmar este pedido.' })
      const payload = JSON.parse(rawText(req) || '{}')
      if (payload.type === 1) return res.json({ type: 1 })
      const workspaceId = await workspaceFromMeta('discord', 'guild', payload.guild_id)
      if (!workspaceId) return res.json({ type: 4, data: { content: 'Vuelve a conectar Discord en QuinList para que el chat sepa de qué espacio hablar.' } })
      const pedido = payload.data?.options?.find((item) => item.name === 'pedido')?.value || payload.data?.name || 'ayuda'
      return res.json({ type: 4, data: { content: await chatReply(workspaceId, pedido) } })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.post('/api/dev/github/webhook/:workspaceId', express.raw({ type: 'application/json' }), async (req, res) => {
    try {
      const workspaceId = req.params.workspaceId
      const db = getServerDb()
      const { data: connection } = await db
        .from('dev_github_connections')
        .select('*')
        .eq('workspace_id', workspaceId)
        .limit(1)
      const secret = connection?.[0]?.webhook_secret
      if (!secret) return res.status(404).send('Sin conexión')
      const signature = req.get('x-hub-signature-256') || ''
      const digest = `sha256=${createHmac('sha256', secret).update(req.body).digest('hex')}`
      const a = Buffer.from(signature)
      const b = Buffer.from(digest)
      if (a.length !== b.length || !timingSafeEqual(a, b)) return res.status(401).send('Firma inválida')

      const event = req.get('x-github-event')
      const payload = JSON.parse(req.body.toString('utf8'))
      const repo = payload.repository?.full_name || connection[0].repo

      if (event === 'create' && payload.ref_type === 'branch') {
        await applyGithubText(
          workspaceId,
          payload.ref,
          {
            kind: 'branch',
            title: payload.ref,
            url: `${payload.repository.html_url}/tree/${payload.ref}`,
            repo,
            ref: payload.ref,
            state: 'open',
          },
          'in_progress',
        )
      }

      if (event === 'pull_request') {
        const pr = payload.pull_request
        const text = `${pr.title}\n${pr.body || ''}\n${pr.head?.ref || ''}`
        const merged = Boolean(pr.merged)
        const status = merged ? 'done' : payload.action === 'closed' ? null : 'in_review'
        await applyGithubText(
          workspaceId,
          text,
          {
            kind: 'pull_request',
            title: pr.title,
            url: pr.html_url,
            repo,
            ref: pr.head?.ref || '',
            state: merged ? 'merged' : pr.state,
          },
          status,
        )
        if (!merged && payload.action !== 'closed') {
          await notifyAdmins(
            workspaceId,
            `Pull request para revisar: ${pr.title}`,
            `Hay un pull request esperando aceptación.\n\n${pr.title}\n${pr.html_url}\n\nÁbrelo en QuinList, en Bandeja, y acéptalo si el cambio está bien.`,
          )
        }
      }

      if (event === 'check_suite' && payload.check_suite?.conclusion === 'failure') {
        const branch = payload.check_suite.head_branch || ''
        const issues = await listIssues(workspaceId)
        for (const key of extractKeys(branch)) {
          const issue = issues.find((row) => row.identifier === key)
          if (!issue) continue
          await addActivity(issue, 'Los checks de GitHub fallaron', 'github')
          await notifySlack(workspaceId, `${issue.identifier}: fallaron los checks de ${branch}`)
          await runAutomations(workspaceId, 'checks_failed', issue)
        }
      }

      return res.sendStatus(200)
    } catch (error) {
      console.error('[dev] github webhook', error instanceof Error ? error.message : error)
      return res.status(500).send('No se pudo procesar el evento')
    }
  })
}

const ticketHits = new Map()
function allowTicket(key, limit, windowMs) {
  const now = Date.now()
  const entry = ticketHits.get(key)
  if (!entry || entry.reset <= now) {
    ticketHits.set(key, { count: 1, reset: now + windowMs })
    return true
  }
  entry.count += 1
  return entry.count <= limit
}

function cleanTicket(value, max) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max)
}

export function registerDevRoutes(app) {
  app.use('/api/dev', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS')
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })

  app.post('/api/dev/tickets', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const header = String(req.get('authorization') || '')
    const key = cleanTicket(body.key || (header.startsWith('Bearer ') ? header.slice(7) : ''), 80)
    const ip = String(req.ip || req.get('x-forwarded-for') || 'unknown')
    if (!/^qla_[a-f0-9]{32}$/.test(key)) return res.status(400).json({ error: 'Clave de aplicación inválida.' })
    if (!allowTicket(`ip:${ip}`, 12, 10 * 60_000)) return res.status(429).json({ error: 'Llegaron muchos tickets. Intenta en unos minutos.' })
    if (!allowTicket(`key:${key}`, 120, 10 * 60_000)) return res.status(429).json({ error: 'Esta aplicación recibió demasiados tickets. Intenta luego.' })
    if (cleanTicket(body.website, 200)) return res.status(201).json({ ok: true })

    const title = cleanTicket(body.title || body.subject, 140)
    const message = String(body.message || body.description || '').trim().slice(0, 5000)
    const name = cleanTicket(body.name, 120)
    const email = cleanTicket(body.email, 254).toLowerCase()
    const pageUrl = cleanTicket(body.pageUrl, 500)
    const priorityRaw = cleanTicket(body.priority, 20).toLowerCase()
    const priority = ['urgent', 'high', 'medium', 'low', 'none'].includes(priorityRaw) ? priorityRaw : 'medium'
    if (!title && message.length < 5) return res.status(422).json({ error: 'El ticket necesita un título o un mensaje.' })

    try {
      const db = getServerDb()
      const { data: application, error } = await db.from('dev_applications').select('*').eq('ticket_key', key).maybeSingle()
      if (error) return res.status(503).json({ error: 'Ejecuta docs/SQL-DESARROLLO-COMPLETO.sql para activar los tickets de aplicación.' })
      if (!application) return res.status(404).json({ error: 'No hay una aplicación con esa clave.' })
      const lines = [message]
      if (name || email || pageUrl) lines.push('', '— Datos del ticket —')
      if (name) lines.push(`Nombre: ${name}`)
      if (email) lines.push(`Correo: ${email}`)
      if (pageUrl) lines.push(`Página: ${pageUrl}`)
      lines.push(`Aplicación: ${application.name}`)
      const issue = await createIssue(application.workspace_id, {
        title: title || message.split('\n')[0].slice(0, 90),
        description: lines.join('\n'),
        status: 'triage',
        priority,
        applicationId: application.id,
      }, 'app')
      await notifySlack(application.workspace_id, `Ticket de ${application.name}: ${issue.identifier} ${issue.title}`)
      return res.status(201).json({ ok: true, identifier: issue.identifier, id: issue.id })
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'No se pudo registrar el ticket.' })
    }
  })

  app.post('/api/dev/github/connect', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.body?.workspaceId || '')
    const repo = String(req.body?.repo || '').trim()
    const token = String(req.body?.token || '').trim()
    if (!workspaceId || !repo.includes('/') || !token) {
      return res.status(400).json({ error: 'Indica workspace, repositorio owner/repo y token.' })
    }
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const origin = allowedFrontendOrigin(req.body?.origin) || publicOrigin(req)
      const saved = await saveGithubConnection({ workspaceId, repo, token, userId: user.id, origin })
      return res.json({ ok: true, ...saved })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo conectar GitHub.' })
    }
  })

  app.get('/api/dev/openapi.json', (req, res) => {
    res.json(openApiSpec(publicOrigin(req)))
  })

  app.get('/api/dev/v1/issues', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const issues = await listIssues(agent.workspace_id)
      const applicationId = String(req.query.applicationId || '')
      const filtered = applicationId ? issues.filter((issue) => issue.application_id === applicationId) : issues
      res.json({ issues: filtered.map(publicIssue) })
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.post('/api/dev/v1/issues', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const source = String(req.body?.source || 'api')
      const issue = await createIssue(agent.workspace_id, req.body || {}, source)
      res.status(201).json({ issue: publicIssue(issue) })
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.patch('/api/dev/v1/issues/:identifier', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const issue = await updateIssue(agent.workspace_id, req.params.identifier, req.body || {}, String(req.body?.source || 'api'))
      res.json({ issue: publicIssue(issue) })
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.post('/api/dev/v1/issues/:identifier/comments', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const comment = await addComment(agent.workspace_id, req.params.identifier, req.body?.body, String(req.body?.source || 'api'))
      res.status(201).json({ comment })
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.get('/api/dev/v1/summary', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      res.json(summaryOf(await listIssues(agent.workspace_id)))
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.get('/api/dev/v1/applications', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const db = getServerDb()
      const { data, error } = await db.from('dev_applications').select('*').eq('workspace_id', agent.workspace_id)
      if (error) throw new Error(error.message)
      res.json({ applications: (data || []).map(publicApplication) })
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.get('/api/dev/v1/projects', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const db = getServerDb()
      const { data, error } = await db.from('dev_projects').select('id, name, description, status, application_id').eq('workspace_id', agent.workspace_id)
      if (error) throw new Error(error.message)
      res.json({ projects: data || [] })
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.post('/api/dev/v1/projects', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const result = await callTool(agent.workspace_id, 'create_project', req.body || {})
      res.status(201).json({ message: result.content?.[0]?.text || 'Proyecto creado.' })
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.get('/api/dev/v1/notes', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const db = getServerDb()
      let query = db.from('dev_notes').select('id, title, content, application_id, source, created_at').eq('workspace_id', agent.workspace_id)
      if (req.query.applicationId) query = query.eq('application_id', String(req.query.applicationId))
      const { data, error } = await query
      if (error) throw new Error(error.message)
      res.json({ notes: data || [] })
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.post('/api/dev/v1/notes', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const result = await callTool(agent.workspace_id, 'create_note', req.body || {})
      res.status(201).json({ message: result.content?.[0]?.text || 'Nota guardada.' })
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.get('/api/dev/v1/boards', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const result = await callTool(agent.workspace_id, 'list_boards', {})
      res.json({ boards: JSON.parse(result.content?.[0]?.text || '[]') })
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.get('/api/dev/v1/boards/:boardId/cards', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const result = await callTool(agent.workspace_id, 'list_cards', { boardId: req.params.boardId })
      res.json({ cards: JSON.parse(result.content?.[0]?.text || '[]') })
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.post('/api/dev/v1/boards/:boardId/cards', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const result = await callTool(agent.workspace_id, 'create_card', { ...(req.body || {}), boardId: req.params.boardId })
      res.status(201).json({ message: result.content?.[0]?.text || 'Tarjeta creada.' })
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.patch('/api/dev/v1/cards/:cardId', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    try {
      const result = await callTool(agent.workspace_id, 'update_card', { ...(req.body || {}), cardId: req.params.cardId })
      res.json({ message: result.content?.[0]?.text || 'Tarjeta actualizada.' })
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Error' })
    }
  })

  app.get('/api/dev/connections', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.query.workspaceId || '')
    if (!workspaceId) return res.status(400).json({ error: 'Falta el espacio.' })
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const db = getServerDb()
      const team = await loadTeam(workspaceId)
      const { data: github } = await db.from('dev_github_connections').select('repo, updated_at').eq('workspace_id', workspaceId).limit(1)
      const connection = github?.[0]
      const slackReady = Boolean(team?.slack_webhook)
      return res.json({
        github: {
          oauthReady: githubOauthReady(),
          connected: Boolean(connection?.repo || team?.github_repo),
          repo: connection?.repo || team?.github_repo || '',
          url: connection?.repo || team?.github_repo ? `https://github.com/${connection?.repo || team?.github_repo}` : '',
        },
        slack: {
          oauthReady: slackOauthReady(),
          connected: slackReady,
          channel: team?.slack_channel || '',
        },
        gitlab: {
          oauthReady: gitlabOauthReady(),
          connected: Boolean((await readExtraConnection(workspaceId, 'gitlab'))?.label),
          repo: (await readExtraConnection(workspaceId, 'gitlab'))?.label || '',
        },
        discord: {
          oauthReady: discordOauthReady(),
          connected: Boolean((await readExtraConnection(workspaceId, 'discord'))?.label),
          channel: (await readExtraConnection(workspaceId, 'discord'))?.label || '',
        },
        chat: {
          slackReady: Boolean(process.env.SLACK_SIGNING_SECRET),
          discordReady: Boolean(process.env.DISCORD_PUBLIC_KEY && process.env.DISCORD_BOT_TOKEN),
          slackUrl: `${publicOrigin(req)}/api/dev/slack/commands`,
          discordUrl: `${publicOrigin(req)}/api/dev/discord/interactions`,
        },
        callbackBase: publicOrigin(req),
      })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudieron leer las conexiones.' })
    }
  })

  app.get('/api/dev/github/start', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    if (!githubOauthReady()) {
      return res.status(503).json({
        error: 'GitHub todavía no tiene una app OAuth en este servidor.',
        oauthReady: false,
        callback: `${publicOrigin(req)}/api/dev/github/callback`,
      })
    }
    const workspaceId = String(req.query.workspaceId || '')
    const origin = allowedFrontendOrigin(req.query.origin) || allowedFrontendOrigin(req.get('origin')) || publicOrigin(req)
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const state = signState({
        kind: 'github',
        userId: user.id,
        workspaceId,
        origin,
        exp: Date.now() + 10 * 60 * 1000,
      })
      const redirectUri = `${publicOrigin(req)}/api/dev/github/callback`
      const url = new URL('https://github.com/login/oauth/authorize')
      url.searchParams.set('client_id', process.env.GITHUB_CLIENT_ID)
      url.searchParams.set('redirect_uri', redirectUri)
      url.searchParams.set('scope', 'repo read:org admin:repo_hook')
      url.searchParams.set('state', state)
      return res.json({ url: url.toString(), redirectUri })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo iniciar GitHub.' })
    }
  })

  app.get('/api/dev/github/callback', async (req, res) => {
    const state = readState(req.query.state)
    const origin = state?.origin || (process.env.APP_PUBLIC_URL || '').replace(/\/$/, '') || publicOrigin(req)
    const fail = (reason) => res.redirect(`${origin}/app/dev/connections?github=error&reason=${encodeURIComponent(reason)}`)
    if (!state || state.kind !== 'github') return fail('La autorización de GitHub expiró. Vuelve a conectar.')
    if (req.query.error) return fail(String(req.query.error_description || req.query.error))
    try {
      const redirectUri = `${publicOrigin(req)}/api/dev/github/callback`
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code: req.query.code,
          redirect_uri: redirectUri,
        }),
      })
      const tokenJson = await tokenRes.json()
      if (!tokenJson.access_token) return fail(tokenJson.error_description || 'GitHub no devolvió el acceso.')
      const ticket = putTicket({
        kind: 'github',
        userId: state.userId,
        workspaceId: state.workspaceId,
        token: tokenJson.access_token,
        origin,
      })
      return res.redirect(`${origin}/app/dev/connections?github=choose&ticket=${ticket}`)
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'No se pudo completar GitHub.')
    }
  })

  app.get('/api/dev/github/repos', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const ticket = takeTicket(String(req.query.ticket || ''), user.id)
    if (!ticket || ticket.kind !== 'github') return res.status(400).json({ error: 'La autorización expiró. Conecta GitHub otra vez.' })
    try {
      const listed = await githubFetch(ticket.token, '/user/repos?per_page=100&sort=updated')
      if (!listed.res.ok) return res.status(400).json({ error: 'No se pudieron leer los repositorios.' })
      const repos = (Array.isArray(listed.json) ? listed.json : []).map((repo) => ({
        fullName: repo.full_name,
        private: Boolean(repo.private),
        url: repo.html_url,
      }))
      return res.json({ repos, workspaceId: ticket.workspaceId })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudieron leer los repositorios.' })
    }
  })

  app.post('/api/dev/github/select', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const ticketId = String(req.body?.ticket || '')
    const ticket = takeTicket(ticketId, user.id)
    const repo = String(req.body?.repo || '').trim()
    if (!ticket || ticket.kind !== 'github') return res.status(400).json({ error: 'La autorización expiró. Conecta GitHub otra vez.' })
    if (!repo.includes('/')) return res.status(400).json({ error: 'Elige un repositorio.' })
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!allowed.has(ticket.workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const saved = await saveGithubConnection({
        workspaceId: ticket.workspaceId,
        repo,
        token: ticket.token,
        userId: user.id,
        origin: ticket.origin || publicOrigin(req),
      })
      oauthTickets.delete(ticketId)
      return res.json({ ok: true, ...saved, url: `https://github.com/${repo}` })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo guardar el repositorio.' })
    }
  })

  app.post('/api/dev/github/disconnect', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.body?.workspaceId || '')
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const db = getServerDb()
      await db.from('dev_github_connections').eq('workspace_id', workspaceId).delete()
      const team = await loadTeam(workspaceId)
      if (team) await db.from('dev_teams').eq('id', team.id).update({ github_repo: '', updated_at: nowIso() })
      return res.json({ ok: true })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo desconectar GitHub.' })
    }
  })

  app.get('/api/dev/slack/start', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    if (!slackOauthReady()) {
      return res.status(503).json({
        error: 'Slack todavía no tiene una app OAuth en este servidor.',
        oauthReady: false,
        callback: `${publicOrigin(req)}/api/dev/slack/callback`,
      })
    }
    const workspaceId = String(req.query.workspaceId || '')
    const origin = allowedFrontendOrigin(req.query.origin) || publicOrigin(req)
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const state = signState({
        kind: 'slack',
        userId: user.id,
        workspaceId,
        origin,
        exp: Date.now() + 10 * 60 * 1000,
      })
      const redirectUri = `${publicOrigin(req)}/api/dev/slack/callback`
      const url = new URL('https://slack.com/oauth/v2/authorize')
      url.searchParams.set('client_id', process.env.SLACK_CLIENT_ID)
      url.searchParams.set('scope', 'incoming-webhook')
      url.searchParams.set('redirect_uri', redirectUri)
      url.searchParams.set('state', state)
      return res.json({ url: url.toString(), redirectUri })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo iniciar Slack.' })
    }
  })

  app.get('/api/dev/slack/callback', async (req, res) => {
    const state = readState(req.query.state)
    const origin = state?.origin || (process.env.APP_PUBLIC_URL || '').replace(/\/$/, '') || publicOrigin(req)
    const fail = (reason) => res.redirect(`${origin}/app/dev/connections?slack=error&reason=${encodeURIComponent(reason)}`)
    if (!state || state.kind !== 'slack') return fail('La autorización de Slack expiró. Vuelve a conectar.')
    if (req.query.error) return fail(String(req.query.error))
    try {
      const redirectUri = `${publicOrigin(req)}/api/dev/slack/callback`
      const body = new URLSearchParams({
        client_id: process.env.SLACK_CLIENT_ID,
        client_secret: process.env.SLACK_CLIENT_SECRET,
        code: String(req.query.code || ''),
        redirect_uri: redirectUri,
      })
      const tokenRes = await fetch('https://slack.com/api/oauth.v2.access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      })
      const tokenJson = await tokenRes.json()
      const webhook = tokenJson?.incoming_webhook?.url
      const channel = tokenJson?.incoming_webhook?.channel || ''
      if (!tokenJson.ok || !webhook) return fail(tokenJson.error || 'Slack no devolvió el canal.')
      const db = getServerDb()
      const team = await loadTeam(state.workspaceId)
      if (!team) return fail('Este espacio todavía no tiene equipo de desarrollo.')
      const patch = { slack_webhook: webhook, updated_at: nowIso() }
      const saved = await db.from('dev_teams').eq('id', team.id).update({ ...patch, slack_channel: channel })
      if (saved.error) await db.from('dev_teams').eq('id', team.id).update(patch)
      await saveExtraConnection({
        workspaceId: state.workspaceId,
        provider: 'slack',
        label: channel || 'Canal autorizado',
        secret: '',
        meta: { teamId: tokenJson.team?.id || '' },
        userId: state.userId,
      })
      return res.redirect(`${origin}/app/dev/connections?slack=connected`)
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'No se pudo completar Slack.')
    }
  })

  app.get('/api/dev/gitlab/start', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    if (!gitlabOauthReady()) {
      return res.status(503).json({
        error: 'GitLab todavía no tiene una app OAuth en este servidor.',
        oauthReady: false,
        callback: `${publicOrigin(req)}/api/dev/gitlab/callback`,
      })
    }
    const workspaceId = String(req.query.workspaceId || '')
    const origin = allowedFrontendOrigin(req.query.origin) || allowedFrontendOrigin(req.get('origin')) || publicOrigin(req)
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const state = signState({ kind: 'gitlab', userId: user.id, workspaceId, origin, exp: Date.now() + 10 * 60 * 1000 })
      const redirectUri = `${publicOrigin(req)}/api/dev/gitlab/callback`
      const url = new URL('https://gitlab.com/oauth/authorize')
      url.searchParams.set('client_id', process.env.GITLAB_CLIENT_ID)
      url.searchParams.set('redirect_uri', redirectUri)
      url.searchParams.set('response_type', 'code')
      url.searchParams.set('scope', 'read_api read_repository')
      url.searchParams.set('state', state)
      return res.json({ url: url.toString(), redirectUri })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo iniciar GitLab.' })
    }
  })

  app.get('/api/dev/gitlab/callback', async (req, res) => {
    const state = readState(req.query.state)
    const origin = state?.origin || (process.env.APP_PUBLIC_URL || '').replace(/\/$/, '') || publicOrigin(req)
    const fail = (reason) => res.redirect(`${origin}/app/dev/connections?gitlab=error&reason=${encodeURIComponent(reason)}`)
    if (!state || state.kind !== 'gitlab') return fail('La autorización de GitLab expiró. Vuelve a conectar.')
    if (req.query.error) return fail(String(req.query.error_description || req.query.error))
    try {
      const redirectUri = `${publicOrigin(req)}/api/dev/gitlab/callback`
      const body = new URLSearchParams({
        client_id: process.env.GITLAB_CLIENT_ID,
        client_secret: process.env.GITLAB_CLIENT_SECRET,
        code: String(req.query.code || ''),
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      })
      const tokenRes = await fetch('https://gitlab.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      })
      const tokenJson = await tokenRes.json()
      if (!tokenJson.access_token) return fail(tokenJson.error_description || 'GitLab no devolvió el acceso.')
      const ticket = putTicket({ kind: 'gitlab', userId: state.userId, workspaceId: state.workspaceId, token: tokenJson.access_token, origin })
      return res.redirect(`${origin}/app/dev/connections?gitlab=choose&ticket=${ticket}`)
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'No se pudo completar GitLab.')
    }
  })

  app.get('/api/dev/gitlab/repos', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const ticket = takeTicket(String(req.query.ticket || ''), user.id)
    if (!ticket || ticket.kind !== 'gitlab') return res.status(400).json({ error: 'La autorización expiró. Conecta GitLab otra vez.' })
    try {
      const listed = await fetch('https://gitlab.com/api/v4/projects?membership=true&simple=true&per_page=100', {
        headers: { Authorization: `Bearer ${ticket.token}` },
      })
      const json = await listed.json().catch(() => [])
      if (!listed.ok) return res.status(400).json({ error: 'No se pudieron leer los proyectos de GitLab.' })
      const repos = (Array.isArray(json) ? json : []).map((repo) => ({
        fullName: repo.path_with_namespace,
        private: repo.visibility !== 'public',
        url: repo.web_url,
      }))
      return res.json({ repos, workspaceId: ticket.workspaceId })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudieron leer los proyectos.' })
    }
  })

  app.post('/api/dev/gitlab/select', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const ticket = takeTicket(String(req.body?.ticket || ''), user.id)
    const repo = String(req.body?.repo || '').trim()
    if (!ticket || ticket.kind !== 'gitlab') return res.status(400).json({ error: 'La autorización expiró. Conecta GitLab otra vez.' })
    if (!repo.includes('/')) return res.status(400).json({ error: 'Elige un proyecto.' })
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!allowed.has(ticket.workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      await saveExtraConnection({
        workspaceId: ticket.workspaceId,
        provider: 'gitlab',
        label: repo,
        secret: ticket.token,
        meta: { url: `https://gitlab.com/${repo}` },
        userId: user.id,
      })
      return res.json({ repo, url: `https://gitlab.com/${repo}` })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo guardar GitLab.' })
    }
  })

  app.get('/api/dev/discord/start', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    if (!discordOauthReady()) {
      return res.status(503).json({
        error: 'Discord todavía no tiene una app OAuth en este servidor.',
        oauthReady: false,
        callback: `${publicOrigin(req)}/api/dev/discord/callback`,
      })
    }
    const workspaceId = String(req.query.workspaceId || '')
    const origin = allowedFrontendOrigin(req.query.origin) || allowedFrontendOrigin(req.get('origin')) || publicOrigin(req)
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const state = signState({ kind: 'discord', userId: user.id, workspaceId, origin, exp: Date.now() + 10 * 60 * 1000 })
      const redirectUri = `${publicOrigin(req)}/api/dev/discord/callback`
      const url = new URL('https://discord.com/oauth2/authorize')
      url.searchParams.set('client_id', process.env.DISCORD_CLIENT_ID)
      url.searchParams.set('redirect_uri', redirectUri)
      url.searchParams.set('response_type', 'code')
      url.searchParams.set('scope', 'webhook.incoming identify')
      url.searchParams.set('state', state)
      return res.json({ url: url.toString(), redirectUri })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo iniciar Discord.' })
    }
  })

  app.get('/api/dev/discord/callback', async (req, res) => {
    const state = readState(req.query.state)
    const origin = state?.origin || (process.env.APP_PUBLIC_URL || '').replace(/\/$/, '') || publicOrigin(req)
    const fail = (reason) => res.redirect(`${origin}/app/dev/connections?discord=error&reason=${encodeURIComponent(reason)}`)
    if (!state || state.kind !== 'discord') return fail('La autorización de Discord expiró. Vuelve a conectar.')
    if (req.query.error) return fail(String(req.query.error_description || req.query.error))
    try {
      const redirectUri = `${publicOrigin(req)}/api/dev/discord/callback`
      const body = new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(req.query.code || ''),
        redirect_uri: redirectUri,
      })
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      })
      const tokenJson = await tokenRes.json()
      const webhook = tokenJson?.webhook?.url
      const channel = tokenJson?.webhook?.channel_id ? `#${tokenJson.webhook.name || 'canal'}` : tokenJson?.webhook?.name || ''
      if (!webhook) return fail(tokenJson.error_description || 'Discord no devolvió el canal.')
      await saveExtraConnection({
        workspaceId: state.workspaceId,
        provider: 'discord',
        label: channel || 'Canal autorizado',
        secret: webhook,
        meta: { guild: tokenJson.webhook.guild_id || '' },
        userId: state.userId,
      })
      void registerDiscordChatCommand(tokenJson.webhook.guild_id).catch((error) => {
        console.error('[dev] discord command', error instanceof Error ? error.message : error)
      })
      return res.redirect(`${origin}/app/dev/connections?discord=connected`)
    } catch (error) {
      return fail(error instanceof Error ? error.message : 'No se pudo completar Discord.')
    }
  })

  app.post('/api/dev/gitlab/disconnect', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.body?.workspaceId || '')
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const db = getServerDb()
      await db.from('dev_connections').eq('workspace_id', workspaceId).eq('provider', 'gitlab').delete()
      return res.json({ ok: true })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo desconectar GitLab.' })
    }
  })

  app.post('/api/dev/discord/disconnect', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.body?.workspaceId || '')
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const db = getServerDb()
      await db.from('dev_connections').eq('workspace_id', workspaceId).eq('provider', 'discord').delete()
      return res.json({ ok: true })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo desconectar Discord.' })
    }
  })

  app.post('/api/dev/slack/disconnect', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.body?.workspaceId || '')
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const team = await loadTeam(workspaceId)
      if (team) {
        const db = getServerDb()
        const saved = await db.from('dev_teams').eq('id', team.id).update({ slack_webhook: '', slack_channel: '', updated_at: nowIso() })
        if (saved.error) await db.from('dev_teams').eq('id', team.id).update({ slack_webhook: '', updated_at: nowIso() })
      }
      return res.json({ ok: true })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo desconectar Slack.' })
    }
  })

  app.post('/api/dev/notify', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.body?.workspaceId || '')
    const text = String(req.body?.text || '').trim().slice(0, 500)
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      if (!text) return res.status(400).json({ error: 'Falta el aviso.' })
      await notifySlack(workspaceId, text)
      return res.json({ ok: true })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo enviar el aviso.' })
    }
  })

  app.post('/api/dev/review/notify', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.body?.workspaceId || '')
    const identifier = String(req.body?.identifier || '').toUpperCase()
    const kind = String(req.body?.kind || 'requested')
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const origin = (process.env.APP_PUBLIC_URL || '').replace(/\/$/, '') || publicOrigin(req)
      const link = `${origin}/app/dev/issues/${identifier}`
      const mailed = kind === 'accepted'
        ? await notifyAdmins(workspaceId, `${identifier} fue aceptado`, `${user.name || 'Un administrador'} aceptó ${identifier}.\n${link}`)
        : await notifyAdmins(workspaceId, `${identifier} pide revisión`, `${user.name || 'Alguien'} pidió revisión de ${identifier}.\nEntra a QuinList y acéptalo si el trabajo está bien.\n${link}`)
      return res.json({ ok: true, mailed: mailed.sent, message: mailed.sent ? 'Correo enviado al administrador.' : mailed.reason })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo avisar la revisión.' })
    }
  })

  app.post('/api/dev/review/merge', async (req, res) => {
    const user = await requireSession(req, res)
    if (!user) return
    const workspaceId = String(req.body?.workspaceId || '')
    const url = String(req.body?.url || '')
    try {
      const allowed = await memberWorkspaceIds(user.id)
      if (!workspaceId || !allowed.has(workspaceId)) return res.status(403).json({ error: 'No perteneces a este espacio.' })
      const role = await memberRole(workspaceId, user.id)
      if (!canAcceptReview(role)) return res.status(403).json({ error: 'Solo el administrador puede aceptar un pull request.' })
      const match = url.match(/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/)
      if (!match) return res.status(400).json({ error: 'Ese enlace no es un pull request de GitHub.' })
      const db = getServerDb()
      const { data: connection } = await db.from('dev_github_connections').select('token, repo').eq('workspace_id', workspaceId).eq('repo', match[1]).maybeSingle()
      const fallback = connection || (await db.from('dev_github_connections').select('token, repo').eq('workspace_id', workspaceId).limit(1)).data?.[0]
      if (!fallback?.token) return res.status(400).json({ error: 'Conecta GitHub para fusionar el pull request desde QuinList.' })
      const merged = await githubFetch(fallback.token, `/repos/${match[1]}/pulls/${match[2]}/merge`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ merge_method: 'squash' }),
      })
      if (!merged.res.ok) return res.status(400).json({ error: merged.json?.message || 'GitHub no pudo fusionar el pull request.' })
      return res.json({ ok: true, message: 'Pull request fusionado.' })
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'No se pudo aceptar el pull request.' })
    }
  })

  app.get('/api/dev/health', (_req, res) => {
    res.json({ ok: true, githubOauth: githubOauthReady(), slackOauth: slackOauthReady() })
  })

  app.get('/api/dev/mcp', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    res.set('Allow', 'POST')
    return res.status(405).json({ error: 'Este servidor MCP responde por POST.' })
  })

  app.post('/api/dev/mcp', async (req, res) => {
    const agent = await requireAgent(req, res)
    if (!agent) return
    const body = req.body || {}
    const id = body.id ?? null
    const notification = id === null || id === undefined || String(body.method || '').startsWith('notifications/')
    if (notification && body.method !== 'initialize' && body.method !== 'tools/list' && body.method !== 'tools/call' && body.method !== 'ping') {
      return res.status(202).end()
    }
    try {
      if (body.method === 'initialize') {
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2025-03-26',
            capabilities: { tools: {} },
            serverInfo: { name: 'quinlist', version: '1.0.0' },
          },
        })
      }
      if (body.method === 'ping') {
        return res.json({ jsonrpc: '2.0', id, result: {} })
      }
      if (body.method === 'tools/list') {
        return res.json({ jsonrpc: '2.0', id, result: { tools: mcpTools() } })
      }
      if (body.method === 'tools/call') {
        const result = await callTool(agent.workspace_id, body.params?.name, body.params?.arguments || {})
        return res.json({ jsonrpc: '2.0', id, result })
      }
      return res.json({ jsonrpc: '2.0', id, result: {} })
    } catch (error) {
      return res.json({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: error instanceof Error ? error.message : 'Error' },
      })
    }
  })
}

function mcpTools() {
  return [
    {
      name: 'list_issues',
      description: 'Lista los issues del espacio. Pasa applicationId de la aplicación que indicó el usuario. Usa list_applications para encontrar ese id.',
      inputSchema: { type: 'object', properties: { applicationId: { type: 'string' } } },
    },
    {
      name: 'create_issue',
      description: 'Crea un issue en la aplicación que indicó el usuario. Pasa applicationId. Usa list_applications para encontrar ese id. La vista abierta en la web no decide la aplicación.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          priority: { type: 'string' },
          status: { type: 'string' },
          applicationId: { type: 'string' },
          projectId: { type: 'string' },
        },
        required: ['title'],
      },
    },
    {
      name: 'list_projects',
      description: 'Lista los proyectos del espacio. Un proyecto se puede crear a mano, sin repositorio.',
      inputSchema: { type: 'object', properties: {} },
    },
    {
      name: 'create_project',
      description: 'Crea un proyecto manual. No necesita repositorio de GitHub.',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          applicationId: { type: 'string' },
        },
        required: ['name'],
      },
    },
    {
      name: 'update_issue',
      description: 'Actualiza estado, título o descripción. Usa status done al terminar.',
      inputSchema: {
        type: 'object',
        properties: {
          identifier: { type: 'string' },
          status: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['identifier'],
      },
    },
    {
      name: 'comment_issue',
      description: 'Deja un comentario con lo que se hizo.',
      inputSchema: {
        type: 'object',
        properties: { identifier: { type: 'string' }, body: { type: 'string' } },
        required: ['identifier', 'body'],
      },
    },
    { name: 'workspace_summary', description: 'Devuelve el resumen de avance, lo hecho y lo pendiente. Úsalo cuando el usuario pida cómo van las aplicaciones o los issues.', inputSchema: { type: 'object', properties: {} } },
    { name: 'list_applications', description: 'Lista las aplicaciones del espacio. Cuando el usuario nombra una aplicación, busca aquí su id y úsalo en los issues y notas. Si repo está vacío, es local. Si tiene repo, viene de GitHub.', inputSchema: { type: 'object', properties: {} } },
    {
      name: 'list_notes',
      description: 'Lee la bitácora del equipo.',
      inputSchema: { type: 'object', properties: { applicationId: { type: 'string' } } },
    },
    {
      name: 'create_note',
      description: 'Deja una nota en la bitácora.',
      inputSchema: {
        type: 'object',
        properties: { title: { type: 'string' }, content: { type: 'string' }, applicationId: { type: 'string' } },
        required: ['title'],
      },
    },
    { name: 'list_boards', description: 'Lista los tableros y sus listas.', inputSchema: { type: 'object', properties: {} } },
    {
      name: 'list_cards',
      description: 'Lista las tarjetas de un tablero.',
      inputSchema: { type: 'object', properties: { boardId: { type: 'string' } }, required: ['boardId'] },
    },
    {
      name: 'create_card',
      description: 'Crea una tarjeta en un tablero.',
      inputSchema: {
        type: 'object',
        properties: { boardId: { type: 'string' }, listTitle: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' } },
        required: ['boardId', 'title'],
      },
    },
    {
      name: 'update_card',
      description: 'Actualiza título, descripción o marca una tarjeta como completada.',
      inputSchema: {
        type: 'object',
        properties: { cardId: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, completed: { type: 'boolean' } },
        required: ['cardId'],
      },
    },
  ]
}

async function callTool(workspaceId, name, args) {
  if (name === 'list_issues') {
    const issues = await listIssues(workspaceId)
    const filtered = args.applicationId ? issues.filter((issue) => issue.application_id === args.applicationId) : issues
    return { content: [{ type: 'text', text: JSON.stringify(filtered.map(publicIssue), null, 2) }] }
  }
  if (name === 'create_issue') {
    const issue = await createIssue(workspaceId, args, 'api')
    return { content: [{ type: 'text', text: `Creado ${issue.identifier}: ${issue.title}` }] }
  }
  if (name === 'list_projects') {
    const db = getServerDb()
    const { data, error } = await db.from('dev_projects').select('id, name, description, status, application_id').eq('workspace_id', workspaceId)
    if (error) throw new Error(error.message)
    return { content: [{ type: 'text', text: JSON.stringify(data || [], null, 2) }] }
  }
  if (name === 'create_project') {
    const team = await loadTeam(workspaceId)
    if (!team) throw new Error('Este espacio todavía no tiene equipo de desarrollo.')
    const title = String(args.name || '').trim()
    if (!title) throw new Error('El proyecto necesita un nombre.')
    const stamp = nowIso()
    const project = {
      id: newId(),
      team_id: team.id,
      workspace_id: workspaceId,
      name: title,
      description: String(args.description || ''),
      status: 'active',
      application_id: args.applicationId || null,
      created_by: null,
      created_at: stamp,
      updated_at: stamp,
    }
    const db = getServerDb()
    const { error } = await db.from('dev_projects').insert(project)
    if (error) throw new Error(error.message)
    return { content: [{ type: 'text', text: `Proyecto creado: ${project.name}` }] }
  }
  if (name === 'update_issue') {
    const issue = await updateIssue(workspaceId, args.identifier, args, 'api')
    return { content: [{ type: 'text', text: `${issue.identifier} quedó en ${issue.status}` }] }
  }
  if (name === 'comment_issue') {
    await addComment(workspaceId, args.identifier, args.body, 'api')
    return { content: [{ type: 'text', text: `Comentario guardado en ${args.identifier}` }] }
  }
  if (name === 'workspace_summary') {
    return { content: [{ type: 'text', text: summaryOf(await listIssues(workspaceId)).text }] }
  }
  if (name === 'list_applications') {
    const db = getServerDb()
    const { data, error } = await db.from('dev_applications').select('*').eq('workspace_id', workspaceId)
    if (error) throw new Error(error.message)
    return { content: [{ type: 'text', text: JSON.stringify((data || []).map(publicApplication), null, 2) }] }
  }
  if (name === 'list_notes') {
    const db = getServerDb()
    let query = db.from('dev_notes').select('*').eq('workspace_id', workspaceId)
    if (args.applicationId) query = query.eq('application_id', args.applicationId)
    const { data, error } = await query
    if (error) throw new Error(error.message)
    return { content: [{ type: 'text', text: JSON.stringify(data || [], null, 2) }] }
  }
  if (name === 'create_note') {
    const db = getServerDb()
    const note = {
      id: newId(),
      workspace_id: workspaceId,
      application_id: args.applicationId || null,
      issue_id: null,
      title: String(args.title || 'Nota del agente'),
      content: String(args.content || ''),
      color: '#fef08a',
      style: 'pin-single',
      rotation: 0,
      source: 'api',
      created_by: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    const { error } = await db.from('dev_notes').insert(note)
    if (error) throw new Error(error.message)
    return { content: [{ type: 'text', text: `Nota guardada: ${note.title}` }] }
  }
  if (name === 'list_cards') {
    const db = getServerDb()
    const { data: board } = await db.from('boards').select('id, workspace_id').eq('id', args.boardId).maybeSingle()
    if (!board || board.workspace_id !== workspaceId) throw new Error('Ese tablero no está en este espacio.')
    const { data, error } = await db.from('cards').select('id, list_id, title, description, completed, position').eq('board_id', args.boardId)
    if (error) throw new Error(error.message)
    return { content: [{ type: 'text', text: JSON.stringify(data || [], null, 2) }] }
  }
  if (name === 'list_boards') {
    const db = getServerDb()
    const { data: boards, error } = await db.from('boards').select('id, title').eq('workspace_id', workspaceId)
    if (error) throw new Error(error.message)
    const result = []
    for (const board of boards || []) {
      const lists = await db.from('lists').select('id, title, position').eq('board_id', board.id)
      result.push({ id: board.id, title: board.title, lists: lists.data || [] })
    }
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] }
  }
  if (name === 'create_card') {
    const db = getServerDb()
    const { data: board } = await db.from('boards').select('id, workspace_id').eq('id', args.boardId).maybeSingle()
    if (!board || board.workspace_id !== workspaceId) throw new Error('Ese tablero no está en este espacio.')
    const { data: lists } = await db.from('lists').select('*').eq('board_id', args.boardId)
    const list = (lists || []).find((item) => !args.listTitle || item.title === args.listTitle) || lists?.[0]
    if (!list) throw new Error('Ese tablero no tiene listas.')
    const { data: existingCards } = await db.from('cards').select('id').eq('list_id', list.id)
    const card = {
      id: newId(),
      list_id: list.id,
      board_id: args.boardId,
      title: String(args.title || '').trim(),
      description: String(args.description || ''),
      completed: false,
      position: (existingCards || []).length,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    if (!card.title) throw new Error('La tarjeta necesita un título.')
    const { error } = await db.from('cards').insert(card)
    if (error) throw new Error(error.message)
    return { content: [{ type: 'text', text: `Tarjeta creada en ${list.title}: ${card.title}` }] }
  }
  if (name === 'update_card') {
    const db = getServerDb()
    const { data: card } = await db.from('cards').select('id, board_id').eq('id', args.cardId).maybeSingle()
    if (!card) throw new Error('No existe esa tarjeta.')
    const { data: board } = await db.from('boards').select('id, workspace_id').eq('id', card.board_id).maybeSingle()
    if (!board || board.workspace_id !== workspaceId) throw new Error('Esa tarjeta no está en este espacio.')
    const update = { updated_at: nowIso() }
    if (args.title) update.title = String(args.title)
    if (args.description != null) update.description = String(args.description)
    if (typeof args.completed === 'boolean') update.completed = args.completed
    const { error } = await db.from('cards').eq('id', args.cardId).update(update)
    if (error) throw new Error(error.message)
    return { content: [{ type: 'text', text: 'Tarjeta actualizada.' }] }
  }
  throw new Error(`Herramienta desconocida: ${name}`)
}

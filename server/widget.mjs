/**
 * QuinList — API pública del widget de soporte.
 *
 * Un sitio externo (cliente) carga /widget/quinlist-widget.js con una
 * clave pública (`qlw_…`). El widget envía tickets aquí y este servidor los
 * convierte en TAREAS del proyecto dueño de la clave.
 *
 * Seguridad:
 *  - El navegador del cliente NUNCA recibe la API key de MatuDB: solo la clave
 *    pública del widget, que únicamente permite crear tickets.
 *  - Lista blanca de dominios por widget (Origin), validación estricta,
 *    límites de tamaño, honeypot anti-bots y rate-limit por IP y por clave.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import express from 'express'
import { getServerDb } from './matu.mjs'

const KEY_RE = /^qlw_[a-z0-9]{24,64}$/
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/
const PRIORITY = { baja: 'baja', low: 'baja', media: 'media', medium: 'media', normal: 'media', alta: 'alta', high: 'alta', urgente: 'alta', urgent: 'alta' }
const CONFIG_TTL_MS = 30_000
const TOKEN_RE = /^[a-f0-9]{40}$/

/** Estado visible para el cliente final, derivado de la tarea. */
const STATUS_LABELS = {
  todo: 'Enviado · por atender',
  in_progress: 'En proceso',
  review: 'En revisión',
  blocked: 'En espera',
  done: 'Resuelto',
}

// ── Rate limit en memoria (proceso único en PM2 fork) ─────────────────────────
const buckets = new Map()
function hit(key, limit, windowMs) {
  const now = Date.now()
  const entry = buckets.get(key)
  if (!entry || entry.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs })
    return true
  }
  entry.count += 1
  return entry.count <= limit
}
setInterval(() => {
  const now = Date.now()
  for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k)
}, 60_000).unref()

// ── Caché corta de configuración del widget ───────────────────────────────────
const configCache = new Map()

async function loadWidget(publicKey) {
  const cached = configCache.get(publicKey)
  if (cached && cached.at > Date.now() - CONFIG_TTL_MS) return cached.row
  const db = getServerDb()
  const { data, error } = await db
    .from('project_widgets')
    .select('*')
    .eq('public_key', publicKey)
    .limit(1)
  if (error) {
    if (/does not exist|not found/i.test(error.message)) {
      const err = new Error('El widget de soporte no está instalado en la base de datos.')
      err.status = 503
      throw err
    }
    throw new Error(error.message)
  }
  const row = Array.isArray(data) ? (data[0] ?? null) : (data ?? null)
  configCache.set(publicKey, { at: Date.now(), row })
  return row
}

export function invalidateWidgetCache(publicKey) {
  if (publicKey) configCache.delete(publicKey)
  else configCache.clear()
}

function parseJson(value, fallback) {
  if (value == null) return fallback
  if (typeof value === 'string') {
    try {
      return JSON.parse(value)
    } catch {
      return fallback
    }
  }
  return value
}

function originAllowed(widget, origin) {
  const list = parseJson(widget.allowed_origins, [])
  if (!Array.isArray(list) || list.length === 0) return true
  if (!origin) return false
  let host
  try {
    host = new URL(origin).host.toLowerCase()
  } catch {
    return false
  }
  return list.some((entry) => {
    const rule = String(entry || '').trim().toLowerCase()
    if (!rule) return false
    if (rule === '*') return true
    let ruleHost = rule
    try {
      if (rule.includes('://')) ruleHost = new URL(rule).host
    } catch {
      return false
    }
    if (ruleHost.startsWith('*.')) {
      const base = ruleHost.slice(2)
      return host === base || host.endsWith(`.${base}`)
    }
    return host === ruleHost
  })
}

function clean(value, max) {
  if (value == null) return ''
  return String(value)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max)
}

function cleanMetadata(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out = {}
  for (const [k, v] of Object.entries(raw).slice(0, 20)) {
    const key = clean(k, 40)
    if (!key) continue
    if (typeof v === 'number' || typeof v === 'boolean') out[key] = v
    else if (typeof v === 'string') out[key] = clean(v, 300)
  }
  return out
}

function clientIp(req) {
  // `trust proxy = loopback`: solo se confía en X-Forwarded-For puesto por nginx local.
  return String(req.ip || req.socket.remoteAddress || '')
}

function cors(req, res, next) {
  const origin = req.get('origin')
  res.set('Access-Control-Allow-Origin', origin || '*')
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.set('Access-Control-Allow-Headers', 'Content-Type')
  res.set('Access-Control-Max-Age', '600')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
}

function publicConfig(widget) {
  const theme = parseJson(widget.theme, {})
  return {
    name: widget.name || 'Soporte',
    enabled: Boolean(widget.enabled),
    theme: {
      color: typeof theme.color === 'string' ? theme.color : '#0c66e4',
      layout: typeof theme.layout === 'string' ? theme.layout : 'bubble',
      position: theme.position === 'left' ? 'left' : 'right',
      title: typeof theme.title === 'string' ? theme.title : '',
      greeting: typeof theme.greeting === 'string' ? theme.greeting : '',
    },
  }
}

export function registerWidgetRoutes(app) {
  const router = express.Router()
  router.use(cors)
  router.use(express.json({ limit: '24kb' }))

  router.get('/config/:key', async (req, res) => {
    const key = String(req.params.key || '')
    if (!KEY_RE.test(key)) return res.status(404).json({ error: 'Widget no encontrado' })
    if (!hit(`cfg:${clientIp(req)}`, 120, 60_000)) {
      return res.status(429).json({ error: 'Demasiadas solicitudes' })
    }
    try {
      const widget = await loadWidget(key)
      if (!widget || !widget.enabled) return res.status(404).json({ error: 'Widget no disponible' })
      if (!originAllowed(widget, req.get('origin'))) {
        return res.status(403).json({ error: 'Dominio no autorizado para este widget' })
      }
      res.set('Cache-Control', 'public, max-age=60')
      return res.json(publicConfig(widget))
    } catch (error) {
      return res.status(error.status || 500).json({ error: error.message || 'Error' })
    }
  })

  router.post('/tickets', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const key = String(body.key || '')
    const ip = clientIp(req)

    if (!KEY_RE.test(key)) return res.status(400).json({ error: 'Clave de widget inválida' })
    if (!hit(`ip:${ip}`, 8, 10 * 60_000)) {
      return res.status(429).json({ error: 'Has enviado muchos tickets. Intenta en unos minutos.' })
    }
    if (!hit(`key:${key}`, 120, 10 * 60_000)) {
      return res.status(429).json({ error: 'Este widget recibió demasiados tickets. Intenta luego.' })
    }

    // Honeypot: un campo oculto que solo rellenan los bots.
    if (clean(body.website, 200)) return res.status(201).json({ ok: true, ticketId: randomUUID() })

    const name = clean(body.name, 120)
    const email = clean(body.email, 254).toLowerCase()
    const subject = clean(body.subject, 140)
    const message = clean(body.message, 5000)
    const company = clean(body.company, 120)
    const phone = clean(body.phone, 40)
    const category = clean(body.category, 60)
    const pageUrl = clean(body.pageUrl, 500)
    const priority = PRIORITY[clean(body.priority, 20).toLowerCase()] || 'media'
    const metadata = cleanMetadata(body.metadata)

    const errors = {}
    if (!name) errors.name = 'El nombre es obligatorio'
    if (!email || !EMAIL_RE.test(email)) errors.email = 'Correo inválido'
    if (!message || message.length < 5) errors.message = 'Describe el problema (mínimo 5 caracteres)'
    if (Object.keys(errors).length) return res.status(422).json({ error: 'Revisa los campos', fields: errors })

    let widget
    try {
      widget = await loadWidget(key)
    } catch (error) {
      return res.status(error.status || 500).json({ error: error.message || 'Error' })
    }
    if (!widget || !widget.enabled) return res.status(404).json({ error: 'Widget no disponible' })
    if (!originAllowed(widget, req.get('origin'))) {
      return res.status(403).json({ error: 'Dominio no autorizado para este widget' })
    }

    const db = getServerDb()
    const now = new Date().toISOString()
    const taskId = randomUUID()
    const ticketNo = taskId.slice(0, 8).toUpperCase()
    const title = `[Soporte] ${subject || message.split('\n')[0].slice(0, 90)}`.slice(0, 160)

    const lines = [
      message,
      '',
      '— Datos del ticket —',
      `Ticket: #${ticketNo}`,
      `Cliente: ${name}`,
      `Correo: ${email}`,
    ]
    if (company) lines.push(`Empresa: ${company}`)
    if (phone) lines.push(`Teléfono: ${phone}`)
    if (category) lines.push(`Categoría: ${category}`)
    if (pageUrl) lines.push(`Página: ${pageUrl}`)
    const origin = req.get('origin')
    if (origin) lines.push(`Origen: ${origin}`)
    for (const [k, v] of Object.entries(metadata)) lines.push(`${k}: ${v}`)

    const { data: existing } = await db
      .from('project_tasks')
      .select('id')
      .eq('project_id', widget.project_id)
    const position = Array.isArray(existing) ? existing.length : 0

    const { error: taskErr } = await db.from('project_tasks').insert({
      id: taskId,
      project_id: widget.project_id,
      title,
      description: lines.join('\n'),
      status: 'todo',
      priority,
      assignee_ids: JSON.stringify([]),
      start_date: null,
      due_date: null,
      completed_at: null,
      position,
      kanban_column: 'todo',
      board_card_id: null,
      board_id: null,
      attachments: JSON.stringify([]),
      estimate_hours: null,
      logged_minutes: 0,
      created_by: widget.created_by || null,
      created_at: now,
      updated_at: now,
    })
    if (taskErr) {
      console.error('[widget] task insert', taskErr.message)
      return res.status(502).json({ error: 'No se pudo registrar el ticket. Intenta de nuevo.' })
    }

    // Actividad + notificación: informativas, no bloquean la respuesta.
    if (widget.created_by) {
      void db
        .from('project_activities')
        .insert({
          id: randomUUID(),
          project_id: widget.project_id,
          user_id: widget.created_by,
          action: 'task_created',
          details: `Ticket de soporte de ${name}: «${title}»`,
          entity_type: 'task',
          entity_id: taskId,
          entity_title: title,
          created_at: now,
        })
        .then(({ error }) => error && console.warn('[widget] activity', error.message))
      void db
        .from('notifications')
        .insert({
          id: randomUUID(),
          type: 'task_assigned',
          title: 'Nuevo ticket de soporte',
          message: `${name} (${email}): ${title}`,
          user_id: widget.created_by,
          read: false,
          metadata: JSON.stringify({ projectId: widget.project_id, taskId, source: 'widget' }),
          created_at: now,
        })
        .then(({ error }) => error && console.warn('[widget] notification', error.message))
    }

    // Registro del ticket: alimenta los conteos del módulo Widgets y "Mis tickets".
    const accessToken = randomBytes(20).toString('hex')
    const { error: ticketErr } = await db.from('widget_tickets').insert({
      id: randomUUID(),
      widget_id: widget.id,
      project_id: widget.project_id,
      task_id: taskId,
      ticket_no: ticketNo,
      access_token: accessToken,
      requester_name: name,
      requester_email: email,
      subject: title.replace(/^\[Soporte\]\s*/, ''),
      created_at: now,
    })
    if (ticketErr) console.warn('[widget] ticket registry', ticketErr.message)

    return res.status(201).json({
      ok: true,
      ticketId: ticketNo,
      token: ticketErr ? null : accessToken,
      createdAt: now,
    })
  })

  /**
   * "Mis tickets": el navegador del cliente envía los tokens secretos que recibió
   * al crear cada ticket. Sin token no se puede ver nada (no basta con el correo).
   */
  router.post('/tickets/mine', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const key = String(body.key || '')
    if (!KEY_RE.test(key)) return res.status(400).json({ error: 'Clave de widget inválida' })
    if (!hit(`mine:${clientIp(req)}`, 60, 60_000)) {
      return res.status(429).json({ error: 'Demasiadas solicitudes' })
    }
    const tokens = (Array.isArray(body.tokens) ? body.tokens : [])
      .map((t) => String(t))
      .filter((t) => TOKEN_RE.test(t))
      .slice(0, 50)
    if (!tokens.length) return res.json({ tickets: [] })

    let widget
    try {
      widget = await loadWidget(key)
    } catch (error) {
      return res.status(error.status || 500).json({ error: error.message || 'Error' })
    }
    if (!widget) return res.status(404).json({ error: 'Widget no disponible' })
    if (!originAllowed(widget, req.get('origin'))) {
      return res.status(403).json({ error: 'Dominio no autorizado para este widget' })
    }

    const db = getServerDb()
    const { data: rows, error } = await db
      .from('widget_tickets')
      .select('ticket_no, task_id, subject, access_token, created_at, widget_id')
      .in('access_token', tokens)
    if (error) return res.status(502).json({ error: 'No se pudieron cargar los tickets' })
    const mine = (Array.isArray(rows) ? rows : []).filter((r) => r.widget_id === widget.id)
    if (!mine.length) return res.json({ tickets: [] })

    const { data: tasks } = await db
      .from('project_tasks')
      .select('id, status, updated_at, completed_at')
      .in('id', mine.map((r) => r.task_id))
    const byId = new Map((Array.isArray(tasks) ? tasks : []).map((t) => [t.id, t]))

    const tickets = mine
      .map((r) => {
        const task = byId.get(r.task_id)
        const status = task ? String(task.status || 'todo') : 'closed'
        return {
          ticketId: r.ticket_no,
          token: r.access_token,
          subject: r.subject || 'Ticket de soporte',
          status,
          statusLabel: task ? STATUS_LABELS[status] || 'En proceso' : 'Cerrado',
          createdAt: r.created_at,
          updatedAt: task?.updated_at || r.created_at,
          resolvedAt: task?.completed_at || null,
        }
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))

    return res.json({ tickets })
  })

  app.use('/api/widget', router)
}

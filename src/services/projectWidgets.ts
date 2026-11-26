import { getMatuClient, isMatuConfigured } from '@/lib/matu'
import { fromJsonb, toJsonb } from '@/lib/dbJson'
import { isMissingTableError } from '@/lib/matuTables'
import { realtimeEventOf, subscribeTable } from '@/lib/realtimeHub'
import { matuRealtimeRow } from '@/lib/matuRealtime'

export type WidgetLayout = 'bubble' | 'tab' | 'inline'

export interface WidgetTheme {
  color: string
  layout: WidgetLayout
  position: 'right' | 'left'
  title: string
  greeting: string
}

export interface ProjectWidget {
  id: string
  projectId: string
  publicKey: string
  name: string
  enabled: boolean
  allowedOrigins: string[]
  theme: WidgetTheme
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export const DEFAULT_WIDGET_THEME: WidgetTheme = {
  color: '#0c66e4',
  layout: 'bubble',
  position: 'right',
  title: 'Soporte',
  greeting: '¿Tienes un problema? Cuéntanos y lo resolvemos.',
}

export class WidgetTableMissingError extends Error {
  constructor() {
    super(
      'Falta la tabla project_widgets. Ejecuta docs/migration-support-widget.sql en la consola SQL de MatuDB.',
    )
    this.name = 'WidgetTableMissingError'
  }
}

function toWidget(row: Record<string, unknown>): ProjectWidget {
  const theme = fromJsonb<Partial<WidgetTheme>>(row.theme, {})
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    publicKey: String(row.public_key),
    name: (row.name as string) || 'Soporte',
    enabled: row.enabled !== false,
    allowedOrigins: fromJsonb<string[]>(row.allowed_origins, []),
    theme: { ...DEFAULT_WIDGET_THEME, ...theme },
    createdBy: (row.created_by as string) ?? null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? row.created_at ?? ''),
  }
}

/** Clave pública aleatoria (≈143 bits) — solo permite crear tickets. */
export function generateWidgetKey(): string {
  const bytes = new Uint8Array(18)
  crypto.getRandomValues(bytes)
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (const b of bytes) out += alphabet[b % alphabet.length]! + alphabet[(b >> 3) % alphabet.length]!
  return `qlw_${out.slice(0, 32)}`
}

/** Normaliza "https://app.cliente.com/ruta" → "app.cliente.com". Acepta "*.cliente.com". */
export function normalizeOrigin(input: string): string | null {
  const raw = input.trim().toLowerCase()
  if (!raw) return null
  if (raw.startsWith('*.')) return /^\*\.[a-z0-9.-]+(:\d+)?$/.test(raw) ? raw : null
  try {
    const url = new URL(raw.includes('://') ? raw : `https://${raw}`)
    return url.host || null
  } catch {
    return null
  }
}

function guard(message: string): never {
  if (isMissingTableError(message) || /project_widgets/i.test(message)) throw new WidgetTableMissingError()
  throw new Error(message)
}

export async function loadProjectWidgets(projectId: string): Promise<ProjectWidget[]> {
  if (!isMatuConfigured()) return []
  const db = getMatuClient()
  const { data, error } = await db
    .from('project_widgets')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: true })
  if (error) guard(error.message)
  return ((data as Record<string, unknown>[]) ?? []).map(toWidget)
}

export async function createProjectWidget(
  projectId: string,
  createdBy: string,
  input?: Partial<Pick<ProjectWidget, 'name' | 'allowedOrigins' | 'theme'>>,
): Promise<ProjectWidget> {
  if (!isMatuConfigured()) throw new Error('El widget requiere MatuDB configurado.')
  const now = new Date().toISOString()
  const widget: ProjectWidget = {
    id: crypto.randomUUID(),
    projectId,
    publicKey: generateWidgetKey(),
    name: input?.name?.trim() || 'Soporte',
    enabled: true,
    allowedOrigins: input?.allowedOrigins ?? [],
    theme: { ...DEFAULT_WIDGET_THEME, ...input?.theme },
    createdBy,
    createdAt: now,
    updatedAt: now,
  }
  const db = getMatuClient()
  const { error } = await db.from('project_widgets').insert({
    id: widget.id,
    project_id: widget.projectId,
    public_key: widget.publicKey,
    name: widget.name,
    enabled: widget.enabled,
    allowed_origins: toJsonb(widget.allowedOrigins, []),
    theme: toJsonb(widget.theme, {}),
    created_by: widget.createdBy,
    created_at: now,
    updated_at: now,
  })
  if (error) guard(error.message)
  return widget
}

export async function updateProjectWidget(
  widgetId: string,
  updates: Partial<Pick<ProjectWidget, 'name' | 'enabled' | 'allowedOrigins' | 'theme'>>,
): Promise<void> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (updates.name !== undefined) patch.name = updates.name.trim() || 'Soporte'
  if (updates.enabled !== undefined) patch.enabled = updates.enabled
  if (updates.allowedOrigins !== undefined) patch.allowed_origins = toJsonb(updates.allowedOrigins, [])
  if (updates.theme !== undefined) patch.theme = toJsonb(updates.theme, {})
  const { error } = await getMatuClient().from('project_widgets').eq('id', widgetId).update(patch)
  if (error) guard(error.message)
}

export async function deleteProjectWidget(widgetId: string): Promise<void> {
  const { error } = await getMatuClient().from('project_widgets').eq('id', widgetId).delete()
  if (error) guard(error.message)
}

export function widgetScriptUrl(): string {
  return `${window.location.origin}/widget/quinlist-widget.js`
}

export function buildWidgetSnippet(
  widget: ProjectWidget,
  options?: { layout?: WidgetLayout; withUser?: boolean },
): string {
  const layout = options?.layout ?? widget.theme.layout
  const lines = [
    `<script`,
    `  src="${widgetScriptUrl()}"`,
    `  data-key="${widget.publicKey}"`,
    `  data-layout="${layout}"`,
  ]
  if (layout === 'inline') lines.push(`  data-target="#soporte-quinlist"`)
  if (options?.withUser) {
    lines.push(`  data-user-name="{{ usuario.nombre }}"`, `  data-user-email="{{ usuario.correo }}"`)
  }
  lines.push(`  async></script>`)
  const html = lines.join('\n')
  return layout === 'inline' ? `<div id="soporte-quinlist"></div>\n${html}` : html
}

export function buildWidgetJsSnippet(widget: ProjectWidget): string {
  return `<script src="${widgetScriptUrl()}" data-auto="false"></script>
<script>
  // Pasa los datos del usuario logueado en TU aplicación:
  QuinListWidget.init({
    key: '${widget.publicKey}',
    layout: '${widget.theme.layout}',      // 'bubble' | 'tab' | 'inline'
    theme: 'light',                        // 'light' | 'dark' | 'auto'
    user: { name: usuario.nombre, email: usuario.correo, company: usuario.empresa, id: usuario.id },
    metadata: { plan: usuario.plan, version: '1.0.0' },
  })
</script>`
}

// ── Tickets recibidos ────────────────────────────────────────────────────────

export interface WidgetTicket {
  id: string
  widgetId: string
  projectId: string
  taskId: string
  ticketNo: string
  requesterName: string
  requesterEmail: string
  subject: string
  createdAt: string
}

function toTicket(row: Record<string, unknown>): WidgetTicket {
  return {
    id: String(row.id),
    widgetId: String(row.widget_id),
    projectId: String(row.project_id),
    taskId: String(row.task_id),
    ticketNo: String(row.ticket_no ?? ''),
    requesterName: String(row.requester_name ?? ''),
    requesterEmail: String(row.requester_email ?? ''),
    subject: String(row.subject ?? ''),
    createdAt: String(row.created_at ?? ''),
  }
}

/** Nunca se seleccionan los access_token (son secretos del cliente final). */
const TICKET_COLUMNS =
  'id, widget_id, project_id, task_id, ticket_no, requester_name, requester_email, subject, created_at'

export async function loadWidgetTickets(projectId: string): Promise<WidgetTicket[]> {
  if (!isMatuConfigured()) return []
  const { data, error } = await getMatuClient()
    .from('widget_tickets')
    .select(TICKET_COLUMNS)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
  if (error) guard(error.message)
  return ((data as Record<string, unknown>[]) ?? []).map(toTicket)
}

/** Realtime de tickets nuevos del proyecto (WebSocket de MatuDB, sin polling). */
export function subscribeWidgetTickets(
  projectId: string,
  onChange: (event: 'INSERT' | 'UPDATE' | 'DELETE', ticket: WidgetTicket) => void,
): () => void {
  return subscribeTable('widget_tickets', (raw) => {
    const event = realtimeEventOf(raw)
    const row = matuRealtimeRow(raw, event)
    if (!row || String(row.project_id) !== projectId) return
    onChange(event, toTicket(row))
  })
}

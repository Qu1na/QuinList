import { getMatuClient, isMatuConfigured } from '@/lib/matu'
import { fromJsonb, toJsonb } from '@/lib/dbJson'
import type {
  DevActivity,
  DevApiToken,
  DevApplication,
  DevAutomation,
  DevComment,
  DevCycle,
  DevIssue,
  DevLabel,
  DevLink,
  DevNote,
  DevProject,
  DevRelation,
  DevState,
  DevTeam,
  WorkMode,
} from '@/types/dev'

const LOCAL_KEY = 'quinlist_dev_v3'

function emptyState(): DevState {
  return {
    teams: [],
    cycles: [],
    projects: [],
    applications: [],
    labels: [],
    issues: [],
    comments: [],
    activity: [],
    relations: [],
    links: [],
    notes: [],
    automations: [],
    tokens: [],
  }
}

export function loadLocalDevState(): DevState | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    if (!raw) return null
    return { ...emptyState(), ...(JSON.parse(raw) as DevState) }
  } catch {
    return null
  }
}

export function saveLocalDevState(state: DevState) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state))
}

function missingTable(message: string) {
  return /does not exist|schema cache|could not find|relation/i.test(message)
}

async function selectAll<T>(table: string, workspaceId: string, map: (row: Record<string, unknown>) => T): Promise<T[]> {
  const db = getMatuClient()
  const { data, error } = await db.from(table).select('*').eq('workspace_id', workspaceId)
  if (error) throw new Error(error.message)
  return ((data as Record<string, unknown>[]) ?? []).map(map)
}

async function selectOptional<T>(table: string, workspaceId: string, map: (row: Record<string, unknown>) => T): Promise<T[]> {
  try {
    return await selectAll(table, workspaceId, map)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (missingTable(message) || /column/i.test(message)) return []
    throw err
  }
}

async function upsert(table: string, id: string, row: Record<string, unknown>) {
  const db = getMatuClient()
  const { data: existing, error: findErr } = await db.from(table).select('id').eq('id', id).maybeSingle()
  if (findErr) throw new Error(findErr.message)
  if (existing) {
    const { id: _id, ...rest } = row
    const { error } = await db.from(table).eq('id', id).update(rest)
    if (error) throw new Error(error.message)
    return
  }
  const { error } = await db.from(table).insert(row)
  if (error) throw new Error(error.message)
}

async function removeRow(table: string, id: string) {
  const db = getMatuClient()
  const { error } = await db.from(table).eq('id', id).delete()
  if (error) throw new Error(error.message)
}

function teamFrom(row: Record<string, unknown>): DevTeam {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    name: String(row.name ?? ''),
    key: String(row.key ?? 'QL'),
    nextNumber: Number(row.next_number ?? 1),
    githubRepo: String(row.github_repo ?? ''),
    slackWebhook: String(row.slack_webhook ?? ''),
    createdBy: (row.created_by as string) ?? null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}

function cycleFrom(row: Record<string, unknown>): DevCycle {
  return {
    id: String(row.id),
    teamId: String(row.team_id),
    workspaceId: String(row.workspace_id),
    name: String(row.name ?? ''),
    goal: String(row.goal ?? ''),
    startsAt: (row.starts_at as string) ?? null,
    endsAt: (row.ends_at as string) ?? null,
    status: (row.status as DevCycle['status']) ?? 'planned',
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}

function projectFrom(row: Record<string, unknown>): DevProject {
  return {
    id: String(row.id),
    teamId: String(row.team_id),
    workspaceId: String(row.workspace_id),
    name: String(row.name ?? ''),
    description: String(row.description ?? ''),
    status: (row.status as DevProject['status']) ?? 'planned',
    applicationId: (row.application_id as string) ?? null,
    createdBy: (row.created_by as string) ?? null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}

function applicationFrom(row: Record<string, unknown>): DevApplication {
  return {
    id: String(row.id),
    teamId: String(row.team_id),
    workspaceId: String(row.workspace_id),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? ''),
    description: String(row.description ?? ''),
    color: String(row.color ?? '#2d7eb8'),
    repo: String(row.repo ?? ''),
    ticketKey: String(row.ticket_key ?? ''),
    createdBy: (row.created_by as string) ?? null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}

function noteFrom(row: Record<string, unknown>): DevNote {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    applicationId: (row.application_id as string) ?? null,
    issueId: (row.issue_id as string) ?? null,
    title: String(row.title ?? ''),
    content: String(row.content ?? ''),
    color: String(row.color ?? '#fef08a'),
    style: (row.style as DevNote['style']) ?? 'pin-single',
    rotation: Number(row.rotation ?? 0),
    source: (row.source as DevNote['source']) ?? 'user',
    createdBy: (row.created_by as string) ?? null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}

function automationFrom(row: Record<string, unknown>): DevAutomation {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    name: String(row.name ?? ''),
    triggerKind: (row.trigger_kind as DevAutomation['triggerKind']) ?? 'issue_created',
    actionKind: (row.action_kind as DevAutomation['actionKind']) ?? 'write_note',
    enabled: Boolean(row.enabled),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}

function labelFrom(row: Record<string, unknown>): DevLabel {
  return {
    id: String(row.id),
    teamId: String(row.team_id),
    workspaceId: String(row.workspace_id),
    name: String(row.name ?? ''),
    color: String(row.color ?? '#5e6ad2'),
  }
}

function issueFrom(row: Record<string, unknown>): DevIssue {
  return {
    id: String(row.id),
    teamId: String(row.team_id),
    workspaceId: String(row.workspace_id),
    number: Number(row.number ?? 0),
    identifier: String(row.identifier ?? ''),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    status: (row.status as DevIssue['status']) ?? 'backlog',
    priority: (row.priority as DevIssue['priority']) ?? 'medium',
    estimate: row.estimate == null ? null : Number(row.estimate),
    assigneeId: (row.assignee_id as string) ?? null,
    projectId: (row.project_id as string) ?? null,
    applicationId: (row.application_id as string) ?? null,
    cycleId: (row.cycle_id as string) ?? null,
    parentId: (row.parent_id as string) ?? null,
    labelIds: fromJsonb<string[]>(row.label_ids, []),
    dueDate: (row.due_date as string) ?? null,
    source: (row.source as DevIssue['source']) ?? 'user',
    createdBy: (row.created_by as string) ?? null,
    completedAt: (row.completed_at as string) ?? null,
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}

function commentFrom(row: Record<string, unknown>): DevComment {
  return {
    id: String(row.id),
    issueId: String(row.issue_id),
    workspaceId: String(row.workspace_id),
    userId: (row.user_id as string) ?? null,
    authorName: String(row.author_name ?? ''),
    body: String(row.body ?? ''),
    source: (row.source as DevComment['source']) ?? 'user',
    createdAt: String(row.created_at ?? ''),
  }
}

function activityFrom(row: Record<string, unknown>): DevActivity {
  return {
    id: String(row.id),
    issueId: String(row.issue_id),
    workspaceId: String(row.workspace_id),
    actorId: (row.actor_id as string) ?? null,
    actorName: String(row.actor_name ?? ''),
    kind: String(row.kind ?? ''),
    message: String(row.message ?? ''),
    createdAt: String(row.created_at ?? ''),
  }
}

function relationFrom(row: Record<string, unknown>): DevRelation {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    issueId: String(row.issue_id),
    relatedId: String(row.related_id),
    kind: (row.kind as DevRelation['kind']) ?? 'related',
    createdAt: String(row.created_at ?? ''),
  }
}

function linkFrom(row: Record<string, unknown>): DevLink {
  return {
    id: String(row.id),
    issueId: String(row.issue_id),
    workspaceId: String(row.workspace_id),
    kind: (row.kind as DevLink['kind']) ?? 'pull_request',
    title: String(row.title ?? ''),
    url: String(row.url ?? ''),
    repo: String(row.repo ?? ''),
    ref: String(row.ref ?? ''),
    state: String(row.state ?? ''),
    checksState: String(row.checks_state ?? ''),
    createdAt: String(row.created_at ?? ''),
    updatedAt: String(row.updated_at ?? ''),
  }
}

function tokenFrom(row: Record<string, unknown>): DevApiToken {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    userId: String(row.user_id),
    name: String(row.name ?? 'Agente'),
    tokenPrefix: String(row.token_prefix ?? ''),
    tokenHash: String(row.token_hash ?? ''),
    lastUsedAt: (row.last_used_at as string) ?? null,
    createdAt: String(row.created_at ?? ''),
  }
}

export async function loadDevState(workspaceId: string): Promise<{ state: DevState; schemaMissing: boolean }> {
  if (!isMatuConfigured()) {
    return { state: loadLocalDevState() ?? emptyState(), schemaMissing: false }
  }
  try {
    const [teams, cycles, projects, labels, issues, comments, activity, relations, links, tokens, applications, notes, automations] =
      await Promise.all([
        selectAll('dev_teams', workspaceId, teamFrom),
        selectAll('dev_cycles', workspaceId, cycleFrom),
        selectAll('dev_projects', workspaceId, projectFrom),
        selectAll('dev_labels', workspaceId, labelFrom),
        selectAll('dev_issues', workspaceId, issueFrom),
        selectAll('dev_issue_comments', workspaceId, commentFrom),
        selectAll('dev_issue_activity', workspaceId, activityFrom),
        selectAll('dev_issue_relations', workspaceId, relationFrom),
        selectAll('dev_issue_links', workspaceId, linkFrom),
        selectAll('dev_api_tokens', workspaceId, tokenFrom),
        selectOptional('dev_applications', workspaceId, applicationFrom),
        selectOptional('dev_notes', workspaceId, noteFrom),
        selectOptional('dev_automations', workspaceId, automationFrom),
      ])
    return {
      state: { teams, cycles, projects, applications, labels, issues, comments, activity, relations, links, notes, automations, tokens },
      schemaMissing: false,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (missingTable(message)) {
      return { state: loadLocalDevState() ?? emptyState(), schemaMissing: true }
    }
    throw err
  }
}

export async function persistDevRow(
  table: string,
  id: string,
  row: Record<string, unknown>,
  schemaMissing: boolean,
) {
  if (!isMatuConfigured() || schemaMissing) return
  await upsert(table, id, row)
}

export async function deleteDevRow(table: string, id: string, schemaMissing: boolean) {
  if (!isMatuConfigured() || schemaMissing) return
  await removeRow(table, id)
}

export function teamRow(team: DevTeam) {
  return {
    id: team.id,
    workspace_id: team.workspaceId,
    name: team.name,
    key: team.key,
    next_number: team.nextNumber,
    github_repo: team.githubRepo,
    slack_webhook: team.slackWebhook,
    created_by: team.createdBy,
    created_at: team.createdAt,
    updated_at: team.updatedAt,
  }
}

export function cycleRow(cycle: DevCycle) {
  return {
    id: cycle.id,
    team_id: cycle.teamId,
    workspace_id: cycle.workspaceId,
    name: cycle.name,
    goal: cycle.goal,
    starts_at: cycle.startsAt,
    ends_at: cycle.endsAt,
    status: cycle.status,
    created_at: cycle.createdAt,
    updated_at: cycle.updatedAt,
  }
}

export function projectRow(project: DevProject) {
  return {
    id: project.id,
    team_id: project.teamId,
    workspace_id: project.workspaceId,
    name: project.name,
    description: project.description,
    status: project.status,
    application_id: project.applicationId,
    created_by: project.createdBy,
    created_at: project.createdAt,
    updated_at: project.updatedAt,
  }
}

export function labelRow(label: DevLabel) {
  return {
    id: label.id,
    team_id: label.teamId,
    workspace_id: label.workspaceId,
    name: label.name,
    color: label.color,
  }
}

export function issueRow(issue: DevIssue) {
  return {
    id: issue.id,
    team_id: issue.teamId,
    workspace_id: issue.workspaceId,
    number: issue.number,
    identifier: issue.identifier,
    title: issue.title,
    description: issue.description,
    status: issue.status,
    priority: issue.priority,
    estimate: issue.estimate,
    assignee_id: issue.assigneeId,
    project_id: issue.projectId,
    application_id: issue.applicationId,
    cycle_id: issue.cycleId,
    parent_id: issue.parentId,
    label_ids: toJsonb(issue.labelIds),
    due_date: issue.dueDate,
    source: issue.source,
    created_by: issue.createdBy,
    completed_at: issue.completedAt,
    created_at: issue.createdAt,
    updated_at: issue.updatedAt,
  }
}

export function commentRow(comment: DevComment) {
  return {
    id: comment.id,
    issue_id: comment.issueId,
    workspace_id: comment.workspaceId,
    user_id: comment.userId,
    author_name: comment.authorName,
    body: comment.body,
    source: comment.source,
    created_at: comment.createdAt,
  }
}

export function activityRow(item: DevActivity) {
  return {
    id: item.id,
    issue_id: item.issueId,
    workspace_id: item.workspaceId,
    actor_id: item.actorId,
    actor_name: item.actorName,
    kind: item.kind,
    message: item.message,
    created_at: item.createdAt,
  }
}

export function relationRow(item: DevRelation) {
  return {
    id: item.id,
    workspace_id: item.workspaceId,
    issue_id: item.issueId,
    related_id: item.relatedId,
    kind: item.kind,
    created_at: item.createdAt,
  }
}

export function linkRow(item: DevLink) {
  return {
    id: item.id,
    issue_id: item.issueId,
    workspace_id: item.workspaceId,
    kind: item.kind,
    title: item.title,
    url: item.url,
    repo: item.repo,
    ref: item.ref,
    state: item.state,
    checks_state: item.checksState,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  }
}

export function applicationRow(item: DevApplication) {
  return {
    id: item.id,
    team_id: item.teamId,
    workspace_id: item.workspaceId,
    name: item.name,
    slug: item.slug,
    description: item.description,
    color: item.color,
    repo: item.repo,
    ticket_key: item.ticketKey || null,
    created_by: item.createdBy,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  }
}

export function noteRow(item: DevNote) {
  return {
    id: item.id,
    workspace_id: item.workspaceId,
    application_id: item.applicationId,
    issue_id: item.issueId,
    title: item.title,
    content: item.content,
    color: item.color,
    style: item.style,
    rotation: item.rotation,
    source: item.source,
    created_by: item.createdBy,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  }
}

export function automationRow(item: DevAutomation) {
  return {
    id: item.id,
    workspace_id: item.workspaceId,
    name: item.name,
    trigger_kind: item.triggerKind,
    action_kind: item.actionKind,
    enabled: item.enabled,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  }
}

export function tokenRow(item: DevApiToken) {
  return {
    id: item.id,
    workspace_id: item.workspaceId,
    user_id: item.userId,
    name: item.name,
    token_prefix: item.tokenPrefix,
    token_hash: item.tokenHash,
    last_used_at: item.lastUsedAt,
    created_at: item.createdAt,
  }
}

export async function loadWorkMode(userId: string): Promise<{ mode: WorkMode; chosen: boolean } | null> {
  if (!isMatuConfigured()) return null
  const db = getMatuClient()
  const { data, error } = await db.from('profiles').select('work_mode, work_mode_chosen').eq('id', userId).maybeSingle()
  if (error || !data) return null
  const row = data as { work_mode?: string; work_mode_chosen?: boolean }
  return {
    mode: row.work_mode === 'developer' ? 'developer' : 'classic',
    chosen: Boolean(row.work_mode_chosen),
  }
}

export async function saveWorkMode(userId: string, mode: WorkMode) {
  if (!isMatuConfigured()) return
  const db = getMatuClient()
  const { error } = await db.from('profiles').eq('id', userId).update({
    work_mode: mode,
    work_mode_chosen: true,
  })
  if (error) throw new Error(error.message)
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function randomToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  return `ql_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

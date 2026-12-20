export type WorkMode = 'classic' | 'developer'

export type DevIssueStatus =
  | 'triage'
  | 'backlog'
  | 'todo'
  | 'in_progress'
  | 'in_review'
  | 'done'
  | 'canceled'

export type DevPriority = 'urgent' | 'high' | 'medium' | 'low' | 'none'

export type DevCycleStatus = 'planned' | 'active' | 'completed'

export type DevProjectStatus = 'planned' | 'active' | 'completed' | 'canceled'

export type DevRelationKind = 'blocks' | 'blocked_by' | 'related' | 'duplicate'

export type DevLinkKind = 'branch' | 'pull_request' | 'commit'

export type DevSource = 'user' | 'cursor' | 'claude' | 'github' | 'api' | 'automation' | 'app'

export type DevNoteStyle = 'pin-red' | 'pin-single' | 'tape-beige' | 'tape-blue' | 'tape-green'

export type DevAutomationTrigger = 'issue_created' | 'issue_done' | 'checks_failed' | 'pr_opened' | 'pr_merged'

export type DevAutomationAction = 'write_note' | 'notify_slack' | 'move_review' | 'move_done'

export interface DevTeam {
  id: string
  workspaceId: string
  name: string
  key: string
  nextNumber: number
  githubRepo: string
  slackWebhook: string
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface DevCycle {
  id: string
  teamId: string
  workspaceId: string
  name: string
  goal: string
  startsAt: string | null
  endsAt: string | null
  status: DevCycleStatus
  createdAt: string
  updatedAt: string
}

export interface DevProject {
  id: string
  teamId: string
  workspaceId: string
  name: string
  description: string
  status: DevProjectStatus
  applicationId: string | null
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface DevLabel {
  id: string
  teamId: string
  workspaceId: string
  name: string
  color: string
}

export interface DevIssue {
  id: string
  teamId: string
  workspaceId: string
  number: number
  identifier: string
  title: string
  description: string
  status: DevIssueStatus
  priority: DevPriority
  estimate: number | null
  assigneeId: string | null
  projectId: string | null
  applicationId: string | null
  cycleId: string | null
  parentId: string | null
  labelIds: string[]
  dueDate: string | null
  source: DevSource
  createdBy: string | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface DevComment {
  id: string
  issueId: string
  workspaceId: string
  userId: string | null
  authorName: string
  body: string
  source: DevSource
  createdAt: string
}

export interface DevActivity {
  id: string
  issueId: string
  workspaceId: string
  actorId: string | null
  actorName: string
  kind: string
  message: string
  createdAt: string
}

export interface DevRelation {
  id: string
  workspaceId: string
  issueId: string
  relatedId: string
  kind: DevRelationKind
  createdAt: string
}

export interface DevLink {
  id: string
  issueId: string
  workspaceId: string
  kind: DevLinkKind
  title: string
  url: string
  repo: string
  ref: string
  state: string
  checksState: string
  createdAt: string
  updatedAt: string
}

export interface DevApplication {
  id: string
  teamId: string
  workspaceId: string
  name: string
  slug: string
  description: string
  color: string
  repo: string
  ticketKey: string
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface DevNote {
  id: string
  workspaceId: string
  applicationId: string | null
  issueId: string | null
  title: string
  content: string
  color: string
  style: DevNoteStyle
  rotation: number
  source: DevSource
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface DevAutomation {
  id: string
  workspaceId: string
  name: string
  triggerKind: DevAutomationTrigger
  actionKind: DevAutomationAction
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export interface DevApiToken {
  id: string
  workspaceId: string
  userId: string
  name: string
  tokenPrefix: string
  tokenHash: string
  lastUsedAt: string | null
  createdAt: string
}

export interface DevGithubStatus {
  connected: boolean
  repo: string
  tokenHint: string
  webhookUrl: string
  webhookSecret: string
}

export interface DevState {
  teams: DevTeam[]
  cycles: DevCycle[]
  projects: DevProject[]
  applications: DevApplication[]
  labels: DevLabel[]
  issues: DevIssue[]
  notes: DevNote[]
  automations: DevAutomation[]
  comments: DevComment[]
  activity: DevActivity[]
  relations: DevRelation[]
  links: DevLink[]
  tokens: DevApiToken[]
}

export const DEV_STATUS_LABELS: Record<DevIssueStatus, string> = {
  triage: 'Triage',
  backlog: 'Backlog',
  todo: 'Por hacer',
  in_progress: 'En curso',
  in_review: 'En revisión',
  done: 'Hecho',
  canceled: 'Cancelado',
}

export const DEV_STATUS_ORDER: DevIssueStatus[] = [
  'triage',
  'backlog',
  'todo',
  'in_progress',
  'in_review',
  'done',
  'canceled',
]

export const DEV_PRIORITY_LABELS: Record<DevPriority, string> = {
  urgent: 'Urgente',
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
  none: 'Sin prioridad',
}

export const DEV_BOARD_STATUSES: DevIssueStatus[] = [
  'backlog',
  'todo',
  'in_progress',
  'in_review',
  'done',
]

import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { generateId } from '@/utils/permissions'
import { createDevSeed, defaultAutomations } from '@/utils/devSeed'
import { randomPalette } from '@/utils/projectNotes'
import { isOpenStatus, issueProgress, summarizeIssues } from '@/utils/devIssues'
import { isMatuConfigured } from '@/lib/matu'
import { useAuthStore } from '@/stores/auth'
import { useQuinListStore } from '@/stores/quinlist'
import type {
  DevActivity,
  DevApplication,
  DevAutomation,
  DevAutomationAction,
  DevAutomationTrigger,
  DevComment,
  DevCycle,
  DevIssue,
  DevIssueStatus,
  DevLabel,
  DevLink,
  DevLinkKind,
  DevNote,
  DevPriority,
  DevProject,
  DevRelation,
  DevRelationKind,
  DevSource,
  DevState,
  DevTeam,
} from '@/types/dev'
import { DEV_STATUS_LABELS } from '@/types/dev'
import {
  activityRow,
  applicationRow,
  automationRow,
  commentRow,
  cycleRow,
  deleteDevRow,
  issueRow,
  labelRow,
  linkRow,
  loadDevState,
  noteRow,
  persistDevRow,
  projectRow,
  randomToken,
  relationRow,
  saveLocalDevState,
  sha256Hex,
  teamRow,
  tokenRow,
} from '@/services/devData'

function nowIso() {
  return new Date().toISOString()
}

function newTicketKey() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return `qla_${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

export const useDevStore = defineStore('dev', () => {
  const teams = ref<DevTeam[]>([])
  const cycles = ref<DevCycle[]>([])
  const projects = ref<DevProject[]>([])
  const applications = ref<DevApplication[]>([])
  const labels = ref<DevLabel[]>([])
  const issues = ref<DevIssue[]>([])
  const notes = ref<DevNote[]>([])
  const automations = ref<DevAutomation[]>([])
  const activeApplicationId = ref<string | null>(null)
  const comments = ref<DevComment[]>([])
  const activity = ref<DevActivity[]>([])
  const relations = ref<DevRelation[]>([])
  const links = ref<DevLink[]>([])
  const tokens = ref<DevState['tokens']>([])
  const ready = ref(false)
  const schemaMissing = ref(false)
  const error = ref('')
  const loadedWorkspaceId = ref<string | null>(null)

  const team = computed(() => teams.value[0] ?? null)
  const workspaceIssues = computed(() => {
    const ws = useQuinListStore().currentWorkspaceId
    return issues.value.filter((issue) => {
      if (ws && issue.workspaceId !== ws) return false
      if (activeApplicationId.value && issue.applicationId !== activeApplicationId.value) return false
      return true
    })
  })

  function snapshot(): DevState {
    return {
      teams: teams.value,
      cycles: cycles.value,
      projects: projects.value,
      applications: applications.value,
      labels: labels.value,
      issues: issues.value,
      comments: comments.value,
      activity: activity.value,
      relations: relations.value,
      links: links.value,
      notes: notes.value,
      automations: automations.value,
      tokens: tokens.value,
    }
  }

  function apply(state: DevState) {
    teams.value = state.teams
    cycles.value = state.cycles
    projects.value = state.projects
    applications.value = (state.applications ?? []).map((item) => ({ ...item, ticketKey: item.ticketKey ?? '' }))
    labels.value = state.labels
    issues.value = state.issues
    comments.value = state.comments
    activity.value = state.activity
    relations.value = state.relations
    links.value = state.links
    notes.value = state.notes ?? []
    automations.value = state.automations ?? []
    tokens.value = state.tokens
  }

  function persistLocal() {
    if (!isMatuConfigured() || schemaMissing.value) saveLocalDevState(snapshot())
  }

  async function write(table: string, id: string, row: Record<string, unknown>) {
    persistLocal()
    try {
      await persistDevRow(table, id, row, schemaMissing.value)
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'No se pudo guardar'
    }
  }

  async function init(force = false) {
    const quinlist = useQuinListStore()
    const auth = useAuthStore()
    const workspaceId = quinlist.currentWorkspaceId
    if (!workspaceId) return
    if (!force && ready.value && loadedWorkspaceId.value === workspaceId) return
    error.value = ''
    try {
      const loaded = await loadDevState(workspaceId)
      schemaMissing.value = loaded.schemaMissing
      let state = loaded.state
      const hasTeam = state.teams.some((item) => item.workspaceId === workspaceId)
      if (!hasTeam) {
        if (!isMatuConfigured()) {
          state = createDevSeed(workspaceId, auth.currentUserId ?? 'u1')
          state.issues = state.issues.map((issue) => ({ ...issue, workspaceId }))
          state.comments = state.comments.map((item) => ({ ...item, workspaceId }))
          state.activity = state.activity.map((item) => ({ ...item, workspaceId }))
          state.relations = state.relations.map((item) => ({ ...item, workspaceId }))
          state.links = state.links.map((item) => ({ ...item, workspaceId }))
          state.labels = state.labels.map((item) => ({ ...item, workspaceId }))
          state.cycles = state.cycles.map((item) => ({ ...item, workspaceId }))
          state.projects = state.projects.map((item) => ({ ...item, workspaceId }))
          state.applications = (state.applications ?? []).map((item) => ({ ...item, workspaceId }))
          state.notes = (state.notes ?? []).map((item) => ({ ...item, workspaceId }))
          state.automations = (state.automations ?? []).map((item) => ({ ...item, workspaceId }))
          state.teams = state.teams.map((item) => ({ ...item, workspaceId }))
        } else {
          const created = blankTeam(workspaceId, auth.currentUserId)
          state = { ...state, teams: [...state.teams, created.team], labels: [...state.labels, ...created.labels] }
          apply(state)
          await write('dev_teams', created.team.id, teamRow(created.team))
          for (const label of created.labels) await write('dev_labels', label.id, labelRow(label))
          await ensureAutomations()
          ready.value = true
          loadedWorkspaceId.value = workspaceId
          persistLocal()
          return
        }
      }
      apply(state)
      restoreActiveApplication(workspaceId)
      await ensureAutomations()
      persistLocal()
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'No se pudo cargar el espacio de desarrollo'
    } finally {
      ready.value = true
      loadedWorkspaceId.value = workspaceId
    }
  }

  function blankTeam(workspaceId: string, userId: string | null) {
    const stamp = nowIso()
    const teamId = generateId()
    const created: DevTeam = {
      id: teamId,
      workspaceId,
      name: 'Producto',
      key: 'QL',
      nextNumber: 1,
      githubRepo: '',
      slackWebhook: '',
      createdBy: userId,
      createdAt: stamp,
      updatedAt: stamp,
    }
    const createdLabels: DevLabel[] = [
      { id: generateId(), teamId, workspaceId, name: 'Bug', color: '#eb5757' },
      { id: generateId(), teamId, workspaceId, name: 'Feature', color: '#5e6ad2' },
      { id: generateId(), teamId, workspaceId, name: 'API', color: '#26b5ce' },
    ]
    return { team: created, labels: createdLabels }
  }

  function actor() {
    const auth = useAuthStore()
    return {
      id: auth.currentUserId,
      name: auth.currentUser?.name ?? 'Alguien',
    }
  }

  async function log(issueId: string, kind: string, message: string, sourceName?: string) {
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!workspaceId) return
    const who = actor()
    const item: DevActivity = {
      id: generateId(),
      issueId,
      workspaceId,
      actorId: who.id,
      actorName: sourceName || who.name,
      kind,
      message,
      createdAt: nowIso(),
    }
    activity.value = [item, ...activity.value]
    await write('dev_issue_activity', item.id, activityRow(item))
  }

  async function notifySlack(text: string) {
    const url = team.value?.slackWebhook?.trim()
    if (!url) return
    try {
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        mode: 'no-cors',
        body: JSON.stringify({ text }),
      })
    } catch {
      /* Slack es un aviso; el issue ya quedó guardado */
    }
  }

  async function notifyTeam(text: string) {
    const workspaceId = useQuinListStore().currentWorkspaceId
    try {
      const raw = localStorage.getItem('matudb_session')
      const token = raw ? String((JSON.parse(raw) as { access_token?: string }).access_token || '') : ''
      if (token && workspaceId) {
        const res = await fetch('/api/dev/notify', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspaceId, text }),
        })
        if (res.ok) return
      }
    } catch {
      /* si el servidor no responde, queda el aviso local de Slack */
    }
    await notifySlack(text)
  }

  async function createIssue(input: {
    title: string
    description?: string
    status?: DevIssueStatus
    priority?: DevPriority
    assigneeId?: string | null
    projectId?: string | null
    applicationId?: string | null
    cycleId?: string | null
    parentId?: string | null
    labelIds?: string[]
    estimate?: number | null
    source?: DevSource
  }) {
    const current = team.value
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!current || !workspaceId || !input.title.trim()) return null
    const stamp = nowIso()
    const number = current.nextNumber
    const issue: DevIssue = {
      id: generateId(),
      teamId: current.id,
      workspaceId,
      number,
      identifier: `${current.key}-${number}`,
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      status: input.status ?? 'todo',
      priority: input.priority ?? 'medium',
      estimate: input.estimate ?? null,
      assigneeId: input.assigneeId ?? null,
      projectId: input.projectId ?? null,
      applicationId: input.applicationId ?? activeApplicationId.value,
      cycleId: input.cycleId ?? cycles.value.find((cycle) => cycle.status === 'active')?.id ?? null,
      parentId: input.parentId ?? null,
      labelIds: input.labelIds ?? [],
      dueDate: null,
      source: input.source ?? 'user',
      createdBy: useAuthStore().currentUserId,
      completedAt: null,
      createdAt: stamp,
      updatedAt: stamp,
    }
    current.nextNumber = number + 1
    current.updatedAt = stamp
    issues.value = [issue, ...issues.value]
    await write('dev_teams', current.id, teamRow(current))
    await write('dev_issues', issue.id, issueRow(issue))
    await log(issue.id, 'created', `Creó ${issue.identifier}`)
    const appName = applications.value.find((item) => item.id === issue.applicationId)?.name
    void notifyTeam(`El equipo creó ${issue.identifier}${appName ? ` en ${appName}` : ''}: ${issue.title}`)
    await runAutomations('issue_created', issue)
    return issue
  }

  async function updateIssue(issueId: string, patch: Partial<DevIssue>, note?: string) {
    const issue = issues.value.find((item) => item.id === issueId)
    if (!issue) return
    const previous = issue.status
    Object.assign(issue, patch, { updatedAt: nowIso() })
    if (patch.status === 'done' && previous !== 'done') issue.completedAt = nowIso()
    if (patch.status && patch.status !== 'done') issue.completedAt = null
    await write('dev_issues', issue.id, issueRow(issue))
    if (note) await log(issue.id, 'updated', note)
    if (patch.status && patch.status !== previous) {
      void notifyTeam(`${issue.identifier} pasó a ${DEV_STATUS_LABELS[patch.status]}: ${issue.title}`)
      if (patch.status === 'done') await runAutomations('issue_done', issue)
      if (patch.status === 'in_review') await runAutomations('pr_opened', issue)
    }
  }

  async function setStatus(issueId: string, status: DevIssueStatus) {
    const issue = issues.value.find((item) => item.id === issueId)
    if (!issue || issue.status === status) return
    await updateIssue(issueId, { status }, `Movió ${issue.identifier} a ${DEV_STATUS_LABELS[status]}`)
  }

  async function addComment(issueId: string, body: string, source: DevSource = 'user', authorName?: string) {
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!workspaceId || !body.trim()) return
    const who = actor()
    const comment: DevComment = {
      id: generateId(),
      issueId,
      workspaceId,
      userId: source === 'user' ? who.id : null,
      authorName: authorName || who.name,
      body: body.trim(),
      source,
      createdAt: nowIso(),
    }
    comments.value = [...comments.value, comment]
    await write('dev_issue_comments', comment.id, commentRow(comment))
    await log(issueId, 'comment', `${comment.authorName} comentó`, comment.authorName)
    const issue = issues.value.find((item) => item.id === issueId)
    if (issue && source !== 'user') void notifyTeam(`${comment.authorName} comentó ${issue.identifier}: ${comment.body.slice(0, 180)}`)
  }

  async function addLink(issueId: string, input: { kind: DevLinkKind; title: string; url: string; repo?: string; ref?: string; state?: string }) {
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!workspaceId || !input.url.trim()) return
    const stamp = nowIso()
    const link: DevLink = {
      id: generateId(),
      issueId,
      workspaceId,
      kind: input.kind,
      title: input.title.trim() || input.url.trim(),
      url: input.url.trim(),
      repo: input.repo ?? '',
      ref: input.ref ?? '',
      state: input.state ?? 'open',
      checksState: '',
      createdAt: stamp,
      updatedAt: stamp,
    }
    links.value = [...links.value, link]
    await write('dev_issue_links', link.id, linkRow(link))
    await log(issueId, 'link', `Enlazó ${link.kind === 'pull_request' ? 'PR' : 'rama'} ${link.title}`)
  }

  async function addRelation(issueId: string, relatedId: string, kind: DevRelationKind) {
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!workspaceId || issueId === relatedId) return
    const item: DevRelation = {
      id: generateId(),
      workspaceId,
      issueId,
      relatedId,
      kind,
      createdAt: nowIso(),
    }
    relations.value = [...relations.value, item]
    await write('dev_issue_relations', item.id, relationRow(item))
  }

  async function createCycle(name: string, startsAt: string, endsAt: string, goal = '') {
    const current = team.value
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!current || !workspaceId || !name.trim()) return
    const stamp = nowIso()
    const cycle: DevCycle = {
      id: generateId(),
      teamId: current.id,
      workspaceId,
      name: name.trim(),
      goal: goal.trim(),
      startsAt: startsAt || null,
      endsAt: endsAt || null,
      status: 'planned',
      createdAt: stamp,
      updatedAt: stamp,
    }
    cycles.value = [cycle, ...cycles.value]
    await write('dev_cycles', cycle.id, cycleRow(cycle))
  }

  async function setCycleStatus(cycleId: string, status: DevCycle['status']) {
    const cycle = cycles.value.find((item) => item.id === cycleId)
    if (!cycle) return
    if (status === 'active') {
      for (const item of cycles.value) {
        if (item.status === 'active' && item.id !== cycleId) {
          item.status = 'completed'
          item.updatedAt = nowIso()
          await write('dev_cycles', item.id, cycleRow(item))
        }
      }
    }
    cycle.status = status
    cycle.updatedAt = nowIso()
    await write('dev_cycles', cycle.id, cycleRow(cycle))
    if (status === 'completed') {
      const backlog = issues.value.filter((issue) => issue.cycleId === cycleId && isOpenStatus(issue.status))
      for (const issue of backlog) {
        await updateIssue(issue.id, { cycleId: null, status: issue.status === 'in_progress' ? 'todo' : issue.status }, `${issue.identifier} volvió al backlog al cerrar ${cycle.name}`)
      }
    }
  }

  async function setProjectStatus(projectId: string, status: DevProject['status']) {
    const project = projects.value.find((item) => item.id === projectId)
    if (!project || project.status === status) return
    project.status = status
    project.updatedAt = nowIso()
    await write('dev_projects', project.id, projectRow(project))
  }

  async function runAutomations(trigger: DevAutomationTrigger, issue: DevIssue) {
    const rules = automations.value.filter((item) => item.enabled && item.triggerKind === trigger)
    for (const rule of rules) {
      if (rule.actionKind === 'write_note') {
        await createNote({
          title: `${issue.identifier} · ${rule.name}`,
          content: `${issue.title}\nEstado: ${issue.status}`,
          issueId: issue.id,
          applicationId: issue.applicationId,
          source: 'automation',
        })
      }
      if (rule.actionKind === 'notify_slack') {
        void notifyTeam(`${rule.name}: ${issue.identifier} ${issue.title}`)
      }
      if (rule.actionKind === 'move_review' && issue.status !== 'in_review' && issue.status !== 'done') {
        await updateIssue(issue.id, { status: 'in_review' }, `${rule.name} movió ${issue.identifier} a revisión`)
      }
      if (rule.actionKind === 'move_done' && issue.status !== 'done') {
        await updateIssue(issue.id, { status: 'done' }, `${rule.name} marcó ${issue.identifier} como hecho`)
      }
    }
  }

  async function ensureAutomations() {
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!workspaceId || automations.value.length) return
    const created = defaultAutomations(workspaceId)
    automations.value = created
    for (const item of created) await write('dev_automations', item.id, automationRow(item))
  }

  async function setAutomationEnabled(id: string, enabled: boolean) {
    const rule = automations.value.find((item) => item.id === id)
    if (!rule) return
    rule.enabled = enabled
    rule.updatedAt = nowIso()
    await write('dev_automations', rule.id, automationRow(rule))
  }

  async function createApplication(name: string, description = '', repo = '') {
    const current = team.value
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!current || !workspaceId || !name.trim()) return null
    const stamp = nowIso()
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || generateId()
    const colors = ['#2d7eb8', '#f4845f', '#1f8a70', '#6554c0']
    const application: DevApplication = {
      id: generateId(),
      teamId: current.id,
      workspaceId,
      name: name.trim(),
      slug,
      description: description.trim(),
      color: colors[applications.value.length % colors.length]!,
      repo: repo.trim(),
      ticketKey: newTicketKey(),
      createdBy: useAuthStore().currentUserId,
      createdAt: stamp,
      updatedAt: stamp,
    }
    applications.value = [application, ...applications.value]
    await write('dev_applications', application.id, applicationRow(application))
    return application
  }

  async function ensureTicketKey(applicationId: string) {
    const application = applications.value.find((item) => item.id === applicationId)
    if (!application) return ''
    if (application.ticketKey) return application.ticketKey
    application.ticketKey = newTicketKey()
    application.updatedAt = nowIso()
    await write('dev_applications', application.id, applicationRow(application))
    return application.ticketKey
  }

  async function createNote(input: {
    title: string
    content: string
    applicationId?: string | null
    issueId?: string | null
    source?: DevSource
  }) {
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!workspaceId || (!input.title.trim() && !input.content.trim())) return null
    const palette = randomPalette()
    const stamp = nowIso()
    const note: DevNote = {
      id: generateId(),
      workspaceId,
      applicationId: input.applicationId ?? activeApplicationId.value,
      issueId: input.issueId ?? null,
      title: input.title.trim() || 'Sin título',
      content: input.content.trim(),
      color: palette.color,
      style: palette.style,
      rotation: 0,
      source: input.source ?? 'user',
      createdBy: useAuthStore().currentUserId,
      createdAt: stamp,
      updatedAt: stamp,
    }
    notes.value = [note, ...notes.value]
    await write('dev_notes', note.id, noteRow(note))
    return note
  }

  async function updateNote(id: string, patch: Partial<Pick<DevNote, 'title' | 'content'>>) {
    const note = notes.value.find((item) => item.id === id)
    if (!note) return
    Object.assign(note, patch, { updatedAt: nowIso() })
    await write('dev_notes', note.id, noteRow(note))
  }

  async function deleteNote(id: string) {
    notes.value = notes.value.filter((item) => item.id !== id)
    persistLocal()
    await deleteDevRow('dev_notes', id, schemaMissing.value)
  }

  function applicationKey(workspaceId: string) {
    return `quinlist_dev_app_${workspaceId}`
  }

  function restoreActiveApplication(workspaceId: string) {
    const saved = localStorage.getItem(applicationKey(workspaceId))
    activeApplicationId.value = saved && applications.value.some((item) => item.id === saved) ? saved : null
  }

  function setActiveApplication(id: string | null) {
    activeApplicationId.value = id
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!workspaceId) return
    if (id) localStorage.setItem(applicationKey(workspaceId), id)
    else localStorage.removeItem(applicationKey(workspaceId))
  }

  async function markLinkMerged(linkId: string) {
    const link = links.value.find((item) => item.id === linkId)
    const issue = link ? issues.value.find((item) => item.id === link.issueId) : null
    if (!link || !issue) return
    link.state = 'merged'
    link.updatedAt = nowIso()
    await write('dev_issue_links', link.id, linkRow(link))
    await log(issue.id, 'link', `El merge de ${link.title} entró`)
    await runAutomations('pr_merged', issue)
    if (issue.status !== 'done' && issue.status !== 'canceled') {
      await updateIssue(issue.id, { status: 'done' }, `${issue.identifier} quedó hecho por el merge`)
    }
  }

  async function markLinkChecksFailed(linkId: string) {
    const link = links.value.find((item) => item.id === linkId)
    const issue = link ? issues.value.find((item) => item.id === link.issueId) : null
    if (!link || !issue) return
    link.checksState = 'failure'
    link.updatedAt = nowIso()
    await write('dev_issue_links', link.id, linkRow(link))
    await log(issue.id, 'link', `Fallaron los checks de ${link.title}`)
    await runAutomations('checks_failed', issue)
  }

  async function createProject(name: string, description = '', applicationId: string | null = null) {
    const current = team.value
    const workspaceId = useQuinListStore().currentWorkspaceId
    if (!current || !workspaceId || !name.trim()) return null
    const stamp = nowIso()
    const project: DevProject = {
      id: generateId(),
      teamId: current.id,
      workspaceId,
      name: name.trim(),
      description: description.trim(),
      status: 'active',
      applicationId,
      createdBy: useAuthStore().currentUserId,
      createdAt: stamp,
      updatedAt: stamp,
    }
    projects.value = [project, ...projects.value]
    await write('dev_projects', project.id, projectRow(project))
    return project
  }

  async function requestReview(issueId: string) {
    const issue = issues.value.find((item) => item.id === issueId)
    if (!issue || issue.status === 'done' || issue.status === 'canceled') return
    await setStatus(issueId, 'in_review')
    const branch = `${issue.identifier.toLowerCase()}-${issue.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`
    await addComment(issueId, `Pedí revisión. Si hay repositorio, abre el pull request desde la rama ${branch} y pon ${issue.identifier} en el título.`)
    try {
      const { notifyReview } = await import('@/services/devReview')
      await notifyReview(issue.workspaceId, issue.identifier, 'requested')
    } catch {
      /* el aviso por correo sale cuando el servidor tiene correo configurado */
    }
  }

  async function acceptReview(issueId: string) {
    const issue = issues.value.find((item) => item.id === issueId)
    if (!issue) return { ok: false, message: 'No encontré el issue.' }
    const pr = links.value.find((link) => link.issueId === issueId && link.kind === 'pull_request' && link.state !== 'merged' && link.state !== 'closed')
    if (pr) {
      try {
        const { mergePullRequest } = await import('@/services/devReview')
        const merged = await mergePullRequest(issue.workspaceId, pr.url)
        if (!merged.ok) return merged
        await markLinkMerged(pr.id)
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : 'No se pudo aceptar el pull request.' }
      }
    }
    await setStatus(issueId, 'done')
    try {
      const { notifyReview } = await import('@/services/devReview')
      await notifyReview(issue.workspaceId, issue.identifier, 'accepted')
    } catch {
      /* el correo es adicional al cambio de estado */
    }
    return { ok: true, message: pr ? `${issue.identifier} quedó aceptado y el pull request se fusionó.` : `${issue.identifier} quedó aceptado.` }
  }

  async function returnReview(issueId: string) {
    const issue = issues.value.find((item) => item.id === issueId)
    if (!issue) return
    await setStatus(issueId, 'in_progress')
    await addComment(issueId, 'La revisión volvió a En curso. Hay que ajustar el trabajo y pedir revisión otra vez.')
  }

  async function saveTeamSettings(patch: Partial<Pick<DevTeam, 'name' | 'key' | 'githubRepo' | 'slackWebhook'>>) {
    const current = team.value
    if (!current) return
    Object.assign(current, patch, { updatedAt: nowIso() })
    if (patch.key) current.key = patch.key.trim().toUpperCase().slice(0, 8) || 'QL'
    await write('dev_teams', current.id, teamRow(current))
  }

  async function createToken(name: string) {
    const workspaceId = useQuinListStore().currentWorkspaceId
    const userId = useAuthStore().currentUserId
    if (!workspaceId || !userId) return null
    const raw = randomToken()
    const token = {
      id: generateId(),
      workspaceId,
      userId,
      name: name.trim() || 'Agente',
      tokenPrefix: raw.slice(0, 10),
      tokenHash: await sha256Hex(raw),
      lastUsedAt: null,
      createdAt: nowIso(),
    }
    tokens.value = [token, ...tokens.value]
    error.value = ''
    await write('dev_api_tokens', token.id, tokenRow(token))
    if (error.value) {
      tokens.value = tokens.value.filter((item) => item.id !== token.id)
      return null
    }
    return raw
  }

  async function revokeToken(tokenId: string) {
    tokens.value = tokens.value.filter((item) => item.id !== tokenId)
    persistLocal()
    await deleteDevRow('dev_api_tokens', tokenId, schemaMissing.value)
  }

  function issueByIdentifier(identifier: string) {
    return issues.value.find((issue) => issue.identifier.toUpperCase() === identifier.toUpperCase()) ?? null
  }

  const progress = computed(() => issueProgress(workspaceIssues.value))

  function summaryText() {
    return summarizeIssues(workspaceIssues.value, team.value?.name ?? 'Equipo')
  }

  return {
    teams,
    cycles,
    projects,
    applications,
    labels,
    issues,
    comments,
    activity,
    relations,
    links,
    notes,
    automations,
    activeApplicationId,
    tokens,
    ready,
    schemaMissing,
    error,
    team,
    workspaceIssues,
    progress,
    init,
    createIssue,
    updateIssue,
    setStatus,
    addComment,
    addLink,
    markLinkMerged,
    markLinkChecksFailed,
    addRelation,
    createCycle,
    setCycleStatus,
    createProject,
    setProjectStatus,
    requestReview,
    acceptReview,
    returnReview,
    createApplication,
    ensureTicketKey,
    createNote,
    updateNote,
    deleteNote,
    setActiveApplication,
    setAutomationEnabled,
    ensureAutomations,
    saveTeamSettings,
    createToken,
    revokeToken,
    issueByIdentifier,
    summaryText,
  }
})

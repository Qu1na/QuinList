<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DevShell from '@/components/dev/DevShell.vue'
import DevInboxPanel from '@/components/dev/DevInboxPanel.vue'
import DevBoardsPanel from '@/components/dev/DevBoardsPanel.vue'
import DevConnectionsPanel from '@/components/dev/DevConnectionsPanel.vue'
import DevAgentsPanel from '@/components/dev/DevAgentsPanel.vue'
import DevNotesPanel from '@/components/dev/DevNotesPanel.vue'
import DevAppsPanel from '@/components/dev/DevAppsPanel.vue'
import DevSummaryPanel from '@/components/dev/DevSummaryPanel.vue'
import DevAutomationsPanel from '@/components/dev/DevAutomationsPanel.vue'
import DevProjectsPanel from '@/components/dev/DevProjectsPanel.vue'
import DevAppTicketMark from '@/components/dev/DevAppTicketMark.vue'
import { useDevStore } from '@/stores/dev'
import { useAuthStore } from '@/stores/auth'
import { useQuinListStore } from '@/stores/quinlist'
import {
  DEV_BOARD_STATUSES,
  DEV_PRIORITY_LABELS,
  DEV_STATUS_LABELS,
  DEV_STATUS_ORDER,
  type DevIssue,
  type DevIssueStatus,
  type DevPriority,
} from '@/types/dev'
import { isOpenStatus, priorityRank } from '@/utils/devIssues'

const dev = useDevStore()
const auth = useAuthStore()
const quinlist = useQuinListStore()
const route = useRoute()
const router = useRouter()

const section = computed(() => String(route.meta.devSection ?? 'inbox'))
const query = ref('')
const statusFilter = ref<DevIssueStatus | ''>('')
const view = ref<'list' | 'board'>('list')
const selectedIndex = ref(0)
const comment = ref('')
const linkUrl = ref('')
const relatedKey = ref('')
const cycleName = ref('')
const cycleStart = ref('')
const cycleEnd = ref('')
const cycleOpen = ref(false)
const reviewMessage = ref('')

const members = computed(() => quinlist.currentWorkspace?.members ?? [])

function memberName(userId: string | null) {
  if (!userId) return 'Sin asignar'
  return auth.users.find((user) => user.id === userId)?.name
    ?? quinlist.currentWorkspace?.members.find((member) => member.userId === userId)?.userId
    ?? 'Alguien'
}

function applicationName(id: string | null) {
  if (!id) return 'Sin aplicación'
  return dev.applications.find((application) => application.id === id)?.name ?? 'Sin aplicación'
}

function cycleDone(cycleId: string) {
  return dev.issues.filter((issue) => issue.cycleId === cycleId && issue.status === 'done').length
}

function cycleOpenCount(cycleId: string) {
  return dev.issues.filter((issue) => issue.cycleId === cycleId && isOpenStatus(issue.status)).length
}

function cycleDates(cycle: { startsAt: string | null; endsAt: string | null }) {
  if (!cycle.startsAt && !cycle.endsAt) return 'Sin fechas'
  return `${cycle.startsAt || '—'} → ${cycle.endsAt || '—'}`
}

function cycleStatus(status: string) {
  if (status === 'active') return 'Activo'
  if (status === 'completed') return 'Cerrado'
  return 'Planeado'
}

const filtered = computed(() => {
  let list = [...dev.workspaceIssues]
  if (section.value === 'mine') {
    list = list.filter((issue) => issue.assigneeId === auth.currentUserId && issue.status !== 'canceled')
  }
  const q = query.value.trim().toLowerCase()
  if (q) list = list.filter((issue) => `${issue.identifier} ${issue.title}`.toLowerCase().includes(q))
  if (statusFilter.value) list = list.filter((issue) => issue.status === statusFilter.value)
  return list.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || b.number - a.number)
})

const current = computed(() => {
  const identifier = route.params.identifier
  if (typeof identifier !== 'string') return null
  return dev.issueByIdentifier(identifier)
})

const children = computed(() => (current.value ? dev.issues.filter((issue) => issue.parentId === current.value?.id) : []))
const issueComments = computed(() => (current.value ? dev.comments.filter((item) => item.issueId === current.value?.id) : []))
const issueActivity = computed(() => (current.value ? dev.activity.filter((item) => item.issueId === current.value?.id) : []))
const issueLinks = computed(() => (current.value ? dev.links.filter((item) => item.issueId === current.value?.id) : []))
const issueRelations = computed(() =>
  current.value
    ? dev.relations.filter((item) => item.issueId === current.value?.id || item.relatedId === current.value?.id)
    : [],
)

function relatedIdentifier(rel: { issueId: string; relatedId: string }) {
  const issueId = current.value?.id
  const otherId = rel.issueId === issueId ? rel.relatedId : rel.issueId
  return dev.issues.find((issue) => issue.id === otherId)?.identifier ?? ''
}

watch(
  () => route.fullPath,
  () => {
    selectedIndex.value = 0
    comment.value = ''
  },
)

function openIssue(issue: DevIssue) {
  void router.push(`/app/dev/issues/${issue.identifier}`)
}

function onListKey(e: KeyboardEvent) {
  if (section.value !== 'issues' && section.value !== 'mine') return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'j') selectedIndex.value = Math.min(filtered.value.length - 1, selectedIndex.value + 1)
  if (e.key === 'k') selectedIndex.value = Math.max(0, selectedIndex.value - 1)
  if (e.key === 'Enter' && filtered.value[selectedIndex.value]) openIssue(filtered.value[selectedIndex.value]!)
}

async function saveField(patch: Partial<DevIssue>, note: string) {
  if (!current.value) return
  await dev.updateIssue(current.value.id, patch, note)
}

async function submitComment() {
  if (!current.value) return
  await dev.addComment(current.value.id, comment.value)
  comment.value = ''
}

async function submitLink() {
  if (!current.value || !linkUrl.value.trim()) return
  const url = linkUrl.value.trim()
  const kind = url.includes('/pull/') ? 'pull_request' : 'branch'
  await dev.addLink(current.value.id, { kind, title: url.split('/').slice(-1)[0] || url, url })
  if (kind === 'pull_request' && current.value.status !== 'done' && current.value.status !== 'canceled') {
    await dev.setStatus(current.value.id, 'in_review')
  }
  linkUrl.value = ''
}

async function acceptCurrent() {
  if (!current.value) return
  const result = await dev.acceptReview(current.value.id)
  reviewMessage.value = result.message
}

function projectIssues(projectId: string) {
  return dev.issues.filter((issue) => issue.projectId === projectId && issue.status !== 'canceled')
}

function projectDone(projectId: string) {
  return projectIssues(projectId).filter((issue) => issue.status === 'done').length
}

function projectTotal(projectId: string) {
  return projectIssues(projectId).length
}

function projectPercent(projectId: string) {
  const total = projectTotal(projectId)
  return total ? Math.round((projectDone(projectId) / total) * 100) : 0
}

function projectReady(projectId: string) {
  const total = projectTotal(projectId)
  return total > 0 && projectDone(projectId) === total
}

async function submitRelation() {
  if (!current.value) return
  const other = dev.issueByIdentifier(relatedKey.value.trim())
  if (!other) return
  await dev.addRelation(current.value.id, other.id, 'related')
  relatedKey.value = ''
}

</script>

<template>
  <DevShell>
    <div class="p-5" @keydown="onListKey" tabindex="0">
      <template v-if="current">
        <button type="button" class="mb-3 text-sm text-[#2d7eb8]" @click="router.push('/app/dev/issues')">← Issues</button>
        <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <section class="rounded-xl border border-[#091e4229] bg-white p-5">
            <p class="flex items-center gap-2 text-xs font-semibold text-[#626f86]">
              {{ current.identifier }}
              <DevAppTicketMark :show="current.source === 'app'" />
              <span v-if="current.source === 'app'" class="font-medium text-[#2d7eb8]">Desde la aplicación</span>
            </p>
            <input
              class="mt-1 w-full text-xl font-semibold outline-none"
              :value="current.title"
              @change="saveField({ title: ($event.target as HTMLInputElement).value }, `Renombró ${current.identifier}`)"
            />
            <textarea
              class="mt-4 min-h-32 w-full rounded-md border border-[#eee] p-3 text-sm outline-none"
              :value="current.description"
              placeholder="Descripción, pasos para reproducir, criterio de hecho"
              @change="saveField({ description: ($event.target as HTMLTextAreaElement).value }, `Actualizó la descripción de ${current.identifier}`)"
            />

            <h3 class="mt-6 text-sm font-semibold">Sub-issues</h3>
            <button
              v-for="child in children"
              :key="child.id"
              type="button"
              class="mt-2 flex w-full items-center justify-between rounded-md bg-[#f4f5f7] px-3 py-2 text-left text-sm"
              @click="openIssue(child)"
            >
              <span>{{ child.identifier }} {{ child.title }}</span>
              <span class="text-xs text-[#626f86]">{{ DEV_STATUS_LABELS[child.status] }}</span>
            </button>
            <button
              type="button"
              class="mt-2 text-sm text-[#2d7eb8]"
              @click="dev.createIssue({ title: 'Sub-issue', parentId: current.id, status: 'todo' })"
            >
              Añadir sub-issue
            </button>

            <div class="mt-6 rounded-lg border border-[#d6e8f6] bg-[#eef6fc] px-3 py-3">
              <p class="text-sm font-medium text-[#172b4d]">Revisión</p>
              <p class="mt-1 text-xs text-[#5c616b]">
                Cuando el trabajo esté listo, pide revisión. Si hay GitHub, abre el pull request con {{ current.identifier }} en el título. El administrador lo acepta o lo devuelve.
              </p>
              <p class="mt-2 font-mono text-xs text-[#172b4d]">{{ current.identifier.toLowerCase() }}-{{ current.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) }}</p>
              <div class="mt-3 flex flex-wrap gap-2">
                <button
                  v-if="current.status !== 'in_review' && current.status !== 'done'"
                  type="button"
                  class="rounded-md bg-[#2d7eb8] px-3 py-1.5 text-sm font-medium text-white"
                  @click="dev.requestReview(current.id)"
                >
                  Pedir revisión
                </button>
                <button
                  v-if="current.status === 'in_review'"
                  type="button"
                  class="rounded-md bg-[#1f7a4d] px-3 py-1.5 text-sm font-medium text-white"
                  @click="acceptCurrent"
                >
                  Aceptar
                </button>
                <button
                  v-if="current.status === 'in_review'"
                  type="button"
                  class="rounded-md border border-[#091e4229] px-3 py-1.5 text-sm"
                  @click="dev.returnReview(current.id)"
                >
                  Devolver
                </button>
              </div>
              <p v-if="reviewMessage" class="mt-2 text-xs text-[#172b4d]">{{ reviewMessage }}</p>
            </div>

            <h3 class="mt-6 text-sm font-semibold">GitHub</h3>
            <div v-for="link in issueLinks" :key="link.id" class="mt-2 rounded-lg bg-[#f4f5f7] px-3 py-2">
              <a :href="link.url" target="_blank" class="block text-sm text-[#2d7eb8] hover:underline">
                {{ link.kind === 'pull_request' ? 'PR' : 'Rama' }} · {{ link.title }}
                <span v-if="link.state" class="text-[#626f86]"> · {{ link.state }}</span>
                <span v-if="link.checksState === 'failure'" class="text-red-600"> · checks fallaron</span>
              </a>
              <div class="mt-2 flex flex-wrap gap-2">
                <button
                  v-if="link.kind === 'pull_request' && link.state !== 'merged'"
                  type="button"
                  class="text-xs font-medium text-[#2d7eb8]"
                  @click="dev.markLinkMerged(link.id)"
                >
                  Marcar merge
                </button>
                <button
                  v-if="link.checksState !== 'failure'"
                  type="button"
                  class="text-xs font-medium text-[#b42318]"
                  @click="dev.markLinkChecksFailed(link.id)"
                >
                  Marcar checks fallidos
                </button>
              </div>
            </div>
            <form class="mt-2 flex gap-2" @submit.prevent="submitLink">
              <input v-model="linkUrl" class="min-w-0 flex-1 rounded-md border border-[#091e4229] px-3 py-1.5 text-sm" placeholder="URL de rama o PR" />
              <button class="rounded-md border border-[#091e4229] px-3 text-sm">Enlazar</button>
            </form>

            <h3 class="mt-6 text-sm font-semibold">Comentarios</h3>
            <article v-for="item in issueComments" :key="item.id" class="mt-3 rounded-md bg-[#f4f5f7] px-3 py-2">
              <p class="text-xs font-medium">{{ item.authorName }} <span class="font-normal text-[#626f86]">{{ item.source }}</span></p>
              <p class="mt-1 text-sm whitespace-pre-wrap">{{ item.body }}</p>
            </article>
            <form class="mt-3 flex gap-2" @submit.prevent="submitComment">
              <input v-model="comment" class="min-w-0 flex-1 rounded-md border border-[#091e4229] px-3 py-1.5 text-sm" placeholder="Comentar" />
              <button class="rounded-md bg-[#2d7eb8] px-3 text-sm text-white">Enviar</button>
            </form>

            <h3 class="mt-6 text-sm font-semibold">Actividad</h3>
            <p v-for="item in issueActivity" :key="item.id" class="mt-1 text-xs text-[#5c616b]">{{ item.actorName }} · {{ item.message }}</p>
          </section>

          <aside class="space-y-3 rounded-xl border border-[#091e4229] bg-white p-4 text-sm">
            <label class="block text-xs text-[#626f86]">Estado
              <select class="mt-1 w-full rounded-md border border-[#091e4229] px-2 py-1.5" :value="current.status" @change="dev.setStatus(current.id, ($event.target as HTMLSelectElement).value as DevIssueStatus)">
                <option v-for="status in DEV_STATUS_ORDER" :key="status" :value="status">{{ DEV_STATUS_LABELS[status] }}</option>
              </select>
            </label>
            <label class="block text-xs text-[#626f86]">Prioridad
              <select class="mt-1 w-full rounded-md border border-[#091e4229] px-2 py-1.5" :value="current.priority" @change="saveField({ priority: ($event.target as HTMLSelectElement).value as DevPriority }, `Cambió la prioridad de ${current.identifier}`)">
                <option v-for="(label, key) in DEV_PRIORITY_LABELS" :key="key" :value="key">{{ label }}</option>
              </select>
            </label>
            <label class="block text-xs text-[#626f86]">Responsable
              <select class="mt-1 w-full rounded-md border border-[#091e4229] px-2 py-1.5" :value="current.assigneeId ?? ''" @change="saveField({ assigneeId: ($event.target as HTMLSelectElement).value || null }, `Asignó ${current.identifier}`)">
                <option value="">Sin asignar</option>
                <option v-for="member in members" :key="member.userId" :value="member.userId">{{ memberName(member.userId) }}</option>
              </select>
            </label>
            <label class="block text-xs text-[#626f86]">Ciclo
              <select class="mt-1 w-full rounded-md border border-[#091e4229] px-2 py-1.5" :value="current.cycleId ?? ''" @change="saveField({ cycleId: ($event.target as HTMLSelectElement).value || null }, `Movió ${current.identifier} de ciclo`)">
                <option value="">Sin ciclo</option>
                <option v-for="cycle in dev.cycles" :key="cycle.id" :value="cycle.id">{{ cycle.name }}</option>
              </select>
            </label>
            <label class="block text-xs text-[#626f86]">Aplicación
              <select class="mt-1 w-full rounded-md border border-[#091e4229] px-2 py-1.5" :value="current.applicationId ?? ''" @change="saveField({ applicationId: ($event.target as HTMLSelectElement).value || null }, `Movió ${current.identifier} de aplicación`)">
                <option value="">Sin aplicación</option>
                <option v-for="application in dev.applications" :key="application.id" :value="application.id">{{ application.name }}</option>
              </select>
            </label>
            <label class="block text-xs text-[#626f86]">Proyecto
              <select class="mt-1 w-full rounded-md border border-[#091e4229] px-2 py-1.5" :value="current.projectId ?? ''" @change="saveField({ projectId: ($event.target as HTMLSelectElement).value || null }, `Movió ${current.identifier} de proyecto`)">
                <option value="">Sin proyecto</option>
                <option v-for="project in dev.projects" :key="project.id" :value="project.id">{{ project.name }}</option>
              </select>
            </label>
            <label class="block text-xs text-[#626f86]">Estimación
              <input class="mt-1 w-full rounded-md border border-[#091e4229] px-2 py-1.5" type="number" min="0" :value="current.estimate ?? ''" @change="saveField({ estimate: Number(($event.target as HTMLInputElement).value) || null }, `Estimó ${current.identifier}`)" />
            </label>
            <div>
              <p class="text-xs text-[#626f86]">Relacionados</p>
              <p v-for="rel in issueRelations" :key="rel.id" class="mt-1 text-xs">
                {{ rel.kind }} · {{ relatedIdentifier(rel) }}
              </p>
              <form class="mt-2 flex gap-1" @submit.prevent="submitRelation">
                <input v-model="relatedKey" class="min-w-0 flex-1 rounded-md border border-[#091e4229] px-2 py-1 text-xs" placeholder="QL-2" />
                <button class="text-xs text-[#2d7eb8]">Unir</button>
              </form>
            </div>
          </aside>
        </div>
      </template>

      <DevInboxPanel v-else-if="section === 'inbox'" />

      <DevAppsPanel v-else-if="section === 'apps'" />

      <DevNotesPanel v-else-if="section === 'notes'" />

      <DevAutomationsPanel v-else-if="section === 'automations'" />

      <DevBoardsPanel v-else-if="section === 'boards'" />

      <DevConnectionsPanel v-else-if="section === 'connections' || section === 'github'" />

      <DevAgentsPanel v-else-if="section === 'agents'" />

      <template v-else-if="section === 'issues' || section === 'mine'">
        <div class="mb-4 flex flex-wrap items-center gap-2">
          <h1 class="mr-auto text-lg font-semibold">
            {{ section === 'mine' ? 'Mis issues' : 'Issues' }}
          </h1>
          <input v-model="query" class="rounded-md border border-[#091e4229] bg-white px-3 py-1.5 text-sm" placeholder="Filtrar" />
          <select v-model="statusFilter" class="rounded-md border border-[#091e4229] bg-white px-2 py-1.5 text-sm">
            <option value="">Todos</option>
            <option v-for="status in DEV_STATUS_ORDER" :key="status" :value="status">{{ DEV_STATUS_LABELS[status] }}</option>
          </select>
          <button type="button" class="rounded-md border border-[#091e4229] bg-white px-2 py-1.5 text-sm" @click="view = view === 'list' ? 'board' : 'list'">
            {{ view === 'list' ? 'Tablero' : 'Lista' }}
          </button>
        </div>

        <div v-if="view === 'list'" class="overflow-x-auto rounded-xl border border-[#091e4229] bg-white">
          <table class="w-full table-fixed text-left text-sm">
            <thead class="bg-[#f7f8fa] text-xs text-[#626f86]">
              <tr>
                <th class="w-16 px-3 py-2 font-medium">Issue</th>
                <th class="px-3 py-2 font-medium">Título</th>
                <th class="hidden w-28 px-3 py-2 font-medium xl:table-cell">Aplicación</th>
                <th class="hidden w-20 px-3 py-2 font-medium lg:table-cell">Prioridad</th>
                <th class="w-24 px-3 py-2 font-medium">Estado</th>
                <th class="hidden w-28 px-3 py-2 font-medium xl:table-cell">Asignado</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(issue, index) in filtered"
                :key="issue.id"
                class="cursor-pointer border-t border-[#f0f0f2]"
                :class="index === selectedIndex ? 'bg-[#eef6fc]' : 'hover:bg-[#fafafa]'"
                @click="openIssue(issue)"
              >
                <td class="whitespace-nowrap px-3 py-2 text-xs text-[#626f86]">
                  <span class="inline-flex items-center gap-1">
                    {{ issue.identifier }}
                    <DevAppTicketMark :show="issue.source === 'app'" />
                  </span>
                </td>
                <td class="truncate px-3 py-2 text-[#172b4d]">{{ issue.title }}</td>
                <td class="hidden truncate px-3 py-2 text-xs text-[#626f86] xl:table-cell">{{ applicationName(issue.applicationId) }}</td>
                <td class="hidden px-3 py-2 text-xs text-[#626f86] lg:table-cell">{{ DEV_PRIORITY_LABELS[issue.priority] }}</td>
                <td class="whitespace-nowrap px-3 py-2 text-xs text-[#5c616b]">{{ DEV_STATUS_LABELS[issue.status] }}</td>
                <td class="hidden truncate px-3 py-2 text-xs text-[#626f86] xl:table-cell">{{ memberName(issue.assigneeId) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="!filtered.length" class="px-4 py-10 text-center text-sm text-[#626f86]">No hay issues en esta vista. Usa el botón Issue para crear uno.</p>
        </div>

        <div v-else class="flex gap-3 overflow-x-auto pb-3">
          <section v-for="status in DEV_BOARD_STATUSES" :key="status" class="w-64 shrink-0 rounded-xl bg-[#eeeef0] p-2">
            <h2 class="px-1 pb-2 text-xs font-semibold text-[#5c616b]">{{ DEV_STATUS_LABELS[status] }}</h2>
            <button
              v-for="issue in filtered.filter((item) => item.status === status)"
              :key="issue.id"
              type="button"
              class="mb-2 w-full rounded-lg bg-white p-3 text-left shadow-sm"
              @click="openIssue(issue)"
            >
              <p class="flex items-center gap-1 text-[11px] text-[#626f86]">
                {{ issue.identifier }}
                <DevAppTicketMark :show="issue.source === 'app'" />
              </p>
              <p class="mt-1 text-sm">{{ issue.title }}</p>
            </button>
          </section>
        </div>
      </template>

      <template v-else-if="section === 'cycles'">
        <div class="flex items-start gap-3">
          <div class="min-w-0 flex-1">
            <h1 class="text-xl font-semibold text-[#172b4d]">Ciclos</h1>
            <p class="mt-1 text-sm text-[#626f86]">Aquí están los ciclos del equipo.</p>
          </div>
          <button type="button" class="btn-brand shrink-0" @click="cycleOpen = true; cycleName = ''; cycleStart = ''; cycleEnd = ''">Crear ciclo</button>
        </div>
        <div class="mt-4 overflow-x-auto rounded-xl border border-[#091e4229] bg-white">
          <table class="w-full text-left text-sm">
            <thead class="bg-[#f7f8fa] text-xs text-[#626f86]">
              <tr>
                <th class="px-3 py-2 font-medium">Ciclo</th>
                <th class="px-3 py-2 font-medium">Estado</th>
                <th class="hidden px-3 py-2 font-medium sm:table-cell">Avance</th>
                <th class="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="cycle in dev.cycles" :key="cycle.id" class="border-t border-[#f0f0f2]">
                <td class="px-3 py-3">
                  <p class="font-medium text-[#172b4d]">{{ cycle.name }}</p>
                  <p class="mt-0.5 text-xs text-[#626f86]">{{ cycleDates(cycle) }} · {{ cycleDone(cycle.id) }} hechos · {{ cycleOpenCount(cycle.id) }} abiertos</p>
                  <p v-if="cycle.goal" class="mt-0.5 text-xs text-[#626f86]">{{ cycle.goal }}</p>
                </td>
                <td class="whitespace-nowrap px-3 py-3 text-xs text-[#5c616b]">{{ cycleStatus(cycle.status) }}</td>
                <td class="hidden whitespace-nowrap px-3 py-3 text-xs text-[#626f86] sm:table-cell">{{ cycleDone(cycle.id) }} / {{ cycleDone(cycle.id) + cycleOpenCount(cycle.id) }}</td>
                <td class="whitespace-nowrap px-3 py-3 text-right">
                  <button v-if="cycle.status !== 'active'" class="text-sm text-[#2d7eb8]" type="button" @click="dev.setCycleStatus(cycle.id, 'active')">Activar</button>
                  <button v-if="cycle.status === 'active'" class="text-sm text-[#2d7eb8]" type="button" @click="dev.setCycleStatus(cycle.id, 'completed')">Cerrar</button>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="!dev.cycles.length" class="px-4 py-8 text-center text-sm text-[#626f86]">Todavía no hay ciclos. Pulsa Crear ciclo para abrir el formulario.</p>
        </div>
        <div v-if="cycleOpen" class="fixed inset-0 z-[70] flex items-center justify-center bg-[#172b4d]/40 p-4" @click.self="cycleOpen = false">
          <form class="w-full max-w-md rounded-2xl bg-white p-5 shadow-[0_24px_60px_rgba(23,43,77,0.22)]" @submit.prevent="dev.createCycle(cycleName, cycleStart, cycleEnd); cycleName = ''; cycleOpen = false">
            <h2 class="text-base font-semibold text-[#172b4d]">Crear ciclo</h2>
            <input v-model="cycleName" class="mt-3 w-full rounded-xl border border-[#091e4229] px-3 py-2 text-sm" placeholder="Nombre del ciclo" />
            <div class="mt-3 grid grid-cols-2 gap-2">
              <input v-model="cycleStart" type="date" class="rounded-xl border border-[#091e4229] px-3 py-2 text-sm" />
              <input v-model="cycleEnd" type="date" class="rounded-xl border border-[#091e4229] px-3 py-2 text-sm" />
            </div>
            <div class="mt-4 flex justify-end gap-2">
              <button type="button" class="px-3 py-2 text-sm text-[#44546f]" @click="cycleOpen = false">Cancelar</button>
              <button class="btn-brand" :disabled="!cycleName.trim()">Crear ciclo</button>
            </div>
          </form>
        </div>
      </template>

      <DevProjectsPanel v-else-if="section === 'projects'" />

      <DevSummaryPanel v-else-if="section === 'summary'" />
    </div>
  </DevShell>
</template>

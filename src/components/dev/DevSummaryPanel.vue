<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import DevAppMark from '@/components/dev/DevAppMark.vue'
import { useDevStore } from '@/stores/dev'
import { useQuinListStore } from '@/stores/quinlist'
import { DEV_STATUS_LABELS, type DevIssue } from '@/types/dev'
import { isOpenStatus, issueProgress, priorityRank } from '@/utils/devIssues'

const dev = useDevStore()
const quinlist = useQuinListStore()
const router = useRouter()

const workspaceIssues = computed(() => {
  const workspaceId = quinlist.currentWorkspaceId
  return dev.issues.filter((issue) => !workspaceId || issue.workspaceId === workspaceId)
})

const progress = computed(() => issueProgress(workspaceIssues.value))
const inReview = computed(() => workspaceIssues.value.filter((issue) => issue.status === 'in_review').length)
const inProgress = computed(() => workspaceIssues.value.filter((issue) => issue.status === 'in_progress').length)
const activeIssues = computed(() => workspaceIssues.value.filter((issue) => issue.status !== 'canceled'))

const statusBars = computed(() => {
  const total = activeIssues.value.length || 1
  return (['triage', 'backlog', 'todo', 'in_progress', 'in_review', 'done'] as const).map((status) => {
    const count = activeIssues.value.filter((issue) => issue.status === status).length
    return {
      status,
      label: DEV_STATUS_LABELS[status],
      count,
      percent: Math.round((count / total) * 100),
    }
  })
})

function issuesOf(applicationId: string | null) {
  return workspaceIssues.value.filter((issue) => (issue.applicationId ?? null) === applicationId)
}

function doneOf(applicationId: string | null) {
  return issuesOf(applicationId)
    .filter((issue) => issue.status === 'done')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

function openOf(applicationId: string | null) {
  return issuesOf(applicationId)
    .filter((issue) => isOpenStatus(issue.status))
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || b.number - a.number)
}

const groups = computed(() => {
  const apps = dev.applications.map((application) => ({
    id: application.id,
    name: application.name,
    repo: application.repo,
    color: application.color,
    progress: issueProgress(issuesOf(application.id)),
    done: doneOf(application.id),
    open: openOf(application.id),
  }))
  const loose = issuesOf(null)
  if (loose.length) {
    apps.push({
      id: '',
      name: 'Sin aplicación',
      repo: '',
      color: '#626f86',
      progress: issueProgress(loose),
      done: doneOf(null),
      open: openOf(null),
    })
  }
  return apps
})

const issueTotal = computed(() => activeIssues.value.length || 1)

function share(total: number) {
  return Math.round((total / issueTotal.value) * 100)
}

const recent = computed(() => {
  const workspaceId = quinlist.currentWorkspaceId
  return dev.activity
    .filter((item) => !workspaceId || item.workspaceId === workspaceId)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12)
})

function issueOf(issueId: string) {
  return dev.issues.find((issue) => issue.id === issueId) ?? null
}

function appName(issue: DevIssue | null) {
  if (!issue?.applicationId) return 'Sin aplicación'
  return dev.applications.find((application) => application.id === issue.applicationId)?.name ?? 'Sin aplicación'
}

function readable(message: string) {
  return message.replace(/\b(triage|backlog|todo|in_progress|in_review|done|canceled)\b/g, (status) => DEV_STATUS_LABELS[status as keyof typeof DEV_STATUS_LABELS] ?? status)
}

function when(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function openIssue(issue: DevIssue) {
  void router.push(`/app/dev/issues/${issue.identifier}`)
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-[#172b4d]">Resumen</h1>
    <p class="mt-1 max-w-2xl text-sm text-[#626f86]">
      Lo que ya quedó hecho y lo que sigue abierto en las aplicaciones.
    </p>

    <div class="mt-4 grid gap-3 sm:grid-cols-4">
      <div class="rounded-xl border border-[#091e4229] bg-white p-4">
        <p class="text-2xl font-semibold text-[#172b4d]">{{ progress.percent }}%</p>
        <p class="text-xs text-[#626f86]">avance</p>
      </div>
      <div class="rounded-xl border border-[#091e4229] bg-white p-4">
        <p class="text-2xl font-semibold text-[#172b4d]">{{ progress.done }}</p>
        <p class="text-xs text-[#626f86]">hechos</p>
      </div>
      <div class="rounded-xl border border-[#091e4229] bg-white p-4">
        <p class="text-2xl font-semibold text-[#172b4d]">{{ inProgress }}</p>
        <p class="text-xs text-[#626f86]">en curso</p>
      </div>
      <div class="rounded-xl border border-[#091e4229] bg-white p-4">
        <p class="text-2xl font-semibold text-[#172b4d]">{{ inReview }}</p>
        <p class="text-xs text-[#626f86]">en revisión</p>
      </div>
    </div>

    <div class="mt-4 grid gap-3 lg:grid-cols-2">
      <section class="rounded-xl border border-[#091e4229] bg-white p-4">
        <h2 class="text-sm font-semibold text-[#172b4d]">Issues por aplicación</h2>
        <div class="mt-3 space-y-3">
          <div v-for="group in groups" :key="group.id || 'chart'">
            <div class="flex items-center justify-between gap-3 text-xs text-[#626f86]">
              <span class="truncate text-[#172b4d]">{{ group.name }}</span>
              <span>{{ group.progress.total }} · {{ share(group.progress.total) }}% · {{ group.progress.percent }}% hecho</span>
            </div>
            <div class="mt-1 h-2 overflow-hidden rounded-full bg-[#eef1f5]">
              <div class="h-full rounded-full bg-[#2d7eb8]" :style="{ width: `${share(group.progress.total)}%` }" />
            </div>
          </div>
          <p v-if="!groups.length" class="text-sm text-[#626f86]">Todavía no hay aplicaciones.</p>
        </div>
      </section>
      <section class="rounded-xl border border-[#091e4229] bg-white p-4">
        <h2 class="text-sm font-semibold text-[#172b4d]">Issues por estado</h2>
        <div class="mt-3 space-y-3">
          <div v-for="bar in statusBars" :key="bar.status">
            <div class="flex items-center justify-between gap-3 text-xs text-[#626f86]">
              <span class="text-[#172b4d]">{{ bar.label }}</span>
              <span>{{ bar.count }} · {{ bar.percent }}%</span>
            </div>
            <div class="mt-1 h-2 overflow-hidden rounded-full bg-[#eef1f5]">
              <div class="h-full rounded-full" :class="bar.status === 'done' ? 'bg-[#1f8a70]' : 'bg-[#f4845f]'" :style="{ width: `${bar.percent}%` }" />
            </div>
          </div>
        </div>
      </section>
    </div>

    <section class="mt-6 overflow-x-auto rounded-xl border border-[#091e4229] bg-white">
      <table class="w-full text-left text-sm">
        <thead class="bg-[#f7f8fa] text-xs text-[#626f86]">
          <tr>
            <th class="px-4 py-2 font-medium">Aplicación</th>
            <th class="px-4 py-2 font-medium">Issues</th>
            <th class="px-4 py-2 font-medium">Hechos</th>
            <th class="px-4 py-2 font-medium">Abiertos</th>
            <th class="px-4 py-2 font-medium">Avance</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="group in groups" :key="`row-${group.id || 'none'}`" class="border-t border-[#f0f0f2]">
            <td class="px-4 py-2 text-[#172b4d]">{{ group.name }}</td>
            <td class="px-4 py-2">{{ group.progress.total }}</td>
            <td class="px-4 py-2">{{ group.progress.done }}</td>
            <td class="px-4 py-2">{{ group.progress.open }}</td>
            <td class="px-4 py-2">{{ group.progress.percent }}%</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="mt-6">
      <h2 class="text-sm font-semibold text-[#172b4d]">Por aplicación</h2>
      <div class="mt-3 grid gap-3">
        <article v-for="group in groups" :key="group.id || 'none'" class="rounded-xl border border-[#091e4229] bg-white p-4">
          <div class="flex items-center gap-3">
            <DevAppMark v-if="group.id" :repo="group.repo" :color="group.color" />
            <div class="min-w-0 flex-1">
              <h3 class="truncate font-semibold text-[#172b4d]">{{ group.name }}</h3>
              <p class="text-xs text-[#626f86]">{{ group.progress.done }} {{ group.progress.done === 1 ? 'hecho' : 'hechos' }} · {{ group.progress.open }} {{ group.progress.open === 1 ? 'abierto' : 'abiertos' }} · {{ group.progress.percent }}%</p>
            </div>
          </div>

          <div class="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <p class="text-xs font-medium text-[#1f7a4d]">Hecho</p>
              <button
                v-for="issue in group.done.slice(0, 6)"
                :key="issue.id"
                type="button"
                class="mt-2 flex w-full items-start gap-2 text-left"
                @click="openIssue(issue)"
              >
                <span class="w-12 shrink-0 text-xs text-[#626f86]">{{ issue.identifier }}</span>
                <span class="min-w-0 flex-1 text-sm text-[#172b4d]">{{ issue.title }}</span>
              </button>
              <p v-if="!group.done.length" class="mt-2 text-sm text-[#626f86]">Todavía no hay issues hechos.</p>
              <p v-else-if="group.done.length > 6" class="mt-2 text-xs text-[#626f86]">Y {{ group.done.length - 6 }} más.</p>
            </div>
            <div>
              <p class="text-xs font-medium text-[#2d7eb8]">Sigue abierto</p>
              <button
                v-for="issue in group.open.slice(0, 6)"
                :key="issue.id"
                type="button"
                class="mt-2 flex w-full items-start gap-2 text-left"
                @click="openIssue(issue)"
              >
                <span class="w-12 shrink-0 text-xs text-[#626f86]">{{ issue.identifier }}</span>
                <span class="min-w-0 flex-1 text-sm text-[#172b4d]">{{ issue.title }}</span>
                <span class="shrink-0 text-xs text-[#626f86]">{{ DEV_STATUS_LABELS[issue.status] }}</span>
              </button>
              <p v-if="!group.open.length" class="mt-2 text-sm text-[#626f86]">No queda nada abierto.</p>
              <p v-else-if="group.open.length > 6" class="mt-2 text-xs text-[#626f86]">Y {{ group.open.length - 6 }} más.</p>
            </div>
          </div>
        </article>
        <p v-if="!groups.length" class="rounded-xl border border-dashed border-[#091e4229] bg-white px-4 py-8 text-center text-sm text-[#626f86]">
          Todavía no hay aplicaciones ni issues para resumir.
        </p>
      </div>
    </section>

    <section class="mt-6">
      <h2 class="text-sm font-semibold text-[#172b4d]">Cambios recientes</h2>
      <div class="mt-3 overflow-x-auto rounded-xl border border-[#091e4229] bg-white">
      <table class="w-full text-left text-sm">
        <thead class="bg-[#f7f8fa] text-xs text-[#626f86]">
          <tr>
            <th class="whitespace-nowrap px-3 py-2 font-medium">Cuándo</th>
            <th class="px-3 py-2 font-medium">Cambio</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="item in recent"
            :key="item.id"
            class="cursor-pointer border-t border-[#f0f0f2] hover:bg-[#fafafa]"
            @click="issueOf(item.issueId) && openIssue(issueOf(item.issueId)!)"
          >
            <td class="whitespace-nowrap px-3 py-3 align-top text-xs text-[#626f86]">{{ when(item.createdAt) }}</td>
            <td class="px-3 py-3 text-[#172b4d]">
              <span class="block">{{ readable(item.message) }}</span>
              <span class="mt-0.5 block text-xs text-[#626f86]">{{ item.actorName }} · {{ appName(issueOf(item.issueId)) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
        <p v-if="!recent.length" class="px-4 py-8 text-center text-sm text-[#626f86]">Todavía no hay cambios registrados.</p>
      </div>
    </section>
  </div>
</template>

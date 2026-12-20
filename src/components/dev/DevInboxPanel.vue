<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useDevStore } from '@/stores/dev'
import { useAuthStore } from '@/stores/auth'
import { useQuinListStore } from '@/stores/quinlist'
import DevAppTicketMark from '@/components/dev/DevAppTicketMark.vue'
import { DEV_PRIORITY_LABELS, DEV_STATUS_LABELS, type DevIssue } from '@/types/dev'
import { isOpenStatus, priorityRank } from '@/utils/devIssues'

const dev = useDevStore()
const auth = useAuthStore()
const quinlist = useQuinListStore()
const router = useRouter()

function memberName(userId: string | null) {
  if (!userId) return 'Sin asignar'
  return auth.users.find((user) => user.id === userId)?.name
    ?? quinlist.currentWorkspace?.members.find((member) => member.userId === userId)?.userId
    ?? 'Alguien'
}

function sortIssues(list: DevIssue[]) {
  return [...list].sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || b.number - a.number)
}

function linksOf(issueId: string) {
  return dev.links.filter((link) => link.issueId === issueId)
}

const mine = computed(() =>
  sortIssues(
    dev.workspaceIssues.filter(
      (issue) => issue.assigneeId === auth.currentUserId && isOpenStatus(issue.status) && issue.status !== 'triage',
    ),
  ),
)

const triage = computed(() => sortIssues(dev.workspaceIssues.filter((issue) => issue.status === 'triage')))

const reviews = computed(() =>
  sortIssues(
    dev.workspaceIssues.filter((issue) => {
      if (!isOpenStatus(issue.status)) return false
      if (issue.status === 'in_review') return true
      return linksOf(issue.id).some((link) => link.kind === 'pull_request' && link.state !== 'merged' && link.state !== 'closed')
    }),
  ),
)

const failedChecks = computed(() =>
  sortIssues(
    dev.workspaceIssues.filter((issue) => linksOf(issue.id).some((link) => link.checksState === 'failure')),
  ),
)

const urgent = computed(() =>
  sortIssues(
    dev.workspaceIssues.filter(
      (issue) => issue.priority === 'urgent' && isOpenStatus(issue.status) && issue.assigneeId !== auth.currentUserId,
    ),
  ),
)

const unassigned = computed(() =>
  sortIssues(
    dev.workspaceIssues.filter(
      (issue) => !issue.assigneeId && isOpenStatus(issue.status) && issue.status !== 'triage',
    ),
  ),
)

const projectsClosing = computed(() =>
  dev.projects
    .filter((project) => project.status === 'active' || project.status === 'planned')
    .map((project) => {
      const items = dev.workspaceIssues.filter((issue) => issue.projectId === project.id && issue.status !== 'canceled')
      const done = items.filter((issue) => issue.status === 'done').length
      const open = items.length - done
      const percent = items.length ? Math.round((done / items.length) * 100) : 0
      return { project, total: items.length, done, open, percent }
    })
    .filter((item) => item.total > 0 && (item.percent >= 70 || item.open === 0))
    .sort((a, b) => b.percent - a.percent),
)

const sections = computed(() => [
  {
    id: 'mine',
    title: 'Para ti',
    hint: 'Issues abiertos asignados a ti. Esta es la bandeja por defecto.',
    issues: mine.value,
  },
  {
    id: 'triage',
    title: 'Triage',
    hint: 'Entró trabajo nuevo y todavía no tiene dueño ni estado claro.',
    issues: triage.value,
  },
  {
    id: 'reviews',
    title: 'Pull requests y revisión',
    hint: 'El administrador abre el issue y pulsa Aceptar. Si hay un pull request de GitHub, QuinList lo fusiona.',
    issues: reviews.value,
  },
  {
    id: 'checks',
    title: 'Checks fallidos',
    hint: 'GitHub marcó checks en rojo. Hay que mirarlos antes de merge.',
    issues: failedChecks.value,
  },
  {
    id: 'urgent',
    title: 'Urgentes de otros',
    hint: 'Prioridad urgente que no está en tu lista.',
    issues: urgent.value,
  },
  {
    id: 'unassigned',
    title: 'Sin asignar',
    hint: 'Trabajo abierto que nadie tomó todavía.',
    issues: unassigned.value,
  },
])

const empty = computed(
  () => sections.value.every((section) => !section.issues.length) && !projectsClosing.value.length,
)
</script>

<template>
  <div>
    <div class="mb-5">
      <h1 class="text-lg font-semibold">Bandeja</h1>
      <p class="mt-1 max-w-2xl text-sm text-[#5c616b]">
        Lo que te toca a ti va primero. Después el triage, los PRs, los checks rotos y los proyectos que ya se pueden cerrar.
      </p>
    </div>

    <p v-if="empty" class="rounded-xl border border-[#091e4229] bg-white px-4 py-10 text-center text-sm text-[#626f86]">
      No hay nada pendiente en la bandeja. Cuando te asignen un issue, llegue un PR o un proyecto esté por terminar, aparece aquí.
    </p>

    <section v-for="section in sections" :key="section.id" class="mb-5">
      <div class="mb-2 flex items-baseline gap-2">
        <h2 class="text-sm font-semibold">{{ section.title }}</h2>
        <span class="text-xs text-[#626f86]">{{ section.issues.length }}</span>
      </div>
      <p class="mb-2 text-xs text-[#626f86]">{{ section.hint }}</p>
      <div v-if="section.issues.length" class="overflow-hidden rounded-xl border border-[#091e4229] bg-white">
        <button
          v-for="issue in section.issues"
          :key="`${section.id}-${issue.id}`"
          type="button"
          class="flex w-full items-center gap-3 border-b border-[#f0f0f2] px-3 py-2 text-left text-sm last:border-0 hover:bg-[#fafafa]"
          @click="router.push(`/app/dev/issues/${issue.identifier}`)"
        >
          <span class="w-14 shrink-0 text-xs text-[#626f86]">{{ issue.identifier }}</span>
          <DevAppTicketMark :show="issue.source === 'app'" />
          <span class="min-w-0 flex-1 truncate">{{ issue.title }}</span>
          <span class="hidden text-xs text-[#626f86] sm:inline">{{ DEV_PRIORITY_LABELS[issue.priority] }}</span>
          <span class="w-24 shrink-0 text-xs text-[#5c616b]">{{ DEV_STATUS_LABELS[issue.status] }}</span>
          <span class="hidden w-28 truncate text-xs text-[#626f86] md:inline">{{ memberName(issue.assigneeId) }}</span>
        </button>
      </div>
      <p v-else class="rounded-xl border border-dashed border-[#091e4229] bg-white px-3 py-3 text-xs text-[#626f86]">Nada en esta sección.</p>
    </section>

    <section>
      <div class="mb-2 flex items-baseline gap-2">
        <h2 class="text-sm font-semibold">Proyectos por terminar</h2>
        <span class="text-xs text-[#626f86]">{{ projectsClosing.length }}</span>
      </div>
      <p class="mb-2 text-xs text-[#626f86]">Proyectos activos con 70% o más, o con todos los issues hechos y listos para cerrar.</p>
      <article
        v-for="item in projectsClosing"
        :key="item.project.id"
        class="mb-2 rounded-xl border border-[#091e4229] bg-white p-4"
      >
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="font-medium">{{ item.project.name }}</h3>
          <span class="text-xs text-[#626f86]">{{ item.done }}/{{ item.total }} · {{ item.percent }}%</span>
          <button
            v-if="item.open === 0"
            type="button"
            class="ml-auto text-sm text-[#2d7eb8]"
            @click="dev.setProjectStatus(item.project.id, 'completed')"
          >
            Marcar proyecto como terminado
          </button>
          <button
            v-else
            type="button"
            class="ml-auto text-sm text-[#2d7eb8]"
            @click="router.push('/app/dev/apps')"
          >
            Ver proyecto
          </button>
        </div>
        <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eeeef0]">
          <div class="h-full rounded-full bg-[#2d7eb8]" :style="{ width: `${item.percent}%` }" />
        </div>
      </article>
      <p v-if="!projectsClosing.length" class="rounded-xl border border-dashed border-[#091e4229] bg-white px-3 py-3 text-xs text-[#626f86]">
        Ningún proyecto está cerca de cerrarse.
      </p>
    </section>
  </div>
</template>

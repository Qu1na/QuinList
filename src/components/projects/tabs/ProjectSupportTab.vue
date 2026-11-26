<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CheckCircle2, Inbox, LifeBuoy, Loader2, Timer } from '@lucide/vue'
import { useProjectsStore } from '@/stores/projects'
import ProjectWidgetPanel from '@/components/projects/shared/ProjectWidgetPanel.vue'
import {
  WidgetTableMissingError,
  loadWidgetTickets,
  subscribeWidgetTickets,
  type ProjectWidget,
  type WidgetTicket,
} from '@/services/projectWidgets'
import type { ProjectTaskStatus } from '@/types/projects'
import { formatInstantDateTime } from '@/utils/datetime'

const props = defineProps<{ projectId: string }>()

const route = useRoute()
const router = useRouter()
const projectsStore = useProjectsStore()

const tickets = ref<WidgetTicket[]>([])
const widgets = ref<ProjectWidget[]>([])
const loading = ref(true)
const error = ref('')
const filter = ref<'all' | 'open' | 'done'>('all')
const widgetFilter = ref<string>('')
let unsubscribe: (() => void) | null = null

const STATUS: Record<ProjectTaskStatus | 'closed', { label: string; cls: string }> = {
  todo: { label: 'Por atender', cls: 'bg-[#e9f2ff] text-[#0c66e4]' },
  in_progress: { label: 'En proceso', cls: 'bg-[#fff7d6] text-[#a54800]' },
  review: { label: 'En revisión', cls: 'bg-[#f3f0ff] text-[#6e5dc6]' },
  blocked: { label: 'En espera', cls: 'bg-[#ffeceb] text-[#c9372c]' },
  done: { label: 'Resuelto', cls: 'bg-[#dcfff1] text-[#1f845a]' },
  closed: { label: 'Tarea eliminada', cls: 'bg-[#f1f2f4] text-[#626f86]' },
}

/** El estado vive en la tarea: se actualiza en vivo con el realtime del store. */
function statusOf(ticket: WidgetTicket): ProjectTaskStatus | 'closed' {
  const task = projectsStore.tasks.find((t) => t.id === ticket.taskId)
  return task ? task.status : 'closed'
}

const widgetNames = computed(() => new Map(widgets.value.map((w) => [w.id, w.name])))

const ticketCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const t of tickets.value) counts[t.widgetId] = (counts[t.widgetId] ?? 0) + 1
  return counts
})

const stats = computed(() => {
  let open = 0
  let done = 0
  for (const t of tickets.value) {
    if (statusOf(t) === 'done') done++
    else if (statusOf(t) !== 'closed') open++
  }
  return { total: tickets.value.length, open, done, widgets: widgets.value.length }
})

const visibleTickets = computed(() =>
  tickets.value.filter((t) => {
    if (widgetFilter.value && t.widgetId !== widgetFilter.value) return false
    const s = statusOf(t)
    if (filter.value === 'open') return s !== 'done' && s !== 'closed'
    if (filter.value === 'done') return s === 'done'
    return true
  }),
)

async function loadTickets() {
  loading.value = true
  error.value = ''
  try {
    tickets.value = await loadWidgetTickets(props.projectId)
  } catch (err) {
    error.value =
      err instanceof WidgetTableMissingError
        ? 'Falta ejecutar docs/migration-support-widget.sql en MatuDB.'
        : err instanceof Error
          ? err.message
          : 'No se pudieron cargar los tickets'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadTickets()
  unsubscribe = subscribeWidgetTickets(props.projectId, (event, ticket) => {
    const idx = tickets.value.findIndex((t) => t.id === ticket.id)
    if (event === 'DELETE') {
      if (idx !== -1) tickets.value.splice(idx, 1)
    } else if (idx === -1) {
      tickets.value.unshift(ticket)
    } else {
      tickets.value[idx] = ticket
    }
  })
})

onUnmounted(() => unsubscribe?.())

function openTask(ticket: WidgetTicket) {
  if (statusOf(ticket) === 'closed') return
  void router.replace({ query: { ...route.query, tab: 'tasks', task: ticket.taskId } })
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h2 class="project-page-title flex items-center gap-2">
        <LifeBuoy :size="22" class="text-[#0c66e4]" /> Widgets de soporte
      </h2>
      <p class="project-page-sub">
        Tickets que tus clientes envían desde su software. Cada uno llega también como tarea en
        <strong>Tareas</strong>, donde lo gestionas.
      </p>
    </div>

    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="project-card">
        <span class="text-xs font-semibold uppercase tracking-wide text-[#626f86]">Widgets</span>
        <p class="mt-1 text-2xl font-bold text-[#172b4d]">{{ stats.widgets }}</p>
      </div>
      <div class="project-card">
        <span class="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#626f86]">
          <Inbox :size="14" /> Tickets recibidos
        </span>
        <p class="mt-1 text-2xl font-bold text-[#172b4d]">{{ stats.total }}</p>
      </div>
      <div class="project-card">
        <span class="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#a54800]">
          <Timer :size="14" /> Abiertos
        </span>
        <p class="mt-1 text-2xl font-bold text-[#172b4d]">{{ stats.open }}</p>
      </div>
      <div class="project-card">
        <span class="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#1f845a]">
          <CheckCircle2 :size="14" /> Resueltos
        </span>
        <p class="mt-1 text-2xl font-bold text-[#172b4d]">{{ stats.done }}</p>
      </div>
    </div>

    <div class="project-card project-card--lg">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-base font-semibold text-[#172b4d]">Tickets recibidos</h3>
        <div class="flex flex-wrap items-center gap-2">
          <select v-if="widgets.length > 1" v-model="widgetFilter" class="ql-input !w-auto text-sm">
            <option value="">Todos los widgets</option>
            <option v-for="w in widgets" :key="w.id" :value="w.id">
              {{ w.name }} ({{ ticketCounts[w.id] ?? 0 }})
            </option>
          </select>
          <div class="inline-flex overflow-hidden rounded-lg border border-[#dcdfe4] text-sm">
            <button
              v-for="opt in [
                { v: 'all', l: 'Todos' },
                { v: 'open', l: 'Abiertos' },
                { v: 'done', l: 'Resueltos' },
              ] as const"
              :key="opt.v"
              type="button"
              class="px-3 py-1.5 font-medium"
              :class="filter === opt.v ? 'bg-[#0c66e4] text-white' : 'text-[#44546f] hover:bg-[#f1f2f4]'"
              @click="filter = opt.v"
            >
              {{ opt.l }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="loading" class="flex items-center gap-2 text-sm text-[#626f86]">
        <Loader2 :size="16" class="animate-spin" /> Cargando tickets…
      </div>
      <p v-else-if="error" class="text-sm text-red-600">{{ error }}</p>
      <p
        v-else-if="!visibleTickets.length"
        class="rounded-lg border border-dashed border-[#dcdfe4] p-6 text-center text-sm text-[#626f86]"
      >
        {{ tickets.length ? 'No hay tickets con este filtro.' : 'Aún no han llegado tickets. Instala un widget abajo para empezar.' }}
      </p>
      <div v-else class="overflow-x-auto">
        <table class="w-full min-w-[640px] text-left text-sm">
          <thead class="text-xs uppercase tracking-wide text-[#626f86]">
            <tr class="border-b border-[#ebebed]">
              <th class="py-2 pr-3 font-semibold">Ticket</th>
              <th class="py-2 pr-3 font-semibold">Asunto</th>
              <th class="py-2 pr-3 font-semibold">Cliente</th>
              <th v-if="widgets.length > 1" class="py-2 pr-3 font-semibold">Widget</th>
              <th class="py-2 pr-3 font-semibold">Estado</th>
              <th class="py-2 font-semibold">Recibido</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="t in visibleTickets"
              :key="t.id"
              class="cursor-pointer border-b border-[#f1f2f4] hover:bg-[#f7f8f9]"
              :title="statusOf(t) === 'closed' ? 'La tarea fue eliminada' : 'Abrir la tarea'"
              @click="openTask(t)"
            >
              <td class="py-2.5 pr-3 font-mono text-xs text-[#44546f]">#{{ t.ticketNo }}</td>
              <td class="max-w-[280px] truncate py-2.5 pr-3 font-medium text-[#172b4d]">{{ t.subject }}</td>
              <td class="py-2.5 pr-3">
                <span class="block text-[#172b4d]">{{ t.requesterName }}</span>
                <span class="block text-xs text-[#626f86]">{{ t.requesterEmail }}</span>
              </td>
              <td v-if="widgets.length > 1" class="py-2.5 pr-3 text-[#44546f]">
                {{ widgetNames.get(t.widgetId) ?? '—' }}
              </td>
              <td class="py-2.5 pr-3">
                <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="STATUS[statusOf(t)].cls">
                  {{ STATUS[statusOf(t)].label }}
                </span>
              </td>
              <td class="whitespace-nowrap py-2.5 text-xs text-[#626f86]">{{ formatInstantDateTime(t.createdAt) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <ProjectWidgetPanel :project-id="projectId" :ticket-counts="ticketCounts" @changed="widgets = $event" />
  </div>
</template>

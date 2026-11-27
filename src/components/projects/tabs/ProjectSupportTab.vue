<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  CheckCircle2,
  Code2,
  ExternalLink,
  Inbox,
  LayoutTemplate,
  LifeBuoy,
  ListTodo,
  Loader2,
  Plus,
  Timer,
} from '@lucide/vue'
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

const panel = ref<InstanceType<typeof ProjectWidgetPanel> | null>(null)
const panelState = ref({ loading: true, missingTable: false, canManage: false, busy: false, error: '' })
const hasWidgets = computed(() => widgets.value.length > 0)

function createWidget() {
  void panel.value?.createWidget()
}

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
    const s = statusOf(t)
    if (s === 'done') done++
    else if (s !== 'closed') open++
  }
  return {
    total: tickets.value.length,
    open,
    done,
    widgets: widgets.value.filter((w) => w.enabled).length,
  }
})

const resolvedPct = computed(() =>
  stats.value.total ? Math.round((stats.value.done / stats.value.total) * 100) : 0,
)

const filterOptions = computed(() => [
  { v: 'all' as const, l: 'Todos', n: stats.value.total },
  { v: 'open' as const, l: 'Abiertos', n: stats.value.open },
  { v: 'done' as const, l: 'Resueltos', n: stats.value.done },
])

const visibleTickets = computed(() =>
  tickets.value.filter((t) => {
    if (widgetFilter.value && t.widgetId !== widgetFilter.value) return false
    const s = statusOf(t)
    if (filter.value === 'open') return s !== 'done' && s !== 'closed'
    if (filter.value === 'done') return s === 'done'
    return true
  }),
)

function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean).slice(0, 2)
  return parts.map((p) => p.charAt(0).toUpperCase()).join('') || '?'
}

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
  <div class="space-y-7">
    <!-- Encabezado -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 class="project-page-title">Widgets de soporte</h2>
        <p class="project-page-sub">
          Tus clientes reportan problemas desde su software y cada ticket llega como tarea a este proyecto.
        </p>
      </div>
      <button
        v-if="hasWidgets && panelState.canManage"
        type="button"
        class="ql-btn ql-btn--primary"
        :disabled="panelState.busy"
        @click="createWidget"
      >
        <Plus :size="18" /> Nuevo widget
      </button>
    </div>

    <!-- KPIs -->
    <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <div class="project-card project-kpi">
        <span class="sw-kpi-icon bg-[#e9f2ff] text-[#0c66e4]"><LifeBuoy :size="18" /></span>
        <p class="project-kpi__value">{{ stats.widgets }}</p>
        <p class="project-kpi__label">Widgets activos</p>
      </div>
      <div class="project-card project-kpi">
        <span class="sw-kpi-icon bg-[#f3f0ff] text-[#6e5dc6]"><Inbox :size="18" /></span>
        <p class="project-kpi__value">{{ stats.total }}</p>
        <p class="project-kpi__label">Tickets recibidos</p>
      </div>
      <div class="project-card project-kpi">
        <span class="sw-kpi-icon bg-[#fff4e5] text-[#c25100]"><Timer :size="18" /></span>
        <p class="project-kpi__value">{{ stats.open }}</p>
        <p class="project-kpi__label">Abiertos</p>
      </div>
      <div class="project-card project-kpi">
        <span class="sw-kpi-icon bg-[#dcfff1] text-[#1f845a]"><CheckCircle2 :size="18" /></span>
        <p class="project-kpi__value">
          {{ stats.done }}
          <span v-if="stats.total" class="ml-1 text-base font-semibold text-[#1f845a]">{{ resolvedPct }}%</span>
        </p>
        <p class="project-kpi__label">Resueltos</p>
        <div v-if="stats.total" class="mt-3 h-1.5 overflow-hidden rounded-full bg-[#f1f2f4]">
          <div class="h-full rounded-full bg-[#22a06b] transition-all" :style="{ width: resolvedPct + '%' }" />
        </div>
      </div>
    </div>

    <!-- Onboarding: aún no hay widgets -->
    <section v-if="!panelState.loading && !hasWidgets" class="project-card sw-hero">
      <div class="sw-hero__icon"><LifeBuoy :size="30" /></div>
      <h3 class="text-xl font-bold text-[#172b4d]">Recibe el soporte de tus clientes como tareas</h3>
      <p class="mx-auto mt-2 max-w-xl text-[0.95rem] text-[#626f86]">
        Instala un pequeño widget en el software de tu cliente. Ellos describen el problema, tú lo
        gestionas en el Kanban y ellos siguen el estado en <strong>Mis tickets</strong>.
      </p>

      <ol class="sw-steps">
        <li>
          <span class="sw-steps__icon"><LayoutTemplate :size="18" /></span>
          <strong>1. Crea un widget</strong>
          <span>Elige diseño, color y dominios permitidos.</span>
        </li>
        <li>
          <span class="sw-steps__icon"><Code2 :size="18" /></span>
          <strong>2. Pega el código</strong>
          <span>Una línea en el sitio del cliente, con su nombre y correo.</span>
        </li>
        <li>
          <span class="sw-steps__icon"><ListTodo :size="18" /></span>
          <strong>3. Gestiona en Tareas</strong>
          <span>Cada ticket llega como tarea, con su estado en vivo.</span>
        </li>
      </ol>

      <p
        v-if="panelState.missingTable"
        class="mx-auto mt-6 max-w-lg rounded-lg bg-amber-50 p-3 text-sm text-amber-800"
      >
        Falta ejecutar <code>docs/migration-support-widget.sql</code> en MatuDB.
      </p>
      <p v-else-if="panelState.error" class="mt-6 text-sm text-red-600">{{ panelState.error }}</p>

      <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          v-if="panelState.canManage && !panelState.missingTable"
          type="button"
          class="ql-btn ql-btn--primary"
          :disabled="panelState.busy"
          @click="createWidget"
        >
          <Loader2 v-if="panelState.busy" :size="18" class="animate-spin" />
          <Plus v-else :size="18" />
          Crear mi primer widget
        </button>
        <a href="/widget/demo.html" target="_blank" rel="noopener" class="ql-btn ql-btn--ghost">
          <ExternalLink :size="16" /> Ver diseños
        </a>
      </div>
      <p v-if="!panelState.canManage" class="mt-4 text-sm text-[#626f86]">
        Pide a un administrador del proyecto que cree el widget.
      </p>
    </section>

    <!-- Tickets -->
    <section v-if="hasWidgets || tickets.length" class="project-card project-card--lg">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-base font-semibold text-[#172b4d]">Tickets recibidos</h3>
          <p class="mt-0.5 text-sm text-[#626f86]">Haz clic en un ticket para abrir su tarea.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select v-if="widgets.length > 1" v-model="widgetFilter" class="ql-input !w-auto text-sm">
            <option value="">Todos los widgets</option>
            <option v-for="w in widgets" :key="w.id" :value="w.id">
              {{ w.name }} ({{ ticketCounts[w.id] ?? 0 }})
            </option>
          </select>
          <div class="sw-seg" role="tablist">
            <button
              v-for="opt in filterOptions"
              :key="opt.v"
              type="button"
              role="tab"
              :aria-selected="filter === opt.v"
              @click="filter = opt.v"
            >
              {{ opt.l }} <span class="sw-seg__n">{{ opt.n }}</span>
            </button>
          </div>
        </div>
      </div>

      <div v-if="loading" class="flex items-center gap-2 py-6 text-sm text-[#626f86]">
        <Loader2 :size="16" class="animate-spin" /> Cargando tickets…
      </div>
      <p v-else-if="error" class="text-sm text-red-600">{{ error }}</p>
      <div v-else-if="!visibleTickets.length" class="sw-empty">
        <span class="sw-empty__icon"><Inbox :size="22" /></span>
        <p class="font-semibold text-[#172b4d]">
          {{ tickets.length ? 'No hay tickets con este filtro' : 'Todavía no llegan tickets' }}
        </p>
        <p class="text-sm text-[#626f86]">
          {{
            tickets.length
              ? 'Prueba con otro filtro.'
              : 'Cuando un cliente envíe uno desde el widget aparecerá aquí al instante.'
          }}
        </p>
      </div>
      <ul v-else class="divide-y divide-[#f1f2f4]">
        <li v-for="t in visibleTickets" :key="t.id">
          <button
            type="button"
            class="sw-ticket"
            :disabled="statusOf(t) === 'closed'"
            :title="statusOf(t) === 'closed' ? 'La tarea fue eliminada' : 'Abrir la tarea'"
            @click="openTask(t)"
          >
            <span class="sw-ticket__avatar">{{ initials(t.requesterName) }}</span>
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-2">
                <span class="truncate font-semibold text-[#172b4d]">{{ t.subject || 'Ticket de soporte' }}</span>
                <span class="shrink-0 font-mono text-xs text-[#8590a2]">#{{ t.ticketNo }}</span>
              </span>
              <span class="mt-0.5 block truncate text-sm text-[#626f86]">
                {{ t.requesterName }} · {{ t.requesterEmail }}
                <template v-if="widgets.length > 1"> · {{ widgetNames.get(t.widgetId) ?? '—' }}</template>
              </span>
            </span>
            <span class="flex shrink-0 flex-col items-end gap-1">
              <span class="rounded-full px-2.5 py-0.5 text-xs font-semibold" :class="STATUS[statusOf(t)].cls">
                {{ STATUS[statusOf(t)].label }}
              </span>
              <span class="text-xs text-[#8590a2]">{{ formatInstantDateTime(t.createdAt) }}</span>
            </span>
          </button>
        </li>
      </ul>
    </section>

    <ProjectWidgetPanel
      ref="panel"
      :project-id="projectId"
      :ticket-counts="ticketCounts"
      @changed="widgets = $event"
      @state="panelState = $event"
    />
  </div>
</template>

<style scoped>
.sw-kpi-icon {
  display: inline-grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  margin-bottom: 0.85rem;
  border-radius: 0.65rem;
}

.sw-hero {
  padding: 3rem 2rem 2.5rem;
  text-align: center;
  background:
    radial-gradient(60% 80% at 50% 0%, rgba(12, 102, 228, 0.07), transparent 70%),
    #fff;
}

.sw-hero__icon {
  display: grid;
  place-items: center;
  width: 4rem;
  height: 4rem;
  margin: 0 auto 1.1rem;
  border-radius: 1.1rem;
  background: linear-gradient(135deg, #1d7afc, #0c66e4);
  color: #fff;
  box-shadow: 0 10px 24px rgba(12, 102, 228, 0.28);
}

.sw-steps {
  display: grid;
  gap: 1rem;
  max-width: 52rem;
  margin: 2rem auto 0;
  padding: 0;
  list-style: none;
  text-align: left;
}

@media (min-width: 768px) {
  .sw-steps {
    grid-template-columns: repeat(3, 1fr);
  }
}

.sw-steps li {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 1.1rem 1.15rem;
  border: 1px solid #ebecf0;
  border-radius: 0.9rem;
  background: #fafbfc;
  font-size: 0.875rem;
  color: #626f86;
}

.sw-steps strong {
  color: #172b4d;
  font-size: 0.95rem;
}

.sw-steps__icon {
  display: inline-grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  margin-bottom: 0.35rem;
  border-radius: 0.55rem;
  background: #e9f2ff;
  color: #0c66e4;
}

.sw-seg {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 0.65rem;
  background: #f1f2f4;
}

.sw-seg button {
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  padding: 0.35rem 0.75rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: #44546f;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.sw-seg button[aria-selected='true'] {
  background: #fff;
  color: #0c66e4;
  box-shadow: 0 1px 2px rgba(9, 30, 66, 0.12);
}

.sw-seg__n {
  margin-left: 0.2rem;
  font-weight: 500;
  color: #8590a2;
}

.sw-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
  padding: 2.5rem 1rem;
  border: 1px dashed #dcdfe4;
  border-radius: 0.9rem;
  text-align: center;
}

.sw-empty__icon {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  margin-bottom: 0.4rem;
  border-radius: 999px;
  background: #f1f2f4;
  color: #626f86;
}

.sw-ticket {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.9rem;
  padding: 0.85rem 0.6rem;
  border: 0;
  border-radius: 0.7rem;
  background: transparent;
  text-align: left;
  transition: background 0.15s ease;
}

.sw-ticket:hover:not(:disabled) {
  background: #f7f8f9;
}

.sw-ticket:disabled {
  opacity: 0.6;
  cursor: default;
}

.sw-ticket__avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 999px;
  background: #e9f2ff;
  color: #0c66e4;
  font-size: 0.8rem;
  font-weight: 700;
}
</style>

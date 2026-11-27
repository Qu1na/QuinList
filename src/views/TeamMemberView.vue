<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  Loader2,
  MonitorSmartphone,
  Settings2,
  Timer,
} from '@lucide/vue'
import AccountShell from '@/components/layout/AccountShell.vue'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useQuinListStore } from '@/stores/quinlist'
import { loadProfilesByIds } from '@/services/boardShare'
import { loadUserSessions, type UserSession } from '@/services/sessionTracking'
import { roleLabel, canManageMembers } from '@/utils/permissions'
import { formatActivityLine } from '@/utils/activityFormat'
import { formatInstantDateTime, formatRelativeTime, isCalendarOverdue } from '@/utils/datetime'
import { isMatuConfigured } from '@/lib/matu'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const projectsStore = useProjectsStore()
const store = useQuinListStore()

const userId = computed(() => String(route.params.userId ?? ''))
const user = computed(() => auth.getUserById(userId.value))
const sessions = ref<UserSession[]>([])
const loadingSessions = ref(true)

const wsMember = computed(() => store.currentWorkspace?.members.find((m) => m.userId === userId.value) ?? null)
const actorCanManage = computed(() => canManageMembers(store.getUserRole(store.currentWorkspaceId)))

async function load() {
  loadingSessions.value = true
  try {
    if (!user.value && isMatuConfigured()) {
      const profiles = await loadProfilesByIds([userId.value])
      for (const p of profiles) auth.addUser(p)
    }
    sessions.value = await loadUserSessions(userId.value, 30)
  } finally {
    loadingSessions.value = false
  }
}

onMounted(() => {
  void projectsStore.init()
  void load()
})
watch(userId, () => void load())

// ── Conexión ────────────────────────────────────────────────────────────────
const lastSeen = computed(() => sessions.value[0]?.lastSeenAt ?? user.value?.lastLoginAt ?? null)
const isOnline = computed(() => Boolean(lastSeen.value && Date.now() - new Date(lastSeen.value).getTime() < 3 * 60_000))
const totalMinutes = computed(() => sessions.value.reduce((sum, s) => sum + s.minutes, 0))

function hoursLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

/** Minutos conectados por día (últimos 14 días). */
const daily = computed(() => {
  const days: Array<{ key: string; label: string; minutes: number }> = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000)
    const key = d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
    days.push({ key, label: d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric' }), minutes: 0 })
  }
  const byKey = new Map(days.map((d) => [d.key, d]))
  for (const s of sessions.value) {
    const key = new Date(s.startedAt).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
    const day = byKey.get(key)
    if (day) day.minutes += s.minutes
  }
  return days
})
const maxDaily = computed(() => Math.max(60, ...daily.value.map((d) => d.minutes)))

// ── Trabajo en proyectos ────────────────────────────────────────────────────
const myProjects = computed(() =>
  projectsStore.projects
    .filter((p) => projectsStore.members.some((m) => m.projectId === p.id && m.userId === userId.value))
    .map((p) => ({
      project: p,
      role: projectsStore.members.find((m) => m.projectId === p.id && m.userId === userId.value)?.role ?? 'member',
    })),
)

const assigned = computed(() =>
  projectsStore.tasks
    .filter((t) => t.assigneeIds.includes(userId.value))
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9')),
)
const openTasks = computed(() => assigned.value.filter((t) => t.status !== 'done'))
const doneTasks = computed(() => assigned.value.filter((t) => t.status === 'done'))
const overdueTasks = computed(() => openTasks.value.filter((t) => t.dueDate && isCalendarOverdue(t.dueDate)))
const loggedMinutes = computed(() =>
  projectsStore.timeEntries.filter((e) => e.userId === userId.value).reduce((s, e) => s + e.minutes, 0),
)

const created = computed(() => ({
  tasks: projectsStore.tasks.filter((t) => t.createdBy === userId.value).length,
  milestones: projectsStore.milestones.filter((m) => m.createdBy === userId.value).length,
  deliverables: projectsStore.deliverables.filter((d) => d.createdBy === userId.value).length,
  documents: projectsStore.documents.filter((d) => d.createdBy === userId.value).length,
  comments: projectsStore.taskComments.filter((c) => c.userId === userId.value).length,
}))

const activities = computed(() =>
  projectsStore.activities
    .filter((a) => a.userId === userId.value)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 25),
)

function projectName(id: string) {
  return projectsStore.getProject(id)?.name ?? 'Proyecto'
}

function openTask(projectId: string, taskId: string) {
  void router.push({ path: `/app/projects/${projectId}`, query: { tab: 'tasks', task: taskId } })
}

const STATUS_LABEL: Record<string, string> = {
  todo: 'Por hacer',
  in_progress: 'En progreso',
  review: 'En revisión',
  done: 'Completada',
  blocked: 'Bloqueada',
}
</script>

<template>
  <AccountShell>
    <button type="button" class="mb-4 inline-flex items-center gap-1.5 text-sm text-[#44546f] hover:text-[#0c66e4]" @click="router.push({ name: 'team' })">
      <ArrowLeft :size="16" /> Equipo
    </button>

    <!-- Encabezado -->
    <section class="tm-hero">
      <div class="tm-avatar">{{ user?.initials ?? '?' }}</div>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="truncate text-2xl font-bold text-[#172b4d]">{{ user?.name ?? 'Usuario' }}</h1>
          <span v-if="wsMember" class="rounded-full bg-[#e9f2ff] px-2.5 py-0.5 text-xs font-semibold text-[#0c66e4]">
            {{ roleLabel(wsMember.role) }}
          </span>
          <span
            class="flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
            :class="isOnline ? 'bg-[#dcfff1] text-[#1f845a]' : 'bg-[#f1f2f4] text-[#626f86]'"
          >
            <span class="h-2 w-2 rounded-full" :class="isOnline ? 'bg-[#22a06b]' : 'bg-[#8590a2]'" />
            {{ isOnline ? 'En línea' : lastSeen ? `Visto ${formatRelativeTime(lastSeen)}` : 'Sin conexiones registradas' }}
          </span>
        </div>
        <p class="mt-1 text-sm text-[#626f86]">
          {{ user?.email }}
          <template v-if="wsMember?.joinedAt"> · En el equipo desde {{ wsMember.joinedAt }}</template>
        </p>
      </div>
      <button
        v-if="actorCanManage && userId !== auth.currentUserId"
        type="button"
        class="ql-btn ql-btn--ghost"
        @click="router.push({ name: 'team', query: { manage: userId } })"
      >
        <Settings2 :size="16" /> Gestionar acceso
      </button>
    </section>

    <!-- KPIs -->
    <div class="tm-kpis">
      <div class="tm-kpi"><span class="tm-kpi__icon bg-[#e9f2ff] text-[#0c66e4]"><MonitorSmartphone :size="17" /></span><p class="tm-kpi__v">{{ hoursLabel(totalMinutes) }}</p><p class="tm-kpi__l">Conectado (30 días)</p></div>
      <div class="tm-kpi"><span class="tm-kpi__icon bg-[#f3f0ff] text-[#6e5dc6]"><Clock :size="17" /></span><p class="tm-kpi__v">{{ sessions.length }}</p><p class="tm-kpi__l">Sesiones (30 días)</p></div>
      <div class="tm-kpi"><span class="tm-kpi__icon bg-[#fff4e5] text-[#c25100]"><ListTodo :size="17" /></span><p class="tm-kpi__v">{{ openTasks.length }}</p><p class="tm-kpi__l">Tareas abiertas<span v-if="overdueTasks.length" class="text-[#c9372c]"> · {{ overdueTasks.length }} vencidas</span></p></div>
      <div class="tm-kpi"><span class="tm-kpi__icon bg-[#dcfff1] text-[#1f845a]"><CheckCircle2 :size="17" /></span><p class="tm-kpi__v">{{ doneTasks.length }}</p><p class="tm-kpi__l">Tareas completadas</p></div>
      <div class="tm-kpi"><span class="tm-kpi__icon bg-[#fef0ec] text-[#f4845f]"><Timer :size="17" /></span><p class="tm-kpi__v">{{ hoursLabel(loggedMinutes) }}</p><p class="tm-kpi__l">Tiempo registrado</p></div>
      <div class="tm-kpi"><span class="tm-kpi__icon bg-[#eef6fc] text-[#2d7eb8]"><Activity :size="17" /></span><p class="tm-kpi__v">{{ activities.length }}</p><p class="tm-kpi__l">Acciones recientes</p></div>
    </div>

    <div class="grid gap-5 lg:grid-cols-3">
      <!-- Conexión diaria -->
      <section class="tm-card lg:col-span-2">
        <h2 class="tm-card__title">Tiempo conectado por día</h2>
        <div v-if="loadingSessions" class="flex items-center gap-2 py-8 text-sm text-[#626f86]"><Loader2 :size="16" class="animate-spin" /> Cargando…</div>
        <div v-else class="tm-bars">
          <div v-for="d in daily" :key="d.key" class="tm-bar" :title="`${d.label}: ${hoursLabel(d.minutes)}`">
            <div class="tm-bar__fill" :style="{ height: `${Math.max(2, (d.minutes / maxDaily) * 100)}%` }" />
            <span class="tm-bar__label">{{ d.label }}</span>
          </div>
        </div>
        <h3 class="mb-2 mt-5 text-sm font-semibold text-[#172b4d]">Últimas sesiones</h3>
        <ul class="divide-y divide-[#f1f2f4] text-sm">
          <li v-for="s in sessions.slice(0, 6)" :key="s.id" class="flex justify-between py-2">
            <span class="text-[#44546f]">{{ formatInstantDateTime(s.startedAt) }}</span>
            <span class="font-medium text-[#172b4d]">{{ hoursLabel(s.minutes) }}</span>
          </li>
          <li v-if="!sessions.length && !loadingSessions" class="py-3 text-[#8590a2]">Aún no hay sesiones registradas.</li>
        </ul>
      </section>

      <!-- Lo que ha creado -->
      <section class="tm-card">
        <h2 class="tm-card__title">Aportes</h2>
        <ul class="space-y-2.5 text-sm">
          <li class="flex justify-between"><span class="text-[#44546f]">Tareas creadas</span><strong>{{ created.tasks }}</strong></li>
          <li class="flex justify-between"><span class="text-[#44546f]">Hitos creados</span><strong>{{ created.milestones }}</strong></li>
          <li class="flex justify-between"><span class="text-[#44546f]">Entregables</span><strong>{{ created.deliverables }}</strong></li>
          <li class="flex justify-between"><span class="text-[#44546f]">Documentos</span><strong>{{ created.documents }}</strong></li>
          <li class="flex justify-between"><span class="text-[#44546f]">Comentarios</span><strong>{{ created.comments }}</strong></li>
        </ul>
        <h2 class="tm-card__title mt-6">Proyectos ({{ myProjects.length }})</h2>
        <ul class="space-y-2 text-sm">
          <li v-for="p in myProjects" :key="p.project.id">
            <RouterLink :to="`/app/projects/${p.project.id}`" class="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[#f7f8f9]">
              <FolderKanban :size="15" class="text-[#0c66e4]" />
              <span class="min-w-0 flex-1 truncate text-[#172b4d]">{{ p.project.name }}</span>
              <span class="text-xs text-[#8590a2]">{{ roleLabel(p.role) }}</span>
            </RouterLink>
          </li>
          <li v-if="!myProjects.length" class="text-[#8590a2]">Sin proyectos asignados.</li>
        </ul>
      </section>

      <!-- Tareas asignadas -->
      <section class="tm-card lg:col-span-2">
        <h2 class="tm-card__title">Tareas asignadas ({{ assigned.length }})</h2>
        <ul class="divide-y divide-[#f1f2f4]">
          <li v-for="t in assigned.slice(0, 15)" :key="t.id">
            <button type="button" class="flex w-full items-center gap-3 py-2.5 text-left text-sm hover:bg-[#fafbfc]" @click="openTask(t.projectId, t.id)">
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-[#172b4d]">{{ t.title }}</span>
                <span class="text-xs text-[#8590a2]">{{ projectName(t.projectId) }}<template v-if="t.dueDate"> · vence {{ t.dueDate }}</template></span>
              </span>
              <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="t.status === 'done' ? 'bg-[#dcfff1] text-[#1f845a]' : t.dueDate && isCalendarOverdue(t.dueDate) ? 'bg-[#ffeceb] text-[#c9372c]' : 'bg-[#f1f2f4] text-[#44546f]'">
                {{ STATUS_LABEL[t.status] ?? t.status }}
              </span>
            </button>
          </li>
          <li v-if="!assigned.length" class="py-3 text-sm text-[#8590a2]">No tiene tareas asignadas.</li>
        </ul>
      </section>

      <!-- Actividad -->
      <section class="tm-card">
        <h2 class="tm-card__title">Actividad reciente</h2>
        <ol class="space-y-3 text-sm">
          <li v-for="a in activities" :key="a.id" class="border-l-2 border-[#dcdfe4] pl-3">
            <p class="text-[#172b4d]">{{ formatActivityLine(a, user?.name ?? 'Usuario') }}</p>
            <p class="text-xs text-[#8590a2]">{{ projectName(a.projectId) }} · {{ formatRelativeTime(a.createdAt) }}</p>
          </li>
          <li v-if="!activities.length" class="text-[#8590a2]">Sin actividad registrada.</li>
        </ol>
      </section>
    </div>
  </AccountShell>
</template>

<style scoped>
.tm-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.25rem;
  padding: 1.25rem 1.4rem;
  border: 1px solid rgba(0, 0, 0, 0.06);
  border-radius: 1.1rem;
  background: #fff;
}

.tm-avatar {
  display: grid;
  place-items: center;
  width: 3.75rem;
  height: 3.75rem;
  flex: none;
  border-radius: 999px;
  background: linear-gradient(135deg, #6554c0, #0c66e4);
  font-size: 1.2rem;
  font-weight: 700;
  color: #fff;
}

.tm-kpis {
  display: grid;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
}

.tm-kpi,
.tm-card {
  border: 1px solid rgba(0, 0, 0, 0.06);
  border-radius: 1rem;
  background: #fff;
  padding: 1rem 1.1rem;
}

.tm-kpi__icon {
  display: inline-grid;
  place-items: center;
  width: 2.1rem;
  height: 2.1rem;
  margin-bottom: 0.6rem;
  border-radius: 0.6rem;
}

.tm-kpi__v {
  font-size: 1.35rem;
  font-weight: 800;
  color: #172b4d;
}

.tm-kpi__l {
  overflow: hidden;
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: #626f86;
}

.tm-card__title {
  margin-bottom: 0.85rem;
  font-size: 0.95rem;
  font-weight: 700;
  color: #172b4d;
}

.tm-bars {
  display: flex;
  height: 9rem;
  align-items: flex-end;
  gap: 0.35rem;
}

.tm-bar {
  display: flex;
  height: 100%;
  flex: 1;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 0.3rem;
}

.tm-bar__fill {
  width: 100%;
  max-width: 1.6rem;
  border-radius: 0.35rem 0.35rem 0.15rem 0.15rem;
  background: linear-gradient(180deg, #579dff, #0c66e4);
}

.tm-bar__label {
  font-size: 0.62rem;
  white-space: nowrap;
  color: #8590a2;
}
</style>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Inbox,
  CircleUser,
  ListTodo,
  RefreshCw,
  FolderKanban,
  Plug,
  Bot,
  BarChart3,
  Search,
  Plus,
  LayoutGrid,
  Columns3,
  StickyNote,
  Boxes,
  Zap,
} from '@lucide/vue'
import DevAppSwitcher from '@/components/dev/DevAppSwitcher.vue'
import DesktopContextMenu from '@/components/workspace/DesktopContextMenu.vue'
import type { DesktopMenuItem } from '@/components/workspace/DesktopContextMenu.vue'
import { useDevStore } from '@/stores/dev'
import { useWorkModeStore } from '@/stores/workMode'
import { useAuthStore } from '@/stores/auth'
import { useQuinListStore } from '@/stores/quinlist'
import { DEV_PRIORITY_LABELS, DEV_STATUS_LABELS, type DevIssueStatus, type DevPriority } from '@/types/dev'

const dev = useDevStore()
const workMode = useWorkModeStore()
const auth = useAuthStore()
const quinlist = useQuinListStore()
const route = useRoute()
const router = useRouter()

const paletteOpen = ref(false)
const paletteQuery = ref('')
const createOpen = ref(false)
const newTitle = ref('')
const newPriority = ref<DevPriority>('medium')
const newApplicationId = ref('')
const newProjectId = ref('')
const contextMenu = ref<{ x: number; y: number } | null>(null)

const nav = [
  { to: '/app/dev', label: 'Bandeja', icon: Inbox, exact: true },
  { to: '/app/dev/mine', label: 'Mis issues', icon: CircleUser },
  { to: '/app/dev/issues', label: 'Issues', icon: ListTodo },
  { to: '/app/dev/apps', label: 'Aplicaciones', icon: Boxes },
  { to: '/app/dev/boards', label: 'Tableros', icon: Columns3 },
  { to: '/app/dev/notes', label: 'Bitácora', icon: StickyNote },
  { to: '/app/dev/cycles', label: 'Ciclos', icon: RefreshCw },
  { to: '/app/dev/projects', label: 'Proyectos', icon: FolderKanban },
  { to: '/app/dev/automations', label: 'Automatizar', icon: Zap },
  { to: '/app/dev/connections', label: 'Conexiones', icon: Plug },
  { to: '/app/dev/agents', label: 'Agentes', icon: Bot },
  { to: '/app/dev/summary', label: 'Resumen', icon: BarChart3 },
]

const contextMenuItems: DesktopMenuItem[] = [
  { id: 'new-issue', label: 'Nuevo issue', icon: Plus },
  { id: 'new-note', label: 'Nueva nota', icon: StickyNote },
  { id: 'apps', label: 'Aplicaciones', icon: Boxes },
  { id: 'boards', label: 'Tableros', icon: Columns3 },
]

const paletteResults = computed(() => {
  const q = paletteQuery.value.trim().toLowerCase()
  const items = [
    ...nav.map((item) => ({ id: item.to, label: item.label, hint: 'Ir', to: item.to })),
    ...dev.workspaceIssues.slice(0, 40).map((issue) => ({
      id: issue.id,
      label: `${issue.identifier} ${issue.title}`,
      hint: DEV_STATUS_LABELS[issue.status],
      to: `/app/dev/issues/${issue.identifier}`,
    })),
  ]
  if (!q) return items.slice(0, 8)
  return items.filter((item) => item.label.toLowerCase().includes(q)).slice(0, 10)
})

function isActive(to: string, exact = false) {
  if (exact) return route.path === to
  return route.path === to || route.path.startsWith(`${to}/`)
}

async function createIssue() {
  const issue = await dev.createIssue({
    title: newTitle.value,
    priority: newPriority.value,
    status: 'todo',
    applicationId: newApplicationId.value || dev.activeApplicationId,
    projectId: newProjectId.value || null,
  })
  if (!issue) return
  newTitle.value = ''
  createOpen.value = false
  await router.push(`/app/dev/issues/${issue.identifier}`)
}

function openCreate() {
  newApplicationId.value = dev.activeApplicationId ?? ''
  newProjectId.value = ''
  createOpen.value = true
}

function onKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    paletteOpen.value = !paletteOpen.value
    paletteQuery.value = ''
    return
  }
  if (e.key === 'Escape') {
    paletteOpen.value = false
    createOpen.value = false
    return
  }
  if (typing) return
  if (e.key.toLowerCase() === 'c') {
    e.preventDefault()
    openCreate()
  }
}

onMounted(() => {
  void dev.init()
  window.addEventListener('keydown', onKey)
})
watch(
  () => quinlist.currentWorkspaceId,
  () => {
    void dev.init(true)
  },
)
onUnmounted(() => window.removeEventListener('keydown', onKey))

async function openClassic() {
  await workMode.choose('classic')
  await router.push('/app')
}

function onContextMenu(e: MouseEvent) {
  e.preventDefault()
  contextMenu.value = {
    x: Math.min(e.clientX, window.innerWidth - 220),
    y: Math.min(e.clientY, window.innerHeight - 180),
  }
}

async function onContextMenuSelect(id: string) {
  contextMenu.value = null
  if (id === 'new-issue') openCreate()
  else if (id === 'new-note') await router.push('/app/dev/notes')
  else if (id === 'apps') await router.push('/app/dev/apps')
  else if (id === 'boards') await router.push('/app/dev/boards')
}
</script>

<template>
  <div class="flex h-full min-h-0 overflow-hidden bg-[#f5f5f7] text-[#172b4d]" @contextmenu="onContextMenu" @click="contextMenu = null">
    <aside class="flex w-56 shrink-0 flex-col overflow-y-auto border-r border-[#091e4214] bg-white px-3 py-4">
      <div class="mb-4 px-2">
        <p class="text-[11px] font-semibold tracking-wide text-[#2d7eb8] uppercase">Desarrollo</p>
        <p class="truncate text-sm font-semibold text-[#172b4d]">{{ dev.team?.name ?? 'Equipo' }}</p>
        <p class="text-xs text-[#626f86]">{{ auth.currentUser?.name }}</p>
      </div>
      <DevAppSwitcher />
      <nav class="flex flex-1 flex-col gap-0.5">
        <RouterLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm"
          :class="isActive(item.to, item.exact) ? 'bg-[#eef6fc] font-medium text-[#172b4d]' : 'text-[#44546f] hover:bg-[#091e420a]'"
        >
          <component :is="item.icon" :size="15" />
          {{ item.label }}
        </RouterLink>
      </nav>
      <button type="button" class="mt-3 flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-[#44546f] hover:bg-[#091e420a]" @click="openClassic">
        <LayoutGrid :size="15" />
        Proyectos y tableros
      </button>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <header class="flex h-12 shrink-0 items-center gap-3 border-b border-[#091e4214] bg-white px-4">
        <button type="button" class="flex items-center gap-2 rounded-lg border border-[#091e4229] px-2.5 py-1 text-sm text-[#44546f]" @click="paletteOpen = true">
          <Search :size="14" />
          Buscar o ir
          <kbd class="rounded bg-[#f4f5f7] px-1.5 text-[10px]">Ctrl K</kbd>
        </button>
        <div class="flex-1" />
        <span class="hidden text-xs text-[#626f86] sm:inline">{{ dev.progress.percent }}% · {{ dev.progress.done }}/{{ dev.progress.total }}</span>
        <button type="button" class="btn-brand" @click="openCreate">
          <Plus :size="14" />
          Issue
        </button>
      </header>
      <p v-if="dev.schemaMissing" class="bg-amber-50 px-4 py-2 text-xs text-amber-800">
        Falta ejecutar docs/SQL-DESARROLLO-COMPLETO.sql en MatuDB. Mientras tanto el trabajo se guarda en este navegador.
      </p>
      <p v-if="dev.error" class="bg-red-50 px-4 py-2 text-xs text-red-700">{{ dev.error }}</p>
      <main class="min-h-0 flex-1 overflow-auto">
        <slot />
      </main>
    </div>

    <div v-if="paletteOpen" class="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-[12vh]" @click.self="paletteOpen = false">
      <div class="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl">
        <input v-model="paletteQuery" class="w-full border-b border-[#eee] px-4 py-3 text-sm outline-none" placeholder="Buscar issues o ir a una vista" autofocus />
        <button
          v-for="item in paletteResults"
          :key="item.id"
          type="button"
          class="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-[#f4f5f7]"
          @click="paletteOpen = false; router.push(item.to)"
        >
          <span>{{ item.label }}</span>
          <span class="text-xs text-[#626f86]">{{ item.hint }}</span>
        </button>
      </div>
    </div>

    <div v-if="createOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" @click.self="createOpen = false">
      <form class="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl" @submit.prevent="createIssue">
        <h2 class="text-base font-semibold">Nuevo issue</h2>
        <input v-model="newTitle" class="mt-3 w-full rounded-md border border-[#091e4229] px-3 py-2 text-sm outline-none" placeholder="Qué hay que hacer" />
        <select v-model="newPriority" class="mt-3 w-full rounded-lg border border-[#091e4229] px-3 py-2 text-sm">
          <option v-for="(label, key) in DEV_PRIORITY_LABELS" :key="key" :value="key">{{ label }}</option>
        </select>
        <select v-model="newApplicationId" class="mt-3 w-full rounded-lg border border-[#091e4229] px-3 py-2 text-sm">
          <option value="">Sin aplicación</option>
          <option v-for="application in dev.applications" :key="application.id" :value="application.id">{{ application.name }}</option>
        </select>
        <select v-model="newProjectId" class="mt-3 w-full rounded-lg border border-[#091e4229] px-3 py-2 text-sm">
          <option value="">Sin proyecto</option>
          <option v-for="project in dev.projects" :key="project.id" :value="project.id">{{ project.name }}</option>
        </select>
        <div class="mt-4 flex justify-end gap-2">
          <button type="button" class="px-3 py-1.5 text-sm" @click="createOpen = false">Cancelar</button>
          <button type="submit" class="btn-brand">Crear</button>
        </div>
      </form>
    </div>

    <DesktopContextMenu
      v-if="contextMenu"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :items="contextMenuItems"
      @select="onContextMenuSelect"
      @close="contextMenu = null"
    />
  </div>
</template>

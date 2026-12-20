<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowLeftRight, Check, LayoutGrid, Settings2 } from '@lucide/vue'
import { useDevStore } from '@/stores/dev'
import type { DevApplication } from '@/types/dev'

const dev = useDevStore()
const router = useRouter()

const open = ref(false)
const buttonRef = ref<HTMLButtonElement | null>(null)
const panelStyle = ref<Record<string, string>>({})

const active = computed(() => dev.applications.find((item) => item.id === dev.activeApplicationId) ?? null)

const currentName = computed(() => active.value?.name ?? 'Todas')
const currentHint = computed(() => active.value?.repo || (active.value ? 'Sin repositorio' : 'Todo el espacio'))
const currentColor = computed(() => active.value?.color ?? '#2d7eb8')
const currentMark = computed(() => markOf(active.value?.name ?? 'Todas'))

function markOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
  return name.trim().slice(0, 2).toUpperCase() || 'QL'
}

function openCount(applicationId: string | null) {
  return dev.issues.filter((issue) => {
    if (issue.status === 'done' || issue.status === 'canceled') return false
    if (!applicationId) return true
    return issue.applicationId === applicationId
  }).length
}

function placePanel() {
  const button = buttonRef.value
  if (!button) return
  const rect = button.getBoundingClientRect()
  const width = 280
  const left = Math.min(rect.left, window.innerWidth - width - 12)
  const top = Math.min(rect.bottom + 8, window.innerHeight - 360)
  panelStyle.value = {
    top: `${Math.max(12, top)}px`,
    left: `${Math.max(12, left)}px`,
    width: `${width}px`,
  }
}

async function toggle() {
  open.value = !open.value
  if (!open.value) return
  await nextTick()
  placePanel()
}

function close() {
  open.value = false
}

function choose(id: string | null) {
  dev.setActiveApplication(id)
  close()
}

async function manage() {
  close()
  await router.push('/app/dev/apps')
}

function onDocPointer(event: MouseEvent) {
  if (!open.value) return
  const target = event.target as Node | null
  if (buttonRef.value?.contains(target)) return
  const panel = document.getElementById('dev-app-switcher-panel')
  if (panel?.contains(target)) return
  close()
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') close()
}

function onResize() {
  if (open.value) placePanel()
}

onMounted(() => {
  window.addEventListener('mousedown', onDocPointer)
  window.addEventListener('keydown', onKey)
  window.addEventListener('resize', onResize)
})

onUnmounted(() => {
  window.removeEventListener('mousedown', onDocPointer)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', onResize)
})

function appMeta(application: DevApplication) {
  return application.repo || application.description || 'Sin repositorio'
}
</script>

<template>
  <div class="mb-3 px-1">
    <button
      ref="buttonRef"
      type="button"
      class="flex w-full items-center gap-2.5 rounded-2xl border border-[#d6e8f6] bg-[#eef6fc] px-2.5 py-2 text-left shadow-[0_1px_0_rgba(23,43,77,0.04)] transition hover:border-[#5bbce4] hover:bg-[#e4f3fb]"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click.stop="toggle"
    >
      <span
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold text-white shadow-sm"
        :style="{ background: currentColor }"
      >
        <LayoutGrid v-if="!active" :size="16" />
        <template v-else>{{ currentMark }}</template>
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate text-sm font-semibold text-[#172b4d]">{{ currentName }}</span>
        <span class="block truncate text-[11px] text-[#626f86]">{{ currentHint }}</span>
      </span>
      <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#2d7eb8] shadow-sm">
        <ArrowLeftRight :size="14" />
      </span>
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        id="dev-app-switcher-panel"
        class="fixed z-[80] overflow-hidden rounded-2xl border border-[#091e4214] bg-white shadow-[0_18px_40px_rgba(23,43,77,0.16)]"
        :style="panelStyle"
        role="listbox"
        aria-label="Cambiar aplicación"
      >
        <div class="border-b border-[#091e4214] px-3 py-2.5">
          <p class="text-[11px] font-semibold tracking-wide text-[#2d7eb8] uppercase">Cambiar aplicación</p>
          <p class="mt-0.5 text-xs text-[#626f86]">Filtra issues, bitácora y bandeja.</p>
        </div>

        <div class="max-h-72 overflow-y-auto p-1.5">
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-[#f4f7fb]"
            :class="!dev.activeApplicationId ? 'bg-[#eef6fc]' : ''"
            role="option"
            :aria-selected="!dev.activeApplicationId"
            @click="choose(null)"
          >
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2d7eb8] text-white">
              <LayoutGrid :size="16" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium text-[#172b4d]">Todas las aplicaciones</span>
              <span class="block text-[11px] text-[#626f86]">{{ openCount(null) }} issues abiertos</span>
            </span>
            <Check v-if="!dev.activeApplicationId" :size="16" class="text-[#2d7eb8]" />
          </button>

          <button
            v-for="application in dev.applications"
            :key="application.id"
            type="button"
            class="mt-0.5 flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-[#f4f7fb]"
            :class="dev.activeApplicationId === application.id ? 'bg-[#eef6fc]' : ''"
            role="option"
            :aria-selected="dev.activeApplicationId === application.id"
            @click="choose(application.id)"
          >
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold text-white"
              :style="{ background: application.color }"
            >
              {{ markOf(application.name) }}
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium text-[#172b4d]">{{ application.name }}</span>
              <span class="block truncate text-[11px] text-[#626f86]">{{ appMeta(application) }} · {{ openCount(application.id) }} abiertos</span>
            </span>
            <Check v-if="dev.activeApplicationId === application.id" :size="16" class="text-[#2d7eb8]" />
          </button>
        </div>

        <button
          type="button"
          class="flex w-full items-center gap-2 border-t border-[#091e4214] px-3 py-2.5 text-left text-sm font-medium text-[#2d7eb8] hover:bg-[#f4f7fb]"
          @click="manage"
        >
          <Settings2 :size="15" />
          Administrar aplicaciones
        </button>
      </div>
    </Teleport>
  </div>
</template>

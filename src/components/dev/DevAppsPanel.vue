<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, X } from '@lucide/vue'
import BrandIcon from '@/components/brand/BrandIcon.vue'
import DevAppMark from '@/components/dev/DevAppMark.vue'
import { isMatuConfigured } from '@/lib/matu'
import { useDevStore } from '@/stores/dev'
import type { DevApplication } from '@/types/dev'

const dev = useDevStore()
const router = useRouter()
const createOpen = ref(false)
const name = ref('')
const description = ref('')
const repo = ref('')
const fromGithub = ref(false)
const nameInput = ref<HTMLInputElement | null>(null)
const message = ref('')
const error = ref('')
const copied = ref('')
const ticketMessage = ref('')
const saving = ref(false)
const ticketUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/api/dev/tickets`
const canCreate = computed(() => Boolean(name.value.trim()) && (!fromGithub.value || Boolean(repo.value.trim())) && !saving.value)

async function openCreate() {
  createOpen.value = true
  name.value = ''
  description.value = ''
  repo.value = ''
  fromGithub.value = false
  error.value = ''
  await nextTick()
  nameInput.value?.focus()
}

function closeCreate() {
  if (saving.value) return
  createOpen.value = false
}

async function create() {
  if (!canCreate.value) return
  saving.value = true
  error.value = ''
  const application = await dev.createApplication(name.value, description.value, fromGithub.value ? repo.value : '')
  saving.value = false
  if (!application) {
    error.value = 'No se pudo crear la aplicación. Inténtalo de nuevo.'
    return
  }
  message.value = application.repo
    ? `${application.name} quedó creada y ligada a GitHub.`
    : `${application.name} quedó creada como aplicación local.`
  createOpen.value = false
}

function openCount(applicationId: string) {
  return dev.issues.filter((issue) => issue.applicationId === applicationId && issue.status !== 'done' && issue.status !== 'canceled').length
}

function ticketCount(applicationId: string) {
  return dev.issues.filter((issue) => issue.applicationId === applicationId && issue.source === 'app').length
}

async function copyKey(application: DevApplication) {
  const key = application.ticketKey || (await dev.ensureTicketKey(application.id))
  if (!key) return
  await navigator.clipboard.writeText(key)
  copied.value = application.id
  setTimeout(() => {
    if (copied.value === application.id) copied.value = ''
  }, 1500)
}

async function sendTestTicket(application: DevApplication) {
  ticketMessage.value = ''
  const key = application.ticketKey || (await dev.ensureTicketKey(application.id))
  if (!isMatuConfigured()) {
    const issue = await dev.createIssue({
      title: `Ticket de prueba de ${application.name}`,
      description: 'Ticket de prueba enviado desde la aplicación.',
      status: 'triage',
      applicationId: application.id,
      source: 'app',
    })
    ticketMessage.value = issue ? `${issue.identifier} llegó como issue desde ${application.name}.` : 'No se pudo crear el ticket de prueba.'
    return
  }
  const res = await fetch('/api/dev/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      key,
      title: `Ticket de prueba de ${application.name}`,
      message: 'Ticket de prueba enviado desde la aplicación.',
      name: 'Prueba',
    }),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    ticketMessage.value = json.error || 'No se pudo enviar el ticket.'
    return
  }
  await dev.init(true)
  ticketMessage.value = `${json.identifier} llegó como issue desde ${application.name}.`
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && createOpen.value) closeCreate()
}

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div>
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h1 class="text-xl font-semibold text-[#172b4d]">Aplicaciones</h1>
        <p class="mt-1 max-w-2xl text-sm text-[#626f86]">
          Aquí están las aplicaciones del equipo. Para ver los issues de una, cámbiala en el selector de la izquierda.
        </p>
      </div>
      <button type="button" class="btn-brand shrink-0" @click="openCreate">
        <Plus :size="16" />
        Crear aplicación
      </button>
    </div>

    <p v-if="message" class="mt-3 max-w-3xl rounded-lg bg-[#e8f6ee] px-3 py-2 text-sm text-[#1f7a4d]">{{ message }}</p>
    <p v-if="ticketMessage" class="mt-3 max-w-3xl rounded-lg bg-[#eef6fc] px-3 py-2 text-sm text-[#172b4d]">{{ ticketMessage }}</p>

    <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#626f86]">
      <span class="inline-flex items-center gap-2"><DevAppMark :size="14" /> Local, sin GitHub</span>
      <span class="inline-flex items-center gap-2"><DevAppMark repo="github" :size="14" /> Desde GitHub</span>
      <button
        type="button"
        class="ml-auto text-xs font-medium text-[#2d7eb8]"
        @click="dev.setActiveApplication(null); router.push('/app/dev/issues')"
      >
        Ver issues de todas · {{ dev.issues.length }}
      </button>
    </div>

    <div class="mt-5 grid gap-3 md:grid-cols-2">
      <article
        v-for="application in dev.applications"
        :key="application.id"
        class="rounded-xl border border-[#091e4214] bg-white p-4"
        :class="dev.activeApplicationId === application.id ? 'ring-2 ring-[#5bbce4]' : ''"
      >
        <div class="flex items-center gap-3">
          <DevAppMark :repo="application.repo" :color="application.color" />
          <div class="min-w-0">
            <h2 class="truncate font-semibold text-[#172b4d]">{{ application.name }}</h2>
            <p class="text-xs text-[#626f86]">{{ application.repo ? 'Desde GitHub' : 'Local' }}</p>
          </div>
        </div>
        <p class="mt-2 text-sm text-[#626f86]">{{ application.description || 'Sin descripción todavía.' }}</p>
        <p class="mt-2 text-xs text-[#44546f]">{{ application.repo || 'Sin repositorio' }}</p>
        <p class="mt-2 text-xs text-[#626f86]">{{ openCount(application.id) }} abiertos · {{ ticketCount(application.id) }} tickets de la app</p>
        <div class="mt-3 rounded-lg bg-[#f7f8fa] px-3 py-2">
          <p class="text-xs font-medium text-[#172b4d]">API de tickets</p>
          <p class="mt-1 text-xs text-[#626f86]">POST {{ ticketUrl }}</p>
          <p class="mt-1 break-all font-mono text-[11px] text-[#172b4d]">{{ application.ticketKey || 'Todavía no hay clave' }}</p>
          <div class="mt-2 flex flex-wrap gap-3">
            <button type="button" class="text-xs font-medium text-[#2d7eb8]" @click="copyKey(application)">
              {{ copied === application.id ? 'Clave copiada' : 'Copiar clave' }}
            </button>
            <button type="button" class="text-xs font-medium text-[#2d7eb8]" @click="sendTestTicket(application)">Enviar ticket de prueba</button>
          </div>
        </div>
      </article>
    </div>

    <p v-if="!dev.applications.length" class="mt-5 rounded-xl border border-dashed border-[#091e4229] bg-white px-4 py-10 text-center text-sm text-[#626f86]">
      Todavía no hay aplicaciones. Pulsa Crear aplicación para abrir el formulario.
    </p>

    <div
      v-if="createOpen"
      class="fixed inset-0 z-[70] flex items-center justify-center bg-[#172b4d]/40 p-4 backdrop-blur-[2px]"
      @click.self="closeCreate"
    >
      <form class="flex max-h-[min(90vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_rgba(23,43,77,0.22)]" @submit.prevent="create">
        <div class="flex items-start gap-3 border-b border-[#091e4214] px-5 py-4">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef6fc] text-[#2d7eb8]">
            <Plus :size="18" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-base font-semibold text-[#172b4d]">Crear aplicación</h2>
            <p class="mt-0.5 text-sm text-[#626f86]">Ponle nombre y di si nace en local o desde GitHub.</p>
          </div>
          <button type="button" class="rounded-lg p-1 text-[#626f86] hover:bg-[#f4f5f7]" aria-label="Cerrar" @click="closeCreate">
            <X :size="18" />
          </button>
        </div>

        <div class="space-y-3 overflow-y-auto px-5 py-4">
          <label class="block text-xs font-medium text-[#44546f]">
            Nombre
            <input
              ref="nameInput"
              v-model="name"
              class="mt-1 w-full rounded-xl border border-[#091e4229] px-3 py-2.5 text-sm outline-none focus:border-[#5bbce4]"
              placeholder="Ejemplo: App de impuestos"
            />
          </label>
          <label class="block text-xs font-medium text-[#44546f]">
            Qué se va a hacer
            <input
              v-model="description"
              class="mt-1 w-full rounded-xl border border-[#091e4229] px-3 py-2.5 text-sm outline-none focus:border-[#5bbce4]"
              placeholder="Para qué sirve esta aplicación"
            />
          </label>

          <div>
            <p class="text-xs font-medium text-[#44546f]">Origen</p>
            <div class="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                class="rounded-xl border px-3 py-3 text-left"
                :class="!fromGithub ? 'border-[#5bbce4] bg-[#eef6fc]' : 'border-[#091e4229] bg-white'"
                @click="fromGithub = false"
              >
                <DevAppMark :size="14" />
                <span class="mt-2 block text-sm font-medium text-[#172b4d]">Local</span>
                <span class="mt-0.5 block text-xs text-[#626f86]">Sin repositorio todavía</span>
              </button>
              <button
                type="button"
                class="rounded-xl border px-3 py-3 text-left"
                :class="fromGithub ? 'border-[#5bbce4] bg-[#eef6fc]' : 'border-[#091e4229] bg-white'"
                @click="fromGithub = true"
              >
                <span class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#172b4d] text-white">
                  <BrandIcon name="github" :size="16" />
                </span>
                <span class="mt-2 block text-sm font-medium text-[#172b4d]">GitHub</span>
                <span class="mt-0.5 block text-xs text-[#626f86]">Ligada a un repositorio</span>
              </button>
            </div>
          </div>

          <label v-if="fromGithub" class="block text-xs font-medium text-[#44546f]">
            Repositorio
            <input
              v-model="repo"
              class="mt-1 w-full rounded-xl border border-[#091e4229] px-3 py-2.5 text-sm outline-none focus:border-[#5bbce4]"
              placeholder="quinlist/app"
            />
          </label>
          <p v-if="error" class="rounded-lg bg-[#fdecea] px-3 py-2 text-sm text-[#b42318]">{{ error }}</p>
        </div>

        <div class="flex justify-end gap-2 border-t border-[#091e4214] bg-[#f8fafc] px-5 py-3">
          <button type="button" class="rounded-lg px-3 py-2 text-sm text-[#44546f] hover:bg-white" :disabled="saving" @click="closeCreate">Cancelar</button>
          <button type="submit" class="btn-brand" :disabled="!canCreate">{{ saving ? 'Creando…' : 'Crear aplicación' }}</button>
        </div>
      </form>
    </div>
  </div>
</template>

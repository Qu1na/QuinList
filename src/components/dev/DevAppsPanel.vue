<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import DevAppMark from '@/components/dev/DevAppMark.vue'
import { isMatuConfigured } from '@/lib/matu'
import { useDevStore } from '@/stores/dev'
import type { DevApplication } from '@/types/dev'

const dev = useDevStore()
const router = useRouter()
const name = ref('')
const description = ref('')
const repo = ref('')
const message = ref('')
const copied = ref('')
const ticketMessage = ref('')
const ticketUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/api/dev/tickets`

async function create() {
  const application = await dev.createApplication(name.value, description.value, repo.value)
  if (!application) return
  name.value = ''
  description.value = ''
  repo.value = ''
  dev.setActiveApplication(application.id)
  message.value = application.repo
    ? `${application.name} quedó creada y ligada a GitHub. Ya puedes decirle al agente qué hacer en esta aplicación.`
    : `${application.name} quedó creada como aplicación local. El repositorio se puede agregar después.`
}

function openApp(id: string) {
  dev.setActiveApplication(id)
  void router.push('/app/dev/issues')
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
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-[#172b4d]">Aplicaciones</h1>
    <p class="mt-1 max-w-2xl text-sm text-[#626f86]">
      La aplicación es el proyecto de trabajo. Créala aquí, elígela y dile al agente qué quieres que haga en ella. Puede nacer en local, sin GitHub, o ligada a un repositorio.
    </p>
    <form class="mt-4 grid max-w-3xl gap-2 rounded-xl border border-[#091e4229] bg-white p-4" @submit.prevent="create">
      <input v-model="name" class="rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Nombre de la aplicación" />
      <input v-model="description" class="rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Qué se va a hacer en esta aplicación" />
      <input v-model="repo" class="rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Repositorio de GitHub, opcional. Ejemplo: quinlist/app" />
      <button class="btn-brand w-fit">Crear aplicación</button>
    </form>
    <p v-if="message" class="mt-3 max-w-3xl rounded-lg bg-[#e8f6ee] px-3 py-2 text-sm text-[#1f7a4d]">{{ message }}</p>
    <p v-if="ticketMessage" class="mt-3 max-w-3xl rounded-lg bg-[#eef6fc] px-3 py-2 text-sm text-[#172b4d]">{{ ticketMessage }}</p>

    <div class="mt-4 flex flex-wrap gap-4 text-xs text-[#626f86]">
      <span class="inline-flex items-center gap-2"><DevAppMark :size="14" /> Local, sin GitHub</span>
      <span class="inline-flex items-center gap-2"><DevAppMark repo="github" :size="14" /> Desde GitHub</span>
    </div>

    <div class="mt-5 grid gap-3 md:grid-cols-2">
      <button
        type="button"
        class="rounded-xl border border-[#091e4214] bg-white p-4 text-left"
        :class="!dev.activeApplicationId ? 'ring-2 ring-[#5bbce4]' : ''"
        @click="dev.setActiveApplication(null); router.push('/app/dev/issues')"
      >
        <p class="font-semibold text-[#172b4d]">Todas las aplicaciones</p>
        <p class="mt-1 text-sm text-[#626f86]">{{ dev.issues.length }} issues en el espacio</p>
      </button>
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
        <button type="button" class="mt-3 text-sm font-medium text-[#2d7eb8]" @click="openApp(application.id)">Trabajar en esta aplicación</button>
      </article>
    </div>
  </div>
</template>

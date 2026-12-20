<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDevStore } from '@/stores/dev'
import { DEV_STATUS_LABELS } from '@/types/dev'

const dev = useDevStore()
const router = useRouter()
const name = ref('')
const description = ref('')
const applicationId = ref('')
const openId = ref('')
const issueTitle = ref('')
const message = ref('')

const openProject = computed(() => dev.projects.find((project) => project.id === openId.value) ?? null)

function issuesOf(projectId: string) {
  return dev.workspaceIssues.filter((issue) => issue.projectId === projectId && issue.status !== 'canceled')
}

function percent(projectId: string) {
  const items = issuesOf(projectId)
  if (!items.length) return 0
  return Math.round((items.filter((issue) => issue.status === 'done').length / items.length) * 100)
}

function applicationName(id: string | null | undefined) {
  if (!id) return 'Sin aplicación'
  return dev.applications.find((item) => item.id === id)?.name ?? 'Aplicación'
}

async function create() {
  const project = await dev.createProject(name.value, description.value, applicationId.value || null)
  if (!project) return
  name.value = ''
  description.value = ''
  applicationId.value = ''
  openId.value = project.id
  message.value = `Proyecto ${project.name} creado. Ya puedes meter issues aquí, aunque todavía no tenga repositorio.`
}

async function createIssue() {
  if (!openProject.value || !issueTitle.value.trim()) return
  const issue = await dev.createIssue({
    title: issueTitle.value,
    status: 'todo',
    projectId: openProject.value.id,
    applicationId: openProject.value.applicationId,
  })
  if (!issue) return
  issueTitle.value = ''
  await router.push(`/app/dev/issues/${issue.identifier}`)
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-[#172b4d]">Proyectos</h1>
    <p class="mt-2 max-w-2xl text-sm text-[#626f86]">
      Crea el proyecto a mano y dile al equipo en qué van a trabajar. El repositorio de GitHub es opcional: primero existe el proyecto, después se conecta el código si hace falta.
    </p>

    <form class="mt-4 grid max-w-3xl gap-2 rounded-xl border border-[#091e4229] bg-white p-4" @submit.prevent="create">
      <input v-model="name" class="rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Nombre del proyecto" />
      <input v-model="description" class="rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Qué se va a hacer en este proyecto" />
      <select v-model="applicationId" class="rounded-lg border border-[#091e4229] px-3 py-2 text-sm">
        <option value="">Sin aplicación</option>
        <option v-for="application in dev.applications" :key="application.id" :value="application.id">{{ application.name }}</option>
      </select>
      <button class="btn-brand w-fit">Crear proyecto</button>
    </form>
    <p v-if="message" class="mt-3 max-w-3xl rounded-lg bg-[#e8f6ee] px-3 py-2 text-sm text-[#1f7a4d]">{{ message }}</p>

    <div class="mt-5 grid gap-3">
      <article v-for="project in dev.projects" :key="project.id" class="rounded-xl border border-[#091e4229] bg-white p-4">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="text-left font-medium text-[#172b4d]" @click="openId = openId === project.id ? '' : project.id">
            {{ project.name }}
          </button>
          <span class="text-xs text-[#626f86]">{{ applicationName(project.applicationId) }}</span>
          <span class="text-xs text-[#626f86]">{{ issuesOf(project.id).filter((issue) => issue.status === 'done').length }}/{{ issuesOf(project.id).length }} · {{ percent(project.id) }}%</span>
          <button
            v-if="project.status !== 'completed' && issuesOf(project.id).length > 0 && issuesOf(project.id).every((issue) => issue.status === 'done')"
            type="button"
            class="ml-auto text-sm text-[#2d7eb8]"
            @click="dev.setProjectStatus(project.id, 'completed')"
          >
            Marcar terminado
          </button>
        </div>
        <p class="mt-1 text-sm text-[#5c616b]">{{ project.description || 'Sin descripción todavía.' }}</p>

        <div v-if="openId === project.id" class="mt-4 border-t border-[#f0f0f2] pt-3">
          <form class="flex flex-wrap gap-2" @submit.prevent="createIssue">
            <input v-model="issueTitle" class="min-w-56 flex-1 rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Nuevo issue de este proyecto" />
            <button class="btn-brand">Crear issue</button>
          </form>
          <button
            v-for="issue in issuesOf(project.id)"
            :key="issue.id"
            type="button"
            class="mt-2 flex w-full items-center gap-3 rounded-lg bg-[#f7f8fa] px-3 py-2 text-left text-sm"
            @click="router.push(`/app/dev/issues/${issue.identifier}`)"
          >
            <span class="w-14 text-xs text-[#626f86]">{{ issue.identifier }}</span>
            <span class="min-w-0 flex-1 truncate">{{ issue.title }}</span>
            <span class="text-xs text-[#626f86]">{{ DEV_STATUS_LABELS[issue.status] }}</span>
          </button>
          <p v-if="!issuesOf(project.id).length" class="mt-3 text-sm text-[#626f86]">Este proyecto todavía no tiene issues. Crea el primero aquí.</p>
        </div>
      </article>
      <p v-if="!dev.projects.length" class="rounded-xl border border-dashed border-[#091e4229] bg-white px-4 py-8 text-center text-sm text-[#626f86]">
        Todavía no hay un proyecto. Créalo arriba para que el equipo sepa dónde van los issues.
      </p>
    </div>
  </div>
</template>

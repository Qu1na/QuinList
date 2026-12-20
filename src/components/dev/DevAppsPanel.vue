<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useDevStore } from '@/stores/dev'

const dev = useDevStore()
const router = useRouter()
const name = ref('')
const description = ref('')
const repo = ref('')

async function create() {
  const application = await dev.createApplication(name.value, description.value, repo.value)
  if (!application) return
  name.value = ''
  description.value = ''
  repo.value = ''
}

function openApp(id: string) {
  dev.setActiveApplication(id)
  void router.push('/app/dev/issues')
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-[#172b4d]">Aplicaciones</h1>
    <p class="mt-1 max-w-2xl text-sm text-[#626f86]">
      Separa el trabajo cuando el equipo construye varios productos. Los issues, la bitácora y los agentes quedan dentro de la aplicación elegida.
    </p>
    <form class="mt-4 flex flex-wrap gap-2" @submit.prevent="create">
      <input v-model="name" class="rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Nombre de la aplicación" />
      <input v-model="repo" class="rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="quinlist/app" />
      <input v-model="description" class="min-w-56 flex-1 rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Para qué sirve" />
      <button class="btn-brand">Crear aplicación</button>
    </form>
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
      <article v-for="application in dev.applications" :key="application.id" class="rounded-xl border border-[#091e4214] bg-white p-4">
        <div class="flex items-center gap-2">
          <span class="h-3 w-3 rounded-full" :style="{ background: application.color }" />
          <h2 class="font-semibold text-[#172b4d]">{{ application.name }}</h2>
        </div>
        <p class="mt-2 text-sm text-[#626f86]">{{ application.description }}</p>
        <p class="mt-2 text-xs text-[#44546f]">{{ application.repo || 'Sin repositorio' }}</p>
        <p class="mt-2 text-xs text-[#626f86]">
          {{ dev.issues.filter((issue) => issue.applicationId === application.id && issue.status !== 'done' && issue.status !== 'canceled').length }} abiertos
        </p>
        <button type="button" class="mt-3 text-sm font-medium text-[#2d7eb8]" @click="openApp(application.id)">Ver issues</button>
      </article>
    </div>
  </div>
</template>

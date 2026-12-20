<script setup lang="ts">
import { useRouter } from 'vue-router'
import { CodeXml, LayoutGrid } from '@lucide/vue'
import { useWorkModeStore } from '@/stores/workMode'

const workMode = useWorkModeStore()
const router = useRouter()

async function pick(mode: 'classic' | 'developer') {
  await workMode.choose(mode)
  await router.push(mode === 'developer' ? '/app/dev' : '/app')
}
</script>

<template>
  <div class="fixed inset-0 z-[2000] flex items-center justify-center bg-[#0f1115]/70 p-4">
    <div class="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
      <p class="text-xs font-semibold tracking-wide text-[#2d7eb8] uppercase">Tu espacio</p>
      <h2 class="mt-2 text-2xl font-semibold text-[#172b4d]">¿Cómo quieres trabajar?</h2>
      <p class="mt-2 text-sm leading-relaxed text-[#626f86]">
        La vista de proyectos, tableros y finanzas se queda. Si programas, puedes entrar a una vista de issues, ciclos, GitHub y agentes.
      </p>
      <div class="mt-6 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          class="rounded-xl border border-[#091e4214] p-4 text-left hover:border-[#5bbce4]"
          @click="pick('classic')"
        >
          <LayoutGrid :size="22" class="text-[#2d7eb8]" />
          <p class="mt-3 font-semibold text-[#172b4d]">Proyectos y tableros</p>
          <p class="mt-1 text-sm text-[#626f86]">Kanban, cronograma, presupuesto, clientes y equipo.</p>
        </button>
        <button
          type="button"
          class="rounded-xl border border-[#091e4214] p-4 text-left hover:border-[#5bbce4]"
          @click="pick('developer')"
        >
          <CodeXml :size="22" class="text-[#2d7eb8]" />
          <p class="mt-3 font-semibold text-[#172b4d]">Soy desarrollador</p>
          <p class="mt-1 text-sm text-[#626f86]">Issues, ciclos, PRs, Cursor, Claude y Slack.</p>
        </button>
      </div>
    </div>
  </div>
</template>

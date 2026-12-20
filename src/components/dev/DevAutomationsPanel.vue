<script setup lang="ts">
import { onMounted } from 'vue'
import { useDevStore } from '@/stores/dev'

const dev = useDevStore()
onMounted(() => {
  void dev.ensureAutomations()
})

const triggerLabel: Record<string, string> = {
  issue_created: 'Cuando se crea un issue',
  issue_done: 'Cuando un issue queda hecho',
  checks_failed: 'Cuando fallan los checks',
  pr_opened: 'Cuando se abre un pull request',
  pr_merged: 'Cuando entra el merge',
}

const actionLabel: Record<string, string> = {
  write_note: 'Escribe una nota en la bitácora',
  notify_slack: 'Avisa en Slack',
  move_review: 'Pasa el issue a En revisión',
  move_done: 'Marca el issue como Hecho',
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-[#172b4d]">Automatizaciones</h1>
    <p class="mt-1 max-w-2xl text-sm text-[#626f86]">
      Reglas que trabajan solas: dejan constancia en la bitácora, avisan y mueven el issue cuando GitHub o el equipo avanzan.
    </p>
    <article v-for="rule in dev.automations" :key="rule.id" class="mt-3 flex items-center gap-3 rounded-xl border border-[#091e4214] bg-white p-4">
      <div class="min-w-0 flex-1">
        <h2 class="font-medium text-[#172b4d]">{{ rule.name }}</h2>
        <p class="mt-1 text-sm text-[#626f86]">{{ triggerLabel[rule.triggerKind] }} · {{ actionLabel[rule.actionKind] }}</p>
      </div>
      <button
        type="button"
        class="rounded-full px-3 py-1 text-xs font-semibold"
        :class="rule.enabled ? 'bg-[#e3f4e8] text-[#1f8a70]' : 'bg-[#f4f5f7] text-[#626f86]'"
        @click="dev.setAutomationEnabled(rule.id, !rule.enabled)"
      >
        {{ rule.enabled ? 'Activa' : 'Pausada' }}
      </button>
    </article>
  </div>
</template>

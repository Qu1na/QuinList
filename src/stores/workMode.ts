import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { WorkMode } from '@/types/dev'
import { useAuthStore } from '@/stores/auth'
import { loadWorkMode, saveWorkMode } from '@/services/devData'

function storageKey(userId: string) {
  return `quinlist_work_mode_${userId}`
}

export const useWorkModeStore = defineStore('workMode', () => {
  const mode = ref<WorkMode>('classic')
  const chosen = ref(false)
  const ready = ref(false)

  const isDeveloper = computed(() => mode.value === 'developer')
  const needsChoice = computed(() => ready.value && !chosen.value)

  async function init() {
    const auth = useAuthStore()
    const userId = auth.currentUserId
    if (!userId) {
      ready.value = true
      return
    }
    try {
      const remote = await loadWorkMode(userId)
      if (remote?.chosen) {
        mode.value = remote.mode
        chosen.value = true
        localStorage.setItem(storageKey(userId), remote.mode)
        ready.value = true
        return
      }
    } catch {
      /* la columna puede no existir todavía: se usa la preferencia local */
    }
    const saved = localStorage.getItem(storageKey(userId))
    if (saved === 'developer' || saved === 'classic') {
      mode.value = saved
      chosen.value = true
    } else {
      mode.value = 'classic'
      chosen.value = false
    }
    ready.value = true
  }

  async function choose(next: WorkMode) {
    const auth = useAuthStore()
    const userId = auth.currentUserId
    mode.value = next
    chosen.value = true
    if (userId) localStorage.setItem(storageKey(userId), next)
    if (userId) {
      try {
        await saveWorkMode(userId, next)
      } catch {
        /* queda guardado en este navegador */
      }
    }
  }

  return { mode, chosen, ready, isDeveloper, needsChoice, init, choose }
})

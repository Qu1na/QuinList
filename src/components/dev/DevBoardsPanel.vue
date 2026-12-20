<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Plus } from '@lucide/vue'
import { useQuinListStore } from '@/stores/quinlist'
import { useBillingStore } from '@/stores/billing'
import { canEdit } from '@/utils/permissions'
import { getBoardBackgroundThumbStyle } from '@/utils/boardBackgrounds'

const store = useQuinListStore()
const billing = useBillingStore()
const router = useRouter()

onMounted(() => {
  if (!store.isReady) void store.init()
  void billing.init()
})

const canCreate = computed(() => canEdit(store.getUserRole(store.currentWorkspaceId)))

const boards = computed(() =>
  store.workspaceBoards.map((board) => ({
    board,
    stats: store.getBoardStats(board.id),
  })),
)

function progress(total: number, completed: number) {
  if (!total) return 0
  return Math.round((completed / total) * 100)
}

function openBoard(boardId: string) {
  sessionStorage.setItem('quinlist_board_from', 'dev')
  void router.push({ name: 'board', params: { boardId } })
}
</script>

<template>
  <div>
    <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-lg font-semibold">Tableros</h1>
        <p class="mt-1 max-w-2xl text-sm text-[#5c616b]">
          El mismo tablero tipo Trello del espacio, dentro de desarrollo. Sirve para el trabajo visual del equipo sin salir de esta vista.
        </p>
      </div>
      <button
        v-if="canCreate"
        type="button"
        class="inline-flex items-center gap-1 rounded-md bg-[#2d7eb8] px-3 py-1.5 text-sm font-medium text-white"
        @click="billing.requestCreateBoard()"
      >
        <Plus :size="14" />
        Crear tablero
      </button>
    </div>

    <p v-if="!store.isReady" class="text-sm text-[#626f86]">Cargando tableros…</p>

    <div v-else class="flex flex-wrap gap-4">
      <button
        v-for="{ board, stats } in boards"
        :key="board.id"
        type="button"
        class="group relative h-32 w-56 overflow-hidden rounded-xl text-left shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md"
        :style="getBoardBackgroundThumbStyle(board.background)"
        @click="openBoard(board.id)"
      >
        <div class="absolute inset-0 bg-black/10 transition-colors group-hover:bg-black/5" />
        <div class="absolute inset-0 flex flex-col justify-end p-4">
          <span class="text-sm font-bold text-white drop-shadow">{{ board.title }}</span>
          <span class="mt-0.5 text-[11px] text-white/80">
            {{ stats.total }} tareas · {{ stats.completed }} completadas
          </span>
          <div class="mt-2 h-1 overflow-hidden rounded-full bg-white/30">
            <div class="h-full rounded-full bg-white/90" :style="{ width: `${progress(stats.total, stats.completed)}%` }" />
          </div>
        </div>
      </button>

      <button
        v-if="canCreate"
        type="button"
        class="flex h-32 w-56 flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#d5d7de] bg-white text-[#5c616b] hover:border-[#2d7eb8] hover:text-[#2d7eb8]"
        @click="billing.requestCreateBoard()"
      >
        <Plus :size="24" class="mb-1" />
        <span class="text-sm font-medium">Crear tablero</span>
      </button>
    </div>

    <p v-if="store.isReady && !boards.length" class="mt-4 text-sm text-[#626f86]">
      Todavía no hay tableros en este espacio. Crea el primero y ábrelo aquí mismo.
    </p>
  </div>
</template>

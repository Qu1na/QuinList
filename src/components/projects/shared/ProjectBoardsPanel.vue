<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ExternalLink, KanbanSquare, Loader2, Plus, Star, Users } from '@lucide/vue'
import { useProjectsStore } from '@/stores/projects'
import { useQuinListStore } from '@/stores/quinlist'

const props = defineProps<{ projectId: string }>()

const projectsStore = useProjectsStore()
const quinlist = useQuinListStore()
const router = useRouter()

const project = computed(() => projectsStore.getProject(props.projectId))
const boards = computed(() => projectsStore.getProjectBoards(props.projectId))
const newName = ref('')
const creating = ref(false)
const syncing = ref(false)
const message = ref('')
const error = ref('')

function counts(boardId: string) {
  const lists = quinlist.getListsByBoard(boardId).length
  const cards = quinlist.cards.filter((c) => c.boardId === boardId).length
  return { lists, cards }
}

function flash(text: string) {
  message.value = text
  setTimeout(() => {
    if (message.value === text) message.value = ''
  }, 2500)
}

async function create() {
  if (creating.value) return
  creating.value = true
  error.value = ''
  try {
    const board = await projectsStore.createProjectBoard(props.projectId, newName.value)
    if (board) {
      newName.value = ''
      flash(`Se creó «${board.title}» y el equipo del proyecto ya tiene acceso.`)
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'No se pudo crear el tablero'
  } finally {
    creating.value = false
  }
}

async function makePrimary(boardId: string) {
  await projectsStore.updateProject(props.projectId, { boardId })
  flash('Tablero principal actualizado. Las tareas se abrirán aquí.')
}

async function syncAccess() {
  syncing.value = true
  error.value = ''
  try {
    await projectsStore.syncProjectBoardAccess(props.projectId)
    flash('Acceso sincronizado: todo el equipo del proyecto puede abrir sus tableros.')
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'No se pudo sincronizar el acceso'
  } finally {
    syncing.value = false
  }
}

function open(boardId: string) {
  void router.push({ name: 'board', params: { boardId } })
}
</script>

<template>
  <div class="project-card project-card--lg">
    <div class="mb-1 flex flex-wrap items-center justify-between gap-3">
      <h3 class="flex items-center gap-2 text-base font-semibold text-[#172b4d]">
        <KanbanSquare :size="20" class="text-[#0c66e4]" />
        Tableros del proyecto
      </h3>
      <button
        v-if="boards.length"
        type="button"
        class="ql-btn ql-btn--ghost text-sm"
        :disabled="syncing"
        @click="syncAccess"
      >
        <Loader2 v-if="syncing" :size="15" class="animate-spin" />
        <Users v-else :size="15" />
        Dar acceso al equipo
      </button>
    </div>
    <p class="mb-5 text-sm text-[#626f86]">
      Cada tablero lleva el nombre del proyecto. Quien tiene acceso a
      <strong>{{ project?.name }}</strong> también puede entrar a sus tableros.
    </p>

    <ul v-if="boards.length" class="mb-5 divide-y divide-[#f1f2f4] rounded-xl border border-[#ebecf0]">
      <li v-for="b in boards" :key="b.id" class="flex flex-wrap items-center gap-3 px-4 py-3">
        <span class="grid h-9 w-9 place-items-center rounded-lg bg-[#e9f2ff] text-[#0c66e4]">
          <KanbanSquare :size="18" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="flex items-center gap-2">
            <span class="truncate font-semibold text-[#172b4d]">{{ b.title }}</span>
            <span
              v-if="b.id === project?.boardId"
              class="flex items-center gap-1 rounded-full bg-[#fff7d6] px-2 py-0.5 text-[11px] font-semibold text-[#a54800]"
            >
              <Star :size="11" /> Principal
            </span>
          </span>
          <span class="text-xs text-[#626f86]">{{ counts(b.id).lists }} listas · {{ counts(b.id).cards }} tarjetas</span>
        </span>
        <button
          v-if="b.id !== project?.boardId"
          type="button"
          class="text-sm text-[#44546f] hover:text-[#0c66e4]"
          @click="makePrimary(b.id)"
        >
          Hacer principal
        </button>
        <button type="button" class="ql-btn ql-btn--ghost text-sm" @click="open(b.id)">
          <ExternalLink :size="15" /> Abrir
        </button>
      </li>
    </ul>
    <p v-else class="mb-5 rounded-xl border border-dashed border-[#dcdfe4] p-5 text-center text-sm text-[#626f86]">
      Este proyecto aún no tiene tablero. Créalo aquí o usa «Abrir en tablero» desde una tarea.
    </p>

    <div class="flex flex-wrap items-end gap-2">
      <label class="min-w-[220px] flex-1 text-sm">
        <span class="mb-1.5 block font-medium text-[#44546f]">Nuevo tablero</span>
        <input
          v-model="newName"
          class="ql-input"
          maxlength="80"
          :placeholder="`${project?.name ?? 'Proyecto'} — Tablero${boards.length ? ` ${boards.length + 1}` : ''}`"
          @keyup.enter="create"
        />
      </label>
      <button type="button" class="ql-btn ql-btn--primary" :disabled="creating" @click="create">
        <Loader2 v-if="creating" :size="16" class="animate-spin" />
        <Plus v-else :size="16" />
        Crear tablero
      </button>
    </div>
    <p v-if="message" class="mt-3 text-sm text-[#1f845a]">{{ message }}</p>
    <p v-if="error" class="mt-3 text-sm text-red-600">{{ error }}</p>
  </div>
</template>

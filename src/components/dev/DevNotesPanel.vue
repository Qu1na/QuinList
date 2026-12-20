<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus, StickyNote } from '@lucide/vue'
import { useDevStore } from '@/stores/dev'
import { useAuthStore } from '@/stores/auth'
import StickyNoteCard from '@/components/projects/shared/StickyNoteCard.vue'
import type { ProjectNote } from '@/types/projects'
import type { DevNote } from '@/types/dev'

const dev = useDevStore()
const auth = useAuthStore()
const showModal = ref(false)
const editingId = ref<string | null>(null)
const form = ref({ title: '', content: '' })

const notes = computed(() =>
  dev.notes.filter((note) => !dev.activeApplicationId || note.applicationId === dev.activeApplicationId || !note.applicationId),
)

function asProjectNote(note: DevNote): ProjectNote {
  return {
    id: note.id,
    projectId: note.applicationId ?? note.workspaceId,
    title: note.title,
    content: note.content,
    color: note.color,
    style: note.style,
    rotation: note.rotation,
    position: 0,
    createdBy: note.createdBy,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  }
}

function authorName(note: DevNote) {
  if (note.source === 'automation') return 'Automatización'
  if (note.source === 'cursor' || note.source === 'claude' || note.source === 'api') return note.source
  return auth.users.find((user) => user.id === note.createdBy)?.name ?? auth.currentUser?.name ?? 'Equipo'
}

function openCreate() {
  editingId.value = null
  form.value = { title: '', content: '' }
  showModal.value = true
}

function openEdit(note: DevNote) {
  editingId.value = note.id
  form.value = { title: note.title, content: note.content }
  showModal.value = true
}

async function save() {
  if (!form.value.title.trim() && !form.value.content.trim()) return
  if (editingId.value) await dev.updateNote(editingId.value, form.value)
  else await dev.createNote(form.value)
  showModal.value = false
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-[#172b4d]">Bitácora</h1>
    <p class="mt-1 text-sm text-[#626f86]">Notas del equipo, con el mismo tablero de notas de los proyectos. Los agentes también pueden escribir aquí.</p>

    <div v-if="notes.length" class="notes-board mt-5">
      <button type="button" class="notes-add-card" @click="openCreate">
        <span class="notes-add-card__icon"><Plus :size="24" /></span>
        <span class="notes-add-card__label">Nueva nota</span>
      </button>
      <StickyNoteCard
        v-for="note in notes"
        :key="note.id"
        :note="asProjectNote(note)"
        :author-name="authorName(note)"
        @edit="openEdit(note)"
        @delete="dev.deleteNote(note.id)"
      />
    </div>

    <div v-else class="notes-empty mt-8">
      <StickyNote :size="44" class="text-[#fbbf24]" />
      <h2 class="mt-3 text-lg font-semibold text-[#172b4d]">Aún no hay notas</h2>
      <p class="mt-1 max-w-sm text-sm text-[#626f86]">Deja una idea, un acuerdo del ciclo o lo que un agente acaba de hacer.</p>
      <button type="button" class="notes-add-card notes-add-card--solo" @click="openCreate">
        <span class="notes-add-card__icon"><Plus :size="24" /></span>
        <span class="notes-add-card__label">Crear primera nota</span>
      </button>
    </div>

    <div v-if="showModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" @click.self="showModal = false">
      <form class="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl" @submit.prevent="save">
        <h2 class="text-base font-semibold text-[#172b4d]">{{ editingId ? 'Editar nota' : 'Nueva nota' }}</h2>
        <input v-model="form.title" class="mt-3 w-full rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Título" />
        <textarea v-model="form.content" class="mt-3 min-h-28 w-full rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Qué hay que recordar" />
        <div class="mt-4 flex justify-end gap-2">
          <button type="button" class="px-3 py-1.5 text-sm text-[#44546f]" @click="showModal = false">Cancelar</button>
          <button type="submit" class="btn-brand">Guardar</button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.notes-board {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1.75rem 1.25rem;
}
.notes-add-card {
  display: flex;
  min-height: 200px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
  border: 2px dashed rgba(45, 126, 184, 0.35);
  border-radius: 4px;
  background: rgba(238, 246, 252, 0.45);
  color: #2d7eb8;
}
.notes-add-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: 999px;
  background: #fff;
}
.notes-add-card__label { font-size: 0.875rem; font-weight: 600; }
.notes-empty { display: flex; flex-direction: column; align-items: center; text-align: center; }
.notes-add-card--solo { margin-top: 1.5rem; width: min(100%, 240px); min-height: 160px; }
</style>

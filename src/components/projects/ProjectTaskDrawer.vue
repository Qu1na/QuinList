<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trash2, Paperclip, LayoutGrid, ExternalLink, Loader2, X, FileText, UserPlus } from '@lucide/vue'
import { useRouter } from 'vue-router'
import { useProjectsStore } from '@/stores/projects'
import type { ProjectTaskStatus } from '@/types/projects'
import type { Priority } from '@/types'
import AppWindow from '@/components/ui/AppWindow.vue'
import DateInput from './shared/DateInput.vue'
import { TASK_STATUS_LABELS } from '@/utils/projectStats'
import { getAttachmentPublicUrl, openAttachment } from '@/services/storage'
import { useProjectAccess } from '@/utils/projectAccess'
import { useAuthStore } from '@/stores/auth'
import { useQuinListStore } from '@/stores/quinlist'
import UserAvatar from './shared/UserAvatar.vue'
import type { Attachment } from '@/types'
import TaskCommentsPanel from './shared/TaskCommentsPanel.vue'

const props = defineProps<{
  taskId: string | null
}>()

const emit = defineEmits<{ close: [] }>()

const projectsStore = useProjectsStore()
const router = useRouter()
const saving = ref(false)
const uploading = ref(false)
const linkingBoard = ref(false)

const task = computed(() =>
  props.taskId ? projectsStore.tasks.find((t) => t.id === props.taskId) ?? null : null,
)

const form = ref({
  title: '',
  description: '',
  status: 'todo' as ProjectTaskStatus,
  priority: 'media' as Priority,
  startDate: '',
  dueDate: '',
  assigneeIds: [] as string[],
})

// Solo se recarga el formulario al abrir OTRA tarea. Antes se reiniciaba con cada
// cambio de la tarea (subir imagen, eventos realtime) y borraba lo que editabas,
// por ejemplo las fechas.
watch(
  () => task.value?.id,
  () => {
    const t = task.value
    if (!t) return
    form.value = {
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      startDate: t.startDate ?? '',
      dueDate: t.dueDate ?? '',
      assigneeIds: [...t.assigneeIds],
    }
    uploadError.value = ''
  },
  { immediate: true },
)

// ── Responsables ─────────────────────────────────────────────────────────────
const auth = useAuthStore()
const quinlist = useQuinListStore()
/** Solo administradores (del espacio o del proyecto) asignan responsables. */
const canAssign = computed(() => {
  const t = task.value
  if (!t) return false
  const project = projectsStore.getProject(t.projectId)
  const wsRole = project ? quinlist.getUserRole(project.workspaceId) : null
  if (wsRole === 'owner' || wsRole === 'admin') return true
  const mine = projectsStore.getMyProjectMembership(t.projectId)
  return mine?.role === 'owner' || mine?.role === 'admin'
})
const showAssigneePicker = ref(false)

/** Miembros del proyecto + del espacio (incluye administradores y propietario). */
const assignableUsers = computed(() => {
  const t = task.value
  if (!t) return []
  const ids = new Set<string>()
  for (const m of projectsStore.getProjectMembers(t.projectId)) ids.add(m.userId)
  const project = projectsStore.getProject(t.projectId)
  const ws = quinlist.workspaces.find((w) => w.id === project?.workspaceId)
  for (const m of ws?.members ?? []) ids.add(m.userId)
  return [...ids]
    .map((id) => auth.getUserById(id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u))
    .sort((a, b) => a.name.localeCompare(b.name))
})

function toggleAssignee(userId: string) {
  if (!canAssign.value) return
  const list = form.value.assigneeIds
  form.value.assigneeIds = list.includes(userId) ? list.filter((id) => id !== userId) : [...list, userId]
}

// ── Adjuntos ─────────────────────────────────────────────────────────────────
function isImage(att: Attachment) {
  return att.type?.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(att.name)
}

function attachmentUrl(att: Attachment) {
  return getAttachmentPublicUrl(att)
}

async function removeAttachment(att: Attachment) {
  const t = task.value
  if (!t) return
  await projectsStore.updateTask(t.id, { attachments: t.attachments.filter((a) => a.id !== att.id) })
}

async function save() {
  if (!task.value || !form.value.title.trim()) return
  saving.value = true
  try {
    await projectsStore.updateTask(task.value.id, {
      title: form.value.title.trim(),
      description: form.value.description.trim(),
      status: form.value.status,
      priority: form.value.priority,
      startDate: form.value.startDate || null,
      dueDate: form.value.dueDate || null,
      ...(canAssign.value ? { assigneeIds: form.value.assigneeIds } : {}),
    })
    emit('close')
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!task.value) return
  await projectsStore.deleteTask(task.value.id)
  emit('close')
}

const uploadError = ref('')

async function onFileUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file || !task.value) return
  uploading.value = true
  uploadError.value = ''
  try {
    await projectsStore.addTaskAttachment(task.value.id, file)
  } catch (err) {
    uploadError.value = err instanceof Error ? err.message : 'No se pudo subir el archivo'
  } finally {
    uploading.value = false
    ;(e.target as HTMLInputElement).value = ''
  }
}

const timeMinutes = ref(30)
const timeNote = ref('')
const loggingTime = ref(false)

async function logTime() {
  if (!task.value || timeMinutes.value <= 0) return
  loggingTime.value = true
  try {
    await projectsStore.logTimeEntry(
      task.value.projectId,
      timeMinutes.value,
      timeNote.value,
      task.value.id,
    )
    timeNote.value = ''
  } finally {
    loggingTime.value = false
  }
}

async function openInBoard() {
  if (!task.value) return
  linkingBoard.value = true
  try {
    if (task.value.boardCardId && task.value.boardId) {
      router.push({ name: 'board', params: { boardId: task.value.boardId } })
      emit('close')
      return
    }
    const result = await projectsStore.openTaskInBoard(task.value.id)
    if (result) {
      router.push({ name: 'board', params: { boardId: result.boardId }, query: { card: result.cardId } })
      emit('close')
    }
  } finally {
    linkingBoard.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="task"
      class="app-window-overlay fixed inset-0 z-[2000] flex items-center justify-center p-4"
      @click.self="emit('close')"
    >
      <AppWindow
        :title="form.title.trim() || 'Tarea'"
        subtitle="Detalle y edición"
        class="app-window--wide"
        @close="emit('close')"
      >
        <div class="app-window-form-row app-window-form-row--2">
          <div class="app-window-form-span-full">
            <label class="project-create-modal__label">Título</label>
            <input v-model="form.title" type="text" class="project-create-modal__input" />
          </div>

          <div class="app-window-form-span-full">
            <label class="project-create-modal__label">Descripción</label>
            <textarea
              v-model="form.description"
              rows="3"
              class="project-create-modal__input resize-none"
              placeholder="Opcional"
            />
          </div>

          <div>
            <label class="project-create-modal__label">Estado</label>
            <select v-model="form.status" class="project-create-modal__input">
              <option v-for="(label, key) in TASK_STATUS_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </div>

          <div>
            <label class="project-create-modal__label">Prioridad</label>
            <select v-model="form.priority" class="project-create-modal__input">
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </div>

          <DateInput v-model="form.startDate" label="Inicio" :default-today="false" />
          <DateInput v-model="form.dueDate" label="Vence" :default-today="false" />

          <div class="app-window-form-span-full">
            <div class="mb-2 flex items-center justify-between">
              <label class="project-create-modal__label mb-0">Responsables</label>
              <button
                v-if="canAssign"
                type="button"
                class="flex items-center gap-1 text-sm text-[#2d7eb8]"
                @click="showAssigneePicker = !showAssigneePicker"
              >
                <UserPlus :size="14" /> {{ showAssigneePicker ? 'Listo' : 'Asignar' }}
              </button>
            </div>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="uid in form.assigneeIds"
                :key="uid"
                class="flex items-center gap-1.5 rounded-full bg-[#e9f2ff] py-1 pl-1 pr-2.5 text-sm text-[#172b4d]"
              >
                <UserAvatar :user-id="uid" size="sm" />
                {{ auth.getUserById(uid)?.name ?? 'Usuario' }}
                <button
                  v-if="canAssign"
                  type="button"
                  class="text-[#626f86] hover:text-red-600"
                  aria-label="Quitar responsable"
                  @click="toggleAssignee(uid)"
                >
                  <X :size="13" />
                </button>
              </span>
              <span v-if="!form.assigneeIds.length" class="text-sm text-[#626f86]">Sin responsable</span>
            </div>
            <div
              v-if="showAssigneePicker && canAssign"
              class="mt-2 max-h-48 overflow-y-auto rounded-xl border border-[#ebecf0] p-1"
            >
              <button
                v-for="u in assignableUsers"
                :key="u.id"
                type="button"
                class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[#f7f8f9]"
                @click="toggleAssignee(u.id)"
              >
                <input type="checkbox" :checked="form.assigneeIds.includes(u.id)" class="pointer-events-none" />
                <UserAvatar :user-id="u.id" size="sm" />
                <span class="min-w-0 flex-1 truncate">{{ u.name }}</span>
                <span class="truncate text-xs text-[#8590a2]">{{ u.email }}</span>
              </button>
            </div>
            <p v-if="!canAssign" class="mt-1 text-xs text-[#8590a2]">Solo administradores asignan responsables.</p>
          </div>

          <div class="app-window-form-span-full rounded-xl border border-[#ebebed] bg-white p-4">
            <p class="mb-2 text-sm font-medium text-[#44546f]">Tiempo registrado</p>
            <p v-if="task.loggedMinutes" class="mb-3 text-sm text-[#172b4d]">
              <strong>{{ task.loggedMinutes }} min</strong> en esta tarea
            </p>
            <div class="flex flex-wrap gap-2">
              <input
                v-model.number="timeMinutes"
                type="number"
                min="1"
                class="project-create-modal__input w-24"
                placeholder="Min"
              />
              <input
                v-model="timeNote"
                type="text"
                class="project-create-modal__input min-w-0 flex-1"
                placeholder="¿En qué trabajaste?"
              />
              <button
                type="button"
                class="btn-brand"
                :disabled="loggingTime"
                @click="logTime"
              >
                Registrar
              </button>
            </div>
          </div>

          <div class="app-window-form-span-full">
            <div class="mb-2 flex items-center justify-between">
              <label class="project-create-modal__label mb-0">Adjuntos</label>
              <label class="flex cursor-pointer items-center gap-1 text-sm text-[#2d7eb8]">
                <Loader2 v-if="uploading" :size="14" class="animate-spin" />
                <Paperclip v-else :size="14" />
                {{ uploading ? 'Subiendo…' : 'Añadir' }}
                <input type="file" class="hidden" :disabled="uploading" @change="onFileUpload" />
              </label>
            </div>
            <p v-if="uploadError" class="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ uploadError }}</p>
            <div v-if="task.attachments?.length" class="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div
                v-for="att in task.attachments"
                :key="att.id"
                class="group relative overflow-hidden rounded-xl border border-[#ebecf0] bg-[#f7f8f9]"
              >
                <button type="button" class="block w-full text-left" @click="openAttachment(att)">
                  <img
                    v-if="isImage(att) && attachmentUrl(att)"
                    :src="attachmentUrl(att)"
                    :alt="att.name"
                    loading="lazy"
                    class="h-24 w-full object-cover"
                  />
                  <span v-else class="flex h-24 items-center justify-center text-[#8590a2]">
                    <FileText :size="28" />
                  </span>
                  <span class="block truncate px-2 py-1.5 text-xs text-[#44546f]">{{ att.name }}</span>
                </button>
                <button
                  type="button"
                  class="absolute right-1 top-1 hidden rounded-md bg-white/90 p-1 text-red-600 shadow group-hover:block"
                  aria-label="Quitar adjunto"
                  @click="removeAttachment(att)"
                >
                  <X :size="14" />
                </button>
              </div>
            </div>
            <p v-else class="text-sm text-[#626f86]">Sin archivos adjuntos.</p>
          </div>

          <div v-if="task" class="app-window-form-span-full">
            <TaskCommentsPanel :task-id="task.id" />
          </div>
        </div>

        <template #footer>
          <div class="flex w-full flex-wrap items-center justify-between gap-2">
            <div class="flex gap-2">
              <button type="button" class="btn-brand-ghost text-red-600 hover:bg-red-50" @click="remove">
                <Trash2 :size="16" />
                Eliminar
              </button>
              <button
                type="button"
                class="btn-brand-ghost"
                :disabled="linkingBoard"
                @click="openInBoard"
              >
                <LayoutGrid :size="16" />
                {{ task.boardCardId ? 'Ver en tablero' : 'Abrir en tablero' }}
                <ExternalLink v-if="task.boardCardId" :size="14" class="opacity-60" />
              </button>
            </div>
            <div class="flex gap-2">
              <button type="button" class="btn-brand-ghost" @click="emit('close')">Cancelar</button>
              <button
                type="button"
                class="btn-brand"
                :disabled="saving || !form.title.trim()"
                @click="save"
              >
                Guardar
              </button>
            </div>
          </div>
        </template>
      </AppWindow>
    </div>
  </Teleport>
</template>

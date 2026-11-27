<script setup lang="ts">
import { ref, watch, onUnmounted } from 'vue'
import draggable from 'vuedraggable'
import { Plus, Clock, AlignLeft, Paperclip, MessageSquare, X } from '@lucide/vue'
import type { ProjectTask, ProjectTaskStatus } from '@/types/projects'
import type { Priority } from '@/types'
import { TASK_STATUS_LABELS, isTaskOverdue, PRIORITY_LABELS } from '@/utils/projectStats'
import { formatCalendarDateShort } from '@/utils/datetime'
import { beginKanbanDrag, endKanbanDrag } from '@/composables/useKanbanDrag'
import { useProjectUsers } from '@/composables/useProjectUsers'
import { useProjectsStore } from '@/stores/projects'
import UserAvatar from './shared/UserAvatar.vue'

const projectsStore = useProjectsStore()
const { setPresenceActivity, resolveUser } = useProjectUsers()

const props = defineProps<{
  tasks: ProjectTask[]
}>()

const emit = defineEmits<{
  select: [taskId: string]
  move: [taskId: string, status: ProjectTaskStatus]
  create: [title: string, status: ProjectTaskStatus]
}>()

const BOARD_COLUMNS: ProjectTaskStatus[] = ['todo', 'in_progress', 'review', 'done']

const columnTasks = ref<Record<ProjectTaskStatus, ProjectTask[]>>({
  todo: [],
  in_progress: [],
  review: [],
  done: [],
  blocked: [],
})

const addingTo = ref<ProjectTaskStatus | null>(null)
const newTitle = ref('')
const isDragging = ref(false)
const addInputRefs = ref<Partial<Record<ProjectTaskStatus, HTMLTextAreaElement>>>({})

function setAddInputRef(col: ProjectTaskStatus, el: HTMLTextAreaElement | null) {
  if (el) addInputRefs.value[col] = el
  else delete addInputRefs.value[col]
}

const priorityTagClass: Record<Priority, string> = {
  baja: 'pkt-tag--sky',
  media: 'pkt-tag--amber',
  alta: 'pkt-tag--rose',
}

function syncColumns() {
  if (isDragging.value) return
  const map = Object.fromEntries(BOARD_COLUMNS.map((c) => [c, [] as ProjectTask[]])) as Record<
    ProjectTaskStatus,
    ProjectTask[]
  >
  map.blocked = []
  for (const t of props.tasks) {
    let col = (t.kanbanColumn || t.status) as ProjectTaskStatus
    if (col === 'blocked') col = 'todo'
    if (map[col]) map[col].push(t)
    else map.todo.push(t)
  }
  columnTasks.value = map
}

syncColumns()
watch(() => props.tasks, syncColumns, { deep: true })
watch(isDragging, (dragging) => {
  if (!dragging) syncColumns()
})

function onDragStart() {
  isDragging.value = true
  beginKanbanDrag()
  void setPresenceActivity('editing', 'Moviendo tarea')
}

function onDragEnd() {
  endKanbanDrag()
  // El store ya se actualizó de forma síncrona (optimista) en onChange, así que
  // no esperamos a la red: antes las columnas quedaban congeladas hasta que
  // respondía el servidor y cualquier evento intermedio las hacía "rebotar".
  isDragging.value = false
  void setPresenceActivity('online')
}

function onChange(
  col: ProjectTaskStatus,
  evt: {
    added?: { element: ProjectTask }
    moved?: { element: ProjectTask; newIndex: number }
  },
) {
  if (evt.added) {
    void projectsStore.moveTaskToColumn(evt.added.element.id, col).catch(() => undefined)
    return
  }
  if (evt.moved) {
    const ordered = columnTasks.value[col] ?? []
    void projectsStore.reorderTasks(ordered.map((t) => t.id)).catch(() => undefined)
  }
}

function startAdding(col: ProjectTaskStatus) {
  addingTo.value = col
  newTitle.value = ''
  setTimeout(() => addInputRefs.value[col]?.focus(), 40)
}

function submitAdd(col: ProjectTaskStatus) {
  if (!newTitle.value.trim()) return
  emit('create', newTitle.value.trim(), col)
  newTitle.value = ''
  addingTo.value = null
}

function cancelAdd() {
  newTitle.value = ''
  addingTo.value = null
}

function onAddKeydown(e: KeyboardEvent, col: ProjectTaskStatus) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submitAdd(col)
  }
  if (e.key === 'Escape') cancelAdd()
}

function formatShortDate(dateStr: string) {
  return formatCalendarDateShort(dateStr)
}

function creatorName(task: ProjectTask) {
  if (!task.createdBy) return 'Creador'
  return resolveUser(task.createdBy)?.name ?? 'Usuario'
}

/** Responsables (o el creador si aún no hay responsables). Máx. 3 avatares. */
function cardPeople(task: ProjectTask) {
  const people = task.assigneeIds.length ? task.assigneeIds : task.createdBy ? [task.createdBy] : []
  return people.slice(0, 3)
}

function extraPeople(task: ProjectTask) {
  return Math.max(0, task.assigneeIds.length - 3)
}

function assigneeIds(task: ProjectTask) {
  return task.assigneeIds.filter((id) => id !== task.createdBy).slice(0, 3)
}

function extraAssignees(task: ProjectTask) {
  const total = assigneeIds(task).length
  return total > 3 ? total - 3 : 0
}

function tagClass(priority: Priority) {
  return priorityTagClass[priority]
}

function priorityLabel(priority: Priority) {
  return PRIORITY_LABELS[priority]
}

function coverImage(task: ProjectTask) {
  const img = task.attachments.find((a) => a.type?.startsWith('image/'))
  return img?.url ?? null
}

function commentCount(task: ProjectTask) {
  return projectsStore.getTaskComments(task.id).length
}

onUnmounted(() => {
  if (isDragging.value) endKanbanDrag()
})
</script>

<template>
  <div class="pkt-board-scroll scroll-thin">
    <div v-for="col in BOARD_COLUMNS" :key="col" class="pkt-col pkt-col--list" :class="`pkt-col--${col}`">
      <h3 class="pkt-col__title">
        <span class="pkt-col__dot" />
        {{ TASK_STATUS_LABELS[col] }}
        <span class="pkt-col__count">{{ columnTasks[col].length }}</span>
      </h3>

      <div class="pkt-col__scroll scroll-thin">
        <draggable
          v-model="columnTasks[col]"
          group="project-kanban"
          item-key="id"
          tag="div"
          class="pkt-col__cards"
          :animation="160"
          easing="cubic-bezier(0.2, 0, 0, 1)"
          ghost-class="pkt-card--ghost"
          chosen-class="pkt-card--chosen"
          drag-class="pkt-card--drag"
          :force-fallback="true"
          :fallback-on-body="true"
          :fallback-tolerance="4"
          :delay-on-touch-only="true"
          :delay="120"
          :touch-start-threshold="4"
          :empty-insert-threshold="40"
          :swap-threshold="0.65"
          :scroll="true"
          :bubble-scroll="true"
          :scroll-sensitivity="90"
          :scroll-speed="14"
          direction="vertical"
          @start="onDragStart"
          @end="onDragEnd"
          @change="onChange(col, $event)"
        >
          <template #item="{ element: task }">
            <article
              class="pkt-card pkt-card--trello"
              :class="{ 'pkt-card--done': task.status === 'done' }"
              @click="emit('select', task.id)"
            >
              <div v-if="coverImage(task)" class="pkt-card__cover">
                <img :src="coverImage(task)!" :alt="task.title" loading="lazy" />
              </div>

              <div class="pkt-card__labels">
                <span
                  class="pkt-label"
                  :class="`pkt-label--${task.priority}`"
                  :title="`Prioridad ${priorityLabel(task.priority)}`"
                />
                <span v-if="task.title.startsWith('[Soporte]')" class="pkt-label pkt-label--support" title="Ticket de soporte" />
              </div>

              <p class="pkt-card__title">{{ task.title }}</p>

              <div class="pkt-card__meta-row">
                <span
                  v-if="task.dueDate"
                  class="pkt-due"
                  :class="{
                    'pkt-due--overdue': isTaskOverdue(task),
                    'pkt-due--done': task.status === 'done',
                  }"
                >
                  <Clock :size="12" />
                  {{ formatShortDate(task.dueDate) }}
                </span>
                <AlignLeft v-if="task.description" :size="14" class="pkt-meta-icon" />
                <span v-if="commentCount(task)" class="pkt-meta">
                  <MessageSquare :size="13" /> {{ commentCount(task) }}
                </span>
                <span v-if="task.attachments.length" class="pkt-meta">
                  <Paperclip :size="13" /> {{ task.attachments.length }}
                </span>

                <span class="pkt-card__people">
                  <UserAvatar
                    v-for="uid in cardPeople(task)"
                    :key="uid"
                    :user-id="uid"
                    size="sm"
                    class="pkt-card__avatar"
                    :title="resolveUser(uid)?.name ?? 'Responsable'"
                  />
                  <span v-if="extraPeople(task)" class="pkt-card__avatar-more">+{{ extraPeople(task) }}</span>
                </span>
              </div>
            </article>
          </template>
        </draggable>
      </div>

      <div class="pkt-col__add">
        <div v-if="addingTo === col" class="pkt-add-form">
          <textarea
            :ref="(el) => setAddInputRef(col, el as HTMLTextAreaElement | null)"
            v-model="newTitle"
            rows="3"
            class="pkt-add-form__input"
            placeholder="Título de la tarea..."
            @keydown="onAddKeydown($event, col)"
          />
          <div class="pkt-add-form__actions">
            <button type="button" class="pkt-add-form__submit" @click="submitAdd(col)">
              Añadir tarea
            </button>
            <button type="button" class="pkt-add-form__cancel" aria-label="Cancelar" @click="cancelAdd">
              <X :size="18" />
            </button>
          </div>
        </div>
        <button
          v-else
          type="button"
          class="pkt-add-btn"
          @click="startAdding(col)"
        >
          <Plus :size="16" />
          Añadir una tarjeta
        </button>
      </div>
    </div>
  </div>
</template>

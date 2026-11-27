<script setup lang="ts">
import { computed, ref } from 'vue'
import { Plus, Package, Trash2, CheckCircle2, ChevronRight, Clock, ImagePlus, X, Loader2 } from '@lucide/vue'
import SearchSelect, { type SearchSelectOption } from '@/components/projects/shared/SearchSelect.vue'
import { useAssignableUsers } from '@/composables/useAssignableUsers'
import { formatCalendarDateShort } from '@/utils/datetime'
import { useProjectsStore } from '@/stores/projects'
import { useProjectUsers } from '@/composables/useProjectUsers'
import { formatDate } from '@/utils/permissions'
import { todayISO } from '@/utils/dates'
import { isCalendarOverdue } from '@/utils/datetime'
import type { DeliverableStatus } from '@/types/projects'
import { DELIVERABLE_STATUS_COLORS, DELIVERABLE_STATUS_LABELS } from '@/utils/projectReports'
import DateInput from '@/components/projects/shared/DateInput.vue'
import ProjectModal from '@/components/projects/shared/ProjectModal.vue'
import UserAvatar from '@/components/projects/shared/UserAvatar.vue'
import DeliverableCommentsPanel from '@/components/projects/shared/DeliverableCommentsPanel.vue'

const props = defineProps<{ projectId: string }>()

const projectsStore = useProjectsStore()
const { resolveUser } = useProjectUsers()
const deliverables = computed(() => projectsStore.getProjectDeliverables(props.projectId))
const milestones = computed(() => projectsStore.getProjectMilestones(props.projectId))
const assignable = useAssignableUsers(() => props.projectId)

const assigneeOptions = computed<SearchSelectOption[]>(() =>
  assignable.value.map((u) => ({ value: u.id, label: u.name, hint: u.email })),
)

const milestoneOptions = computed<SearchSelectOption[]>(() =>
  milestones.value.map((m) => ({
    value: m.id,
    label: m.title,
    hint: [m.dueDate ? `Vence ${formatCalendarDateShort(m.dueDate)}` : '', m.completed ? 'Completado' : '']
      .filter(Boolean)
      .join(' · '),
    color: m.completed ? '#22a06b' : '#1d7afc',
  })),
)

// Imágenes/archivos elegidos al crear: se suben al storage justo después de crear.
const pendingFiles = ref<Array<{ file: File; preview: string | null }>>([])
const creating = ref(false)
const createError = ref('')

function onPickFiles(e: Event) {
  const input = e.target as HTMLInputElement
  for (const file of Array.from(input.files ?? [])) {
    pendingFiles.value.push({
      file,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    })
  }
  input.value = ''
}

function removePending(i: number) {
  const item = pendingFiles.value[i]
  if (item?.preview) URL.revokeObjectURL(item.preview)
  pendingFiles.value.splice(i, 1)
}

function resetAdd() {
  for (const f of pendingFiles.value) if (f.preview) URL.revokeObjectURL(f.preview)
  pendingFiles.value = []
  createError.value = ''
  form.value = { title: '', description: '', dueDate: todayISO(), assigneeId: '', milestoneId: '' }
}

const showAdd = ref(false)
const detailId = ref<string | null>(null)
const form = ref({ title: '', description: '', dueDate: todayISO(), assigneeId: '', milestoneId: '' })

const statusBadgeClass: Record<DeliverableStatus, string> = {
  pending: 'deliverable-status--pending',
  in_progress: 'deliverable-status--progress',
  delivered: 'deliverable-status--delivered',
  approved: 'deliverable-status--approved',
}

const detail = computed(() => deliverables.value.find((d) => d.id === detailId.value) ?? null)

const approvedCount = computed(() => deliverables.value.filter((d) => d.status === 'approved').length)
const pendingCount = computed(() =>
  deliverables.value.filter((d) => d.status === 'pending' || d.status === 'in_progress').length,
)
const progressPct = computed(() =>
  deliverables.value.length ? Math.round((approvedCount.value / deliverables.value.length) * 100) : 0,
)

async function add() {
  if (!form.value.title.trim() || creating.value) return
  const formCopy = { ...form.value }
  const files = pendingFiles.value.map((f) => f.file)
  creating.value = true
  createError.value = ''

  try {
    const d = await projectsStore.addDeliverable(props.projectId, formCopy.title, formCopy.dueDate)
    if (d) {
      await projectsStore.updateDeliverable(d.id, {
        description: formCopy.description,
        dueDate: formCopy.dueDate,
        assigneeId: formCopy.assigneeId || null,
        milestoneId: formCopy.milestoneId || null,
      })
      for (const file of files) {
        await projectsStore.addDeliverableAttachment(d.id, file)
      }
    }
    showAdd.value = false
    resetAdd()
  } catch (err) {
    createError.value = err instanceof Error ? err.message : 'No se pudo crear el entregable'
  } finally {
    creating.value = false
  }
}

function userName(id: string | null) {
  if (!id) return '—'
  return resolveUser(id)?.name ?? 'Usuario'
}

function isOverdue(dueDate: string | null, status: DeliverableStatus) {
  if (!dueDate || status === 'approved') return false
  return isCalendarOverdue(dueDate)
}

function previewDescription(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}
</script>

<template>
  <div class="space-y-7">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 class="project-page-title">Entregables</h2>
        <p class="project-page-sub">Seguimiento de entregas, bitácora y archivos</p>
      </div>
      <button type="button" class="ql-btn ql-btn--primary" @click="showAdd = true">
        <Plus :size="18" />
        Nuevo entregable
      </button>
    </div>

    <div class="grid gap-4 sm:grid-cols-3">
      <div class="project-card project-kpi">
        <Package :size="20" class="mb-2 text-[#5bbce4]" />
        <p class="project-kpi__value">{{ deliverables.length }}</p>
        <p class="project-kpi__label">Total entregables</p>
      </div>
      <div class="project-card project-kpi">
        <CheckCircle2 :size="20" class="mb-2 text-[#10b981]" />
        <p class="project-kpi__value">{{ approvedCount }}</p>
        <p class="project-kpi__label">Aprobados</p>
      </div>
      <div class="project-card project-kpi">
        <Clock :size="20" class="mb-2 text-[#f4845f]" />
        <p class="project-kpi__value">{{ pendingCount }}</p>
        <p class="project-kpi__label">Pendientes</p>
      </div>
    </div>

    <div v-if="deliverables.length" class="project-card px-5 py-4">
      <div class="mb-2 flex items-center justify-between text-sm">
        <span class="font-medium text-[#44546f]">Progreso de aprobación</span>
        <span class="font-semibold text-[#172b4d]">{{ progressPct }}%</span>
      </div>
      <div class="h-2 overflow-hidden rounded-full bg-[#091e420f]">
        <div
          class="h-full rounded-full bg-[#10b981] transition-all duration-500"
          :style="{ width: `${progressPct}%` }"
        />
      </div>
    </div>

    <div class="ql-table-wrap deliverables-table">
      <table class="ql-table">
        <thead>
          <tr>
            <th class="deliverables-table__col-title">Entregable</th>
            <th class="deliverables-table__col-user">Responsable</th>
            <th class="deliverables-table__col-date">Vence</th>
            <th class="deliverables-table__col-status">Estado</th>
            <th class="deliverables-table__col-actions" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="d in deliverables"
            :key="d.id"
            class="cursor-pointer"
            @click="detailId = d.id"
          >
            <td class="deliverables-table__col-title">
              <p class="font-semibold text-[#172b4d]">{{ d.title }}</p>
              <p v-if="d.description" class="deliverables-table__desc">
                {{ previewDescription(d.description) }}
              </p>
            </td>
            <td class="deliverables-table__col-user">
              <div v-if="d.assigneeId" class="flex items-center gap-2">
                <UserAvatar :user-id="d.assigneeId" size="sm" />
                <span class="truncate text-sm text-[#44546f]">{{ userName(d.assigneeId) }}</span>
              </div>
              <span v-else class="text-sm text-[#94a3b8]">Sin asignar</span>
            </td>
            <td class="deliverables-table__col-date">
              <span
                class="text-sm"
                :class="isOverdue(d.dueDate, d.status) ? 'font-semibold text-[#ef4444]' : 'text-[#626f86]'"
              >
                {{ formatDate(d.dueDate) }}
              </span>
            </td>
            <td class="deliverables-table__col-status" @click.stop>
              <div class="deliverable-status-wrap">
                <span
                  class="deliverable-status-dot"
                  :style="{ background: DELIVERABLE_STATUS_COLORS[d.status] }"
                />
                <select
                  :value="d.status"
                  class="deliverable-status-select"
                  :class="statusBadgeClass[d.status]"
                  @change="projectsStore.updateDeliverable(d.id, { status: ($event.target as HTMLSelectElement).value as DeliverableStatus }, { optimistic: true })"
                >
                  <option v-for="(label, key) in DELIVERABLE_STATUS_LABELS" :key="key" :value="key">
                    {{ label }}
                  </option>
                </select>
              </div>
            </td>
            <td class="deliverables-table__col-actions" @click.stop>
              <div class="flex items-center justify-end gap-1">
                <button
                  type="button"
                  class="rounded-lg p-2 text-[#626f86] hover:bg-[#f5f5f7] hover:text-[#2d7eb8]"
                  title="Ver detalle"
                  @click="detailId = d.id"
                >
                  <ChevronRight :size="18" />
                </button>
                <button
                  type="button"
                  class="rounded-lg p-2 text-[#626f86] hover:bg-[#f5f5f7] hover:text-red-600"
                  title="Eliminar"
                  @click="projectsStore.deleteDeliverable(d.id)"
                >
                  <Trash2 :size="18" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!deliverables.length" class="px-5 py-10 text-center text-sm text-[#626f86]">
        Sin entregables registrados.
      </p>
    </div>

    <ProjectModal
      v-if="detail"
      :title="detail.title"
      subtitle="Bitácora y archivos del entregable"
      size="lg"
      @close="detailId = null"
    >
      <DeliverableCommentsPanel v-if="detail" :deliverable-id="detail.id" />
    </ProjectModal>

    <ProjectModal
      v-if="showAdd"
      title="Nuevo entregable"
      subtitle="Define qué se entrega, cuándo y quién responde"
      size="lg"
      @close="showAdd = false; resetAdd()"
    >
      <div class="space-y-4">
        <div>
          <label class="project-create-modal__label">Título <span class="text-[#f4845f]">*</span></label>
          <input v-model="form.title" placeholder="Ej. Manual de usuario v1" class="ql-input" />
        </div>
        <div>
          <label class="project-create-modal__label">Descripción</label>
          <textarea v-model="form.description" rows="3" placeholder="Qué incluye y criterios de aceptación" class="ql-input" />
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <DateInput v-model="form.dueDate" label="Fecha de entrega" variant="modal" required />
          <SearchSelect
            v-model="form.assigneeId"
            label="Responsable"
            :options="assigneeOptions"
            placeholder="Sin responsable"
            empty-label="Sin responsable"
            search-placeholder="Buscar persona…"
          />
        </div>
        <SearchSelect
          v-model="form.milestoneId"
          label="Hito vinculado"
          :options="milestoneOptions"
          placeholder="Sin hito vinculado"
          empty-label="Sin hito vinculado"
          search-placeholder="Buscar hito por nombre…"
        />

        <div>
          <label class="project-create-modal__label">Imágenes y archivos</label>
          <div class="flex flex-wrap gap-2">
            <div
              v-for="(f, i) in pendingFiles"
              :key="i"
              class="relative h-20 w-20 overflow-hidden rounded-lg border border-[#dcdfe4] bg-[#f7f8f9]"
            >
              <img v-if="f.preview" :src="f.preview" :alt="f.file.name" class="h-full w-full object-cover" />
              <span v-else class="flex h-full items-center justify-center px-1 text-center text-[10px] text-[#626f86]">
                {{ f.file.name }}
              </span>
              <button
                type="button"
                class="absolute right-0.5 top-0.5 rounded bg-white/90 p-0.5 text-red-600 shadow"
                aria-label="Quitar archivo"
                @click="removePending(i)"
              >
                <X :size="12" />
              </button>
            </div>
            <label
              class="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#a6c5f7] text-xs text-[#0c66e4] hover:bg-[#f5f9ff]"
            >
              <ImagePlus :size="20" />
              Añadir
              <input type="file" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip" class="hidden" @change="onPickFiles" />
            </label>
          </div>
        </div>

        <p v-if="createError" class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{{ createError }}</p>
      </div>
      <template #footer>
        <button type="button" class="btn-brand-ghost" @click="showAdd = false; resetAdd()">Cancelar</button>
        <button type="button" class="btn-brand" :disabled="creating || !form.title.trim()" @click="add">
          <Loader2 v-if="creating" :size="16" class="animate-spin" />
          {{ creating ? 'Creando…' : 'Crear' }}
        </button>
      </template>
    </ProjectModal>
  </div>
</template>

<style scoped>
.deliverables-table {
  overflow-x: auto;
}

.deliverables-table__col-title {
  width: 42%;
  min-width: 220px;
}

.deliverables-table__col-user {
  width: 18%;
  min-width: 140px;
}

.deliverables-table__col-date {
  width: 14%;
  min-width: 110px;
  white-space: nowrap;
}

.deliverables-table__col-status {
  width: 16%;
  min-width: 150px;
}

.deliverables-table__col-actions {
  width: 10%;
  min-width: 88px;
}

.deliverables-table__desc {
  margin-top: 0.35rem;
  font-size: 0.8125rem;
  line-height: 1.45;
  color: #626f86;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.deliverable-status-wrap {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.deliverable-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.deliverable-status-select {
  width: 100%;
  min-width: 8.5rem;
  padding: 0.4rem 0.65rem;
  border-radius: 999px;
  border: 1px solid transparent;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23626f86' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 0.55rem center;
  padding-right: 1.75rem;
}

.deliverable-status--pending {
  background-color: #f1f5f9;
  color: #475569;
}

.deliverable-status--progress {
  background-color: #eef6fc;
  color: #2d7eb8;
}

.deliverable-status--delivered {
  background-color: #e8f6fc;
  color: #1a6fa8;
}

.deliverable-status--approved {
  background-color: #ecfdf5;
  color: #047857;
}
</style>

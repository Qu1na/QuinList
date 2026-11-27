<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Settings2,
  Trash2,
} from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useUiStore } from '@/stores/ui'
import ProjectModal from '@/components/projects/shared/ProjectModal.vue'
import WidgetForm, { type WidgetFormValue } from '@/components/projects/shared/WidgetForm.vue'
import {
  DEFAULT_WIDGET_THEME,
  WidgetTableMissingError,
  buildWidgetJsSnippet,
  buildWidgetSnippet,
  createProjectWidget,
  deleteProjectWidget,
  loadProjectWidgets,
  normalizeOrigin,
  updateProjectWidget,
  type ProjectWidget,
} from '@/services/projectWidgets'
import { buildWidgetAiDoc, downloadTextFile } from '@/services/widgetAiDoc'
import { formatCalendarDateShort, instantToCalendarDate } from '@/utils/datetime'

const props = defineProps<{
  projectId: string
  /** Tickets recibidos por widget (id → total). */
  ticketCounts?: Record<string, number>
}>()
const emit = defineEmits<{
  changed: [widgets: ProjectWidget[]]
  state: [
    state: { loading: boolean; missingTable: boolean; canManage: boolean; busy: boolean; error: string },
  ]
}>()

const auth = useAuthStore()
const projectsStore = useProjectsStore()
const ui = useUiStore()

const widgets = ref<ProjectWidget[]>([])
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const missingTable = ref(false)
const copied = ref<string | null>(null)

const canManage = computed(() => {
  const m = projectsStore.getMyProjectMembership(props.projectId)
  if (!m) return projectsStore.getProject(props.projectId)?.createdBy === auth.currentUserId
  return m.role === 'owner' || m.role === 'admin' || m.canManageTeam
})

const projectName = computed(() => projectsStore.getProject(props.projectId)?.name ?? 'Proyecto')

const LAYOUT_LABEL: Record<string, string> = {
  bubble: 'Burbuja',
  tab: 'Pestaña lateral',
  inline: 'Embebido',
}

function emptyForm(): WidgetFormValue {
  return {
    name: '',
    enabled: true,
    origins: '',
    theme: { ...DEFAULT_WIDGET_THEME },
  }
}

function formFrom(w: ProjectWidget): WidgetFormValue {
  return {
    name: w.name,
    enabled: w.enabled,
    origins: w.allowedOrigins.join('\n'),
    theme: { ...DEFAULT_WIDGET_THEME, ...w.theme },
  }
}

/** Valida y normaliza el formulario; devuelve null y deja `formError` si algo falla. */
function parseForm(f: WidgetFormValue, setError: (m: string) => void) {
  const origins: string[] = []
  for (const line of f.origins.split(/[\n,]/)) {
    if (!line.trim()) continue
    const normalized = normalizeOrigin(line)
    if (!normalized) {
      setError(`Dominio inválido: ${line.trim()}`)
      return null
    }
    if (!origins.includes(normalized)) origins.push(normalized)
  }
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(f.theme.color)) {
    setError('El color debe ser hexadecimal (ej. #0c66e4)')
    return null
  }
  return {
    name: f.name.trim() || 'Soporte',
    enabled: f.enabled,
    allowedOrigins: origins,
    theme: { ...f.theme },
  }
}

function handleError(err: unknown, target = error) {
  if (err instanceof WidgetTableMissingError) {
    missingTable.value = true
    return
  }
  target.value = err instanceof Error ? err.message : 'Ocurrió un error'
}

async function refresh() {
  loading.value = true
  error.value = ''
  try {
    widgets.value = await loadProjectWidgets(props.projectId)
    missingTable.value = false
    emit('changed', widgets.value)
  } catch (err) {
    handleError(err)
  } finally {
    loading.value = false
  }
}

onMounted(refresh)

watch(
  [loading, missingTable, canManage, busy, error],
  () =>
    emit('state', {
      loading: loading.value,
      missingTable: missingTable.value,
      canManage: canManage.value,
      busy: busy.value,
      error: error.value,
    }),
  { immediate: true },
)

// ── Crear (modal en 2 pasos) ──────────────────────────────────────────────────
const createOpen = ref(false)
const createStep = ref(1)
const createForm = ref<WidgetFormValue>(emptyForm())
const createError = ref('')

function createWidget() {
  if (!canManage.value) return
  createForm.value = emptyForm()
  createStep.value = 1
  createError.value = ''
  createOpen.value = true
}

function nextCreateStep() {
  if (!createForm.value.name.trim()) {
    createError.value = 'Ponle un nombre al widget'
    return
  }
  createError.value = ''
  createStep.value = 2
}

async function submitCreate() {
  if (!auth.currentUserId || busy.value) return
  createError.value = ''
  const parsed = parseForm(createForm.value, (m) => (createError.value = m))
  if (!parsed) return
  busy.value = true
  try {
    const w = await createProjectWidget(props.projectId, auth.currentUserId, parsed)
    widgets.value.push(w)
    emit('changed', widgets.value)
    createOpen.value = false
    openDetail(w, 'install')
  } catch (err) {
    handleError(err, createError)
  } finally {
    busy.value = false
  }
}

// ── Detalle (modal con pestañas) ──────────────────────────────────────────────
type DetailTab = 'config' | 'install' | 'ai'
const detailId = ref<string | null>(null)
const detailTab = ref<DetailTab>('config')
const detailForm = ref<WidgetFormValue>(emptyForm())
const detailError = ref('')
const savedFlash = ref(false)

const detail = computed(() => widgets.value.find((w) => w.id === detailId.value) ?? null)

function openDetail(w: ProjectWidget, tab: DetailTab = 'config') {
  detailId.value = w.id
  detailTab.value = tab
  detailForm.value = formFrom(w)
  detailError.value = ''
  savedFlash.value = false
}

function closeDetail() {
  detailId.value = null
}

const isDirty = computed(() => {
  if (!detail.value) return false
  return JSON.stringify(detailForm.value) !== JSON.stringify(formFrom(detail.value))
})

async function saveDetail() {
  const w = detail.value
  if (!w || busy.value) return
  detailError.value = ''
  const parsed = parseForm(detailForm.value, (m) => (detailError.value = m))
  if (!parsed) return
  busy.value = true
  try {
    await updateProjectWidget(w.id, parsed)
    Object.assign(w, parsed, { updatedAt: new Date().toISOString() })
    detailForm.value = formFrom(w)
    emit('changed', widgets.value)
    savedFlash.value = true
    setTimeout(() => (savedFlash.value = false), 2000)
  } catch (err) {
    handleError(err, detailError)
  } finally {
    busy.value = false
  }
}

async function removeDetail() {
  const w = detail.value
  if (!w) return
  const ok = await ui.confirm({
    title: 'Eliminar widget',
    message: `Los sitios que usan «${w.name}» dejarán de poder crear tickets. Los tickets y tareas ya creados se conservan. ¿Continuar?`,
    confirmText: 'Eliminar',
    variant: 'danger',
  })
  if (!ok) return
  busy.value = true
  try {
    await deleteProjectWidget(w.id)
    widgets.value = widgets.value.filter((x) => x.id !== w.id)
    emit('changed', widgets.value)
    closeDetail()
  } catch (err) {
    handleError(err, detailError)
  } finally {
    busy.value = false
  }
}

const htmlSnippet = computed(() =>
  detail.value ? buildWidgetSnippet(detail.value, { withUser: true }) : '',
)
const jsSnippet = computed(() => (detail.value ? buildWidgetJsSnippet(detail.value) : ''))
const aiDoc = computed(() => (detail.value ? buildWidgetAiDoc(detail.value, projectName.value) : ''))
const demoUrl = computed(() =>
  detail.value ? `/widget/demo.html?key=${encodeURIComponent(detail.value.publicKey)}` : '',
)

function slug(text: string) {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'widget'
  )
}

function downloadAiDoc() {
  if (!detail.value) return
  downloadTextFile(`SKILL-quinlist-widget-${slug(detail.value.name)}.md`, aiDoc.value)
}

async function copy(text: string, id: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = id
    setTimeout(() => {
      if (copied.value === id) copied.value = null
    }, 1800)
  } catch {
    detailError.value = 'No se pudo copiar al portapapeles'
  }
}

function createdLabel(w: ProjectWidget) {
  return w.createdAt ? formatCalendarDateShort(instantToCalendarDate(w.createdAt)) : '—'
}

defineExpose({ createWidget })
</script>

<template>
  <!-- Tabla de widgets (sin widgets, la página muestra su propio onboarding). -->
  <section v-if="!loading && widgets.length" class="project-card project-card--lg">
    <div class="mb-4">
      <h3 class="text-base font-semibold text-[#172b4d]">Tus widgets</h3>
      <p class="mt-0.5 text-sm text-[#626f86]">Haz clic en un widget para configurarlo, instalarlo o ver su documentación.</p>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full min-w-[620px] text-left text-sm">
        <thead>
          <tr class="border-b border-[#ebecf0] text-xs uppercase tracking-wide text-[#626f86]">
            <th class="py-2 pl-2 pr-3 font-semibold">Widget</th>
            <th class="py-2 pr-3 font-semibold">Diseño</th>
            <th class="py-2 pr-3 font-semibold">Dominios</th>
            <th class="py-2 pr-3 text-right font-semibold">Tickets</th>
            <th class="py-2 pr-3 font-semibold">Estado</th>
            <th class="py-2 pr-2 font-semibold">Creado</th>
            <th class="w-6" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="w in widgets"
            :key="w.id"
            class="wp-row"
            tabindex="0"
            @click="openDetail(w)"
            @keydown.enter="openDetail(w)"
          >
            <td class="py-3 pl-2 pr-3">
              <span class="flex items-center gap-3">
                <span class="wp-dot" :style="{ background: w.theme.color }" />
                <span class="min-w-0">
                  <span class="block truncate font-semibold text-[#172b4d]">{{ w.name }}</span>
                  <span class="block font-mono text-[11px] text-[#8590a2]">{{ w.publicKey.slice(0, 14) }}…</span>
                </span>
              </span>
            </td>
            <td class="py-3 pr-3 text-[#44546f]">{{ LAYOUT_LABEL[w.theme.layout] ?? w.theme.layout }}</td>
            <td class="py-3 pr-3 text-[#44546f]">
              <span v-if="w.allowedOrigins.length" :title="w.allowedOrigins.join(', ')">
                {{ w.allowedOrigins[0] }}<span v-if="w.allowedOrigins.length > 1" class="text-[#8590a2]"> +{{ w.allowedOrigins.length - 1 }}</span>
              </span>
              <span v-else class="text-amber-700">Cualquiera</span>
            </td>
            <td class="py-3 pr-3 text-right font-semibold tabular-nums text-[#172b4d]">{{ ticketCounts?.[w.id] ?? 0 }}</td>
            <td class="py-3 pr-3">
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                :class="w.enabled ? 'bg-[#dcfff1] text-[#1f845a]' : 'bg-[#f1f2f4] text-[#626f86]'"
              >
                {{ w.enabled ? 'Activo' : 'Inactivo' }}
              </span>
            </td>
            <td class="whitespace-nowrap py-3 pr-2 text-xs text-[#626f86]">{{ createdLabel(w) }}</td>
            <td class="py-3 pr-2 text-[#8590a2]"><ChevronRight :size="16" /></td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <!-- Modal: crear widget -->
  <ProjectModal
    v-if="createOpen"
    title="Nuevo widget de soporte"
    :subtitle="createStep === 1 ? 'Paso 1 de 2 · Nombre y diseño' : 'Paso 2 de 2 · Apariencia y seguridad'"
    :step="createStep"
    :total-steps="2"
    size="lg"
    @close="createOpen = false"
  >
    <WidgetForm v-model="createForm" :section="createStep === 1 ? 'basics' : 'look'" :disabled="busy" />
    <p v-if="createError" class="mt-4 text-sm text-red-600">{{ createError }}</p>
    <p v-if="missingTable" class="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
      Falta ejecutar <code>docs/migration-support-widget.sql</code> en MatuDB.
    </p>

    <template #footer>
      <button v-if="createStep === 2" type="button" class="ql-btn ql-btn--ghost" :disabled="busy" @click="createStep = 1">
        <ArrowLeft :size="16" /> Atrás
      </button>
      <button v-else type="button" class="ql-btn ql-btn--ghost" @click="createOpen = false">Cancelar</button>
      <button v-if="createStep === 1" type="button" class="ql-btn ql-btn--primary" @click="nextCreateStep">
        Continuar <ArrowRight :size="16" />
      </button>
      <button v-else type="button" class="ql-btn ql-btn--primary" :disabled="busy" @click="submitCreate">
        <Loader2 v-if="busy" :size="16" class="animate-spin" />
        Crear widget
      </button>
    </template>
  </ProjectModal>

  <!-- Modal: detalle del widget -->
  <ProjectModal
    v-if="detail"
    :title="detail.name"
    :subtitle="`${LAYOUT_LABEL[detail.theme.layout] ?? ''} · ${ticketCounts?.[detail.id] ?? 0} tickets · ${detail.enabled ? 'Activo' : 'Inactivo'}`"
    size="lg"
    @close="closeDetail"
  >
    <nav class="wp-tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="detailTab === 'config'" @click="detailTab = 'config'">
        <Settings2 :size="15" /> Configuración
      </button>
      <button type="button" role="tab" :aria-selected="detailTab === 'install'" @click="detailTab = 'install'">
        <Code2 :size="15" /> Instalación
      </button>
      <button type="button" role="tab" :aria-selected="detailTab === 'ai'" @click="detailTab = 'ai'">
        <Bot :size="15" /> Documentación IA
      </button>
    </nav>

    <!-- Configuración -->
    <div v-if="detailTab === 'config'">
      <WidgetForm v-model="detailForm" :disabled="!canManage || busy" show-enabled />
    </div>

    <!-- Instalación -->
    <div v-else-if="detailTab === 'install'" class="space-y-4">
      <div class="flex flex-wrap items-center gap-2 rounded-xl bg-[#f7f8f9] px-4 py-3 text-sm">
        <span class="text-[#626f86]">Clave pública</span>
        <code class="min-w-0 flex-1 break-all font-mono text-[#172b4d]">{{ detail.publicKey }}</code>
        <button type="button" class="wp-mini" @click="copy(detail.publicKey, 'key')">
          <Check v-if="copied === 'key'" :size="14" /><Copy v-else :size="14" />
          {{ copied === 'key' ? 'Copiada' : 'Copiar' }}
        </button>
      </div>

      <div>
        <p class="mb-2 text-sm font-semibold text-[#172b4d]">HTML <span class="font-normal text-[#626f86]">— pegar antes de &lt;/body&gt;</span></p>
        <div class="relative">
          <pre class="wp-code"><code>{{ htmlSnippet }}</code></pre>
          <button type="button" class="wp-code__copy" @click="copy(htmlSnippet, 'html')">
            {{ copied === 'html' ? 'Copiado ✓' : 'Copiar' }}
          </button>
        </div>
      </div>
      <div>
        <p class="mb-2 text-sm font-semibold text-[#172b4d]">JavaScript <span class="font-normal text-[#626f86]">— React, Vue, Angular…</span></p>
        <div class="relative">
          <pre class="wp-code"><code>{{ jsSnippet }}</code></pre>
          <button type="button" class="wp-code__copy" @click="copy(jsSnippet, 'js')">
            {{ copied === 'js' ? 'Copiado ✓' : 'Copiar' }}
          </button>
        </div>
      </div>
      <a :href="demoUrl" target="_blank" rel="noopener" class="ql-btn ql-btn--ghost inline-flex">
        <ExternalLink :size="16" /> Probar este widget en vivo
      </a>
    </div>

    <!-- Documentación para IA -->
    <div v-else class="space-y-3">
      <div class="flex gap-3 rounded-xl border border-[#e9f2ff] bg-[#f5f9ff] p-4 text-sm text-[#44546f]">
        <Bot :size="20" class="mt-0.5 shrink-0 text-[#0c66e4]" />
        <p>
          Guía tipo <strong>skill</strong> con la clave y URLs reales de este widget. Pásala a tu IA
          (Claude, Cursor, Copilot…) o al equipo del cliente para que integre el widget sin errores.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="ql-btn ql-btn--primary" @click="copy(aiDoc, 'ai')">
          <Check v-if="copied === 'ai'" :size="16" /><Copy v-else :size="16" />
          {{ copied === 'ai' ? 'Copiado' : 'Copiar documentación' }}
        </button>
        <button type="button" class="ql-btn ql-btn--ghost" @click="downloadAiDoc">
          <Download :size="16" /> Descargar .md
        </button>
      </div>
      <pre class="wp-code wp-code--doc"><code>{{ aiDoc }}</code></pre>
    </div>

    <p v-if="detailError" class="mt-4 text-sm text-red-600">{{ detailError }}</p>

    <template #footer>
      <button
        v-if="canManage"
        type="button"
        class="ql-btn ql-btn--ghost mr-auto text-red-600 hover:bg-red-50"
        :disabled="busy"
        @click="removeDetail"
      >
        <Trash2 :size="16" /> Eliminar
      </button>
      <button type="button" class="ql-btn ql-btn--ghost" @click="closeDetail">Cerrar</button>
      <button
        v-if="canManage && detailTab === 'config'"
        type="button"
        class="ql-btn ql-btn--primary"
        :disabled="busy || (!isDirty && !savedFlash)"
        @click="saveDetail"
      >
        <Loader2 v-if="busy" :size="16" class="animate-spin" />
        {{ savedFlash ? 'Guardado ✓' : 'Guardar cambios' }}
      </button>
    </template>
  </ProjectModal>
</template>

<style scoped>
.wp-row {
  cursor: pointer;
  border-bottom: 1px solid #f1f2f4;
  transition: background 0.12s ease;
}

.wp-row:hover,
.wp-row:focus-visible {
  background: #f7f8f9;
  outline: none;
}

.wp-row:last-child {
  border-bottom: 0;
}

.wp-dot {
  width: 0.75rem;
  height: 0.75rem;
  flex: none;
  border-radius: 999px;
  box-shadow: 0 0 0 3px rgba(9, 30, 66, 0.06);
}

.wp-tabs {
  display: flex;
  gap: 2px;
  margin-bottom: 1.25rem;
  padding: 3px;
  border-radius: 0.7rem;
  background: #f1f2f4;
}

.wp-tabs button {
  display: inline-flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  border: 0;
  border-radius: 0.55rem;
  background: transparent;
  padding: 0.5rem 0.75rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: #44546f;
}

.wp-tabs button[aria-selected='true'] {
  background: #fff;
  color: #0c66e4;
  box-shadow: 0 1px 2px rgba(9, 30, 66, 0.12);
}

.wp-mini {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border: 0;
  background: transparent;
  font-weight: 600;
  color: #0c66e4;
}

.wp-code {
  max-height: 16rem;
  overflow: auto;
  border-radius: 0.75rem;
  background: #1d2125;
  padding: 1rem 1.1rem;
  font-size: 0.75rem;
  line-height: 1.6;
  color: #dee4ea;
  white-space: pre;
}

.wp-code--doc {
  max-height: 22rem;
  white-space: pre-wrap;
}

.wp-code__copy {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  border: 0;
  border-radius: 0.4rem;
  background: rgba(255, 255, 255, 0.12);
  padding: 0.25rem 0.55rem;
  font-size: 0.75rem;
  color: #fff;
}
</style>

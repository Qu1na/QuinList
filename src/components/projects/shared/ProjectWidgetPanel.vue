<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Check, Copy, ExternalLink, LifeBuoy, Loader2, Plus, Trash2 } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useUiStore } from '@/stores/ui'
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
  type WidgetLayout,
  type WidgetTheme,
} from '@/services/projectWidgets'

const props = defineProps<{
  projectId: string
  /** Tickets recibidos por widget (id → total). */
  ticketCounts?: Record<string, number>
}>()
const emit = defineEmits<{ changed: [widgets: ProjectWidget[]] }>()

const auth = useAuthStore()
const projectsStore = useProjectsStore()
const ui = useUiStore()

const widgets = ref<ProjectWidget[]>([])
const selectedId = ref<string | null>(null)
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const missingTable = ref(false)
const savedFlash = ref(false)
const copied = ref<string | null>(null)

const form = ref({
  name: 'Soporte',
  enabled: true,
  origins: '',
  theme: { ...DEFAULT_WIDGET_THEME } as WidgetTheme,
})

const canManage = computed(() => {
  const m = projectsStore.getMyProjectMembership(props.projectId)
  if (!m) return projectsStore.getProject(props.projectId)?.createdBy === auth.currentUserId
  return m.role === 'owner' || m.role === 'admin' || m.canManageTeam
})

const selected = computed(() => widgets.value.find((w) => w.id === selectedId.value) ?? null)

const layouts: Array<{ value: WidgetLayout; label: string; desc: string }> = [
  { value: 'bubble', label: 'Burbuja flotante', desc: 'Botón redondo en la esquina; abre un panel tipo chat.' },
  { value: 'tab', label: 'Pestaña lateral', desc: 'Pestaña "Soporte" en el borde; abre un panel lateral.' },
  { value: 'inline', label: 'Embebido', desc: 'Formulario dentro de una sección de tu página.' },
]

const htmlSnippet = computed(() =>
  selected.value ? buildWidgetSnippet({ ...selected.value, theme: form.value.theme }, { withUser: true }) : '',
)
const jsSnippet = computed(() =>
  selected.value ? buildWidgetJsSnippet({ ...selected.value, theme: form.value.theme }) : '',
)
const demoUrl = computed(() =>
  selected.value ? `/widget/demo.html?key=${encodeURIComponent(selected.value.publicKey)}` : '',
)

function fillForm(w: ProjectWidget | null) {
  if (!w) return
  form.value = {
    name: w.name,
    enabled: w.enabled,
    origins: w.allowedOrigins.join('\n'),
    theme: { ...DEFAULT_WIDGET_THEME, ...w.theme },
  }
}

watch(selected, (w) => fillForm(w))

function handleError(err: unknown) {
  if (err instanceof WidgetTableMissingError) {
    missingTable.value = true
    error.value = ''
    return
  }
  error.value = err instanceof Error ? err.message : 'Ocurrió un error'
}

async function refresh() {
  loading.value = true
  error.value = ''
  try {
    widgets.value = await loadProjectWidgets(props.projectId)
    emit('changed', widgets.value)
    missingTable.value = false
    if (!selectedId.value || !widgets.value.some((w) => w.id === selectedId.value)) {
      selectedId.value = widgets.value[0]?.id ?? null
    }
  } catch (err) {
    handleError(err)
  } finally {
    loading.value = false
  }
}

onMounted(refresh)

async function createWidget() {
  if (!auth.currentUserId || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const w = await createProjectWidget(props.projectId, auth.currentUserId)
    widgets.value.push(w)
    selectedId.value = w.id
    emit('changed', widgets.value)
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
}

async function saveWidget() {
  const w = selected.value
  if (!w || busy.value) return
  const origins: string[] = []
  for (const line of form.value.origins.split(/[\n,]/)) {
    if (!line.trim()) continue
    const normalized = normalizeOrigin(line)
    if (!normalized) {
      error.value = `Dominio inválido: ${line.trim()}`
      return
    }
    if (!origins.includes(normalized)) origins.push(normalized)
  }
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(form.value.theme.color)) {
    error.value = 'El color debe ser hexadecimal (ej. #0c66e4)'
    return
  }
  busy.value = true
  error.value = ''
  const updates = {
    name: form.value.name,
    enabled: form.value.enabled,
    allowedOrigins: origins,
    theme: { ...form.value.theme },
  }
  try {
    await updateProjectWidget(w.id, updates)
    Object.assign(w, updates, { updatedAt: new Date().toISOString() })
    emit('changed', widgets.value)
    form.value.origins = origins.join('\n')
    savedFlash.value = true
    setTimeout(() => (savedFlash.value = false), 2000)
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
}

async function removeWidget() {
  const w = selected.value
  if (!w) return
  const ok = await ui.confirm({
    title: 'Eliminar widget',
    message: 'Los sitios que usan esta clave dejarán de poder crear tickets. ¿Continuar?',
    confirmText: 'Eliminar',
    variant: 'danger',
  })
  if (!ok) return
  busy.value = true
  try {
    await deleteProjectWidget(w.id)
    widgets.value = widgets.value.filter((x) => x.id !== w.id)
    selectedId.value = widgets.value[0]?.id ?? null
    emit('changed', widgets.value)
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
}

async function copy(text: string, id: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = id
    setTimeout(() => {
      if (copied.value === id) copied.value = null
    }, 1800)
  } catch {
    error.value = 'No se pudo copiar al portapapeles'
  }
}
</script>

<template>
  <div class="project-card project-card--lg">
    <div class="mb-1 flex flex-wrap items-center justify-between gap-3">
      <h3 class="flex items-center gap-2 text-base font-semibold text-[#172b4d]">
        <LifeBuoy :size="20" class="text-[#0c66e4]" />
        Configuración de widgets
      </h3>
      <button
        v-if="canManage && !missingTable"
        type="button"
        class="ql-btn ql-btn--primary text-sm"
        :disabled="busy"
        @click="createWidget"
      >
        <Plus :size="16" /> Nuevo widget
      </button>
    </div>
    <p class="mb-5 text-sm text-[#626f86]">
      Inserta un formulario de soporte en el software de tus clientes. Cada ticket llega como una
      <strong>tarea</strong> en este proyecto, con el nombre y correo del cliente.
    </p>

    <div v-if="loading" class="flex items-center gap-2 text-sm text-[#626f86]">
      <Loader2 :size="16" class="animate-spin" /> Cargando…
    </div>

    <div v-else-if="missingTable" class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
      Para activar el widget ejecuta <code>docs/migration-support-widget.sql</code> en la consola SQL de
      MatuDB y vuelve a abrir esta sección.
    </div>

    <div v-else-if="!widgets.length" class="rounded-lg border border-dashed border-[#dcdfe4] p-6 text-center text-sm text-[#626f86]">
      Aún no hay widgets. {{ canManage ? 'Crea uno para obtener el código de instalación.' : 'Pide a un administrador que cree uno.' }}
    </div>

    <div v-else class="space-y-6">
      <div class="flex flex-wrap gap-2">
        <button
          v-for="w in widgets"
          :key="w.id"
          type="button"
          class="rounded-full border px-3 py-1 text-sm"
          :class="w.id === selectedId ? 'border-[#0c66e4] bg-[#e9f2ff] text-[#0c66e4]' : 'border-[#dcdfe4] text-[#44546f]'"
          @click="selectedId = w.id"
        >
          {{ w.name }}
          <span class="ml-1 rounded-full bg-white/70 px-1.5 text-xs font-semibold">{{ ticketCounts?.[w.id] ?? 0 }}</span>
          <span v-if="!w.enabled" class="ml-1 text-xs text-[#626f86]">(inactivo)</span>
        </button>
      </div>

      <template v-if="selected">
        <div class="rounded-lg bg-[#f7f8f9] p-3 text-sm">
          <span class="text-[#626f86]">Clave pública:</span>
          <code class="ml-1 break-all font-mono text-[#172b4d]">{{ selected.publicKey }}</code>
          <button type="button" class="ml-2 inline-flex items-center gap-1 text-[#0c66e4]" @click="copy(selected.publicKey, 'key')">
            <Check v-if="copied === 'key'" :size="14" /><Copy v-else :size="14" />
            {{ copied === 'key' ? 'Copiada' : 'Copiar' }}
          </button>
        </div>

        <fieldset :disabled="!canManage || busy" class="space-y-5">
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="text-sm">
              <span class="mb-1.5 block font-medium text-[#44546f]">Nombre interno</span>
              <input v-model="form.name" class="ql-input" maxlength="60" />
            </label>
            <label class="flex items-center gap-2 self-end pb-2 text-sm font-medium text-[#44546f]">
              <input v-model="form.enabled" type="checkbox" class="rounded border-[#c7c7cc]" />
              Widget activo (acepta tickets)
            </label>
          </div>

          <div>
            <span class="mb-2 block text-sm font-medium text-[#44546f]">Diseño</span>
            <div class="grid gap-3 sm:grid-cols-3">
              <button
                v-for="l in layouts"
                :key="l.value"
                type="button"
                class="rounded-xl border p-3 text-left transition"
                :class="form.theme.layout === l.value ? 'border-[#0c66e4] ring-2 ring-[#0c66e4]/20' : 'border-[#dcdfe4] hover:border-[#a6c5f7]'"
                @click="form.theme.layout = l.value"
              >
                <div class="relative mb-2 h-16 overflow-hidden rounded-lg bg-[#f1f2f4]">
                  <span
                    v-if="l.value === 'bubble'"
                    class="absolute bottom-2 right-2 h-6 w-6 rounded-full"
                    :style="{ background: form.theme.color }"
                  />
                  <span
                    v-else-if="l.value === 'tab'"
                    class="absolute right-0 top-3 h-10 w-3 rounded-l"
                    :style="{ background: form.theme.color }"
                  />
                  <span v-else class="absolute inset-x-3 inset-y-2 rounded border-2 bg-white" :style="{ borderColor: form.theme.color }" />
                </div>
                <span class="block text-sm font-semibold text-[#172b4d]">{{ l.label }}</span>
                <span class="block text-xs text-[#626f86]">{{ l.desc }}</span>
              </button>
            </div>
          </div>

          <div class="grid gap-4 sm:grid-cols-3">
            <label class="text-sm">
              <span class="mb-1.5 block font-medium text-[#44546f]">Color</span>
              <span class="flex items-center gap-2">
                <input v-model="form.theme.color" type="color" class="h-9 w-12 cursor-pointer rounded border border-[#dcdfe4]" />
                <input v-model="form.theme.color" class="ql-input" maxlength="7" />
              </span>
            </label>
            <label class="text-sm">
              <span class="mb-1.5 block font-medium text-[#44546f]">Posición</span>
              <select v-model="form.theme.position" class="ql-input">
                <option value="right">Derecha</option>
                <option value="left">Izquierda</option>
              </select>
            </label>
            <label class="text-sm">
              <span class="mb-1.5 block font-medium text-[#44546f]">Título</span>
              <input v-model="form.theme.title" class="ql-input" maxlength="60" />
            </label>
          </div>

          <label class="block text-sm">
            <span class="mb-1.5 block font-medium text-[#44546f]">Mensaje de bienvenida</span>
            <input v-model="form.theme.greeting" class="ql-input" maxlength="160" />
          </label>

          <label class="block text-sm">
            <span class="mb-1.5 block font-medium text-[#44546f]">Dominios autorizados (uno por línea)</span>
            <textarea
              v-model="form.origins"
              rows="3"
              class="ql-input font-mono"
              placeholder="app.micliente.com&#10;*.micliente.com"
            />
            <span class="mt-1 block text-xs text-[#626f86]">
              Recomendado. Si lo dejas vacío, cualquier sitio con la clave podrá enviar tickets.
            </span>
          </label>
        </fieldset>

        <p v-if="error" class="text-sm text-red-600">{{ error }}</p>

        <div v-if="canManage" class="flex flex-wrap items-center gap-2">
          <button type="button" class="ql-btn ql-btn--primary" :disabled="busy" @click="saveWidget">
            <Loader2 v-if="busy" :size="16" class="animate-spin" />
            {{ savedFlash ? 'Guardado ✓' : 'Guardar cambios' }}
          </button>
          <a :href="demoUrl" target="_blank" rel="noopener" class="ql-btn ql-btn--ghost">
            <ExternalLink :size="16" /> Ver diseños en vivo
          </a>
          <button type="button" class="ql-btn ql-btn--ghost ml-auto text-red-600 hover:bg-red-50" :disabled="busy" @click="removeWidget">
            <Trash2 :size="16" /> Eliminar
          </button>
        </div>

        <section class="space-y-3 border-t border-[#ebebed] pt-5">
          <h4 class="text-sm font-semibold text-[#172b4d]">Instalación</h4>
          <p class="text-sm text-[#626f86]">
            Opción 1 · HTML: pega antes de <code>&lt;/body&gt;</code>. Reemplaza las variables por los datos del
            usuario logueado en el software del cliente (o quítalas para que el cliente los escriba).
          </p>
          <div class="relative">
            <pre class="overflow-x-auto rounded-lg bg-[#1d2125] p-4 text-xs leading-relaxed text-[#dee4ea]"><code>{{ htmlSnippet }}</code></pre>
            <button type="button" class="absolute right-2 top-2 rounded bg-white/10 px-2 py-1 text-xs text-white" @click="copy(htmlSnippet, 'html')">
              {{ copied === 'html' ? 'Copiado ✓' : 'Copiar' }}
            </button>
          </div>
          <p class="text-sm text-[#626f86]">Opción 2 · JavaScript (SPA: React, Vue, Angular…):</p>
          <div class="relative">
            <pre class="overflow-x-auto rounded-lg bg-[#1d2125] p-4 text-xs leading-relaxed text-[#dee4ea]"><code>{{ jsSnippet }}</code></pre>
            <button type="button" class="absolute right-2 top-2 rounded bg-white/10 px-2 py-1 text-xs text-white" @click="copy(jsSnippet, 'js')">
              {{ copied === 'js' ? 'Copiado ✓' : 'Copiar' }}
            </button>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

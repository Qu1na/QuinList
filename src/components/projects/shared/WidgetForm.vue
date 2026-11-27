<script setup lang="ts">
import { computed } from 'vue'
import type { WidgetLayout, WidgetTheme } from '@/services/projectWidgets'

export interface WidgetFormValue {
  name: string
  enabled: boolean
  origins: string
  theme: WidgetTheme
}

const model = defineModel<WidgetFormValue>({ required: true })

const props = withDefaults(
  defineProps<{
    /** 'basics' = nombre + diseño · 'look' = apariencia + dominios · 'all' = todo */
    section?: 'basics' | 'look' | 'all'
    showEnabled?: boolean
    disabled?: boolean
  }>(),
  { section: 'all', showEnabled: false, disabled: false },
)

const showBasics = computed(() => props.section !== 'look')
const showLook = computed(() => props.section !== 'basics')

const layouts: Array<{ value: WidgetLayout; label: string; desc: string }> = [
  { value: 'bubble', label: 'Burbuja flotante', desc: 'Botón en la esquina que abre un panel tipo chat.' },
  { value: 'tab', label: 'Pestaña lateral', desc: 'Pestaña “Soporte” en el borde con panel lateral.' },
  { value: 'inline', label: 'Embebido', desc: 'Formulario dentro de una sección de la página.' },
]

const swatches = ['#0c66e4', '#1f845a', '#6e5dc6', '#c9372c', '#f4845f', '#172b4d']
</script>

<template>
  <fieldset :disabled="disabled" class="space-y-5">
    <template v-if="showBasics">
      <label class="block text-sm">
        <span class="project-create-modal__label">Nombre del widget</span>
        <input
          v-model="model.name"
          class="ql-input"
          maxlength="60"
          placeholder="Ej. Soporte — App Clínica Andes"
        />
        <span class="mt-1 block text-xs text-[#626f86]">Solo lo ves tú; sirve para distinguir clientes.</span>
      </label>

      <div>
        <span class="project-create-modal__label">Diseño</span>
        <div class="grid gap-3 sm:grid-cols-3">
          <button
            v-for="l in layouts"
            :key="l.value"
            type="button"
            class="wf-layout"
            :class="{ 'wf-layout--on': model.theme.layout === l.value }"
            @click="model.theme.layout = l.value"
          >
            <span class="wf-layout__preview">
              <span class="wf-layout__page" />
              <span
                v-if="l.value === 'bubble'"
                class="absolute bottom-2 h-5 w-5 rounded-full shadow"
                :class="model.theme.position === 'left' ? 'left-2' : 'right-2'"
                :style="{ background: model.theme.color }"
              />
              <span
                v-else-if="l.value === 'tab'"
                class="absolute top-3 h-9 w-2.5"
                :class="model.theme.position === 'left' ? 'left-0 rounded-r' : 'right-0 rounded-l'"
                :style="{ background: model.theme.color }"
              />
              <span v-else class="absolute inset-x-6 bottom-2 top-5 rounded border-2 bg-white" :style="{ borderColor: model.theme.color }" />
            </span>
            <span class="block text-sm font-semibold text-[#172b4d]">{{ l.label }}</span>
            <span class="block text-xs leading-snug text-[#626f86]">{{ l.desc }}</span>
          </button>
        </div>
      </div>
    </template>

    <template v-if="showLook">
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="text-sm">
          <span class="project-create-modal__label">Color principal</span>
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="c in swatches"
              :key="c"
              type="button"
              class="h-7 w-7 rounded-full ring-offset-2 transition"
              :class="model.theme.color.toLowerCase() === c ? 'ring-2 ring-[#172b4d]' : 'hover:scale-110'"
              :style="{ background: c }"
              :aria-label="`Color ${c}`"
              @click="model.theme.color = c"
            />
            <input
              v-model="model.theme.color"
              type="color"
              class="h-7 w-9 cursor-pointer rounded border border-[#dcdfe4] bg-white p-0.5"
              aria-label="Color personalizado"
            />
          </div>
        </div>
        <label class="block text-sm">
          <span class="project-create-modal__label">Posición</span>
          <select v-model="model.theme.position" class="ql-input">
            <option value="right">Derecha</option>
            <option value="left">Izquierda</option>
          </select>
        </label>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block text-sm">
          <span class="project-create-modal__label">Título del panel</span>
          <input v-model="model.theme.title" class="ql-input" maxlength="60" placeholder="Soporte" />
        </label>
        <label class="block text-sm">
          <span class="project-create-modal__label">Mensaje de bienvenida</span>
          <input v-model="model.theme.greeting" class="ql-input" maxlength="160" />
        </label>
      </div>

      <label class="block text-sm">
        <span class="project-create-modal__label">Dominios autorizados</span>
        <textarea
          v-model="model.origins"
          rows="3"
          class="ql-input font-mono text-[13px]"
          placeholder="app.micliente.com&#10;*.micliente.com"
        />
        <span class="mt-1 block text-xs text-[#626f86]">
          Uno por línea. Recomendado: solo esos sitios podrán enviar tickets. Vacío = cualquier sitio con la clave.
        </span>
      </label>

      <label
        v-if="showEnabled"
        class="flex items-center justify-between gap-3 rounded-xl border border-[#ebecf0] bg-[#fafbfc] px-4 py-3 text-sm"
      >
        <span>
          <span class="block font-semibold text-[#172b4d]">Widget activo</span>
          <span class="block text-xs text-[#626f86]">Si lo desactivas, deja de aceptar tickets nuevos.</span>
        </span>
        <input v-model="model.enabled" type="checkbox" class="h-5 w-5 rounded border-[#c7c7cc]" />
      </label>
    </template>
  </fieldset>
</template>

<style scoped>
.wf-layout {
  padding: 0.7rem;
  border: 1px solid #dcdfe4;
  border-radius: 0.85rem;
  background: #fff;
  text-align: left;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.wf-layout:hover {
  border-color: #a6c5f7;
}

.wf-layout--on {
  border-color: #0c66e4;
  box-shadow: 0 0 0 3px rgba(12, 102, 228, 0.15);
}

.wf-layout__preview {
  position: relative;
  display: block;
  height: 4.5rem;
  margin-bottom: 0.6rem;
  overflow: hidden;
  border-radius: 0.6rem;
  background: #f1f2f4;
}

.wf-layout__page {
  position: absolute;
  inset: 0.55rem 1.6rem auto 0.6rem;
  height: 0.45rem;
  border-radius: 999px;
  background: #dcdfe4;
  box-shadow:
    0 0.8rem 0 #e4e6ea,
    0 1.6rem 0 #e4e6ea;
}
</style>

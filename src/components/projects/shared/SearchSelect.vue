<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Check, ChevronDown, Search, X } from '@lucide/vue'

export interface SearchSelectOption {
  value: string
  label: string
  hint?: string
  /** Color del punto/indicador (opcional). */
  color?: string
}

const model = defineModel<string>({ default: '' })

const props = withDefaults(
  defineProps<{
    options: SearchSelectOption[]
    placeholder?: string
    emptyLabel?: string
    searchPlaceholder?: string
    label?: string
  }>(),
  {
    placeholder: 'Seleccionar…',
    emptyLabel: 'Ninguno',
    searchPlaceholder: 'Buscar…',
    label: '',
  },
)

const open = ref(false)
const query = ref('')
const active = ref(0)
const root = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)

const selected = computed(() => props.options.find((o) => o.value === model.value) ?? null)

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** Cada palabra escrita debe aparecer (en cualquier orden) en el nombre o el detalle. */
const matches = computed(() => {
  const terms = normalize(query.value).split(/\s+/).filter(Boolean)
  if (!terms.length) return props.options
  return props.options.filter((o) => {
    const hay = normalize(`${o.label} ${o.hint ?? ''}`)
    return terms.every((t) => hay.includes(t))
  })
})

/** Se muestran máx. 50: con miles de hitos sigue siendo instantáneo. */
const filtered = computed(() => matches.value.slice(0, 50))
const totalMatches = computed(() => matches.value.length)

watch(query, () => (active.value = 0))

function toggle() {
  open.value = !open.value
  if (open.value) {
    query.value = ''
    void nextTick(() => input.value?.focus())
  }
}

function choose(value: string) {
  model.value = value
  open.value = false
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    active.value = Math.min(active.value + 1, filtered.value.length - 1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    active.value = Math.max(active.value - 1, 0)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const opt = filtered.value[active.value]
    if (opt) choose(opt.value)
  } else if (e.key === 'Escape') {
    open.value = false
  }
}

function onDocClick(e: MouseEvent) {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}

watch(open, (isOpen) => {
  if (isOpen) document.addEventListener('mousedown', onDocClick)
  else document.removeEventListener('mousedown', onDocClick)
})

onBeforeUnmount(() => document.removeEventListener('mousedown', onDocClick))
</script>

<template>
  <div ref="root" class="ss">
    <label v-if="label" class="project-create-modal__label">{{ label }}</label>
    <button type="button" class="ss__trigger ql-input" :aria-expanded="open" @click="toggle">
      <span v-if="selected" class="flex min-w-0 items-center gap-2">
        <span v-if="selected.color" class="ss__dot" :style="{ background: selected.color }" />
        <span class="truncate text-[#172b4d]">{{ selected.label }}</span>
        <span v-if="selected.hint" class="truncate text-xs text-[#8590a2]">{{ selected.hint }}</span>
      </span>
      <span v-else class="truncate text-[#8590a2]">{{ placeholder }}</span>
      <span class="ml-auto flex items-center gap-1">
        <X
          v-if="selected"
          :size="14"
          class="text-[#8590a2] hover:text-[#172b4d]"
          role="button"
          aria-label="Quitar selección"
          @click.stop="choose('')"
        />
        <ChevronDown :size="16" class="text-[#626f86]" />
      </span>
    </button>

    <div v-if="open" class="ss__panel" role="listbox">
      <div class="ss__search">
        <Search :size="15" class="text-[#8590a2]" />
        <input
          ref="input"
          v-model="query"
          :placeholder="searchPlaceholder"
          class="ss__input"
          @keydown="onKey"
        />
      </div>
      <div class="ss__list">
        <button type="button" class="ss__opt ss__opt--none" @click="choose('')">
          {{ emptyLabel }}
          <Check v-if="!model" :size="14" class="ml-auto text-[#0c66e4]" />
        </button>
        <button
          v-for="(opt, i) in filtered"
          :key="opt.value"
          type="button"
          class="ss__opt"
          :class="{ 'ss__opt--active': i === active }"
          role="option"
          :aria-selected="opt.value === model"
          @mouseenter="active = i"
          @click="choose(opt.value)"
        >
          <span v-if="opt.color" class="ss__dot" :style="{ background: opt.color }" />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[#172b4d]">{{ opt.label }}</span>
            <span v-if="opt.hint" class="block truncate text-xs text-[#8590a2]">{{ opt.hint }}</span>
          </span>
          <Check v-if="opt.value === model" :size="14" class="text-[#0c66e4]" />
        </button>
        <p v-if="!filtered.length" class="px-3 py-4 text-center text-sm text-[#8590a2]">Sin resultados</p>
        <p v-else-if="totalMatches > filtered.length" class="px-3 py-2 text-center text-xs text-[#8590a2]">
          Mostrando {{ filtered.length }} de {{ totalMatches }} · escribe para afinar
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ss {
  position: relative;
}

.ss__trigger {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.5rem;
  text-align: left;
  cursor: pointer;
}

.ss__panel {
  position: absolute;
  z-index: 40;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  overflow: hidden;
  border: 1px solid #dcdfe4;
  border-radius: 0.75rem;
  background: #fff;
  box-shadow: 0 12px 28px rgba(9, 30, 66, 0.16);
}

.ss__search {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.55rem 0.75rem;
  border-bottom: 1px solid #f1f2f4;
}

.ss__input {
  width: 100%;
  border: 0;
  outline: none;
  font-size: 0.875rem;
  color: #172b4d;
  background: transparent;
}

.ss__list {
  max-height: 15rem;
  overflow-y: auto;
  padding: 0.3rem;
}

.ss__opt {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.55rem;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  padding: 0.45rem 0.6rem;
  font-size: 0.875rem;
  text-align: left;
}

.ss__opt--active {
  background: #f1f2f4;
}

.ss__opt--none {
  color: #626f86;
}

.ss__dot {
  width: 0.6rem;
  height: 0.6rem;
  flex: none;
  border-radius: 999px;
}
</style>

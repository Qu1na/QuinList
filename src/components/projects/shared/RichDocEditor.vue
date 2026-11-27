<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Heading1,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from '@lucide/vue'
import { sanitizeDocHtml } from '@/utils/sanitizeHtml'

/**
 * Editor de documentos tipo Word (contenteditable + execCommand).
 * Guarda HTML saneado (lista blanca de etiquetas) en `project_documents.content`.
 */
const model = defineModel<string>({ default: '' })
const props = withDefaults(defineProps<{ readonly?: boolean; placeholder?: string }>(), {
  readonly: false,
  placeholder: 'Empieza a escribir…',
})

const area = ref<HTMLElement | null>(null)
const active = ref<Record<string, boolean>>({})
const words = ref(0)

/** Contenido antiguo en texto plano → párrafos HTML. */
function toHtml(value: string) {
  if (!value) return ''
  if (/<\/?[a-z][\s\S]*>/i.test(value)) return sanitizeDocHtml(value)
  return value
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

onMounted(() => {
  if (area.value) area.value.innerHTML = toHtml(model.value)
  refresh()
})

function refresh() {
  const text = area.value?.innerText ?? ''
  words.value = text.trim() ? text.trim().split(/\s+/).length : 0
  const state: Record<string, boolean> = {}
  for (const cmd of ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList', 'justifyCenter', 'justifyRight']) {
    try {
      state[cmd] = document.queryCommandState(cmd)
    } catch {
      state[cmd] = false
    }
  }
  try {
    state.block = false
    const block = String(document.queryCommandValue('formatBlock')).toLowerCase()
    state.h1 = block === 'h1'
    state.h2 = block === 'h2'
    state.blockquote = block === 'blockquote'
  } catch {
    /* noop */
  }
  active.value = state
}

function emitValue() {
  model.value = sanitizeDocHtml(area.value?.innerHTML ?? '')
  refresh()
}

function exec(cmd: string, value?: string) {
  if (props.readonly) return
  area.value?.focus()
  document.execCommand(cmd, false, value)
  emitValue()
}

function block(tag: 'h1' | 'h2' | 'p' | 'blockquote') {
  const current = active.value[tag]
  exec('formatBlock', current ? 'p' : tag)
}

function link() {
  const url = window.prompt('Dirección del enlace (https://…)', 'https://')
  if (url && /^https?:\/\/\S+$/i.test(url.trim())) exec('createLink', url.trim())
}

function onPaste(e: ClipboardEvent) {
  // Pegar desde Word/Google Docs: se conserva estructura básica, sin estilos ni scripts.
  const html = e.clipboardData?.getData('text/html')
  e.preventDefault()
  if (html) document.execCommand('insertHTML', false, sanitizeDocHtml(html))
  else document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') ?? '')
  void nextTick(emitValue)
}

function onKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    emitValue()
  }
}

defineExpose({ focus: () => area.value?.focus() })
</script>

<template>
  <div class="rde" :class="{ 'rde--readonly': readonly }">
    <div v-if="!readonly" class="rde-bar" role="toolbar" aria-label="Formato del documento" @mousedown.prevent>
      <button type="button" title="Deshacer (Ctrl+Z)" @click="exec('undo')"><Undo2 :size="16" /></button>
      <button type="button" title="Rehacer (Ctrl+Y)" @click="exec('redo')"><Redo2 :size="16" /></button>
      <span class="rde-sep" />
      <button type="button" title="Título 1" :class="{ on: active.h1 }" @click="block('h1')"><Heading1 :size="17" /></button>
      <button type="button" title="Título 2" :class="{ on: active.h2 }" @click="block('h2')"><Heading2 :size="17" /></button>
      <button type="button" title="Cita" :class="{ on: active.blockquote }" @click="block('blockquote')"><Quote :size="16" /></button>
      <span class="rde-sep" />
      <button type="button" title="Negrita (Ctrl+B)" :class="{ on: active.bold }" @click="exec('bold')"><Bold :size="16" /></button>
      <button type="button" title="Cursiva (Ctrl+I)" :class="{ on: active.italic }" @click="exec('italic')"><Italic :size="16" /></button>
      <button type="button" title="Subrayado (Ctrl+U)" :class="{ on: active.underline }" @click="exec('underline')"><Underline :size="16" /></button>
      <button type="button" title="Tachado" :class="{ on: active.strikeThrough }" @click="exec('strikeThrough')"><Strikethrough :size="16" /></button>
      <span class="rde-sep" />
      <button type="button" title="Lista" :class="{ on: active.insertUnorderedList }" @click="exec('insertUnorderedList')"><List :size="16" /></button>
      <button type="button" title="Lista numerada" :class="{ on: active.insertOrderedList }" @click="exec('insertOrderedList')"><ListOrdered :size="16" /></button>
      <span class="rde-sep" />
      <button type="button" title="Alinear a la izquierda" @click="exec('justifyLeft')"><AlignLeft :size="16" /></button>
      <button type="button" title="Centrar" :class="{ on: active.justifyCenter }" @click="exec('justifyCenter')"><AlignCenter :size="16" /></button>
      <button type="button" title="Alinear a la derecha" :class="{ on: active.justifyRight }" @click="exec('justifyRight')"><AlignRight :size="16" /></button>
      <span class="rde-sep" />
      <button type="button" title="Enlace" @click="link"><Link2 :size="16" /></button>
      <button type="button" title="Línea divisoria" @click="exec('insertHorizontalRule')"><Minus :size="16" /></button>
      <button type="button" title="Quitar formato" @click="exec('removeFormat')"><Eraser :size="16" /></button>
    </div>

    <div class="rde-canvas scroll-thin">
      <article
        ref="area"
        class="rde-page"
        :contenteditable="!readonly"
        :data-placeholder="placeholder"
        role="textbox"
        aria-multiline="true"
        spellcheck="true"
        @input="emitValue"
        @keyup="refresh"
        @mouseup="refresh"
        @paste="onPaste"
        @keydown="onKeydown"
      />
    </div>
    <div class="rde-status">{{ words }} palabra{{ words === 1 ? '' : 's' }}</div>
  </div>
</template>

<style scoped>
.rde {
  display: flex;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #dcdfe4;
  border-radius: 0.85rem;
  background: #f1f2f4;
}

.rde-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  padding: 0.4rem 0.5rem;
  border-bottom: 1px solid #dcdfe4;
  background: #fff;
}

.rde-bar button {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border: 0;
  border-radius: 0.4rem;
  background: transparent;
  color: #44546f;
}

.rde-bar button:hover {
  background: #f1f2f4;
  color: #172b4d;
}

.rde-bar button.on {
  background: #e9f2ff;
  color: #0c66e4;
}

.rde-sep {
  width: 1px;
  height: 1.25rem;
  margin: 0 0.25rem;
  background: #dcdfe4;
}

.rde-canvas {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem 1rem;
}

.rde-page {
  min-height: 52vh;
  max-width: 50rem;
  margin: 0 auto;
  padding: 2.5rem 3rem;
  border-radius: 0.25rem;
  background: #fff;
  box-shadow: 0 1px 3px rgba(9, 30, 66, 0.15);
  outline: none;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 1rem;
  line-height: 1.7;
  color: #172b4d;
}

.rde--readonly .rde-page {
  min-height: 0;
}

.rde-page:empty::before {
  content: attr(data-placeholder);
  color: #a5adba;
}

.rde-page :deep(h1) {
  margin: 0.4em 0;
  font-family: Inter, system-ui, sans-serif;
  font-size: 1.75rem;
  font-weight: 800;
}

.rde-page :deep(h2) {
  margin: 0.6em 0 0.3em;
  font-family: Inter, system-ui, sans-serif;
  font-size: 1.3rem;
  font-weight: 700;
}

.rde-page :deep(p) {
  margin: 0 0 0.75em;
}

.rde-page :deep(ul),
.rde-page :deep(ol) {
  margin: 0 0 0.75em;
  padding-left: 1.5rem;
}

.rde-page :deep(ul) {
  list-style: disc;
}

.rde-page :deep(ol) {
  list-style: decimal;
}

.rde-page :deep(blockquote) {
  margin: 0 0 0.75em;
  padding-left: 1rem;
  border-left: 3px solid #a6c5f7;
  color: #44546f;
}

.rde-page :deep(a) {
  color: #0c66e4;
  text-decoration: underline;
}

.rde-page :deep(hr) {
  margin: 1.25em 0;
  border: 0;
  border-top: 1px solid #dcdfe4;
}

.rde-status {
  padding: 0.3rem 0.85rem;
  border-top: 1px solid #dcdfe4;
  background: #fff;
  font-size: 0.72rem;
  color: #8590a2;
  text-align: right;
}

@media (max-width: 640px) {
  .rde-page {
    padding: 1.5rem 1.25rem;
  }
}
</style>

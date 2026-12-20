<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import BrandIcon from '@/components/brand/BrandIcon.vue'
import { useAuthStore } from '@/stores/auth'
import { useDevStore } from '@/stores/dev'
import { useQuinListStore } from '@/stores/quinlist'

const dev = useDevStore()
const quinlist = useQuinListStore()
const auth = useAuthStore()
const access = ref('')
const accessName = ref('')
const copied = ref('')
const probe = ref('')
const probing = ref(false)
const connecting = ref('')
const notice = ref('')
const noticeKind = ref<'info' | 'success' | 'error'>('info')
const ready = ref(false)
const tab = ref<'connect' | 'access' | 'work'>('connect')
const otherName = ref('Otra IA')

const origin = typeof window !== 'undefined' ? window.location.origin : ''
const mcpUrl = `${origin}/api/dev/mcp`
const openApiUrl = `${origin}/api/dev/openapi.json`
const publicApi = 'https://quinlist.matubyte.com'
const localOrigin = origin.startsWith('http://localhost') || origin.startsWith('http://127.')
const chatGptOpenApiUrl = localOrigin ? `${publicApi}/api/dev/openapi.json` : openApiUrl
const authHeader = computed(() => (access.value ? `Bearer ${access.value}` : ''))

const cursorConfig = computed(() => ({
  mcpServers: {
    quinlist: {
      url: mcpUrl,
      headers: {
        Authorization: authHeader.value || 'Bearer ql_…',
      },
    },
  },
}))

const openCodeConfig = computed(() => ({
  mcp: {
    servers: {
      quinlist: {
        type: 'remote',
        url: mcpUrl,
        oauth: false,
        headers: { Authorization: authHeader.value || 'Bearer ql_…' },
      },
    },
  },
}))

const chatGptInstruction = computed(() => [
  'Conecta QuinList con una acción de ChatGPT.',
  `Importa este esquema: ${chatGptOpenApiUrl}`,
  'En autenticación elige API Key, tipo Bearer, y pega el acceso que empieza por ql_.',
  'Antes de crear un issue, lista las aplicaciones y usa el id de la que yo te indique.',
  access.value ? `Acceso: ${access.value}` : 'El acceso se crea en QuinList, en Agentes.',
].join('\n'))

const apiExample = computed(() => {
  const base = openApiUrl.startsWith('http://localhost') || openApiUrl.startsWith('http://127.') ? publicApi : origin
  return `curl ${base}/api/dev/v1/summary -H "Authorization: ${authHeader.value || 'Bearer ql_…'}"`
})

const cursorInstall = computed(() => {
  const encoded = btoa(JSON.stringify({
    url: mcpUrl,
    headers: { Authorization: authHeader.value },
  }))
  return `https://cursor.com/install-mcp?name=quinlist&config=${encodeURIComponent(encoded)}`
})

const recentAgentWork = computed(() => {
  const agentSource = (source: string) => source === 'cursor' || source === 'claude' || source === 'api'
  const comments = dev.comments
    .filter((item) => agentSource(item.source))
    .map((item) => ({
      id: `comment-${item.id}`,
      createdAt: item.createdAt,
      source: item.source,
      text: item.body,
    }))
  const created = dev.issues
    .filter((item) => agentSource(item.source))
    .map((item) => ({
      id: `issue-${item.id}`,
      createdAt: item.createdAt,
      source: item.source,
      text: `Creó ${item.identifier}: ${item.title}`,
    }))
  return [...comments, ...created]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20)
})

function when(value: string | null) {
  if (!value) return 'Sin uso todavía'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function sourceLabel(source: string) {
  if (source === 'cursor') return 'Cursor'
  if (source === 'claude') return 'Claude'
  return 'Agente'
}

const prompts = [
  {
    title: 'Armar el plan de un programa',
    text: 'Lee el resumen de QuinList, crea un issue por cada entrega del programa y deja en la descripción el criterio de hecho.',
  },
  {
    title: 'Cerrar lo que ya hiciste',
    text: 'Busca los issues que resolviste en este cambio, comenta qué quedó hecho y márcalos como done.',
  },
  {
    title: 'Decirme cómo va el ciclo',
    text: 'Pide workspace_summary y respóndeme el porcentaje, lo bloqueado y lo que sigue.',
  },
]

function setNotice(text: string, kind: 'info' | 'success' | 'error' = 'info') {
  notice.value = text
  noticeKind.value = kind
}

async function waitUntilReady() {
  const started = Date.now()
  while ((!quinlist.isReady || !quinlist.currentWorkspaceId || !auth.currentUserId) && Date.now() - started < 15000) {
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  const usable = Boolean(quinlist.currentWorkspaceId && auth.currentUserId)
  ready.value = true
  if (!usable) setNotice('Todavía no carga tu espacio. Recarga la página y vuelve a conectar.', 'error')
  return usable
}

async function ensureAccess(name: string) {
  if (access.value && accessName.value === name) return access.value
  const usable = await waitUntilReady()
  if (!usable) return ''
  const created = await dev.createToken(name)
  if (!created) {
    setNotice(dev.error || 'No se pudo guardar el acceso del agente. Revisa que el SQL de desarrollo esté aplicado.', 'error')
    return ''
  }
  access.value = created
  accessName.value = name
  return access.value
}

async function copy(label: string, value: string) {
  try {
    await navigator.clipboard.writeText(value)
    copied.value = label
    setTimeout(() => {
      if (copied.value === label) copied.value = ''
    }, 1500)
  } catch {
    copied.value = ''
  }
}

async function connectCursor() {
  connecting.value = 'Cursor'
  setNotice('Creando el acceso de Cursor…', 'info')
  try {
    const token = await ensureAccess('Cursor')
    if (!token) return
    await copy('clave', token)
    setNotice('Acceso de Cursor creado. Ábrelo en Cursor y confirma que el encabezado dice Bearer y el código que empieza por ql_.', 'success')
  } finally {
    connecting.value = ''
  }
}

function openCursorInstall() {
  if (!access.value) return
  window.open(cursorInstall.value, '_blank', 'noopener')
}

async function connectOther() {
  const name = otherName.value.trim() || 'Otra IA'
  connecting.value = name
  setNotice(`Creando el acceso de ${name}…`, 'info')
  try {
    const token = await ensureAccess(name)
    if (!token) return
    await copy('clave', token)
    setNotice(`Acceso de ${name} creado. Cópialo en esa IA, en OpenCode o en tu API.`, 'success')
  } finally {
    connecting.value = ''
  }
}

async function connectClaude() {
  connecting.value = 'Claude'
  setNotice('Creando el acceso de Claude…', 'info')
  try {
    const token = await ensureAccess('Claude')
    if (!token) return
    await copy('clave', token)
    setNotice('Acceso de Claude creado. Sigue los pasos de abajo: URL del servidor y encabezado Authorization.', 'success')
  } finally {
    connecting.value = ''
  }
}

function downloadClaudeConfig() {
  if (!access.value) return
  const config = {
    mcpServers: {
      quinlist: {
        command: 'npx',
        args: ['-y', 'mcp-remote', mcpUrl, '--header', `Authorization: Bearer ${access.value}`],
      },
    },
  }
  const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'quinlist-claude-mcp.json'
  link.click()
  URL.revokeObjectURL(url)
}

async function probeAgent() {
  probing.value = true
  probe.value = ''
  try {
    const token = access.value || (await ensureAccess('Prueba'))
    if (!token) throw new Error('No se pudo crear el acceso del agente.')
    const res = await fetch('/api/dev/v1/summary', { headers: { Authorization: `Bearer ${token}` } })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      setNotice(json.error || 'El servidor rechazó el acceso del agente.', 'error')
      probe.value = json.error || 'No se pudo probar el agente.'
      return
    }
    probe.value = json.text || `Avance ${json.percent}%`
    setNotice('El acceso responde. Ya puedes usarlo en Cursor, Claude, ChatGPT, OpenCode u otra API.', 'success')
  } catch (error) {
    const text = error instanceof Error ? error.message : 'No se pudo probar el agente.'
    probe.value = text
    setNotice(text, 'error')
  } finally {
    probing.value = false
  }
}

onMounted(() => {
  void waitUntilReady()
})
</script>

<template>
  <div>
    <h1 class="text-lg font-semibold">Agentes</h1>
    <p class="mt-2 max-w-2xl text-sm text-[#5c616b]">
      Dile al agente en qué aplicación quieres que trabaje. El selector de la izquierda solo cambia lo que ves en QuinList. Cursor, Claude, ChatGPT, OpenCode u otra API se conectan con un acceso que QuinList crea por ti.
    </p>

    <div
      v-if="!ready || connecting"
      class="mt-4 flex max-w-2xl items-center gap-3 rounded-xl border border-[#d6e8f6] bg-[#eef6fc] px-4 py-3 text-sm text-[#172b4d]"
    >
      <span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#2d7eb8] border-t-transparent" />
      <span>{{ connecting ? `Creando el acceso de ${connecting}…` : 'Cargando agentes…' }}</span>
    </div>
    <p
      v-else-if="notice"
      class="mt-4 max-w-2xl rounded-lg px-3 py-2 text-sm"
      :class="noticeKind === 'error' ? 'bg-red-50 text-red-700' : noticeKind === 'success' ? 'bg-[#e8f6ee] text-[#1f7a4d]' : 'bg-[#eef6fc] text-[#172b4d]'"
    >
      {{ notice }}
    </p>

    <div class="mt-5 flex flex-wrap gap-2">
      <button type="button" class="rounded-full px-3 py-1.5 text-sm" :class="tab === 'connect' ? 'bg-[#172b4d] text-white' : 'bg-white text-[#44546f]'" @click="tab = 'connect'">Conectar</button>
      <button type="button" class="rounded-full px-3 py-1.5 text-sm" :class="tab === 'access' ? 'bg-[#172b4d] text-white' : 'bg-white text-[#44546f]'" @click="tab = 'access'">Accesos</button>
      <button type="button" class="rounded-full px-3 py-1.5 text-sm" :class="tab === 'work' ? 'bg-[#172b4d] text-white' : 'bg-white text-[#44546f]'" @click="tab = 'work'">Trabajo reciente</button>
    </div>

    <div v-if="tab === 'connect'" class="mt-5 grid gap-4 lg:grid-cols-2">
      <article class="rounded-xl border border-[#091e4229] bg-white p-5">
        <h2 class="flex items-center gap-2 font-medium"><BrandIcon name="cursor" :size="18" /> Cursor</h2>
        <ol class="mt-3 list-decimal space-y-2 pl-4 text-sm text-[#5c616b]">
          <li>Pulsa Conectar Cursor. QuinList crea el acceso y lo copia.</li>
          <li>Pulsa Abrir instalación en Cursor.</li>
          <li>En la ventana de Cursor, el encabezado Authorization debe decir <span class="font-mono text-xs text-[#172b4d]">Bearer ql_…</span>. Si ves <span class="font-mono text-xs">${env:QUINLIST_TOKEN}</span>, pega el acceso copiado.</li>
          <li>Pulsa Install. Luego, en el chat, pide que use las herramientas de QuinList.</li>
        </ol>
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            class="rounded-md bg-[#2d7eb8] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            :disabled="Boolean(connecting) || !ready"
            @click="connectCursor"
          >
            {{ connecting === 'Cursor' ? 'Creando acceso…' : 'Conectar Cursor' }}
          </button>
          <button
            v-if="accessName === 'Cursor' && access"
            type="button"
            class="rounded-md border border-[#091e4229] px-3 py-1.5 text-sm"
            @click="openCursorInstall"
          >
            Abrir instalación en Cursor
          </button>
        </div>
      </article>

      <article class="rounded-xl border border-[#091e4229] bg-white p-5">
        <h2 class="flex items-center gap-2 font-medium"><BrandIcon name="claude" :size="18" /> Claude</h2>
        <ol class="mt-3 list-decimal space-y-2 pl-4 text-sm text-[#5c616b]">
          <li>Pulsa Conectar Claude. QuinList crea el acceso.</li>
          <li>En Claude abre Settings, Connectors, Add custom connector.</li>
          <li>Pega la URL del servidor: <span class="font-mono text-xs text-[#172b4d]">{{ mcpUrl }}</span></li>
          <li>En Request headers agrega Authorization y el valor <span class="font-mono text-xs text-[#172b4d]">Bearer</span> seguido del acceso.</li>
          <li>Guarda el conector. Ya puede leer issues, tableros y bitácora.</li>
        </ol>
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            class="rounded-md bg-[#2d7eb8] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
            :disabled="Boolean(connecting) || !ready"
            @click="connectClaude"
          >
            {{ connecting === 'Claude' ? 'Creando acceso…' : 'Conectar Claude' }}
          </button>
          <button
            v-if="accessName === 'Claude' && access"
            type="button"
            class="rounded-md border border-[#091e4229] px-3 py-1.5 text-sm"
            @click="downloadClaudeConfig"
          >
            Descargar respaldo para Claude Desktop
          </button>
        </div>
        <p class="mt-3 text-xs text-[#626f86]">
          El archivo de respaldo es solo si tu Claude no muestra Request headers. Usa npx y no pide el código de QuinList.
        </p>
      </article>
    </div>

    <article v-if="tab === 'connect'" class="mt-4 rounded-xl border border-[#091e4229] bg-white p-5">
      <h2 class="font-medium text-[#172b4d]">Cualquier IA, ChatGPT u OpenCode</h2>
      <p class="mt-2 max-w-2xl text-sm text-[#5c616b]">
        El mismo acceso sirve fuera de Cursor y Claude. Si la herramienta acepta MCP y un encabezado, usa la URL del servidor. Si es una API, usa las rutas de QuinList. ChatGPT en la web no deja pegar ese encabezado en su conector MCP: ahí se usa una acción con el esquema OpenAPI.
      </p>
      <div class="mt-4 flex max-w-xl flex-wrap gap-2">
        <input v-model="otherName" class="min-w-48 flex-1 rounded-lg border border-[#091e4229] px-3 py-2 text-sm" placeholder="Nombre, por ejemplo ChatGPT u OpenCode" />
        <button
          type="button"
          class="rounded-md bg-[#2d7eb8] px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
          :disabled="Boolean(connecting) || !ready"
          @click="connectOther"
        >
          {{ connecting && connecting === (otherName.trim() || 'Otra IA') ? 'Creando acceso…' : 'Crear acceso' }}
        </button>
      </div>
      <ol class="mt-4 list-decimal space-y-2 pl-4 text-sm text-[#5c616b]">
        <li>OpenCode y otras herramientas con MCP: pega la URL {{ mcpUrl }}, pon oauth en false y el encabezado Authorization.</li>
        <li>ChatGPT: crea un GPT, abre Actions, importa {{ chatGptOpenApiUrl }}, y en autenticación usa Bearer con el acceso.</li>
        <li>Cualquier API: manda Authorization Bearer y el acceso en cada llamada.</li>
      </ol>
      <p class="mt-3 text-xs text-[#626f86]">ChatGPT llama desde internet. Si estás en localhost, importa el esquema de {{ publicApi }} después de desplegar.</p>
    </article>

    <article v-if="tab === 'connect' && access" class="mt-4 max-w-3xl rounded-xl border border-[#091e4229] bg-white p-4">
      <p class="text-sm font-medium">Acceso de {{ accessName }} listo</p>
      <p class="mt-1 text-xs text-[#626f86]">Se muestra una sola vez. Pégalo solo en la IA o en la herramienta que vaya a conectarse.</p>

      <p class="mt-3 text-xs font-medium text-[#626f86]">URL del servidor</p>
      <p class="mt-1 break-all rounded-md bg-[#f4f5f7] px-3 py-2 font-mono text-xs text-[#172b4d]">{{ mcpUrl }}</p>
      <button type="button" class="mt-1 text-sm text-[#2d7eb8]" @click="copy('url', mcpUrl)">
        {{ copied === 'url' ? 'Copiado' : 'Copiar URL' }}
      </button>

      <p class="mt-3 text-xs font-medium text-[#626f86]">Encabezado Authorization</p>
      <p class="mt-1 break-all rounded-md bg-[#172b4d] px-3 py-2 font-mono text-xs text-white">{{ authHeader }}</p>
      <button type="button" class="mt-1 text-sm text-[#2d7eb8]" @click="copy('header', authHeader)">
        {{ copied === 'header' ? 'Copiado' : 'Copiar encabezado' }}
      </button>

      <p class="mt-3 text-xs font-medium text-[#626f86]">Acceso</p>
      <p class="mt-1 break-all rounded-md bg-[#172b4d] px-3 py-2 font-mono text-xs text-white">{{ access }}</p>
      <button type="button" class="mt-1 text-sm text-[#2d7eb8]" @click="copy('clave', access)">
        {{ copied === 'clave' ? 'Copiado' : 'Copiar acceso' }}
      </button>

      <p class="mt-3 text-xs font-medium text-[#626f86]">Esquema para ChatGPT</p>
      <p class="mt-1 break-all rounded-md bg-[#f4f5f7] px-3 py-2 font-mono text-xs text-[#172b4d]">{{ chatGptOpenApiUrl }}</p>
      <button type="button" class="mt-1 text-sm text-[#2d7eb8]" @click="copy('openapi', chatGptOpenApiUrl)">
        {{ copied === 'openapi' ? 'Copiado' : 'Copiar esquema' }}
      </button>

      <details class="mt-4">
        <summary class="cursor-pointer text-sm text-[#2d7eb8]">Ver la configuración de Cursor</summary>
        <pre class="mt-2 overflow-x-auto rounded-md bg-[#f4f5f7] p-3 text-xs text-[#172b4d]">{{ JSON.stringify(cursorConfig, null, 2) }}</pre>
        <button type="button" class="mt-2 text-sm text-[#2d7eb8]" @click="copy('config', JSON.stringify(cursorConfig, null, 2))">
          {{ copied === 'config' ? 'Copiado' : 'Copiar configuración' }}
        </button>
      </details>

      <details class="mt-3">
        <summary class="cursor-pointer text-sm text-[#2d7eb8]">Ver la configuración de OpenCode</summary>
        <pre class="mt-2 overflow-x-auto rounded-md bg-[#f4f5f7] p-3 text-xs text-[#172b4d]">{{ JSON.stringify(openCodeConfig, null, 2) }}</pre>
        <button type="button" class="mt-2 text-sm text-[#2d7eb8]" @click="copy('opencode', JSON.stringify(openCodeConfig, null, 2))">
          {{ copied === 'opencode' ? 'Copiado' : 'Copiar configuración de OpenCode' }}
        </button>
      </details>

      <details class="mt-3">
        <summary class="cursor-pointer text-sm text-[#2d7eb8]">Texto para pegarle a ChatGPT</summary>
        <pre class="mt-2 overflow-x-auto whitespace-pre-wrap rounded-md bg-[#f4f5f7] p-3 text-xs text-[#172b4d]">{{ chatGptInstruction }}</pre>
        <button type="button" class="mt-2 text-sm text-[#2d7eb8]" @click="copy('chatgpt', chatGptInstruction)">
          {{ copied === 'chatgpt' ? 'Copiado' : 'Copiar instrucción' }}
        </button>
      </details>

      <p class="mt-3 text-xs font-medium text-[#626f86]">Prueba desde una API</p>
      <pre class="mt-1 overflow-x-auto rounded-md bg-[#f4f5f7] p-3 text-xs text-[#172b4d]">{{ apiExample }}</pre>
      <button type="button" class="mt-1 text-sm text-[#2d7eb8]" @click="copy('api', apiExample)">
        {{ copied === 'api' ? 'Copiado' : 'Copiar llamada' }}
      </button>
    </article>

    <div v-if="tab === 'connect'" class="mt-6 max-w-2xl">
      <h2 class="text-sm font-semibold">Qué puede hacer el agente</h2>
      <ul class="mt-2 space-y-1 text-sm text-[#5c616b]">
        <li>Listar issues, aplicaciones y ver el avance del equipo.</li>
        <li>Crear issues y notas en la bitácora.</li>
        <li>Crear y mover tarjetas en los tableros.</li>
        <li>Comentar el trabajo hecho y pasar un issue a Hecho.</li>
        <li>Pedir un resumen para saber qué falta.</li>
      </ul>
    </div>

    <div v-if="tab === 'connect'" class="mt-6 grid gap-3 md:grid-cols-3">
      <article v-for="prompt in prompts" :key="prompt.title" class="rounded-xl border border-[#091e4229] bg-white p-4">
        <h3 class="text-sm font-medium">{{ prompt.title }}</h3>
        <p class="mt-2 text-xs text-[#5c616b]">{{ prompt.text }}</p>
        <button type="button" class="mt-3 text-xs text-[#2d7eb8]" @click="copy(prompt.title, prompt.text)">
          {{ copied === prompt.title ? 'Copiado' : 'Copiar pedido' }}
        </button>
      </article>
    </div>

    <div v-if="tab === 'connect'" class="mt-6 flex flex-wrap items-center gap-2">
      <button type="button" class="rounded-md border border-[#091e4229] bg-white px-3 py-1.5 text-sm" :disabled="probing || !ready" @click="probeAgent">
        {{ probing ? 'Probando…' : 'Probar agente' }}
      </button>
      <p v-if="probe" class="text-sm text-[#5c616b] whitespace-pre-wrap">{{ probe }}</p>
    </div>

    <div v-if="tab === 'access'" class="mt-5 overflow-x-auto rounded-xl border border-[#091e4229] bg-white">
      <table class="w-full text-left text-sm">
        <thead class="bg-[#f7f8fa] text-xs text-[#626f86]">
          <tr>
            <th class="px-4 py-2 font-medium">Agente</th>
            <th class="px-4 py-2 font-medium">Acceso</th>
            <th class="px-4 py-2 font-medium">Último uso</th>
            <th class="px-4 py-2 font-medium"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in dev.tokens" :key="item.id" class="border-t border-[#f0f0f2]">
            <td class="px-4 py-3 text-[#172b4d]">{{ item.name }}</td>
            <td class="px-4 py-3 font-mono text-xs text-[#44546f]">{{ item.tokenPrefix }}…</td>
            <td class="px-4 py-3 text-xs text-[#626f86]">{{ when(item.lastUsedAt) }}</td>
            <td class="px-4 py-3 text-right">
              <button type="button" class="text-xs text-red-600" @click="dev.revokeToken(item.id)">Revocar</button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!dev.tokens.length" class="px-4 py-8 text-center text-sm text-[#626f86]">Todavía no hay un agente conectado. Conéctalo en la pestaña Conectar.</p>
    </div>

    <div v-if="tab === 'work'" class="mt-5 overflow-x-auto rounded-xl border border-[#091e4229] bg-white">
      <table class="w-full text-left text-sm">
        <thead class="bg-[#f7f8fa] text-xs text-[#626f86]">
          <tr>
            <th class="px-4 py-2 font-medium">Cuándo</th>
            <th class="px-4 py-2 font-medium">Origen</th>
            <th class="px-4 py-2 font-medium">Trabajo</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in recentAgentWork" :key="item.id" class="border-t border-[#f0f0f2]">
            <td class="whitespace-nowrap px-4 py-3 text-xs text-[#626f86]">{{ when(item.createdAt) }}</td>
            <td class="px-4 py-3 text-[#172b4d]">{{ sourceLabel(item.source) }}</td>
            <td class="px-4 py-3 text-[#172b4d]">{{ item.text }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="!recentAgentWork.length" class="px-4 py-8 text-center text-sm text-[#626f86]">Cuando Cursor o Claude creen o comenten un issue, el rastro aparece aquí.</p>
    </div>
  </div>
</template>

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

const activeAppLabel = computed(() => {
  const application = dev.applications.find((item) => item.id === dev.activeApplicationId)
  if (!application) return 'Ahora mismo no hay una aplicación elegida. El agente ve todo el espacio. Elige una aplicación para decirle en cuál trabajar.'
  return application.repo
    ? `Aplicación elegida: ${application.name}, desde GitHub (${application.repo}).`
    : `Aplicación elegida: ${application.name}, local y sin GitHub.`
})

const origin = typeof window !== 'undefined' ? window.location.origin : ''
const mcpUrl = `${origin}/api/dev/mcp`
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

const cursorInstall = computed(() => {
  const encoded = btoa(JSON.stringify({
    url: mcpUrl,
    headers: { Authorization: authHeader.value },
  }))
  return `https://cursor.com/install-mcp?name=quinlist&config=${encodeURIComponent(encoded)}`
})

const recentAgentWork = computed(() =>
  dev.comments
    .filter((item) => item.source === 'cursor' || item.source === 'claude' || item.source === 'api')
    .slice(-6)
    .reverse(),
)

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
    setNotice('El acceso del agente responde. Ya puedes usarlo en Cursor o Claude.', 'success')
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
      Primero elige la aplicación en la barra de la izquierda. Después dile al agente qué quieres que haga en esa aplicación. Cursor y Claude se conectan con la URL del servidor y un acceso que QuinList crea por ti.
    </p>
    <p class="mt-3 max-w-2xl rounded-lg bg-[#eef6fc] px-3 py-2 text-sm text-[#172b4d]">
      {{ activeAppLabel }}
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

    <div class="mt-5 grid gap-4 lg:grid-cols-2">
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

    <article v-if="access" class="mt-4 max-w-3xl rounded-xl border border-[#091e4229] bg-white p-4">
      <p class="text-sm font-medium">Acceso de {{ accessName }} listo</p>
      <p class="mt-1 text-xs text-[#626f86]">Se muestra una sola vez. Pégalo solo en Cursor o Claude.</p>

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

      <details class="mt-4">
        <summary class="cursor-pointer text-sm text-[#2d7eb8]">Ver la configuración de Cursor</summary>
        <pre class="mt-2 overflow-x-auto rounded-md bg-[#f4f5f7] p-3 text-xs text-[#172b4d]">{{ JSON.stringify(cursorConfig, null, 2) }}</pre>
        <button type="button" class="mt-2 text-sm text-[#2d7eb8]" @click="copy('config', JSON.stringify(cursorConfig, null, 2))">
          {{ copied === 'config' ? 'Copiado' : 'Copiar configuración' }}
        </button>
      </details>
    </article>

    <div class="mt-6 max-w-2xl">
      <h2 class="text-sm font-semibold">Qué puede hacer el agente</h2>
      <ul class="mt-2 space-y-1 text-sm text-[#5c616b]">
        <li>Listar issues, aplicaciones y ver el avance del equipo.</li>
        <li>Crear issues y notas en la bitácora.</li>
        <li>Crear y mover tarjetas en los tableros.</li>
        <li>Comentar el trabajo hecho y pasar un issue a Hecho.</li>
        <li>Pedir un resumen para saber qué falta.</li>
      </ul>
    </div>

    <div class="mt-6 grid gap-3 md:grid-cols-3">
      <article v-for="prompt in prompts" :key="prompt.title" class="rounded-xl border border-[#091e4229] bg-white p-4">
        <h3 class="text-sm font-medium">{{ prompt.title }}</h3>
        <p class="mt-2 text-xs text-[#5c616b]">{{ prompt.text }}</p>
        <button type="button" class="mt-3 text-xs text-[#2d7eb8]" @click="copy(prompt.title, prompt.text)">
          {{ copied === prompt.title ? 'Copiado' : 'Copiar pedido' }}
        </button>
      </article>
    </div>

    <div class="mt-6 flex flex-wrap items-center gap-2">
      <button type="button" class="rounded-md border border-[#091e4229] bg-white px-3 py-1.5 text-sm" :disabled="probing || !ready" @click="probeAgent">
        {{ probing ? 'Probando…' : 'Probar agente' }}
      </button>
      <p v-if="probe" class="text-sm text-[#5c616b] whitespace-pre-wrap">{{ probe }}</p>
    </div>

    <div class="mt-6">
      <h2 class="text-sm font-semibold">Accesos activos</h2>
      <p v-if="!dev.tokens.length" class="mt-2 text-sm text-[#626f86]">Todavía no hay un agente conectado.</p>
      <ul class="mt-2 text-sm">
        <li v-for="item in dev.tokens" :key="item.id" class="flex items-center gap-2 py-1">
          {{ item.name }} · {{ item.tokenPrefix }}…
          <span v-if="item.lastUsedAt" class="text-xs text-[#626f86]">usado</span>
          <button type="button" class="text-xs text-red-600" @click="dev.revokeToken(item.id)">Revocar</button>
        </li>
      </ul>
    </div>

    <div class="mt-6">
      <h2 class="text-sm font-semibold">Trabajo reciente de agentes</h2>
      <p v-if="!recentAgentWork.length" class="mt-2 text-sm text-[#626f86]">Cuando Cursor o Claude comenten un issue, el rastro aparece aquí.</p>
      <article v-for="item in recentAgentWork" :key="item.id" class="mt-2 rounded-md bg-white px-3 py-2 text-sm">
        <p class="text-xs text-[#626f86]">{{ item.authorName }} · {{ item.source }}</p>
        <p class="mt-1">{{ item.body }}</p>
      </article>
    </div>
  </div>
</template>

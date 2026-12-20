<script setup lang="ts">
import { computed, ref } from 'vue'
import BrandIcon from '@/components/brand/BrandIcon.vue'
import { useDevStore } from '@/stores/dev'

const dev = useDevStore()
const access = ref('')
const accessName = ref('')
const copied = ref('')
const probe = ref('')
const probing = ref(false)

const origin = typeof window !== 'undefined' ? window.location.origin : ''
const mcpUrl = `${origin}/api/dev/mcp`

const cursorConfig = computed(() => ({
  url: mcpUrl,
  headers: {
    Authorization: 'Bearer ${env:QUINLIST_TOKEN}',
  },
}))

const cursorInstall = computed(() => {
  const encoded = btoa(JSON.stringify(cursorConfig.value))
  return `https://cursor.com/install-mcp?name=quinlist&config=${encodeURIComponent(encoded)}`
})

const cursorDeeplink = computed(() => {
  const encoded = btoa(JSON.stringify(cursorConfig.value))
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=quinlist&config=${encodeURIComponent(encoded)}`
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

async function ensureAccess(name: string) {
  if (access.value && accessName.value === name) return access.value
  const created = await dev.createToken(name)
  access.value = created ?? ''
  accessName.value = name
  return access.value
}

async function copy(label: string, value: string) {
  await navigator.clipboard.writeText(value)
  copied.value = label
  setTimeout(() => {
    if (copied.value === label) copied.value = ''
  }, 1500)
}

async function connectCursor() {
  const token = await ensureAccess('Cursor')
  if (token) await copy('clave', token)
  window.open(cursorInstall.value, '_blank', 'noopener')
}

async function connectClaude() {
  const token = await ensureAccess('Claude')
  if (!token) return
  const config = {
    mcpServers: {
      quinlist: {
        command: 'node',
        args: ['scripts/quinlist-mcp.mjs'],
        env: {
          QUINLIST_URL: origin,
          QUINLIST_TOKEN: token,
        },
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
  await copy('clave', token)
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
      probe.value = `${dev.summaryText()}\n\nEl resumen local ya funciona. La API remota del agente responde cuando el servidor tiene la base de datos y el acceso guardado.`
      return
    }
    probe.value = json.text || `Avance ${json.percent}%`
  } catch {
    probe.value = `${dev.summaryText()}\n\nEl resumen local ya funciona. Arranca el servidor con npm run billing para que Cursor y Claude hablen con la API.`
  } finally {
    probing.value = false
  }
}
</script>

<template>
  <div>
    <h1 class="text-lg font-semibold">Agentes</h1>
    <p class="mt-2 max-w-2xl text-sm text-[#5c616b]">
      Cursor y Claude pueden crear issues, mover tarjetas del tablero, leer la aplicación en la que trabajas y dejar notas en la bitácora. El acceso se crea al conectar, no hace falta inventar un token a mano.
    </p>

    <div class="mt-5 grid gap-4 lg:grid-cols-2">
      <article class="rounded-xl border border-[#091e4229] bg-white p-5">
        <h2 class="flex items-center gap-2 font-medium"><BrandIcon name="cursor" :size="18" /> Cursor</h2>
        <ol class="mt-3 list-decimal space-y-1 pl-4 text-sm text-[#5c616b]">
          <li>Pulsa Conectar Cursor. QuinList crea el acceso y lo copia.</li>
          <li>Cursor abre la instalación del servidor, sin la clave dentro del enlace.</li>
          <li>Guarda la clave como variable QUINLIST_TOKEN. El enlace de instalación no lleva la clave.</li>
        </ol>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="rounded-md bg-[#2d7eb8] px-3 py-1.5 text-sm font-medium text-white" @click="connectCursor">
            Conectar Cursor
          </button>
          <a :href="cursorDeeplink" class="rounded-md border border-[#091e4229] px-3 py-1.5 text-sm">Abrir en la app</a>
        </div>
      </article>

      <article class="rounded-xl border border-[#091e4229] bg-white p-5">
        <h2 class="flex items-center gap-2 font-medium"><BrandIcon name="claude" :size="18" /> Claude</h2>
        <ol class="mt-3 list-decimal space-y-1 pl-4 text-sm text-[#5c616b]">
          <li>Pulsa Conectar Claude. Se descarga la configuración y se copia el acceso.</li>
          <li>En Claude Desktop abre Settings, Developer, Edit Config y deja el servidor quinlist.</li>
          <li>Reinicia Claude. Ya puede trabajar issues, tableros y bitácora.</li>
        </ol>
        <button type="button" class="mt-4 rounded-md bg-[#2d7eb8] px-3 py-1.5 text-sm font-medium text-white" @click="connectClaude">
          Conectar Claude
        </button>
      </article>
    </div>

    <article v-if="access" class="mt-4 max-w-2xl rounded-xl border border-[#091e4229] bg-white p-4">
      <p class="text-sm font-medium">Acceso de {{ accessName }} listo</p>
      <p class="mt-1 text-xs text-[#626f86]">Se muestra una sola vez. Guárdalo en Cursor o Claude, no lo pegues en un chat público.</p>
      <p class="mt-2 break-all rounded-md bg-[#172b4d] px-3 py-2 font-mono text-xs text-white">{{ access }}</p>
      <button type="button" class="mt-2 text-sm text-[#2d7eb8]" @click="copy('clave', access)">
        {{ copied === 'clave' ? 'Copiado' : 'Copiar acceso' }}
      </button>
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
      <p class="mt-3 text-xs text-[#626f86]">Servidor MCP: {{ mcpUrl }}</p>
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
      <button type="button" class="rounded-md border border-[#091e4229] bg-white px-3 py-1.5 text-sm" :disabled="probing" @click="probeAgent">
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

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BrandIcon from '@/components/brand/BrandIcon.vue'
import { isMatuConfigured } from '@/lib/matu'
import { useQuinListStore } from '@/stores/quinlist'
import { useDevStore } from '@/stores/dev'
import {
  LOCAL_GITHUB_REPOS,
  LOCAL_SLACK_CHANNELS,
  connectLocalGithub,
  connectLocalSlack,
  disconnectGithub,
  disconnectSlack,
  listGithubRepos,
  loadConnections,
  selectGithubRepo,
  listGitlabRepos,
  selectGitlabRepo,
  sessionToken,
  startDiscordConnect,
  startGithubConnect,
  startGitlabConnect,
  startSlackConnect,
  disconnectGitlab,
  disconnectDiscord,
  type DevConnectionsStatus,
} from '@/services/devConnections'

const quinlist = useQuinListStore()
const dev = useDevStore()
const route = useRoute()
const router = useRouter()

const status = ref<DevConnectionsStatus | null>(null)
const message = ref('')
const messageKind = ref<'info' | 'success' | 'error'>('info')
const busy = ref(false)
const loading = ref(true)
const returning = ref('')
const pickingGithub = ref(false)
const pickingSlack = ref(false)
const repos = ref<{ fullName: string; private: boolean; url: string }[]>([])
const ticket = computed(() => (typeof route.query.ticket === 'string' ? route.query.ticket : ''))
const gitlabRepo = ref('')
const discordChannel = ref('')
const pickingGitlab = ref(false)
const pickingDiscord = ref(false)
const gitlabRepos = ref<{ fullName: string; private: boolean; url: string }[]>([])

function extraKey() {
  return `quinlist_dev_extra_${quinlist.currentWorkspaceId}`
}

function readExtra() {
  try {
    return JSON.parse(localStorage.getItem(extraKey()) || '{}') as { gitlab?: string; discord?: string }
  } catch {
    return {}
  }
}

function writeExtra(patch: { gitlab?: string; discord?: string }) {
  localStorage.setItem(extraKey(), JSON.stringify({ ...readExtra(), ...patch }))
  gitlabRepo.value = patch.gitlab ?? readExtra().gitlab ?? ''
  discordChannel.value = patch.discord ?? readExtra().discord ?? ''
}

const githubCallback = computed(() => `${window.location.origin}/api/dev/github/callback`)
const slackCallback = computed(() => `${window.location.origin}/api/dev/slack/callback`)
const gitlabCallback = computed(() => `${window.location.origin}/api/dev/gitlab/callback`)

function setMessage(text: string, kind: 'info' | 'success' | 'error' = 'info') {
  message.value = text
  messageKind.value = kind
}

async function waitForWorkspace() {
  const started = Date.now()
  while (Date.now() - started < 15000) {
    const sessionOk = !isMatuConfigured() || Boolean(sessionToken())
    if (quinlist.isReady && quinlist.currentWorkspaceId && sessionOk) break
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  return quinlist.currentWorkspaceId
}

const gitlabConnected = computed(() => Boolean(status.value?.gitlab.connected || gitlabRepo.value))
const discordConnected = computed(() => Boolean(status.value?.discord.connected || discordChannel.value))

async function refresh() {
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId) return
  status.value = await loadConnections(workspaceId)
}

function providerName() {
  if (route.query.github) return 'GitHub'
  if (route.query.slack) return 'Slack'
  if (route.query.gitlab) return 'GitLab'
  if (route.query.discord) return 'Discord'
  return ''
}

async function connectGithub() {
  message.value = ''
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId || !status.value) return
  if (status.value.localPractice || !status.value.github.oauthReady) {
    pickingGithub.value = true
    repos.value = LOCAL_GITHUB_REPOS
    if (!status.value.github.oauthReady && status.value.serverUp && !status.value.localPractice) {
      message.value = 'GitHub abre su pantalla de autorización cuando la app OAuth está registrada en el servidor. Mientras tanto puedes dejar lista la dirección del repositorio en este espacio de prueba.'
    }
    return
  }
  busy.value = true
  try {
    await startGithubConnect(workspaceId)
  } catch (error) {
    pickingGithub.value = true
    repos.value = LOCAL_GITHUB_REPOS
    message.value = error instanceof Error ? error.message : 'No se pudo abrir GitHub.'
  } finally {
    busy.value = false
  }
}

async function chooseRepo(repo: string) {
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId) return
  busy.value = true
  message.value = ''
  try {
    if (ticket.value && status.value && !status.value.localPractice) {
      const saved = await selectGithubRepo(ticket.value, repo)
      await dev.saveTeamSettings({ githubRepo: saved.repo })
      setMessage(
        saved.webhookCreated
          ? `GitHub quedó conectado a ${saved.url}.`
          : `Repositorio conectado. El webhook necesita una URL pública: ${saved.webhookUrl}`,
        'success',
      )
      await router.replace('/app/dev/connections')
    } else {
      connectLocalGithub(workspaceId, repo)
      await dev.saveTeamSettings({ githubRepo: repo })
      message.value = `Quedó enlazado ${`https://github.com/${repo}`}. Cuando GitHub autorice de verdad, los PR y las ramas de esa dirección se pegan solos a los issues.`
    }
    pickingGithub.value = false
    await refresh()
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'No se pudo guardar el repositorio.'
  } finally {
    busy.value = false
  }
}

async function removeGithub() {
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId || !status.value) return
  busy.value = true
  try {
    await disconnectGithub(workspaceId, status.value.localPractice)
    await dev.saveTeamSettings({ githubRepo: '' })
    await refresh()
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'No se pudo desconectar GitHub.'
  } finally {
    busy.value = false
  }
}

async function connectSlack() {
  message.value = ''
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId || !status.value) return
  if (status.value.localPractice || !status.value.slack.oauthReady) {
    pickingSlack.value = true
    if (!status.value.slack.oauthReady && status.value.serverUp && !status.value.localPractice) {
      message.value = 'Slack pide autorización en su propia pantalla. Hasta registrar la app OAuth, elige el canal de este espacio de prueba.'
    }
    return
  }
  busy.value = true
  try {
    await startSlackConnect(workspaceId)
  } catch (error) {
    pickingSlack.value = true
    message.value = error instanceof Error ? error.message : 'No se pudo abrir Slack.'
  } finally {
    busy.value = false
  }
}

async function chooseChannel(channel: string) {
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId) return
  connectLocalSlack(workspaceId, channel)
  pickingSlack.value = false
  message.value = `Los avisos de issues van a ${channel}.`
  await refresh()
}

async function connectGitlab() {
  message.value = ''
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId) return
  if (!status.value?.gitlab.oauthReady || !sessionReady()) {
    pickingGitlab.value = true
    return
  }
  busy.value = true
  try {
    await startGitlabConnect(workspaceId)
  } catch (error) {
    pickingGitlab.value = true
    message.value = error instanceof Error ? error.message : 'No se pudo abrir GitLab.'
  } finally {
    busy.value = false
  }
}

function sessionReady() {
  return Boolean(localStorage.getItem('matudb_session'))
}

async function chooseGitlab(repo: string) {
  if (ticket.value && status.value?.gitlab.oauthReady) {
    busy.value = true
    try {
      const saved = await selectGitlabRepo(ticket.value, repo)
      writeExtra({ gitlab: saved.repo })
      setMessage(`GitLab quedó conectado a ${saved.url}.`, 'success')
      pickingGitlab.value = false
      await router.replace('/app/dev/connections')
      await refresh()
    } catch (error) {
      message.value = error instanceof Error ? error.message : 'No se pudo guardar GitLab.'
    } finally {
      busy.value = false
    }
    return
  }
  writeExtra({ gitlab: repo })
  pickingGitlab.value = false
  message.value = `GitLab quedó enlazado a ${repo} en este espacio de prueba. La autorización real abre GitLab cuando el servidor tiene GITLAB_CLIENT_ID.`
}

async function connectDiscord() {
  message.value = ''
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId) return
  if (!status.value?.discord.oauthReady || !sessionReady()) {
    pickingDiscord.value = true
    return
  }
  busy.value = true
  try {
    await startDiscordConnect(workspaceId)
  } catch (error) {
    pickingDiscord.value = true
    message.value = error instanceof Error ? error.message : 'No se pudo abrir Discord.'
  } finally {
    busy.value = false
  }
}

async function removeSlack() {
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId || !status.value) return
  busy.value = true
  try {
    await disconnectSlack(workspaceId, status.value.localPractice)
    await refresh()
    setMessage('Slack quedó desconectado.', 'success')
  } catch (error) {
    setMessage(error instanceof Error ? error.message : 'No se pudo desconectar Slack.', 'error')
  } finally {
    busy.value = false
  }
}

async function removeGitlab() {
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId) return
  busy.value = true
  try {
    if (status.value?.gitlab.oauthReady && sessionReady()) await disconnectGitlab(workspaceId)
    writeExtra({ gitlab: '' })
    gitlabRepo.value = ''
    await refresh()
    setMessage('GitLab quedó desconectado.', 'success')
  } catch (error) {
    setMessage(error instanceof Error ? error.message : 'No se pudo desconectar GitLab.', 'error')
  } finally {
    busy.value = false
  }
}

async function removeDiscord() {
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId) return
  busy.value = true
  try {
    if (status.value?.discord.oauthReady && sessionReady()) await disconnectDiscord(workspaceId)
    writeExtra({ discord: '' })
    discordChannel.value = ''
    await refresh()
    setMessage('Discord quedó desconectado.', 'success')
  } catch (error) {
    setMessage(error instanceof Error ? error.message : 'No se pudo desconectar Discord.', 'error')
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  const extra = readExtra()
  gitlabRepo.value = extra.gitlab ?? ''
  discordChannel.value = extra.discord ?? ''
  const from = providerName()
  if (from) returning.value = `Volviste de ${from}. Estamos terminando la conexión, dame un momento.`
  loading.value = true
  try {
    const workspaceId = await waitForWorkspace()
    if (!workspaceId || (isMatuConfigured() && !sessionToken())) {
      setMessage('No se pudo cargar el espacio. Recarga la página e inténtalo otra vez.', 'error')
      return
    }
    const extraReady = readExtra()
    gitlabRepo.value = extraReady.gitlab || gitlabRepo.value
    discordChannel.value = extraReady.discord || discordChannel.value
    await refresh()
    if (route.query.github === 'choose' && ticket.value) {
      pickingGithub.value = true
      returning.value = 'GitHub autorizó el acceso. Cargando tus repositorios…'
      try {
        repos.value = await listGithubRepos(ticket.value)
        setMessage('GitHub autorizó QuinList. Elige el repositorio para terminar.', 'success')
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Vuelve a conectar GitHub.', 'error')
      }
    }
    if (route.query.github === 'error' || route.query.slack === 'error' || route.query.gitlab === 'error' || route.query.discord === 'error') {
      setMessage(typeof route.query.reason === 'string' ? route.query.reason : 'La conexión no se completó.', 'error')
    }
    if (route.query.slack === 'connected') {
      await refresh()
      setMessage('Slack quedó conectado. Los avisos de issues llegan al canal que autorizaste.', 'success')
    }
    if (route.query.gitlab === 'choose' && ticket.value) {
      pickingGitlab.value = true
      returning.value = 'GitLab autorizó el acceso. Cargando tus proyectos…'
      try {
        gitlabRepos.value = await listGitlabRepos(ticket.value)
        setMessage('GitLab autorizó QuinList. Elige el proyecto para terminar.', 'success')
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Vuelve a conectar GitLab.', 'error')
      }
    }
    if (route.query.discord === 'connected') {
      await refresh()
      setMessage('Discord quedó conectado. Los avisos del equipo llegan al canal que autorizaste.', 'success')
    }
    if (status.value?.gitlab.repo) gitlabRepo.value = status.value.gitlab.repo
    if (status.value?.discord.channel) discordChannel.value = status.value.discord.channel
    if (route.query.github === 'choose' || route.query.gitlab === 'choose') {
      /* el ticket sigue en la URL hasta elegir repositorio */
    } else if (route.query.slack === 'connected' || route.query.discord === 'connected' || route.query.github === 'error' || route.query.slack === 'error' || route.query.gitlab === 'error' || route.query.discord === 'error') {
      await router.replace('/app/dev/connections')
    }
  } finally {
    returning.value = ''
    loading.value = false
  }
})

watch(
  () => quinlist.currentWorkspaceId,
  () => {
    if (!loading.value) void refresh()
  },
)
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-[#172b4d]">Conexiones</h1>
    <p class="mt-2 max-w-2xl text-sm text-[#626f86]">
      Conecta GitHub, GitLab, Slack y Discord con su propia pantalla. QuinList no te pide pegar claves. Si la rama o el PR menciona QL-12, el issue se enlaza solo.
    </p>

    <div
      v-if="loading || returning"
      class="mt-4 flex max-w-2xl items-center gap-3 rounded-xl border border-[#d6e8f6] bg-[#eef6fc] px-4 py-3 text-sm text-[#172b4d]"
    >
      <span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#2d7eb8] border-t-transparent" />
      <span>{{ returning || 'Cargando conexiones…' }}</span>
    </div>
    <p
      v-else-if="message"
      class="mt-4 max-w-2xl rounded-lg px-3 py-2 text-sm"
      :class="messageKind === 'error' ? 'bg-red-50 text-red-700' : messageKind === 'success' ? 'bg-[#e8f6ee] text-[#1f7a4d]' : 'bg-[#eef6fc] text-[#172b4d]'"
    >
      {{ message }}
    </p>
    <p v-if="loading" class="mt-4 text-sm text-[#626f86]">Estamos revisando qué quedó conectado.</p>

    <article v-if="!loading" class="mt-5 max-w-2xl rounded-xl border border-[#091e4229] bg-white p-5">
      <div class="flex items-start gap-3">
        <div class="rounded-lg bg-[#f4f5f7] p-2 text-[#172b4d]"><BrandIcon name="github" :size="20" /></div>
        <div class="min-w-0 flex-1">
          <h2 class="font-medium">GitHub</h2>
          <p class="mt-1 text-sm text-[#5c616b]">Ramas, pull requests y checks del repositorio del equipo.</p>
          <div v-if="status?.github.connected" class="mt-3">
            <a :href="status.github.url" target="_blank" class="text-sm text-[#2d7eb8] hover:underline">{{ status.github.url }}</a>
            <p class="mt-1 text-xs text-[#626f86]">Conectado · {{ status.github.repo }}</p>
            <button type="button" class="mt-3 text-sm text-red-600" :disabled="busy" @click="removeGithub">Desconectar</button>
          </div>
          <button
            v-else
            type="button"
            class="mt-3 rounded-md bg-[#172b4d] px-3 py-1.5 text-sm font-medium text-white"
            :disabled="busy"
            @click="connectGithub"
          >
            Conectar GitHub
          </button>
        </div>
      </div>
      <div v-if="pickingGithub" class="mt-4 border-t border-[#f0f0f2] pt-4">
        <p class="text-sm font-medium">Elige el repositorio</p>
        <button
          v-for="repo in repos"
          :key="repo.fullName"
          type="button"
          class="mt-2 flex w-full items-center justify-between rounded-md border border-[#091e4229] px-3 py-2 text-left text-sm hover:bg-[#f4f5f7]"
          @click="chooseRepo(repo.fullName)"
        >
          <span>{{ repo.fullName }}</span>
          <span class="text-xs text-[#626f86]">{{ repo.private ? 'Privado' : 'Público' }}</span>
        </button>
        <p v-if="status && !status.github.oauthReady" class="mt-3 text-xs text-[#626f86]">
          Para la autorización real, registra una OAuth App de GitHub con callback {{ githubCallback }} y guarda GITHUB_CLIENT_ID y GITHUB_CLIENT_SECRET en el servidor.
        </p>
      </div>
    </article>

    <article v-if="!loading" class="mt-4 max-w-2xl rounded-xl border border-[#091e4229] bg-white p-5">
      <div class="flex items-start gap-3">
        <div class="rounded-lg bg-[#f4f5f7] p-2"><BrandIcon name="slack" :size="20" /></div>
        <div class="min-w-0 flex-1">
          <h2 class="font-medium">Slack</h2>
          <p class="mt-1 text-sm text-[#5c616b]">Avisos cuando se crea un issue, cambia de estado o fallan los checks.</p>
          <div v-if="status?.slack.connected" class="mt-3">
            <p class="text-sm">{{ status.slack.channel || 'Canal autorizado' }}</p>
            <p class="mt-1 text-xs text-[#626f86]">Conectado</p>
            <button type="button" class="mt-3 text-sm text-red-600" :disabled="busy" @click="removeSlack">Desconectar</button>
          </div>
          <button
            v-else
            type="button"
            class="mt-3 rounded-md bg-[#4A154B] px-3 py-1.5 text-sm font-medium text-white"
            :disabled="busy"
            @click="connectSlack"
          >
            Conectar Slack
          </button>
        </div>
      </div>
      <div v-if="pickingSlack" class="mt-4 border-t border-[#f0f0f2] pt-4">
        <p class="text-sm font-medium">Elige el canal</p>
        <button
          v-for="channel in LOCAL_SLACK_CHANNELS"
          :key="channel"
          type="button"
          class="mt-2 block w-full rounded-md border border-[#091e4229] px-3 py-2 text-left text-sm hover:bg-[#f4f5f7]"
          @click="chooseChannel(channel)"
        >
          {{ channel }}
        </button>
        <p v-if="status && !status.slack.oauthReady" class="mt-3 text-xs text-[#626f86]">
          Para la autorización real, crea una app de Slack con incoming webhook, callback {{ slackCallback }} y guarda SLACK_CLIENT_ID y SLACK_CLIENT_SECRET en el servidor.
        </p>
      </div>
    </article>

    <article v-if="!loading" class="mt-4 max-w-2xl rounded-xl border border-[#091e4214] bg-white p-5">
      <div class="flex items-start gap-3">
        <div class="rounded-lg bg-[#f4f5f7] p-2"><BrandIcon name="gitlab" :size="20" /></div>
        <div class="min-w-0 flex-1">
          <h2 class="font-medium text-[#172b4d]">GitLab</h2>
          <p class="mt-1 text-sm text-[#626f86]">Para equipos que tienen el código en GitLab, con el mismo enlace de issues.</p>
          <div v-if="gitlabConnected" class="mt-3">
            <p class="text-sm text-[#2d7eb8]">https://gitlab.com/{{ status?.gitlab.repo || gitlabRepo }}</p>
            <p class="mt-1 text-xs text-[#626f86]">Conectado</p>
            <button type="button" class="mt-3 text-sm text-red-600" :disabled="busy" @click="removeGitlab">Desconectar</button>
          </div>
          <button v-else type="button" class="btn-brand mt-3" :disabled="busy" @click="connectGitlab">Conectar GitLab</button>
        </div>
      </div>
      <div v-if="pickingGitlab" class="mt-4 border-t border-[#091e4214] pt-4">
        <button
          v-for="repo in (gitlabRepos.length ? gitlabRepos : [{ fullName: 'quinlist/app' }, { fullName: 'quinlist/api' }])"
          :key="repo.fullName"
          type="button"
          class="mt-2 block w-full rounded-lg border border-[#091e4229] px-3 py-2 text-left text-sm"
          @click="chooseGitlab(repo.fullName)"
        >
          {{ repo.fullName }}
        </button>
        <p class="mt-3 text-xs text-[#626f86]">La autorización real usa GITLAB_CLIENT_ID y GITLAB_CLIENT_SECRET, con callback {{ gitlabCallback }}.</p>
      </div>
    </article>

    <article v-if="!loading" class="mt-4 max-w-2xl rounded-xl border border-[#091e4214] bg-white p-5">
      <div class="flex items-start gap-3">
        <div class="rounded-lg bg-[#f4f5f7] p-2"><BrandIcon name="discord" :size="20" /></div>
        <div class="min-w-0 flex-1">
          <h2 class="font-medium text-[#172b4d]">Discord</h2>
          <p class="mt-1 text-sm text-[#626f86]">Avisos del equipo en el canal que autorices.</p>
          <div v-if="discordConnected" class="mt-3">
            <p class="text-sm">{{ status?.discord.channel || discordChannel || 'Canal autorizado' }}</p>
            <p class="mt-1 text-xs text-[#626f86]">Conectado</p>
            <button type="button" class="mt-3 text-sm text-red-600" :disabled="busy" @click="removeDiscord">Desconectar</button>
          </div>
          <button v-else type="button" class="mt-3 rounded-lg bg-[#5865F2] px-3 py-1.5 text-sm font-medium text-white" :disabled="busy" @click="connectDiscord">Conectar Discord</button>
        </div>
      </div>
      <div v-if="pickingDiscord" class="mt-4 border-t border-[#091e4214] pt-4">
        <button type="button" class="mt-2 block w-full rounded-lg border border-[#091e4229] px-3 py-2 text-left text-sm" @click="writeExtra({ discord: '#desarrollo' }); pickingDiscord = false; message = 'Discord quedó conectado en #desarrollo.'">#desarrollo</button>
        <button type="button" class="mt-2 block w-full rounded-lg border border-[#091e4229] px-3 py-2 text-left text-sm" @click="writeExtra({ discord: '#alertas' }); pickingDiscord = false; message = 'Discord quedó conectado en #alertas.'">#alertas</button>
        <p class="mt-3 text-xs text-[#626f86]">La autorización real usa DISCORD_CLIENT_ID y DISCORD_CLIENT_SECRET.</p>
      </div>
    </article>

    <article v-if="!loading" class="mt-4 max-w-2xl rounded-xl border border-[#091e4214] bg-white p-5">
      <h2 class="font-medium text-[#172b4d]">Preguntar desde Slack o Discord</h2>
      <p class="mt-1 text-sm text-[#626f86]">Además de los avisos, el chat puede pedir el resumen, los issues abiertos o las aplicaciones.</p>
      <p class="mt-3 text-xs font-medium text-[#626f86]">Slack</p>
      <p class="mt-1 break-all font-mono text-xs text-[#172b4d]">{{ status?.chat.slackUrl }}</p>
      <p class="mt-1 text-xs text-[#626f86]">Crea el comando /quinlist con esa URL. En el servidor hace falta SLACK_SIGNING_SECRET. {{ status?.chat.slackReady ? 'La firma de Slack ya está lista.' : 'Todavía falta SLACK_SIGNING_SECRET.' }} Después de desplegar, vuelve a conectar Slack.</p>
      <p class="mt-3 text-xs font-medium text-[#626f86]">Discord</p>
      <p class="mt-1 break-all font-mono text-xs text-[#172b4d]">{{ status?.chat.discordUrl }}</p>
      <p class="mt-1 text-xs text-[#626f86]">Pon esa URL como Interactions Endpoint. En el servidor hacen falta DISCORD_PUBLIC_KEY y DISCORD_BOT_TOKEN. {{ status?.chat.discordReady ? 'Discord ya puede registrar /quinlist.' : 'Todavía faltan esas dos claves.' }} Luego usa /quinlist y escribe resumen, issues o aplicaciones.</p>
    </article>

    <article v-if="!loading" class="mt-4 max-w-2xl rounded-xl border border-[#091e4214] bg-white p-5">
      <h2 class="font-medium text-[#172b4d]">Otras conexiones que suman</h2>
      <ul class="mt-2 space-y-1 text-sm text-[#626f86]">
        <li>GitLab ya se puede conectar para equipos que no usan GitHub.</li>
        <li>El correo avisa al administrador cuando un pull request espera revisión.</li>
        <li>Más adelante conviene sumar Microsoft Teams, importar issues de Jira o Linear, y avisos por correo cuando un agente cierra trabajo.</li>
      </ul>
    </article>
  </div>
</template>

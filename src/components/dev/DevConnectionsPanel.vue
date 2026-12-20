<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BrandIcon from '@/components/brand/BrandIcon.vue'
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
  startDiscordConnect,
  startGithubConnect,
  startGitlabConnect,
  startSlackConnect,
  type DevConnectionsStatus,
} from '@/services/devConnections'

const quinlist = useQuinListStore()
const dev = useDevStore()
const route = useRoute()
const router = useRouter()

const status = ref<DevConnectionsStatus | null>(null)
const message = ref('')
const busy = ref(false)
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

async function refresh() {
  const workspaceId = quinlist.currentWorkspaceId
  if (!workspaceId) return
  status.value = await loadConnections(workspaceId)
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
      message.value = saved.webhookCreated
        ? `GitHub quedó conectado a ${saved.url}.`
        : `Repositorio conectado. El webhook necesita una URL pública: ${saved.webhookUrl}`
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
      message.value = `GitLab quedó conectado a ${saved.url}.`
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
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'No se pudo desconectar Slack.'
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  const extra = readExtra()
  gitlabRepo.value = extra.gitlab ?? ''
  discordChannel.value = extra.discord ?? ''
  await refresh()
  if (route.query.github === 'choose' && ticket.value) {
    pickingGithub.value = true
    try {
      repos.value = await listGithubRepos(ticket.value)
    } catch (error) {
      message.value = error instanceof Error ? error.message : 'Vuelve a conectar GitHub.'
    }
  }
  if (route.query.github === 'error' || route.query.slack === 'error') {
    message.value = typeof route.query.reason === 'string' ? route.query.reason : 'La conexión no se completó.'
  }
  if (route.query.slack === 'connected') {
    message.value = 'Slack quedó conectado. Los issues nuevos y los cambios de estado llegan al canal que autorizaste.'
    await refresh()
  }
  if (route.query.gitlab === 'choose' && ticket.value) {
    pickingGitlab.value = true
    try {
      gitlabRepos.value = await listGitlabRepos(ticket.value)
    } catch (error) {
      message.value = error instanceof Error ? error.message : 'Vuelve a conectar GitLab.'
    }
  }
  if (route.query.gitlab === 'error' || route.query.discord === 'error') {
    message.value = typeof route.query.reason === 'string' ? route.query.reason : 'La conexión no se completó.'
  }
  if (route.query.discord === 'connected') {
    message.value = 'Discord quedó conectado. Los avisos del equipo llegan al canal que autorizaste.'
    await refresh()
  }
  if (status.value?.gitlab.repo) gitlabRepo.value = status.value.gitlab.repo
  if (status.value?.discord.channel) discordChannel.value = status.value.discord.channel
})

watch(
  () => quinlist.currentWorkspaceId,
  () => {
    void refresh()
  },
)
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-[#172b4d]">Conexiones</h1>
    <p class="mt-2 max-w-2xl text-sm text-[#626f86]">
      Conecta GitHub, GitLab, Slack y Discord con su propia pantalla. QuinList no te pide pegar claves. Si la rama o el PR menciona QL-12, el issue se enlaza solo.
    </p>

    <p v-if="message" class="mt-4 max-w-2xl rounded-lg bg-[#eef6fc] px-3 py-2 text-sm text-[#172b4d]">{{ message }}</p>

    <article class="mt-5 max-w-2xl rounded-xl border border-[#091e4229] bg-white p-5">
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

    <article class="mt-4 max-w-2xl rounded-xl border border-[#091e4229] bg-white p-5">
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

    <article class="mt-4 max-w-2xl rounded-xl border border-[#091e4214] bg-white p-5">
      <div class="flex items-start gap-3">
        <div class="rounded-lg bg-[#f4f5f7] p-2"><BrandIcon name="gitlab" :size="20" /></div>
        <div class="min-w-0 flex-1">
          <h2 class="font-medium text-[#172b4d]">GitLab</h2>
          <p class="mt-1 text-sm text-[#626f86]">Para equipos que tienen el código en GitLab, con el mismo enlace de issues.</p>
          <p v-if="gitlabRepo" class="mt-3 text-sm text-[#2d7eb8]">https://gitlab.com/{{ gitlabRepo }}</p>
          <button v-if="gitlabRepo" type="button" class="mt-3 text-sm text-red-600" @click="writeExtra({ gitlab: '' })">Desconectar</button>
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

    <article class="mt-4 max-w-2xl rounded-xl border border-[#091e4214] bg-white p-5">
      <div class="flex items-start gap-3">
        <div class="rounded-lg bg-[#f4f5f7] p-2"><BrandIcon name="discord" :size="20" /></div>
        <div class="min-w-0 flex-1">
          <h2 class="font-medium text-[#172b4d]">Discord</h2>
          <p class="mt-1 text-sm text-[#626f86]">Avisos del equipo en el canal que autorices.</p>
          <p v-if="discordChannel" class="mt-3 text-sm">{{ discordChannel }}</p>
          <button v-if="discordChannel" type="button" class="mt-3 text-sm text-red-600" @click="writeExtra({ discord: '' })">Desconectar</button>
          <button v-else type="button" class="mt-3 rounded-lg bg-[#5865F2] px-3 py-1.5 text-sm font-medium text-white" :disabled="busy" @click="connectDiscord">Conectar Discord</button>
        </div>
      </div>
      <div v-if="pickingDiscord" class="mt-4 border-t border-[#091e4214] pt-4">
        <button type="button" class="mt-2 block w-full rounded-lg border border-[#091e4229] px-3 py-2 text-left text-sm" @click="writeExtra({ discord: '#desarrollo' }); pickingDiscord = false; message = 'Discord quedó conectado en #desarrollo.'">#desarrollo</button>
        <button type="button" class="mt-2 block w-full rounded-lg border border-[#091e4229] px-3 py-2 text-left text-sm" @click="writeExtra({ discord: '#alertas' }); pickingDiscord = false; message = 'Discord quedó conectado en #alertas.'">#alertas</button>
        <p class="mt-3 text-xs text-[#626f86]">La autorización real usa DISCORD_CLIENT_ID y DISCORD_CLIENT_SECRET.</p>
      </div>
    </article>
  </div>
</template>

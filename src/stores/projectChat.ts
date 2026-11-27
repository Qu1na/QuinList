import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { ProjectChatMessage } from '@/types/projects'
import type { ProjectPresence } from '@/types/collaboration'
import {
  loadProjectChatMessages,
  sendProjectChatMessage,
  subscribeProjectChatRealtime,
  ensureUserProfile,
  type ProjectChatRealtimeEvent,
} from '@/services/projectChat'
import { markProjectChatRead, subscribeProjectChatReadState } from '@/services/projectChatRead'
import {
  clearProjectChatTyping,
  loadProjectChatTyping,
  setProjectChatTyping,
  subscribeProjectChatTyping,
} from '@/services/projectChatTyping'
import {
  loadProjectPresence,
  subscribeProjectPresenceRealtime,
  upsertProjectPresence,
  removeProjectPresence,
} from '@/services/projectPresence'
import { useAuthStore } from './auth'
import { generateId } from '@/utils/permissions'
import { resolveMentionedUserIds } from '@/utils/mentions'
import { notifyMention, notifyProjectChat } from '@/services/projectNotifications'
import { messagePreview } from '@/utils/renderMentions'
import { useProjectsStore } from './projects'
import { useQuinListStore } from './quinlist'
import {
  createChannel as createChannelRecord,
  deleteChannel as deleteChannelRecord,
  loadChannels,
  subscribeChannels,
  updateChannel as updateChannelRecord,
  type ProjectChatChannel,
} from '@/services/projectChatChannels'

export const useProjectChatStore = defineStore('projectChat', () => {
  const projectId = ref<string | null>(null)
  const viewActive = ref(false)
  const messages = ref<ProjectChatMessage[]>([])
  const loading = ref(false)
  const sending = ref(false)
  const error = ref('')
  const lastReadAt = ref<string | null>(null)
  const teamUsers = ref<{ id: string; name: string; email?: string }[]>([])
  const typingUserIds = ref<string[]>([])
  const presence = ref<ProjectPresence[]>([])
  /** Canales extra del proyecto (#general es implícito: id null). */
  const channels = ref<ProjectChatChannel[]>([])
  const activeChannelId = ref<string | null>(null)
  let unsubscribeChannels: (() => void) | null = null

  /** Administrador del proyecto o del espacio: crea y gestiona canales. */
  const canManageChannels = computed(() => {
    const auth = useAuthStore()
    if (!projectId.value || !auth.currentUserId) return false
    const projectsStore = useProjectsStore()
    const project = projectsStore.getProject(projectId.value)
    const wsRole = project ? useQuinListStore().getUserRole(project.workspaceId) : null
    if (wsRole === 'owner' || wsRole === 'admin') return true
    const mine = projectsStore.getMyProjectMembership(projectId.value)
    return mine?.role === 'owner' || mine?.role === 'admin'
  })

  /** Canales que el usuario puede ver: públicos, privados donde es miembro, o todos si es admin. */
  const visibleChannels = computed(() => {
    const auth = useAuthStore()
    return channels.value.filter(
      (c) => !c.isPrivate || canManageChannels.value || (auth.currentUserId && c.memberIds.includes(auth.currentUserId)),
    )
  })

  const activeChannel = computed(
    () => visibleChannels.value.find((c) => c.id === activeChannelId.value) ?? null,
  )

  /** Mensajes del canal activo (los de canales sin acceso nunca se muestran). */
  const channelMessages = computed(() =>
    messages.value.filter((m) => (m.channelId ?? null) === (activeChannel.value?.id ?? null)),
  )

  function unreadFor(channelId: string | null) {
    const auth = useAuthStore()
    const since = lastReadAt.value
    return messages.value.filter(
      (m) =>
        (m.channelId ?? null) === channelId &&
        !m.pending &&
        m.userId !== auth.currentUserId &&
        (!since || m.createdAt > since),
    ).length
  }

  function setActiveChannel(id: string | null) {
    activeChannelId.value = id
    if (viewActive.value) void markRead()
  }

  async function createChannel(input: { name: string; description?: string; isPrivate: boolean; memberIds: string[] }) {
    const auth = useAuthStore()
    if (!projectId.value || !auth.currentUserId) return null
    if (!canManageChannels.value) throw new Error('Solo los administradores crean canales')
    const name = input.name.trim()
    if (!name) throw new Error('Ponle un nombre al canal')
    const channel = await createChannelRecord({ ...input, projectId: projectId.value, createdBy: auth.currentUserId })
    if (!channels.value.some((c) => c.id === channel.id)) channels.value.push(channel)
    activeChannelId.value = channel.id
    return channel
  }

  async function updateChannel(id: string, updates: Partial<Pick<ProjectChatChannel, 'name' | 'description' | 'isPrivate' | 'memberIds'>>) {
    if (!canManageChannels.value) throw new Error('Solo los administradores gestionan canales')
    await updateChannelRecord(id, updates)
    const idx = channels.value.findIndex((c) => c.id === id)
    if (idx !== -1) channels.value[idx] = { ...channels.value[idx]!, ...updates }
  }

  async function removeChannel(id: string) {
    if (!canManageChannels.value) throw new Error('Solo los administradores eliminan canales')
    await deleteChannelRecord(id)
    channels.value = channels.value.filter((c) => c.id !== id)
    if (activeChannelId.value === id) activeChannelId.value = null
  }

  let unsubscribeRealtime: (() => void) | null = null
  let unsubscribeTyping: (() => void) | null = null
  let unsubscribeRead: (() => void) | null = null
  let unsubscribePresence: (() => void) | null = null
  let typingTimer: ReturnType<typeof setTimeout> | null = null
  let presenceTimer: ReturnType<typeof setInterval> | null = null
  let mounting: Promise<void> | null = null

  const otherMemberIds = computed(() => {
    const auth = useAuthStore()
    return teamUsers.value.map((u) => u.id).filter((id) => id !== auth.currentUserId)
  })

  const unreadCount = computed(() => {
    if (viewActive.value) return 0
    const auth = useAuthStore()
    const since = lastReadAt.value
    if (!since) {
      return messages.value.filter(
        (m) => !m.pending && m.userId !== auth.currentUserId,
      ).length
    }
    return messages.value.filter(
      (m) =>
        !m.pending &&
        m.createdAt > since &&
        m.userId !== auth.currentUserId,
    ).length
  })

  async function refreshTyping() {
    if (!projectId.value) return
    const list = await loadProjectChatTyping(projectId.value)
    const auth = useAuthStore()
    typingUserIds.value = list.map((t) => t.userId).filter((id) => id !== auth.currentUserId)
  }

  async function refreshPresence() {
    if (!projectId.value) return
    presence.value = await loadProjectPresence(projectId.value)
  }

  function setViewActive(active: boolean) {
    viewActive.value = active
    if (active) void markRead()
  }

  async function markRead() {
    const auth = useAuthStore()
    if (!projectId.value || !auth.currentUserId) return
    lastReadAt.value = new Date().toISOString()

    const last = [...messages.value]
      .filter((m) => !m.pending && m.userId !== auth.currentUserId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]

    if (last) {
      await markProjectChatRead(projectId.value, auth.currentUserId, last.id)
    }
  }

  function upsertMessage(message: ProjectChatMessage) {
    const idx = messages.value.findIndex((m) => m.id === message.id)
    if (idx === -1) messages.value.push(message)
    else messages.value[idx] = message
    messages.value.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    )
  }

  function removeMessage(id: string) {
    messages.value = messages.value.filter((m) => m.id !== id)
  }

  function replaceMessage(tempId: string, message: ProjectChatMessage) {
    const idx = messages.value.findIndex((m) => m.id === tempId)
    if (idx !== -1) messages.value[idx] = message
    else upsertMessage(message)
  }

  async function handleRealtime(event: ProjectChatRealtimeEvent, message: ProjectChatMessage) {
    if (message.projectId !== projectId.value) return
    // Mensajes de canales privados sin acceso: ni se guardan en memoria.
    if (message.channelId && !channels.value.some((c) => c.id === message.channelId)) {
      await refreshChannels()
    }
    if (message.channelId && !visibleChannels.value.some((c) => c.id === message.channelId)) return
    await ensureUserProfile(message.userId)
    if (event === 'DELETE') {
      removeMessage(message.id)
      return
    }
    upsertMessage(message)
    if (viewActive.value) void markRead()
  }

  async function startPresenceHeartbeat(pid: string) {
    const auth = useAuthStore()
    if (!auth.currentUserId) return
    await upsertProjectPresence(pid, auth.currentUserId, 'online', 'chat')
    presenceTimer = setInterval(() => {
      if (!projectId.value || !auth.currentUserId) return
      void upsertProjectPresence(projectId.value, auth.currentUserId, 'online', 'chat')
    }, 25_000)
  }

  async function stopPresenceHeartbeat() {
    const auth = useAuthStore()
    if (presenceTimer) {
      clearInterval(presenceTimer)
      presenceTimer = null
    }
    if (projectId.value && auth.currentUserId) {
      await removeProjectPresence(projectId.value, auth.currentUserId).catch(() => {})
    }
  }

  async function mount(projectIdParam: string) {
    if (projectId.value === projectIdParam && unsubscribeRealtime) return

    if (mounting) {
      await mounting
      if (projectId.value === projectIdParam && unsubscribeRealtime) return
    }

    mounting = (async () => {
      unsubscribeRealtime?.()
      unsubscribeTyping?.()
      unsubscribeRead?.()
      unsubscribePresence?.()
      await stopPresenceHeartbeat()

      projectId.value = projectIdParam
      const projectsStore = useProjectsStore()
      teamUsers.value = projectsStore
        .getProjectMembers(projectIdParam)
        .map((m) => {
          const auth = useAuthStore()
          const user = auth.getUserById(m.userId)
          return { id: m.userId, name: user?.name ?? 'Usuario', email: user?.email }
        })

      loading.value = messages.value.length === 0
      try {
        startChannels(projectIdParam)
        const [loaded] = await Promise.all([loadProjectChatMessages(projectIdParam), refreshChannels()])
        // Solo se guardan en memoria los mensajes de canales a los que tengo acceso.
        const allowed = new Set(visibleChannels.value.map((c) => c.id))
        messages.value = loaded.filter((m) => !m.channelId || allowed.has(m.channelId))
      } finally {
        loading.value = false
      }

      await refreshPresence()
      await refreshTyping()
      if (viewActive.value) await markRead()
      else lastReadAt.value = new Date().toISOString()

      unsubscribeRealtime = subscribeProjectChatRealtime(projectIdParam, (event, message) => {
        handleRealtime(event, message).catch(console.error)
      })

      unsubscribeTyping = subscribeProjectChatTyping(projectIdParam, () => {
        refreshTyping().catch(console.error)
      })

      unsubscribeRead = subscribeProjectChatReadState(projectIdParam, async () => {
        messages.value = await loadProjectChatMessages(projectIdParam)
      })

      unsubscribePresence = subscribeProjectPresenceRealtime(projectIdParam, () => {
        refreshPresence().catch(console.error)
      })

      if (viewActive.value) await startPresenceHeartbeat(projectIdParam)
    })()

    try {
      await mounting
    } finally {
      mounting = null
    }
  }

  async function ensureMounted(projectIdParam: string) {
    if (!projectIdParam) return
    await mount(projectIdParam)
  }

  async function unmount() {
    viewActive.value = false
    await stopPresenceHeartbeat()
    await clearTyping()
    projectId.value = null
    messages.value = []
    teamUsers.value = []
    typingUserIds.value = []
    presence.value = []
    lastReadAt.value = null
    error.value = ''
    unsubscribeRealtime?.()
    unsubscribeTyping?.()
    unsubscribeRead?.()
    unsubscribePresence?.()
    unsubscribeChannels?.()
    unsubscribeChannels = null
    channels.value = []
    activeChannelId.value = null
    unsubscribeRealtime = null
    unsubscribeTyping = null
    unsubscribeRead = null
    unsubscribePresence = null
    mounting = null
  }

  async function notifyTyping() {
    const auth = useAuthStore()
    if (!projectId.value || !auth.currentUserId) return
    await setProjectChatTyping(projectId.value, auth.currentUserId)
    if (typingTimer) clearTimeout(typingTimer)
    typingTimer = setTimeout(() => {
      void clearTyping()
    }, 3000)
  }

  async function clearTyping() {
    const auth = useAuthStore()
    if (!projectId.value || !auth.currentUserId) return
    if (typingTimer) {
      clearTimeout(typingTimer)
      typingTimer = null
    }
    await clearProjectChatTyping(projectId.value, auth.currentUserId)
  }

  async function send(text: string, file?: File | null) {
    const auth = useAuthStore()
    if (!projectId.value || !auth.currentUserId) return

    const trimmed = text.trim()
    if (!trimmed && !file) return

    await clearTyping()

    const mentionIds = resolveMentionedUserIds(trimmed, teamUsers.value)
    const preview = messagePreview(trimmed)
    error.value = ''
    const tempId = `pending-${generateId()}`
    const optimistic: ProjectChatMessage = {
      id: tempId,
      projectId: projectId.value,
      userId: auth.currentUserId,
      text: trimmed,
      mentionIds,
      createdAt: new Date().toISOString(),
      attachment: file
        ? { name: file.name, url: file.type.startsWith('image/') ? URL.createObjectURL(file) : '', type: file.type, size: file.size }
        : null,
      status: 'sending',
      readBy: [],
      pending: true,
      channelId: activeChannel.value?.id ?? null,
    }
    upsertMessage(optimistic)

    sending.value = true
    try {
      const msg = await sendProjectChatMessage(
        projectId.value,
        auth.currentUserId,
        trimmed,
        mentionIds,
        file,
        activeChannel.value?.id ?? null,
      )
      replaceMessage(tempId, msg)
      await markRead()

      const projectsStore = useProjectsStore()
      const project = projectsStore.getProject(projectId.value)
      const authorName = auth.currentUser?.name ?? 'Alguien'

      const channel = activeChannel.value
      const where = channel ? `#${channel.name} · ${project?.name ?? 'proyecto'}` : project?.name ?? 'proyecto'
      // En canales privados solo se notifica a sus miembros.
      const allowed = (id: string) => !channel?.isPrivate || channel.memberIds.includes(id)
      if (mentionIds.length) {
        const recipients = mentionIds.filter((id) => id !== auth.currentUserId && allowed(id))
        notifyMention(recipients, where, preview, {
          projectId: projectId.value,
          tab: 'messages',
        })
      } else {
        const recipients = teamUsers.value
          .map((u) => u.id)
          .filter((id) => id !== auth.currentUserId && allowed(id))
        notifyProjectChat(recipients, where, projectId.value, authorName, preview)
      }
    } catch (err) {
      removeMessage(tempId)
      error.value = err instanceof Error ? err.message : 'No se pudo enviar'
    } finally {
      sending.value = false
    }
  }

  async function refreshChannels() {
    if (!projectId.value) return
    channels.value = await loadChannels(projectId.value)
  }

  function startChannels(pid: string) {
    unsubscribeChannels?.()
    unsubscribeChannels = subscribeChannels(pid, (event, channel) => {
      const idx = channels.value.findIndex((c) => c.id === channel.id)
      if (event === 'DELETE') {
        if (idx !== -1) channels.value.splice(idx, 1)
        if (activeChannelId.value === channel.id) activeChannelId.value = null
      } else if (idx === -1) channels.value.push(channel)
      else channels.value[idx] = channel
    })
  }

  return {
    projectId,
    viewActive,
    messages,
    channels,
    visibleChannels,
    activeChannelId,
    activeChannel,
    channelMessages,
    canManageChannels,
    unreadFor,
    setActiveChannel,
    createChannel,
    updateChannel,
    removeChannel,
    startChannels,
    loading,
    sending,
    error,
    unreadCount,
    teamUsers,
    typingUserIds,
    presence,
    otherMemberIds,
    ensureMounted,
    unmount,
    setViewActive,
    send,
    markRead,
    notifyTyping,
    clearTyping,
  }
})

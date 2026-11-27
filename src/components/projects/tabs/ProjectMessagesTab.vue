<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { storeToRefs } from 'pinia'
import { Hash, MessageSquare, ChevronDown, Lock, Plus, Settings2, Trash2 } from '@lucide/vue'
import ProjectModal from '@/components/projects/shared/ProjectModal.vue'
import UserAvatar from '@/components/projects/shared/UserAvatar.vue'
import { useAssignableUsers } from '@/composables/useAssignableUsers'
import { useUiStore } from '@/stores/ui'
import type { ProjectChatChannel } from '@/services/projectChatChannels'
import { useProjectChatStore } from '@/stores/projectChat'
import { useProjectsStore } from '@/stores/projects'
import { useAuthStore } from '@/stores/auth'
import SlackChatWorkspace from '@/components/chat/SlackChatWorkspace.vue'
import ChatMessageList from '@/components/chat/ChatMessageList.vue'
import ChatTypingIndicator from '@/components/chat/ChatTypingIndicator.vue'
import ChatPresenceBar from '@/components/chat/ChatPresenceBar.vue'
import MentionComposer from '@/components/chat/MentionComposer.vue'
import { buildProjectMentionCandidates } from '@/utils/mentionSuggestions'
import { CHAT_MAX_FILE_BYTES, CHAT_MAX_FILE_LABEL } from '@/services/storage'
import { useChatScroll } from '@/composables/useChatScroll'

const props = defineProps<{ projectId: string }>()

const chatStore = useProjectChatStore()
const {
  loading,
  sending,
  messages,
  error,
  typingUserIds,
  presence,
  otherMemberIds,
  visibleChannels,
  activeChannel,
  channelMessages,
  canManageChannels,
} = storeToRefs(chatStore)
const ui = useUiStore()
const people = useAssignableUsers(() => props.projectId)

const channelName = computed(() => activeChannel.value?.name ?? 'general')

// ── Crear / gestionar canales (solo administradores) ─────────────────────────
const channelModal = ref<'create' | 'edit' | null>(null)
const channelForm = ref({ name: '', description: '', isPrivate: false, memberIds: [] as string[] })
const channelBusy = ref(false)
const channelError = ref('')
const editingChannel = ref<ProjectChatChannel | null>(null)

function openCreateChannel() {
  channelForm.value = { name: '', description: '', isPrivate: false, memberIds: [] }
  channelError.value = ''
  editingChannel.value = null
  channelModal.value = 'create'
}

function openEditChannel(c: ProjectChatChannel) {
  channelForm.value = { name: c.name, description: c.description, isPrivate: c.isPrivate, memberIds: [...c.memberIds] }
  channelError.value = ''
  editingChannel.value = c
  channelModal.value = 'edit'
}

function toggleChannelMember(id: string) {
  const list = channelForm.value.memberIds
  channelForm.value.memberIds = list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}

async function saveChannel() {
  channelBusy.value = true
  channelError.value = ''
  try {
    if (channelModal.value === 'create') {
      await chatStore.createChannel(channelForm.value)
    } else if (editingChannel.value) {
      await chatStore.updateChannel(editingChannel.value.id, channelForm.value)
    }
    channelModal.value = null
  } catch (err) {
    channelError.value = err instanceof Error ? err.message : 'No se pudo guardar el canal'
  } finally {
    channelBusy.value = false
  }
}

async function deleteChannel() {
  const c = editingChannel.value
  if (!c) return
  const ok = await ui.confirm({
    title: 'Eliminar canal',
    message: `¿Eliminar #${c.name}? Sus mensajes dejarán de verse.`,
    confirmText: 'Eliminar',
    variant: 'danger',
  })
  if (!ok) return
  await chatStore.removeChannel(c.id)
  channelModal.value = null
}
const projectsStore = useProjectsStore()
const auth = useAuthStore()

const draft = ref('')
const pendingFile = ref<File | null>(null)
const workspaceRef = ref<InstanceType<typeof SlackChatWorkspace> | null>(null)
const composerRef = ref<InstanceType<typeof MentionComposer> | null>(null)

const projectName = computed(() => projectsStore.getProject(props.projectId)?.name ?? 'Proyecto')
const memberIds = computed(() =>
  projectsStore.getProjectMembers(props.projectId).map((m) => m.userId),
)
const candidates = computed(() => buildProjectMentionCandidates(props.projectId))

const chatMessages = computed(() =>
  channelMessages.value.map((m) => ({
    id: m.id,
    userId: m.userId,
    text: m.text,
    createdAt: m.createdAt,
    pending: m.pending,
    status: m.status,
    readBy: m.readBy,
    attachment: m.attachment,
  })),
)

const scroll = useChatScroll(() => workspaceRef.value?.messagesEl ?? null)

onMounted(() => {
  void chatStore.ensureMounted(props.projectId)
  chatStore.setViewActive(true)
})

onUnmounted(() => {
  chatStore.setViewActive(false)
  void chatStore.unmount()
})

watch(
  () => props.projectId,
  (id) => {
    if (id) void chatStore.ensureMounted(id)
  },
)

watch(
  () => messages.value.length,
  () => {
    const last = messages.value[messages.value.length - 1]
    const isOwn = last?.userId === auth.currentUserId
    scroll.onNewMessage(Boolean(isOwn))
  },
)

watch(loading, (v) => {
  if (!v) void scroll.scrollToBottom()
})

function onPendingFile(file: File | null) {
  if (!file) {
    pendingFile.value = null
    return
  }
  if (file.size > CHAT_MAX_FILE_BYTES) {
    chatStore.error = `Máximo ${CHAT_MAX_FILE_LABEL} por archivo`
    pendingFile.value = null
    return
  }
  pendingFile.value = file
}

async function submit() {
  const text = draft.value
  const file = pendingFile.value
  if (!text.trim() && !file) return
  draft.value = ''
  pendingFile.value = null
  void chatStore.send(text, file).then(() => {
    void scroll.scrollToBottom()
    composerRef.value?.focusEditor()
  })
}

function onDraftInput() {
  void chatStore.notifyTyping()
}
</script>

<template>
  <div class="project-messages">
    <SlackChatWorkspace
      ref="workspaceRef"
      class="project-messages__workspace"
      :workspace-title="projectName"
      :channel-name="channelName"
      :member-count="activeChannel?.isPrivate ? activeChannel.memberIds.length : memberIds.length"
      :project-id="projectId"
    >
      <template #header-subtitle>
        <ChatPresenceBar :presence="presence" :member-ids="memberIds" />
      </template>

      <template #channels>
        <button
          type="button"
          class="ql-channel"
          :class="{ 'ql-channel--active': !activeChannel }"
          @click="chatStore.setActiveChannel(null)"
        >
          <Hash :size="15" class="opacity-80" />
          <span class="flex-1 truncate text-left">general</span>
          <span v-if="activeChannel && chatStore.unreadFor(null)" class="chat-unread">{{ chatStore.unreadFor(null) }}</span>
        </button>
        <div v-for="c in visibleChannels" :key="c.id" class="chat-channel-row">
          <button
            type="button"
            class="ql-channel flex-1"
            :class="{ 'ql-channel--active': activeChannel?.id === c.id }"
            @click="chatStore.setActiveChannel(c.id)"
          >
            <Lock v-if="c.isPrivate" :size="14" class="opacity-80" />
            <Hash v-else :size="15" class="opacity-80" />
            <span class="flex-1 truncate text-left">{{ c.name }}</span>
            <span v-if="activeChannel?.id !== c.id && chatStore.unreadFor(c.id)" class="chat-unread">{{ chatStore.unreadFor(c.id) }}</span>
          </button>
          <button
            v-if="canManageChannels"
            type="button"
            class="chat-channel-gear"
            :aria-label="`Gestionar #${c.name}`"
            @click="openEditChannel(c)"
          >
            <Settings2 :size="13" />
          </button>
        </div>
        <button v-if="canManageChannels" type="button" class="ql-channel chat-add-channel" @click="openCreateChannel">
          <Plus :size="15" />
          <span>Añadir canal</span>
        </button>
      </template>

      <div class="project-messages__list-wrap">
        <ChatMessageList
          :messages="chatMessages"
          :loading="loading"
          :current-user-id="auth.currentUserId"
          :other-member-ids="otherMemberIds"
        >
          <template #empty>
            <div class="project-messages__empty">
              <span class="project-messages__empty-icon">
                <MessageSquare :size="28" />
              </span>
              <h3>¡Bienvenido a <span>#{{ channelName }}</span>!</h3>
              <p v-if="activeChannel?.description">{{ activeChannel.description }}</p>
              <p>
                Chat del equipo en tiempo real. Tus mensajes a la derecha, los del equipo a la izquierda.
                Adjunta archivos con vista previa estilo WhatsApp.
              </p>
            </div>
          </template>
        </ChatMessageList>

        <button
          v-if="scroll.newMessagesBelow.value > 0"
          type="button"
          class="project-messages__new-btn"
          @click="scroll.scrollToBottom(true)"
        >
          <ChevronDown :size="14" />
          Nuevos mensajes ({{ scroll.newMessagesBelow.value }})
        </button>
      </div>

      <template #composer>
        <ChatTypingIndicator :typing-user-ids="typingUserIds" />
        <p v-if="error" class="project-messages__error">{{ error }}</p>
        <MentionComposer
          ref="composerRef"
          :key="`chat-composer-${projectId}`"
          v-model="draft"
          :pending-file="pendingFile"
          :candidates="candidates"
          :channel-name="channelName"
          :sending="sending"
          @update:pending-file="onPendingFile"
          @update:model-value="onDraftInput"
          @submit="submit"
        />
      </template>
    </SlackChatWorkspace>

    <ProjectModal
      v-if="channelModal"
      :title="channelModal === 'create' ? 'Nuevo canal' : `#${editingChannel?.name}`"
      :subtitle="channelModal === 'create' ? 'Organiza las conversaciones por tema o equipo' : 'Nombre, privacidad y miembros'"
      size="lg"
      @close="channelModal = null"
    >
      <div class="space-y-4">
        <div>
          <label class="project-create-modal__label">Nombre</label>
          <div class="relative">
            <Hash :size="15" class="absolute left-3 top-1/2 -translate-y-1/2 text-[#8590a2]" />
            <input v-model="channelForm.name" class="ql-input !pl-8" maxlength="40" placeholder="desarrollo" />
          </div>
        </div>
        <div>
          <label class="project-create-modal__label">Descripción</label>
          <input v-model="channelForm.description" class="ql-input" maxlength="160" placeholder="¿De qué se habla aquí?" />
        </div>
        <label class="flex items-center justify-between gap-3 rounded-xl border border-[#ebecf0] bg-[#fafbfc] px-4 py-3 text-sm">
          <span>
            <span class="flex items-center gap-1.5 font-semibold text-[#172b4d]"><Lock :size="14" /> Canal privado</span>
            <span class="block text-xs text-[#626f86]">Solo lo ven las personas que elijas (y los administradores).</span>
          </span>
          <input v-model="channelForm.isPrivate" type="checkbox" class="h-5 w-5" />
        </label>
        <div v-if="channelForm.isPrivate">
          <label class="project-create-modal__label">Miembros ({{ channelForm.memberIds.length }})</label>
          <div class="max-h-56 overflow-y-auto rounded-xl border border-[#ebecf0] p-1">
            <button
              v-for="u in people"
              :key="u.id"
              type="button"
              class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[#f7f8f9]"
              @click="toggleChannelMember(u.id)"
            >
              <input type="checkbox" :checked="channelForm.memberIds.includes(u.id)" class="pointer-events-none" />
              <UserAvatar :user-id="u.id" size="sm" />
              <span class="min-w-0 flex-1 truncate">{{ u.name }}</span>
              <span class="truncate text-xs text-[#8590a2]">{{ u.email }}</span>
            </button>
          </div>
        </div>
        <p v-if="channelError" class="text-sm text-red-600">{{ channelError }}</p>
      </div>
      <template #footer>
        <button
          v-if="channelModal === 'edit'"
          type="button"
          class="btn-brand-ghost mr-auto text-red-600 hover:bg-red-50"
          @click="deleteChannel"
        >
          <Trash2 :size="15" /> Eliminar
        </button>
        <button type="button" class="btn-brand-ghost" @click="channelModal = null">Cancelar</button>
        <button type="button" class="btn-brand" :disabled="channelBusy || !channelForm.name.trim()" @click="saveChannel">
          {{ channelModal === 'create' ? 'Crear canal' : 'Guardar' }}
        </button>
      </template>
    </ProjectModal>
  </div>
</template>

<style scoped>
.chat-channel-row {
  display: flex;
  align-items: center;
}

.chat-channel-gear {
  display: grid;
  place-items: center;
  width: 1.6rem;
  height: 1.6rem;
  flex: none;
  border: 0;
  border-radius: 0.4rem;
  background: transparent;
  color: inherit;
  opacity: 0;
  transition: opacity 0.12s ease;
}

.chat-channel-row:hover .chat-channel-gear,
.chat-channel-gear:focus-visible {
  opacity: 0.75;
}

.chat-unread {
  min-width: 1.15rem;
  border-radius: 999px;
  background: #e2483d;
  padding: 0 0.35rem;
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.15rem;
  text-align: center;
  color: #fff;
}

.chat-add-channel {
  opacity: 0.75;
}

.project-messages {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  padding: 0.625rem 0.75rem 0.75rem;
  background: transparent;
  overflow: hidden;
}

.project-messages__workspace {
  flex: 1;
  min-height: 0;
  height: auto;
}

.project-messages__list-wrap {
  position: relative;
  min-height: 0;
  flex: 1;
}

.project-messages__new-btn {
  position: absolute;
  bottom: 0.75rem;
  left: 50%;
  z-index: 5;
  display: inline-flex;
  transform: translateX(-50%);
  align-items: center;
  gap: 0.375rem;
  padding: 0.45rem 0.875rem;
  border-radius: 999px;
  font-size: 0.8125rem;
  font-weight: 600;
  color: #fff;
  background: var(--ql-chat-primary, #2d7eb8);
  box-shadow: 0 4px 14px rgba(45, 126, 184, 0.35);
}

.project-messages__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3.5rem 1.5rem;
  text-align: center;
}

.project-messages__empty-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 4.25rem;
  height: 4.25rem;
  margin-bottom: 1rem;
  border-radius: 1.125rem;
  background: linear-gradient(135deg, rgba(91, 188, 228, 0.2) 0%, rgba(45, 126, 184, 0.12) 100%);
  color: #2d7eb8;
}

.project-messages__empty h3 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 800;
  color: #172b4d;
}

.project-messages__empty h3 :deep(span) {
  color: #2d7eb8;
}

.project-messages__empty p {
  margin: 0.5rem 0 0;
  max-width: 28rem;
  font-size: 0.9375rem;
  line-height: 1.55;
  color: #626f86;
}

.project-messages__error {
  margin: 0 0 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.375rem;
  font-size: 0.8125rem;
  color: #b42318;
  background: #fef3f2;
}
</style>

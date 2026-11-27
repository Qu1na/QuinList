import { getMatuClient, isMatuConfigured } from '@/lib/matu'
import { fromJsonb, toJsonb } from '@/lib/dbJson'
import { generateId } from '@/utils/permissions'
import { realtimeEventOf, subscribeTable } from '@/lib/realtimeHub'
import { matuRealtimeRow } from '@/lib/matuRealtime'

export interface ProjectChatChannel {
  id: string
  projectId: string
  name: string
  description: string
  isPrivate: boolean
  memberIds: string[]
  createdBy: string | null
  createdAt: string
}

function toChannel(row: Record<string, unknown>): ProjectChatChannel {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    name: String(row.name ?? 'canal'),
    description: String(row.description ?? ''),
    isPrivate: Boolean(row.is_private),
    memberIds: fromJsonb<string[]>(row.member_ids, []),
    createdBy: (row.created_by as string) ?? null,
    createdAt: String(row.created_at ?? ''),
  }
}

/** "Diseño UX" → "diseno-ux" (estilo Slack). */
export function channelSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'canal'
  )
}

export async function loadChannels(projectId: string): Promise<ProjectChatChannel[]> {
  if (!isMatuConfigured()) return []
  const { data, error } = await getMatuClient()
    .from('project_chat_channels')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: true })
  if (error) {
    console.warn('[chat] canales no disponibles:', error.message)
    return []
  }
  return ((data as Record<string, unknown>[]) ?? []).map(toChannel)
}

export async function createChannel(input: {
  projectId: string
  name: string
  description?: string
  isPrivate: boolean
  memberIds: string[]
  createdBy: string
}): Promise<ProjectChatChannel> {
  const channel: ProjectChatChannel = {
    id: generateId(),
    projectId: input.projectId,
    name: channelSlug(input.name),
    description: input.description?.trim() ?? '',
    isPrivate: input.isPrivate,
    memberIds: [...new Set([...input.memberIds, input.createdBy])],
    createdBy: input.createdBy,
    createdAt: new Date().toISOString(),
  }
  const { error } = await getMatuClient().from('project_chat_channels').insert({
    id: channel.id,
    project_id: channel.projectId,
    name: channel.name,
    description: channel.description,
    is_private: channel.isPrivate,
    member_ids: toJsonb(channel.memberIds, []),
    created_by: channel.createdBy,
    created_at: channel.createdAt,
    updated_at: channel.createdAt,
  })
  if (error) throw new Error(error.message)
  return channel
}

export async function updateChannel(
  id: string,
  updates: Partial<Pick<ProjectChatChannel, 'name' | 'description' | 'isPrivate' | 'memberIds'>>,
): Promise<void> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (updates.name !== undefined) patch.name = channelSlug(updates.name)
  if (updates.description !== undefined) patch.description = updates.description
  if (updates.isPrivate !== undefined) patch.is_private = updates.isPrivate
  if (updates.memberIds !== undefined) patch.member_ids = toJsonb(updates.memberIds, [])
  const { error } = await getMatuClient().from('project_chat_channels').eq('id', id).update(patch)
  if (error) throw new Error(error.message)
}

export async function deleteChannel(id: string): Promise<void> {
  const { error } = await getMatuClient().from('project_chat_channels').eq('id', id).delete()
  if (error) throw new Error(error.message)
}

export function subscribeChannels(
  projectId: string,
  onChange: (event: 'INSERT' | 'UPDATE' | 'DELETE', channel: ProjectChatChannel) => void,
): () => void {
  return subscribeTable('project_chat_channels', (raw) => {
    const event = realtimeEventOf(raw)
    const row = matuRealtimeRow(raw, event)
    if (!row || String(row.project_id) !== projectId) return
    onChange(event, toChannel(row))
  })
}

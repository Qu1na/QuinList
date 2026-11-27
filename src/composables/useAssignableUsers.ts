import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import type { User } from '@/types'
import { useAuthStore } from '@/stores/auth'
import { useProjectsStore } from '@/stores/projects'
import { useQuinListStore } from '@/stores/quinlist'

/**
 * Personas que pueden ser responsables en un proyecto: miembros del proyecto
 * + miembros del espacio (incluye propietario y administradores, que antes no
 * aparecían en las listas).
 */
export function useAssignableUsers(projectId: MaybeRefOrGetter<string>) {
  const auth = useAuthStore()
  const projectsStore = useProjectsStore()
  const quinlist = useQuinListStore()

  return computed<User[]>(() => {
    const pid = toValue(projectId)
    const ids = new Set<string>()
    for (const m of projectsStore.getProjectMembers(pid)) ids.add(m.userId)
    const project = projectsStore.getProject(pid)
    const ws = quinlist.workspaces.find((w) => w.id === project?.workspaceId)
    for (const m of ws?.members ?? []) ids.add(m.userId)
    return [...ids]
      .map((id) => auth.getUserById(id))
      .filter((u): u is User => Boolean(u))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  })
}

/** Módulos del proyecto que un administrador puede ocultar por persona. */
export const RESTRICTABLE_MODULES: Array<{ id: string; label: string }> = [
  { id: 'tasks', label: 'Tareas' },
  { id: 'gantt', label: 'Cronograma' },
  { id: 'milestones', label: 'Hitos' },
  { id: 'deliverables', label: 'Entregables' },
  { id: 'notes', label: 'Bitácora' },
  { id: 'support', label: 'Widgets de soporte' },
  { id: 'messages', label: 'Mensajes' },
  { id: 'risks', label: 'Riesgos' },
  { id: 'documents', label: 'Documentación' },
  { id: 'files', label: 'Archivos' },
  { id: 'activity', label: 'Actividad' },
  { id: 'reports', label: 'Reportes' },
]

import { getMatuClient, isMatuConfigured } from '@/lib/matu'

/**
 * Hub único de realtime sobre el WebSocket nativo de MatuDB.
 *
 * Por qué existe: `@devjuanes/matuclient` guarda UN canal por tabla
 * (`db.channel('project_tasks')` siempre devuelve el mismo objeto). Antes, cada
 * vista creaba "su" canal y al desmontarse llamaba `removeChannel`, lo que
 * destruía el canal compartido y dejaba sin realtime al resto de la app
 * (por ejemplo, salir de la pestaña Equipo apagaba `project_members` para todo
 * el workspace). Además los `.on()` se acumulaban en cada montaje.
 *
 * Aquí cada tabla se suscribe UNA sola vez y se reparte a N oyentes con
 * conteo de referencias. Desuscribirse solo quita al oyente propio.
 */

export type RealtimeRaw = Record<string, unknown>
export type RealtimeListener = (raw: RealtimeRaw) => void

interface TableEntry {
  listeners: Set<RealtimeListener>
  channel: unknown
}

const tables = new Map<string, TableEntry>()
const reconnectListeners = new Set<() => void>()
let socketHooked = false

function dispatch(table: string, raw: unknown) {
  const entry = tables.get(table)
  if (!entry || !raw || typeof raw !== 'object') return
  for (const listener of Array.from(entry.listeners)) {
    try {
      listener(raw as RealtimeRaw)
    } catch (err) {
      console.error(`[realtime] listener error on ${table}:`, err)
    }
  }
}

/**
 * Engancha `connect` del socket.io interno para avisar reconexiones
 * (tras una caída de red se resincroniza UNA vez, sin polling).
 */
function hookSocketLifecycle() {
  if (socketHooked) return
  socketHooked = true
  try {
    const db = getMatuClient() as unknown as {
      realtime?: { _initSocket?: () => Promise<void>; _socket?: unknown }
    }
    const rt = db.realtime
    if (!rt || typeof rt._initSocket !== 'function') return
    const original = rt._initSocket.bind(rt)
    rt._initSocket = async () => {
      const hadSocket = Boolean(rt._socket)
      await original()
      const socket = rt._socket as
        | { on?: (event: string, cb: (...args: unknown[]) => void) => void }
        | undefined
      if (hadSocket || !socket?.on) return
      let connectedOnce = false
      socket.on('connect', () => {
        if (!connectedOnce) {
          connectedOnce = true
          return
        }
        for (const cb of Array.from(reconnectListeners)) {
          try {
            cb()
          } catch (err) {
            console.error('[realtime] reconnect listener error:', err)
          }
        }
      })
    }
  } catch {
    /* realtime no disponible: la app sigue funcionando sin eventos */
  }
}

export function subscribeTable(table: string, listener: RealtimeListener): () => void {
  if (!isMatuConfigured()) return () => {}

  let entry = tables.get(table)
  if (!entry) {
    hookSocketLifecycle()
    const db = getMatuClient()
    const created: TableEntry = { listeners: new Set(), channel: null }
    created.channel = db
      .channel(table)
      .on('postgres_changes', { event: '*', schema: 'public', table }, (raw: unknown) =>
        dispatch(table, raw),
      )
      .subscribe()
    tables.set(table, created)
    entry = created
  }

  entry.listeners.add(listener)
  let active = true

  return () => {
    if (!active) return
    active = false
    const current = tables.get(table)
    if (!current) return
    current.listeners.delete(listener)
    if (current.listeners.size === 0) {
      tables.delete(table)
      try {
        getMatuClient().removeChannel(current.channel as never)
      } catch {
        /* ignore */
      }
    }
  }
}

/** Suscribe el mismo oyente a varias tablas; devuelve un único unsubscribe. */
export function subscribeTables(
  tableNames: readonly string[],
  listener: (table: string, raw: RealtimeRaw) => void,
): () => void {
  const unsubs = tableNames.map((table) => subscribeTable(table, (raw) => listener(table, raw)))
  return () => unsubs.forEach((u) => u())
}

/** Se dispara cuando el WebSocket vuelve tras una desconexión. */
export function onRealtimeReconnect(cb: () => void): () => void {
  reconnectListeners.add(cb)
  return () => reconnectListeners.delete(cb)
}

export function realtimeEventOf(raw: RealtimeRaw): 'INSERT' | 'UPDATE' | 'DELETE' {
  const ev = String(raw.eventType ?? raw.action ?? raw.event ?? 'INSERT').toUpperCase()
  return ev === 'UPDATE' || ev === 'DELETE' ? ev : 'INSERT'
}

/** Solo para tests / logout. */
export function resetRealtimeHub() {
  for (const [, entry] of tables) {
    try {
      getMatuClient().removeChannel(entry.channel as never)
    } catch {
      /* ignore */
    }
  }
  tables.clear()
}

# QuinList — Arquitectura de datos y sincronización

## Principios

1. **MatuDB es la única fuente de verdad** cuando `VITE_MATUDB_*` está configurado.
2. **Realtime incremental** — nunca recargar datasets completos por un evento de una fila.
3. **Sin polling, sin auto-refresh, sin `setTimeout` para simular carga.**
4. **Los modales solo se cierran por acción del usuario** — no por re-renders ni realtime.
5. **Los toasts son pasivos** — no mutan estado global ni cierran UI.

## Flujo de datos

```
MatuDB (postgres_changes)
        ↓
  normalizeRealtimePayload()
        ↓
  applyRealtimePayload()  ← compara updated_at (no sobrescribe estado más nuevo)
        ↓
  Pinia stores (única copia en memoria)
        ↓
  Vue components (computed, sin copias duplicadas)
```

## Módulos

| Módulo | Store | Realtime | Persistencia |
|--------|-------|----------|--------------|
| Tableros | `quinlist` | `cards`, `lists` → parcial; estructural → debounced reload | MatuDB |
| Proyectos | `projects` | `subscribeWorkspaceProjectsRealtime` incremental | MatuDB |
| Notificaciones | `notifications` | Propio (no vía quinlist) | MatuDB |
| Chat tablero | `boardChat` | Propio | MatuDB |
| Presencia | `boardPresence` / `projectPresence` | Propio | MatuDB |

## Qué NO hacer

- ❌ `reloadFromDb()` en cada evento realtime de presence/chat/notifications
- ❌ `localStorage` como backup en modo Matu (solo demo offline)
- ❌ `restoreSnapshot()` cuando el guardado en servidor fue exitoso
- ❌ `subscribeProjectsRealtime` con callback de reload completo
- ❌ Duplicar canales realtime para la misma tabla

## Realtime (WebSocket nativo de MatuDB)

- **Un solo punto de entrada:** `src/lib/realtimeHub.ts` (`subscribeTable` / `subscribeTables`).
  `matuclient` guarda UN canal por tabla; nunca llames `db.channel()` / `removeChannel()` directo,
  porque destruirías el canal de otras vistas.
- Reconexión: `onRealtimeReconnect()` resincroniza una vez tras una caída (sin polling).
- Habilitar tablas: `docs/migration-realtime.sql` (`matudb_enable_realtime`).

## Escrituras locales (store `projects`)

1. Mutación optimista en Pinia (la UI cambia al instante; los modales cierran sin esperar red).
2. `save()` (debounce 350 ms) / `saveNow()` → `flushSave()` escribe **solo los registros cuya
   huella cambió** respecto a lo confirmado por el servidor (`synced`).
3. Cada registro es independiente: si uno falla se revierte **solo ese registro** y se avisa.
   Un fallo en `project_activities` (log) nunca revierte la acción del usuario.
4. Realtime: un evento se ignora si el registro tiene cambios locales pendientes o en vuelo;
   al aplicarse, el registro queda marcado como sincronizado (no se re-escribe → sin ping-pong).
5. Recargas (`mergeServerData`) nunca pisan cambios pendientes.
6. Borrados: `tombstones` impide que un eco tardío "resucite" lo borrado.
7. Toda petición a MatuDB tiene timeout de 15 s (`MATU_REQUEST_TIMEOUT_MS`).

## Widget de soporte

Ver `docs/support-widget.md`.

## Modales

- `ui.activeModal` — modales globales (crear tablero, confirm, etc.)
- `ui.selectedCardId` — CardModal usa snapshot congelado si el card desaparece temporalmente del store
- Modales de proyecto — estado local `showModal` en cada tab

## Indicadores del dashboard

Todos los KPIs se calculan desde `projects` store (`projectStats.ts`) — nunca valores hardcodeados.

## Modo demo (sin Matu)

`localStorage` + `SEED_DATA` solo cuando `!isMatuConfigured()`.

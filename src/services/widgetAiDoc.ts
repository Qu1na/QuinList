import type { ProjectWidget } from '@/services/projectWidgets'

const LAYOUT_LABEL: Record<string, string> = {
  bubble: 'burbuja flotante',
  tab: 'pestaña lateral',
  inline: 'embebido en un contenedor',
}

/**
 * Documento tipo "skill" (Markdown con frontmatter) para entregarle a una IA
 * (Claude, Cursor, Copilot…) y que integre el widget en el software del cliente
 * sin ambigüedades. Lleva la clave y las URLs reales de ESTE widget.
 */
export function buildWidgetAiDoc(widget: ProjectWidget, projectName: string): string {
  const origin = window.location.origin
  const script = `${origin}/widget/quinlist-widget.js`
  const t = widget.theme
  const domains = widget.allowedOrigins.length
    ? widget.allowedOrigins.map((d) => `\`${d}\``).join(', ')
    : 'cualquiera (no hay lista blanca configurada)'

  return `---
name: quinlist-support-widget
description: Integra el widget de soporte de QuinList (proyecto "${projectName}") en una aplicación web. Úsalo cuando haya que añadir un botón/formulario de soporte que cree tickets, identificar al usuario logueado o mostrar "Mis tickets".
---

# Widget de soporte QuinList — guía de integración

## Objetivo
Insertar en la aplicación del cliente un widget que permite a sus usuarios reportar problemas.
Cada ticket se convierte en una **tarea** del proyecto "${projectName}" en QuinList, y el usuario
puede seguir el estado en la pestaña **Mis tickets** del mismo widget.

## Datos de este widget (no inventes otros)
| Dato | Valor |
|---|---|
| Clave pública | \`${widget.publicKey}\` |
| Script | \`${script}\` |
| API base | \`${origin}/api/widget\` |
| Diseño configurado | \`${t.layout}\` (${LAYOUT_LABEL[t.layout] ?? t.layout}) |
| Color | \`${t.color}\` · posición \`${t.position}\` |
| Dominios autorizados | ${domains} |

La clave es **pública** (puede ir en el frontend). Solo permite crear y consultar tickets propios.
Nunca pidas ni uses credenciales de base de datos.

## Reglas
1. Carga el script **una sola vez** por página (en el layout raíz de la app).
2. Si la app tiene login, **pasa siempre** \`name\` y \`email\` del usuario autenticado: así no los escribe y los tickets quedan a su nombre.
3. Al cerrar sesión llama \`QuinListWidget.destroy()\` y vuelve a \`init()\` sin usuario (o con el nuevo).
4. No modifiques el archivo del widget ni copies su código: siempre referencia la URL del script.
5. No envíes datos sensibles en \`metadata\` (contraseñas, tokens, números de tarjeta). Máx. 20 claves, valores ≤ 300 caracteres.
6. El dominio donde se instale debe estar en la lista de dominios autorizados; si no, la API responde 403.

## Instalación

### A) HTML / plantillas de servidor (PHP, Django, Rails, Blade…)
Pegar antes de \`</body>\`:
\`\`\`html
<script
  src="${script}"
  data-key="${widget.publicKey}"
  data-layout="${t.layout}"${t.layout === 'inline' ? '\n  data-target="#soporte-quinlist"' : ''}
  data-user-name="NOMBRE_DEL_USUARIO"
  data-user-email="CORREO_DEL_USUARIO"
  async></script>
\`\`\`
${t.layout === 'inline' ? '\nY el contenedor donde se dibuja: `<div id="soporte-quinlist"></div>`.\n' : ''}
Reemplaza \`NOMBRE_DEL_USUARIO\` / \`CORREO_DEL_USUARIO\` con las variables del motor de plantillas
(escapadas para HTML). Si no hay usuario, elimina esos dos atributos.

### B) SPA (React, Vue, Angular, Svelte, Next.js)
Cargar el script sin auto-inicio y llamar \`init\` cuando se conozca el usuario:
\`\`\`html
<script src="${script}" data-auto="false"></script>
\`\`\`
\`\`\`js
window.QuinListWidget.init({
  key: '${widget.publicKey}',
  layout: '${t.layout}',          // 'bubble' | 'tab' | 'inline'
  ${t.layout === 'inline' ? "target: '#soporte-quinlist',\n  " : ''}theme: 'light',               // 'light' | 'dark' | 'auto'
  user: { name: user.name, email: user.email, company: user.company, id: user.id },
  metadata: { plan: user.plan, appVersion: APP_VERSION },
})
\`\`\`

**React (ejemplo):**
\`\`\`jsx
import { useEffect } from 'react'

export function SupportWidget({ user }) {
  useEffect(() => {
    const boot = () =>
      window.QuinListWidget?.init({
        key: '${widget.publicKey}',
        user: user ? { name: user.name, email: user.email, id: user.id } : undefined,
      })
    if (window.QuinListWidget) boot()
    else {
      const s = document.createElement('script')
      s.src = '${script}'
      s.dataset.auto = 'false'
      s.onload = boot
      document.body.appendChild(s)
    }
    return () => window.QuinListWidget?.destroy()
  }, [user?.id])
  return null
}
\`\`\`

**Vue 3 (ejemplo):**
\`\`\`js
onMounted(() => {
  const s = document.createElement('script')
  s.src = '${script}'
  s.dataset.auto = 'false'
  s.onload = () => window.QuinListWidget.init({ key: '${widget.publicKey}', user: { name: user.value.name, email: user.value.email } })
  document.body.appendChild(s)
})
onUnmounted(() => window.QuinListWidget?.destroy())
\`\`\`

En Next.js usa \`next/script\` con \`strategy="afterInteractive"\` y llama \`init\` en \`onLoad\`.
En TypeScript declara: \`declare global { interface Window { QuinListWidget: any } }\`.

## API JavaScript
| Método | Uso |
|---|---|
| \`init(opciones)\` | Monta el widget. Devuelve una promesa. |
| \`identify({ name, email, company, id })\` | Actualiza el usuario (tras login). |
| \`setMetadata({ ... })\` | Añade contexto a los próximos tickets. |
| \`open()\` / \`close()\` | Abre o cierra el panel. |
| \`openTickets()\` | Abre directamente la pestaña **Mis tickets**. |
| \`destroy()\` | Desmonta el widget (logout / cambio de ruta). |

Evento: \`window.addEventListener('quinlist:ticket-created', e => e.detail.ticketId)\`.

Ejemplo de botón propio en el menú de la app:
\`\`\`html
<button onclick="QuinListWidget.openTickets()">Mis tickets de soporte</button>
\`\`\`

## API REST (si se necesita backend o un formulario propio)
\`POST ${origin}/api/widget/tickets\` — \`Content-Type: application/json\`
\`\`\`json
{
  "key": "${widget.publicKey}",
  "name": "Ana Gómez",
  "email": "ana@cliente.com",
  "subject": "No carga el reporte",
  "message": "Al abrir Reportes la pantalla queda en blanco.",
  "priority": "media",
  "company": "Cliente S.A.S",
  "pageUrl": "https://app.cliente.com/reportes",
  "metadata": { "plan": "Pro" }
}
\`\`\`
- Obligatorios: \`key\`, \`name\`, \`email\` válido, \`message\` (≥ 5 caracteres). \`priority\`: \`baja\` | \`media\` | \`alta\`.
- Respuesta 201: \`{ "ok": true, "ticketId": "A1B2C3D4", "token": "…", "createdAt": "…" }\`.
  Guarda \`token\` (secreto del usuario) si quieres consultar el estado después.

\`POST ${origin}/api/widget/tickets/mine\` con \`{ "key": "…", "tokens": ["…"] }\` (máx. 50)
→ \`{ "tickets": [{ ticketId, subject, status, statusLabel, createdAt, updatedAt, resolvedAt }] }\`.

Estados: \`todo\` (Enviado · por atender), \`in_progress\` (En proceso), \`review\` (En revisión),
\`blocked\` (En espera), \`done\` (Resuelto), \`closed\` (cerrado/eliminado).

Errores: 400 clave inválida · 403 dominio no autorizado · 404 widget inactivo o inexistente ·
422 campos inválidos (\`fields\` indica cuáles) · 429 demasiados envíos (8 por IP cada 10 min).

## Criterios de aceptación
- [ ] El widget aparece en todas las páginas autenticadas (o en la sección elegida si es \`inline\`).
- [ ] Con sesión iniciada, el formulario muestra "Enviando como <nombre>" y no pide nombre/correo.
- [ ] Enviar un ticket muestra el número y aparece en **Mis tickets** con estado "Enviado · por atender".
- [ ] El ticket llega como tarea "[Soporte] …" al proyecto "${projectName}" en QuinList.
- [ ] Al cerrar sesión el widget se reinicia sin datos del usuario anterior.
- [ ] No hay errores en la consola del navegador.

## Solución de problemas
- **No aparece nada:** revisa la consola; \`[QuinList] Widget no disponible\` = widget desactivado o clave errónea.
- **403 Dominio no autorizado:** agrega el dominio exacto en QuinList → Proyecto → Widgets → Configuración.
- **Content-Security-Policy:** permite \`${origin}\` en \`script-src\` y \`connect-src\`.
- **Mis tickets vacío en otro navegador:** es esperado; los tickets se asocian al navegador que los envió.
`
}

export function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/**
 * Saneador de HTML por lista blanca para documentos del proyecto.
 * Evita XSS: elimina scripts, estilos, eventos (onclick…) y URLs javascript:.
 */
const ALLOWED_TAGS = new Set([
  'P', 'BR', 'H1', 'H2', 'H3', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'DEL',
  'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'HR', 'CODE', 'PRE', 'DIV', 'SPAN',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
])

const DROP_WITH_CONTENT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'META', 'LINK'])

const ALIGN_RE = /text-align\s*:\s*(left|center|right|justify)/i

export function sanitizeDocHtml(html: string): string {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
  const root = doc.body.firstElementChild as HTMLElement | null
  if (!root) return ''

  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName
      if (DROP_WITH_CONTENT.has(tag)) {
        child.remove()
        continue
      }
      walk(child)
      if (!ALLOWED_TAGS.has(tag)) {
        // Etiqueta no permitida: se conserva solo su contenido.
        child.replaceWith(...Array.from(child.childNodes))
        continue
      }
      const align = (child.getAttribute('style') ?? '').match(ALIGN_RE)?.[1]
        ?? child.getAttribute('align')
      const href = tag === 'A' ? child.getAttribute('href') ?? '' : ''
      for (const attr of Array.from(child.attributes)) child.removeAttribute(attr.name)
      if (align && /^(left|center|right|justify)$/i.test(align)) {
        child.setAttribute('style', `text-align:${align.toLowerCase()}`)
      }
      if (tag === 'A') {
        if (/^(https?:|mailto:)/i.test(href.trim())) {
          child.setAttribute('href', href.trim())
          child.setAttribute('target', '_blank')
          child.setAttribute('rel', 'noopener noreferrer')
        }
      }
    }
  }
  walk(root)
  return root.innerHTML.trim()
}

/** Texto plano de un HTML (para vistas previas y búsquedas). */
export function htmlToPlainText(html: string): string {
  if (!html) return ''
  if (!/<\/?[a-z][\s\S]*>/i.test(html)) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

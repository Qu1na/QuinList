import siteConfig from '@/seo/site.config.json'

export const SITE_URL = siteConfig.siteUrl.replace(/\/$/, '')
export const SITE_NAME = siteConfig.siteName
export const SITE_LOCALE = siteConfig.locale
export const SITE_LANGUAGE = siteConfig.language
export const SITE_HREFLANG = siteConfig.hreflang
export const CONTACT_EMAIL = siteConfig.contactEmail
export const PUBLISHER = siteConfig.publisher
export const DEFAULT_OG_IMAGE = `${SITE_URL}${siteConfig.defaultOgImage}`
export const DEFAULT_OG_IMAGE_WIDTH = String(siteConfig.defaultOgImageWidth)
export const DEFAULT_OG_IMAGE_HEIGHT = String(siteConfig.defaultOgImageHeight)
export const LOGO_URL = `${SITE_URL}/image/logo/logo-512.png`
export const DEFAULT_KEYWORDS = siteConfig.keywords.join(', ')

export const DEFAULT_TITLE = 'QuinList — Proyectos, issues y agentes'

export const DEFAULT_DESCRIPTION =
  'QuinList es el sistema de trabajo para equipos y agentes: proyectos, presupuesto, issues, GitHub y revisión en un solo lugar. Empieza gratis.'

/** Páginas que Google puede mostrar debajo del resultado de marca, como enlaces del sitio. */
export const BRAND_SITELINKS = [
  {
    name: 'Empieza gratis',
    path: '/register',
    description: 'Crea tu cuenta sin tarjeta. Un tablero y un proyecto gratis, listos en minutos.',
  },
  {
    name: 'Precios',
    path: '/precios',
    description: 'Plan Gratis para siempre y VIP por 7 USD al mes, con equipo ilimitado. Sin cobro por usuario.',
  },
  {
    name: 'GitHub e issues',
    path: '/integracion-github-issues',
    description: 'Enlaza ramas y pull requests a cada issue. El merge lo deja hecho.',
  },
  {
    name: 'Agentes',
    path: '/agentes-cursor-claude',
    description: 'Conecta Cursor, Claude, ChatGPT u OpenCode para crear issues y marcar el avance.',
  },
  {
    name: 'Centro de ayuda',
    path: '/ayuda',
    description: 'Respuestas para crear el espacio, invitar al equipo, conectar GitHub y trabajar con issues.',
  },
] as const

export const SAME_AS = [
  PUBLISHER.url,
  'https://www.linkedin.com/company/matubyte',
  'https://x.com/matubyte',
  'https://www.instagram.com/matubyte',
]

export const LATAM_AREA_SERVED = [
  'Colombia',
  'México',
  'Perú',
  'Ecuador',
  'Chile',
  'Argentina',
  'Bolivia',
  'Venezuela',
  'Panamá',
  'Costa Rica',
  'Guatemala',
  'República Dominicana',
  'Uruguay',
  'Paraguay',
]

export type PublicRouteConfig = {
  path: string
  name: string
  changefreq: string
  priority: number
  index: boolean
}

export const publicRoutes = siteConfig.routes as PublicRouteConfig[]

export function absoluteUrl(path = '/'): string {
  if (path.startsWith('http')) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${SITE_URL}${normalized === '/' ? '/' : normalized}`
}

export function keywordsFor(...extra: string[]): string {
  return [...extra, ...siteConfig.keywords].filter(Boolean).join(', ')
}

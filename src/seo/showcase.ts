/**
 * Contenido visual de las 12 páginas de solución (menú “Soluciones” y página de cada una).
 *
 * Complementa src/seo/marketing.ts: aquí van el ícono, la descripción corta del menú, la
 * ilustración del producto, los datos clave y las funciones específicas de cada solución.
 * Igual que en marketing.ts: solo funciones que QuinList tiene de verdad.
 */

export type IconName =
  | 'FolderKanban'
  | 'LayoutGrid'
  | 'SquareChartGantt'
  | 'CircleDollarSign'
  | 'Cpu'
  | 'ListChecks'
  | 'Workflow'
  | 'Briefcase'
  | 'HardHat'
  | 'Store'
  | 'CodeXml'
  | 'Globe'
  | 'Users'
  | 'CalendarDays'
  | 'Bell'
  | 'Shield'
  | 'Paperclip'
  | 'MessagesSquare'
  | 'Target'
  | 'TriangleAlert'
  | 'ChartColumn'
  | 'Clock'
  | 'Tags'
  | 'Link2'
  | 'Share2'
  | 'FileText'
  | 'Coins'
  | 'ChartPie'
  | 'TrendingUp'
  | 'PenLine'
  | 'Zap'
  | 'Webhook'
  | 'Layers'
  | 'Flag'
  | 'Eye'
  | 'Smartphone'
  | 'Radio'
  | 'QrCode'
  | 'Rocket'
  | 'Bug'
  | 'Receipt'
  | 'Gauge'
  | 'Download'
  | 'Lock'
  | 'Milestone'
  | 'Lightbulb'
  | 'Camera'
  | 'Building2'
  | 'Timer'
  | 'ListFilter'

export type VisualKind =
  | 'dashboard'
  | 'kanban'
  | 'gantt'
  | 'finance'
  | 'ai'
  | 'tasks'
  | 'automation'
  | 'clients'
  | 'risks'
  | 'chat'

/** Paleta de acento por solución (solo decorativa: íconos y fondos suaves). */
export type Accent = 'coral' | 'sky' | 'emerald' | 'violet' | 'amber' | 'rose'

export interface Showcase {
  icon: IconName
  /** Descripción del menú: máximo ~55 caracteres. */
  menuDesc: string
  accent: Accent
  visual: VisualKind
  visualLabel: string
  facts: { value: string; label: string }[]
  featuresTitle: string
  features: { icon: IconName; title: string; text: string }[]
  idealFor: string[]
}

export const showcaseByPath: Record<string, Showcase> = {
  '/software-gestion-de-proyectos': {
    icon: 'FolderKanban',
    menuDesc: 'Tareas, cronograma, dinero y equipo juntos',
    accent: 'coral',
    visual: 'dashboard',
    visualLabel: 'Dashboard de un proyecto en QuinList con avance, tareas pendientes y próximos vencimientos',
    facts: [
      { value: '16', label: 'módulos por proyecto' },
      { value: '3', label: 'vistas: lista, Kanban y Gantt' },
      { value: '9', label: 'monedas para el presupuesto' },
      { value: '0 USD', label: 'para empezar' },
    ],
    featuresTitle: 'Un proyecto completo, no solo una lista de tareas',
    features: [
      { icon: 'Gauge', title: 'Dashboard de avance', text: 'Porcentaje de avance, tareas pendientes y próximos vencimientos al abrir el proyecto.' },
      { icon: 'SquareChartGantt', title: 'Lista, Kanban y Gantt', text: 'Las mismas tareas en tres vistas. Cada persona trabaja como le sirve.' },
      { icon: 'Milestone', title: 'Hitos y entregables', text: 'Puntos de control con fecha y entregables con flujo de aprobación.' },
      { icon: 'TriangleAlert', title: 'Riesgos e incidencias', text: 'Severidad, responsable y plan de mitigación antes de que el problema crezca.' },
      { icon: 'CircleDollarSign', title: 'Finanzas del proyecto', text: 'Presupuesto, ingresos, egresos, flujo de caja y rentabilidad.' },
      { icon: 'FileText', title: 'Documentos y archivos', text: 'Documentación, centro de archivos y actividad de todo el proyecto.' },
    ],
    idealFor: ['Pymes', 'Agencias', 'Constructoras', 'Consultoras', 'Equipos de tecnología'],
  },
  '/tablero-kanban-online': {
    icon: 'LayoutGrid',
    menuDesc: 'Arrastra tarjetas y mira el trabajo en vivo',
    accent: 'sky',
    visual: 'kanban',
    visualLabel: 'Tablero Kanban de QuinList con columnas Por hacer, En curso y Hecho',
    facts: [
      { value: '1', label: 'tablero gratis para siempre' },
      { value: '∞', label: 'tableros en VIP' },
      { value: 'Live', label: 'cambios en tiempo real' },
      { value: 'QR', label: 'invitación por enlace o código' },
    ],
    featuresTitle: 'Todo lo que una tarjeta necesita',
    features: [
      { icon: 'Users', title: 'Responsables', text: 'Cada tarjeta con dueño claro para que nada quede en el aire.' },
      { icon: 'Clock', title: 'Fechas y prioridad', text: 'Fecha límite y nivel de prioridad visibles en el tablero.' },
      { icon: 'ListChecks', title: 'Checklist', text: 'Divide la tarjeta en pasos y marca el avance.' },
      { icon: 'Tags', title: 'Etiquetas', text: 'Clasifica por área, cliente o tipo de trabajo.' },
      { icon: 'MessagesSquare', title: 'Comentarios y menciones', text: 'La conversación queda dentro de la tarjeta, no en WhatsApp.' },
      { icon: 'Paperclip', title: 'Adjuntos', text: 'Documentos e imágenes donde se necesitan.' },
    ],
    idealFor: ['Marketing', 'Ventas', 'Soporte', 'Desarrollo', 'Operaciones'],
  },
  '/diagrama-de-gantt-online': {
    icon: 'SquareChartGantt',
    menuDesc: 'Cronogramas que se actualizan solos',
    accent: 'violet',
    visual: 'gantt',
    visualLabel: 'Diagrama de Gantt de QuinList con tareas en barras, hitos y línea de hoy',
    facts: [
      { value: '0', label: 'barras dibujadas a mano' },
      { value: 'Hoy', label: 'línea para ver atrasos' },
      { value: '3', label: 'vistas de la misma tarea' },
      { value: '%', label: 'avance por hito' },
    ],
    featuresTitle: 'Un cronograma vivo, conectado al trabajo real',
    features: [
      { icon: 'SquareChartGantt', title: 'Barras automáticas', text: 'Salen de la fecha de inicio y fin de cada tarea.' },
      { icon: 'Flag', title: 'Línea de hoy', text: 'Ves de inmediato qué va atrasado respecto a la fecha actual.' },
      { icon: 'Layers', title: 'Colores por estado', text: 'Pendiente, en curso y completada se distinguen sin leer.' },
      { icon: 'Milestone', title: 'Hitos con progreso', text: 'Puntos de control con fecha y porcentaje de avance.' },
      { icon: 'CalendarDays', title: 'Escala mensual', text: 'Una vista clara para proyectos de semanas o de meses.' },
      { icon: 'LayoutGrid', title: 'Conectado al Kanban', text: 'Mueves una tarea en el tablero y el cronograma lo refleja.' },
    ],
    idealFor: ['Obras', 'Lanzamientos', 'Eventos', 'Implementaciones', 'Consultorías'],
  },
  '/control-de-presupuesto-de-proyectos': {
    icon: 'CircleDollarSign',
    menuDesc: 'Ingresos, gastos, flujo de caja y rentabilidad',
    accent: 'emerald',
    visual: 'finance',
    visualLabel: 'Módulo de finanzas de un proyecto en QuinList con saldo, presupuesto y movimientos',
    facts: [
      { value: '9', label: 'monedas por proyecto' },
      { value: '7', label: 'categorías de egreso' },
      { value: '5', label: 'tipos de ingreso' },
      { value: '0', label: 'fórmulas de Excel' },
    ],
    featuresTitle: 'La caja de cada proyecto, al día',
    features: [
      { icon: 'Coins', title: 'Presupuesto base', text: 'Defínelo al crear el proyecto, en la moneda de tu cliente.' },
      { icon: 'Receipt', title: 'Ingresos y egresos', text: 'Con categoría, método de pago, comprobante y notas.' },
      { icon: 'FileText', title: 'Libro mayor', text: 'Saldo acumulado movimiento por movimiento.' },
      { icon: 'ChartColumn', title: 'Flujo de caja mensual', text: 'Gráfico de ingresos menos egresos mes a mes.' },
      { icon: 'ChartPie', title: 'Gastos por categoría', text: 'Personal, herramientas, servicios, marketing, viajes y más.' },
      { icon: 'TrendingUp', title: 'Rentabilidad', text: 'Compárala contra tu meta mientras el proyecto avanza.' },
    ],
    idealFor: ['Agencias', 'Constructoras', 'Consultoras', 'Software a la medida', 'Eventos'],
  },
  '/gestion-de-proyectos-con-ia': {
    icon: 'Cpu',
    menuDesc: 'Un asistente que conoce tus proyectos',
    accent: 'violet',
    visual: 'ai',
    visualLabel: 'Asistente de IA de QuinList respondiendo qué tareas están atrasadas',
    facts: [
      { value: '1 clic', label: 'sin copiar ni pegar contexto' },
      { value: 'Contexto', label: 'de tus tableros y proyectos' },
      { value: 'VIP', label: 'incluido en el plan' },
      { value: '7 USD', label: 'al mes, todo incluido' },
    ],
    featuresTitle: 'Pregúntale lo que le preguntarías a tu PM',
    features: [
      { icon: 'TriangleAlert', title: 'Detecta atrasos', text: '“¿Qué está atrasado esta semana?”' },
      { icon: 'Target', title: 'Prioriza', text: '“¿En qué debería enfocarse el equipo hoy?”' },
      { icon: 'FileText', title: 'Resume el avance', text: '“Resume el proyecto para enviárselo al cliente.”' },
      { icon: 'ListChecks', title: 'Divide tareas', text: '“Parte esta tarea grande en pasos.”' },
      { icon: 'PenLine', title: 'Redacta', text: '“Escribe la descripción de esta tarjeta.”' },
      { icon: 'Lock', title: 'Contexto acotado', text: 'Solo usa el resumen del espacio de trabajo en el que estás.' },
    ],
    idealFor: ['Gerentes de proyecto', 'Dueños de pyme', 'Líderes de equipo', 'Consultores'],
  },
  '/software-gestion-de-tareas': {
    icon: 'ListChecks',
    menuDesc: 'Responsables, fechas y avisos automáticos',
    accent: 'sky',
    visual: 'tasks',
    visualLabel: 'Lista de tareas en QuinList con responsables, fechas y prioridades',
    facts: [
      { value: '1', label: 'responsable por tarea' },
      { value: '3', label: 'vistas: lista, Kanban y Gantt' },
      { value: 'Auto', label: 'avance y reportes' },
      { value: '4', label: 'roles con permisos' },
    ],
    featuresTitle: 'El seguimiento se hace solo',
    features: [
      { icon: 'Users', title: 'Asignación clara', text: 'Cada tarea con un responsable y fecha límite.' },
      { icon: 'Bell', title: 'Notificaciones', text: 'Avisos cuando te asignan o te mencionan.' },
      { icon: 'Gauge', title: 'Avance automático', text: 'El % del proyecto se recalcula con cada tarea completada.' },
      { icon: 'ChartColumn', title: 'Reportes al instante', text: 'Por estado, prioridad y completadas de la semana.' },
      { icon: 'ListFilter', title: 'Búsqueda y filtros', text: 'Encuentra cualquier tarea por estado en segundos.' },
      { icon: 'Clock', title: 'Historial', text: 'Cada cambio queda registrado en la actividad.' },
    ],
    idealFor: ['Equipos de operaciones', 'Pymes', 'Áreas administrativas', 'Equipos remotos'],
  },
  '/automatizacion-de-proyectos': {
    icon: 'Workflow',
    menuDesc: 'Slack, webhooks, n8n, Make y Zapier',
    accent: 'amber',
    visual: 'automation',
    visualLabel: 'Flujo de automatización: una tarjeta movida en QuinList envía un aviso a Slack y a n8n',
    facts: [
      { value: '2', label: 'eventos: mover y comentar' },
      { value: 'Slack', label: 'avisos en tu canal' },
      { value: 'Webhook', label: 'a cualquier URL' },
      { value: '.ics', label: 'calendario exportable' },
    ],
    featuresTitle: 'Menos trabajo manual, más flujo',
    features: [
      { icon: 'Webhook', title: 'Webhook personalizado', text: 'Envía los eventos del tablero a cualquier URL.' },
      { icon: 'MessagesSquare', title: 'Avisos en Slack', text: 'Tu canal se entera cuando una tarjeta avanza.' },
      { icon: 'Zap', title: 'n8n, Make y Zapier', text: 'Arma flujos con las herramientas que ya usas.' },
      { icon: 'Download', title: 'Exportación .ics', text: 'Lleva las fechas límite a Google Calendar u Outlook.' },
      { icon: 'Gauge', title: 'Cálculos automáticos', text: 'Avance, saldo, flujo de caja y reportes sin fórmulas.' },
      { icon: 'Bell', title: 'Notificaciones', text: 'Asignaciones y menciones dentro de la app.' },
    ],
    idealFor: ['Equipos técnicos', 'Operaciones', 'Agencias', 'Equipos que ya usan Slack'],
  },
  '/gestion-de-proyectos-para-agencias': {
    icon: 'Briefcase',
    menuDesc: 'Un proyecto por cliente y su rentabilidad',
    accent: 'rose',
    visual: 'clients',
    visualLabel: 'Proyectos por cliente en QuinList con estado y rentabilidad',
    facts: [
      { value: '1', label: 'proyecto por cliente' },
      { value: '4', label: 'estados de entregable' },
      { value: 'Link', label: 'público para el cliente' },
      { value: '%', label: 'rentabilidad por cuenta' },
    ],
    featuresTitle: 'Hecho para el ritmo de una agencia',
    features: [
      { icon: 'Building2', title: 'Ficha del cliente', text: 'Cliente, responsable, prioridad y categoría en cada proyecto.' },
      { icon: 'Milestone', title: 'Entregables con aprobación', text: 'Pendiente → En progreso → Entregado → Aprobado.' },
      { icon: 'Receipt', title: 'Facturación por hito', text: 'Registra anticipos, facturas y pagos por hito completado.' },
      { icon: 'TrendingUp', title: 'Rentabilidad por cuenta', text: 'Sabe qué clientes te dejan plata y cuáles no.' },
      { icon: 'Share2', title: 'Enlace para el cliente', text: 'Muestra el avance en solo lectura, sin darle acceso a todo.' },
      { icon: 'MessagesSquare', title: 'Chat del equipo', text: 'Separa el trabajo del WhatsApp personal.' },
    ],
    idealFor: ['Agencias de marketing', 'Estudios de diseño', 'Consultoras', 'Productoras'],
  },
  '/gestion-de-proyectos-de-construccion': {
    icon: 'HardHat',
    menuDesc: 'Obras, presupuesto, riesgos y evidencias',
    accent: 'amber',
    visual: 'risks',
    visualLabel: 'Riesgos e incidencias de una obra en QuinList con severidad y responsable',
    facts: [
      { value: '1', label: 'proyecto por obra' },
      { value: '4', label: 'niveles de severidad' },
      { value: 'Gantt', label: 'cronograma de obra' },
      { value: 'Móvil', label: 'desde la obra' },
    ],
    featuresTitle: 'La obra, el presupuesto y el equipo en un lugar',
    features: [
      { icon: 'SquareChartGantt', title: 'Cronograma de obra', text: 'Actividades e hitos con línea de hoy para ver atrasos.' },
      { icon: 'Coins', title: 'Presupuesto de obra', text: 'Materiales, personal y servicios con saldo al día.' },
      { icon: 'TriangleAlert', title: 'Riesgos e incidencias', text: 'De baja a crítica, con plan de mitigación.' },
      { icon: 'Camera', title: 'Evidencias', text: 'Planos, actas y fotos de avance en el centro de archivos.' },
      { icon: 'Milestone', title: 'Entregas por etapa', text: 'Entregables con aprobación para cada fase.' },
      { icon: 'Smartphone', title: 'Desde el celular', text: 'Revisa tareas y sube archivos desde el frente de obra.' },
    ],
    idealFor: ['Constructoras', 'Contratistas', 'Remodelaciones', 'Ingeniería', 'Interventorías'],
  },
  '/software-de-proyectos-para-pymes': {
    icon: 'Store',
    menuDesc: 'Simple, económico y listo en una tarde',
    accent: 'coral',
    visual: 'dashboard',
    visualLabel: 'Resumen de proyectos de una pyme en QuinList',
    facts: [
      { value: '0 USD', label: 'plan gratis para siempre' },
      { value: '7 USD', label: 'al mes el plan VIP' },
      { value: '1 tarde', label: 'para aprenderlo' },
      { value: '4', label: 'roles para tu equipo' },
    ],
    featuresTitle: 'Lo que una pyme necesita, sin lo que sobra',
    features: [
      { icon: 'Lightbulb', title: 'Fácil de aprender', text: 'El equipo lo usa sin capacitación.' },
      { icon: 'Coins', title: 'Precio simple', text: 'Gratis para empezar y 7 USD al mes en VIP.' },
      { icon: 'LayoutGrid', title: 'Kanban y proyectos', text: 'Del tablero diario al proyecto completo.' },
      { icon: 'CircleDollarSign', title: 'Dinero del proyecto', text: 'Presupuesto en tu moneda, sin hojas de cálculo.' },
      { icon: 'Shield', title: 'Roles', text: 'Separa lo que ve el dueño, el administrador y el equipo.' },
      { icon: 'MessagesSquare', title: 'Chat de equipo', text: 'Las tareas dejan de perderse en WhatsApp.' },
    ],
    idealFor: ['Servicios', 'Comercio', 'Manufactura', 'Distribuidoras', 'Emprendimientos'],
  },
  '/gestion-de-proyectos-de-software': {
    icon: 'CodeXml',
    menuDesc: 'Issues, ciclos, GitHub y agentes',
    accent: 'sky',
    visual: 'kanban',
    visualLabel: 'Lista de issues de un equipo de desarrollo en QuinList',
    facts: [
      { value: 'QL-12', label: 'issues con identificador' },
      { value: 'Ciclos', label: 'trabajo con fecha de cierre' },
      { value: 'GitHub', label: 'ramas y pull requests' },
      { value: 'MCP', label: 'Cursor y Claude' },
    ],
    featuresTitle: 'Del issue al pull request',
    features: [
      { icon: 'ListChecks', title: 'Issues', text: 'Estado, prioridad, responsable, sub-issues y triage.' },
      { icon: 'Bug', title: 'Ciclos', text: 'Planifica el trabajo del periodo y cierra lo que quedó abierto.' },
      { icon: 'Link2', title: 'GitHub', text: 'Ramas y PRs se enlazan cuando mencionan el identificador.' },
      { icon: 'Cpu', title: 'Agentes', text: 'Cursor, Claude, ChatGPT u OpenCode crean issues y marcan el avance.' },
      { icon: 'Webhook', title: 'Slack', text: 'Avisos cuando un issue cambia o fallan los checks.' },
      { icon: 'CircleDollarSign', title: 'Proyectos', text: 'La vista de clientes, hitos y presupuesto sigue disponible.' },
    ],
    idealFor: ['Software factories', 'Startups', 'Equipos de producto', 'Freelancers'],
  },
  '/integracion-github-issues': {
    icon: 'Link2',
    menuDesc: 'Ramas y PRs unidos a cada issue',
    accent: 'violet',
    visual: 'kanban',
    visualLabel: 'Issue de QuinList enlazado a una rama y un pull request',
    facts: [
      { value: 'Rama', label: 'pasa el issue a En curso' },
      { value: 'PR', label: 'pasa el issue a revisión' },
      { value: 'Merge', label: 'marca el issue como hecho' },
      { value: 'Checks', label: 'avisa si fallan' },
    ],
    featuresTitle: 'El código y el issue en el mismo hilo',
    features: [
      { icon: 'Link2', title: 'Identificador', text: 'QL-12 en la rama o el PR basta para enlazarlo.' },
      { icon: 'Bug', title: 'Checks', text: 'Si fallan, el issue y Slack lo muestran.' },
      { icon: 'ListChecks', title: 'Estado', text: 'El flujo sigue el pull request.' },
    ],
    idealFor: ['Equipos de software', 'Startups', 'Freelancers'],
  },
  '/agentes-cursor-claude': {
    icon: 'Cpu',
    menuDesc: 'Cursor, Claude, ChatGPT y OpenCode',
    accent: 'sky',
    visual: 'ai',
    visualLabel: 'Agente creando issues en QuinList',
    facts: [
      { value: 'MCP', label: 'Cursor y Claude' },
      { value: 'Token', label: 'revocable por cuenta' },
      { value: '%', label: 'resumen de avance' },
      { value: 'Hecho', label: 'el agente cierra lo terminado' },
    ],
    featuresTitle: 'El agente trabaja sobre la misma lista',
    features: [
      { icon: 'Cpu', title: 'Crear el plan', text: 'Pide el desglose de un programa y quedan como issues.' },
      { icon: 'ListChecks', title: 'Marcar avance', text: 'El agente comenta y pasa el issue a Hecho.' },
      { icon: 'ChartColumn', title: 'Resumen', text: 'Pregunta cuánto falta y recibe el porcentaje.' },
    ],
    idealFor: ['Equipos que usan Cursor', 'Equipos que usan Claude', 'Startups'],
  },
  '/gestion-de-proyectos-para-equipos-remotos': {
    icon: 'Globe',
    menuDesc: 'Tiempo real, chat y menos reuniones',
    accent: 'emerald',
    visual: 'chat',
    visualLabel: 'Chat de equipo de QuinList con menciones y personas en línea',
    facts: [
      { value: 'Live', label: 'tableros en tiempo real' },
      { value: '@', label: 'menciones en el chat' },
      { value: '●', label: 'presencia en línea' },
      { value: 'Web', label: 'desde cualquier país' },
    ],
    featuresTitle: 'Trabajar a distancia, sin perder el hilo',
    features: [
      { icon: 'Radio', title: 'Tiempo real', text: 'Todo el equipo ve los mismos cambios al instante.' },
      { icon: 'MessagesSquare', title: 'Chat con canales', text: 'Menciones, presencia y mensajes junto al trabajo.' },
      { icon: 'Eye', title: 'Avance visible', text: 'Dashboard de proyecto sin reuniones de seguimiento.' },
      { icon: 'CalendarDays', title: 'Calendario compartido', text: 'Eventos y vencimientos para todo el equipo.' },
      { icon: 'Bell', title: 'Notificaciones', text: 'Nadie se pierde una asignación o una mención.' },
      { icon: 'QrCode', title: 'Invitación fácil', text: 'Suma personas con un enlace o un código QR.' },
    ],
    idealFor: ['Equipos híbridos', 'Startups', 'Agencias remotas', 'Empresas con sedes'],
  },

  /* ---------------------------- Comparativas + precios ---------------------------- */
  '/precios': {
    icon: 'Coins',
    menuDesc: 'Gratis para siempre o VIP sin límites',
    accent: 'sky',
    visual: 'dashboard',
    visualLabel: 'Ticket del plan QuinList: Gratis o VIP con todo lo que incluye',
    facts: [
      { value: '$0', label: 'plan Gratis, para siempre' },
      { value: '$7', label: 'VIP al mes' },
      { value: '0', label: 'contratos de permanencia' },
      { value: '9', label: 'monedas por proyecto' },
    ],
    featuresTitle: 'Lo que pagas y lo que obtienes',
    features: [],
    idealFor: [],
  },
  '/alternativa-a-excel-para-proyectos': {
    icon: 'FileText',
    menuDesc: 'Deja el Excel compartido y el caos de versiones',
    accent: 'amber',
    visual: 'tasks',
    visualLabel: 'Lista de tareas en QuinList con responsables y fechas',
    facts: [
      { value: '1', label: 'fuente de verdad' },
      { value: '3', label: 'vistas del trabajo' },
      { value: '9', label: 'monedas' },
      { value: 'Live', label: 'avance en tiempo real' },
    ],
    featuresTitle: 'Lo que Excel no te da solo',
    features: [
      { icon: 'Users', title: 'Responsables claros', text: 'Cada tarea con dueño; se acabó la columna que nadie actualiza.' },
      { icon: 'SquareChartGantt', title: 'Gantt automático', text: 'Las fechas de las tareas arman el cronograma sin pintar barras.' },
      { icon: 'CircleDollarSign', title: 'Presupuesto vivo', text: 'Ingresos, egresos, flujo de caja y rentabilidad sin fórmulas.' },
      { icon: 'Paperclip', title: 'Archivos en su sitio', text: 'Documentos junto al proyecto, no en carpetas sueltas de Drive.' },
      { icon: 'MessagesSquare', title: 'Conversación ordenada', text: 'Comentarios y chat; las decisiones no se pierden en WhatsApp.' },
      { icon: 'Gauge', title: 'Avance visible', text: 'Dashboard con % de avance sin reuniones de “¿cómo vamos?”.' },
    ],
    idealFor: ['Pymes', 'Agencias', 'Consultoras', 'Equipos que viven en Excel'],
  },
  '/alternativa-a-trello': {
    icon: 'LayoutGrid',
    menuDesc: 'Kanban simple + proyecto completo',
    accent: 'sky',
    visual: 'kanban',
    visualLabel: 'Tablero Kanban de QuinList con columnas Por hacer, En curso y Hecho',
    facts: [
      { value: 'Kanban', label: 'igual de simple' },
      { value: 'Gantt', label: 'sin Power-Ups' },
      { value: 'Caja', label: 'por proyecto' },
      { value: 'Chat', label: 'incluido' },
    ],
    featuresTitle: 'Kanban, y todo lo que el proyecto pide',
    features: [
      { icon: 'LayoutGrid', title: 'Tablero familiar', text: 'Arrastra tarjetas, checklist, etiquetas, fechas y adjuntos.' },
      { icon: 'SquareChartGantt', title: 'Cronograma', text: 'La misma tarea se ve en Gantt sin instalar nada.' },
      { icon: 'CircleDollarSign', title: 'Dinero del proyecto', text: 'Presupuesto y flujo de caja junto al tablero.' },
      { icon: 'TriangleAlert', title: 'Riesgos y entregables', text: 'Severidad, aprobación y plan de mitigación incluidos.' },
      { icon: 'MessagesSquare', title: 'Chat de equipo', text: 'Canales y menciones sin salir de QuinList.' },
      { icon: 'Shield', title: 'Roles', text: 'Decide quién ve finanzas y quién solo mueve tarjetas.' },
    ],
    idealFor: ['Equipos que usan Trello', 'Agencias', 'Product managers', 'Startups'],
  },
  '/alternativa-a-asana-y-monday': {
    icon: 'Target',
    menuDesc: 'Precio fijo y finanzas incluidas',
    accent: 'violet',
    visual: 'finance',
    visualLabel: 'Finanzas de un proyecto en QuinList con flujo de caja',
    facts: [
      { value: '$7', label: 'VIP al mes' },
      { value: 'Sin', label: 'cobro por asiento' },
      { value: '9', label: 'monedas' },
      { value: 'LATAM', label: 'soporte cercano' },
    ],
    featuresTitle: 'Lo esencial, sin precio por asiento',
    features: [
      { icon: 'Coins', title: 'Precio simple', text: 'Gratis para empezar; VIP a 7 USD/mes sin módulos sorpresa.' },
      { icon: 'CircleDollarSign', title: 'Finanzas del proyecto', text: 'Presupuesto, egresos, flujo de caja y rentabilidad.' },
      { icon: 'Globe', title: 'Moneda local', text: 'COP, MXN, PEN, CLP, ARS, USD y más, por proyecto.' },
      { icon: 'LayoutGrid', title: 'Kanban + Gantt', text: 'Las mismas tareas en tablero y cronograma.' },
      { icon: 'Cpu', title: 'IA en VIP', text: 'Prioriza, resume y redacta con el contexto de tus proyectos.' },
      { icon: 'MessagesSquare', title: 'Chat incluido', text: 'El equipo habla donde trabaja.' },
    ],
    idealFor: ['Pymes LATAM', 'Agencias', 'Consultoras', 'Equipos que pagan por asiento'],
  },
}

export function getShowcase(path: string): Showcase | undefined {
  return showcaseByPath[path]
}

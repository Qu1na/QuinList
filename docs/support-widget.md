# Widget de soporte (tickets → tareas)

Permite que el software de un cliente abra tickets que llegan como **tareas** a un proyecto de QuinList.

## Activación (una vez)

1. Ejecuta `docs/migration-support-widget.sql` en la consola SQL de MatuDB.
2. Reinicia `quinlist-billing` (PM2) para cargar las rutas `/api/widget/*`.
3. En QuinList: Proyecto → **Configuración → Widget de soporte → Nuevo widget**.
4. Define dominios autorizados (recomendado), diseño y color; copia el código.

## Instalación en el sitio del cliente

```html
<script src="https://quinlist.matubyte.com/widget/quinlist-widget.js"
        data-key="qlw_…" data-layout="bubble"
        data-user-name="Nombre del usuario" data-user-email="correo@cliente.com" async></script>
```

SPA / datos dinámicos:

```js
QuinListWidget.init({
  key: 'qlw_…', layout: 'tab', theme: 'auto',
  user: { name, email, company, id },
  metadata: { plan: 'Pro', appVersion: '2.1.0' },
})
QuinListWidget.identify({ name, email })   // al iniciar sesión en la app del cliente
```

Diseños: `bubble` (burbuja flotante), `tab` (pestaña lateral), `inline` (dentro de `data-target`).
Temas: `light`, `dark`, `auto`. Demo en vivo: `/widget/demo.html` (`?key=qlw_…` para enviar de verdad).

## Qué se crea

- `project_tasks`: título `[Soporte] asunto`, estado *Por hacer*, prioridad elegida, y en la
  descripción: mensaje, número de ticket, nombre, correo, empresa, página de origen y metadata.
- `project_activities` + `notifications` para quien creó el widget.

## Seguridad

- La clave `qlw_…` es pública y **solo** permite crear tickets; la API key de MatuDB nunca sale del servidor.
- Lista blanca de dominios (`Origin`), validación y límites de tamaño, honeypot anti-bots,
  rate-limit: 8 tickets / 10 min por IP y 120 / 10 min por widget.
- Desactivar o eliminar el widget invalida la clave (caché del servidor: 30 s).

/*!
 * QuinList Support Widget v1.0
 * Crea tickets de soporte que llegan como TAREAS a un proyecto de QuinList.
 *
 * Uso mínimo:
 *   <script src="https://quinlist.matubyte.com/widget/quinlist-widget.js"
 *           data-key="qlw_xxxxxxxxxxxxxxxxxxxxxxxx" async></script>
 *
 * Opciones (atributos data-* o QuinListWidget.init({...})):
 *   key        Clave pública del widget (obligatoria)
 *   layout     "bubble" (burbuja flotante) | "tab" (pestaña lateral) | "inline" (dentro de un contenedor)
 *   target     Selector CSS del contenedor cuando layout = "inline"
 *   theme      "light" | "dark" | "auto"
 *   color      Color principal (#hex)
 *   position   "right" | "left"
 *   title      Título del panel
 *   greeting   Texto de bienvenida
 *   user       { name, email, company, phone, id }  → se envían sin que el cliente los escriba
 *   metadata   { plan: "pro", appVersion: "2.1", ... } → contexto extra (máx. 20 claves)
 *   api        Origen de la API (por defecto, el mismo del script)
 *
 * API global:
 *   QuinListWidget.init(opts) · .identify(user) · .setMetadata(obj) · .open() · .openTickets() · .close() · .destroy()
 *   Eventos DOM en window: "quinlist:ticket-created" (detail: { ticketId })
 */
(function () {
  'use strict'
  if (window.QuinListWidget && window.QuinListWidget.__loaded) return

  var currentScript = document.currentScript
  var scriptOrigin = (function () {
    try {
      return new URL(currentScript && currentScript.src ? currentScript.src : location.href).origin
    } catch {
      return location.origin
    }
  })()

  var instance = null

  function attr(name) {
    return currentScript ? currentScript.getAttribute('data-' + name) : null
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function safeColor(value, fallback) {
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value || '')) ? value : fallback
  }

  function css(o) {
    var c = o.color
    return (
      ':host{all:initial}' +
      '*{box-sizing:border-box;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '.ql{--c:' + c + ';--bg:#fff;--fg:#172b4d;--mut:#626f86;--bd:#dcdfe4;--in:#f7f8f9;--ok:#1f845a;--err:#c9372c;color:var(--fg);font-size:14px;line-height:1.45}' +
      '.ql.dark{--bg:#1d2125;--fg:#dee4ea;--mut:#9fadbc;--bd:#38414a;--in:#22272b}' +
      '.launcher{position:fixed;bottom:20px;z-index:2147483000;width:58px;height:58px;border-radius:50%;border:0;background:var(--c);color:#fff;cursor:pointer;box-shadow:0 10px 30px rgba(9,30,66,.28);display:grid;place-items:center;transition:transform .2s ease}' +
      '.launcher:hover{transform:translateY(-2px) scale(1.04)}.launcher:focus-visible,.tab:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid color-mix(in srgb,var(--c) 45%,transparent);outline-offset:2px}' +
      '.tab{position:fixed;top:50%;z-index:2147483000;transform:translateY(-50%);background:var(--c);color:#fff;border:0;cursor:pointer;padding:14px 9px;writing-mode:vertical-rl;font-weight:600;letter-spacing:.04em;box-shadow:0 8px 24px rgba(9,30,66,.25)}' +
      '.r .tab{right:0;border-radius:10px 0 0 10px;transform:translateY(-50%) rotate(180deg)}.l .tab{left:0;border-radius:0 10px 10px 0}' +
      '.r .launcher{right:20px}.l .launcher{left:20px}' +
      '.panel{position:fixed;z-index:2147483001;background:var(--bg);color:var(--fg);border:1px solid var(--bd);box-shadow:0 24px 60px rgba(9,30,66,.3);display:flex;flex-direction:column;overflow:hidden;opacity:0;pointer-events:none;transition:opacity .18s ease,transform .22s ease}' +
      '.bubble .panel{bottom:90px;width:min(380px,calc(100vw - 24px));max-height:min(640px,calc(100vh - 110px));border-radius:16px;transform:translateY(12px) scale(.98)}' +
      '.r.bubble .panel{right:20px}.l.bubble .panel{left:20px}' +
      '.drawer .panel{top:0;bottom:0;width:min(420px,100vw);border-radius:0}.r.drawer .panel{right:0;transform:translateX(100%)}.l.drawer .panel{left:0;transform:translateX(-100%)}' +
      '.ql .panel.open{opacity:1;pointer-events:auto;transform:none}' +
      '.inline .panel{position:static;opacity:1;pointer-events:auto;transform:none;border-radius:14px;box-shadow:0 1px 3px rgba(9,30,66,.12);width:100%}' +
      '.hd{background:var(--c);color:#fff;padding:18px 18px 16px;position:relative}' +
      '.hd h2{margin:0;font-size:17px;font-weight:700}.hd p{margin:4px 0 0;font-size:13px;opacity:.9}' +
      '.x{position:absolute;top:12px;right:12px;width:32px;height:32px;border-radius:8px;border:0;background:rgba(255,255,255,.16);color:#fff;cursor:pointer;font-size:18px;line-height:1}' +
      '.bd{padding:16px 18px 18px;overflow:auto;display:flex;flex-direction:column;gap:12px}' +
      'label{display:block;font-size:12px;font-weight:600;color:var(--mut);margin-bottom:5px}' +
      'input,textarea,select{width:100%;border:1px solid var(--bd);background:var(--in);color:var(--fg);border-radius:8px;padding:9px 11px;font-size:14px}' +
      'textarea{min-height:110px;resize:vertical}.row{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
      '.who{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:var(--in);border:1px solid var(--bd);font-size:13px}' +
      '.av{width:30px;height:30px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;font-weight:700;flex:none}' +
      '.send{width:100%;border:0;border-radius:10px;background:var(--c);color:#fff;font-weight:700;font-size:14px;padding:11px 14px;cursor:pointer}.send[disabled]{opacity:.65;cursor:progress}' +
      '.err{color:var(--err);font-size:12px;margin-top:4px}.msg{font-size:13px;border-radius:8px;padding:9px 11px}.msg.e{background:color-mix(in srgb,var(--err) 12%,transparent);color:var(--err)}' +
      '.ok{text-align:center;padding:26px 8px}.ok .ic{width:56px;height:56px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--ok) 15%,transparent);color:var(--ok);font-size:28px}' +
      '.ok h3{margin:0 0 6px;font-size:17px}.ok p{margin:0;color:var(--mut)}.link{background:none;border:0;color:var(--c);font-weight:600;cursor:pointer;margin-top:14px}' +
      '.tabs{display:flex;gap:4px;margin-top:14px;background:rgba(255,255,255,.16);border-radius:10px;padding:3px}' +
      '.tabs button{flex:1;border:0;background:transparent;color:#fff;font:inherit;font-size:13px;font-weight:600;padding:7px 8px;border-radius:8px;cursor:pointer;opacity:.85}' +
      '.tabs button[aria-selected="true"]{background:#fff;color:var(--c);opacity:1}' +
      '.cnt{display:inline-block;min-width:18px;padding:0 5px;margin-left:4px;border-radius:9px;background:var(--c);color:#fff;font-size:11px;line-height:18px}' +
      '.tabs button[aria-selected="false"] .cnt{background:#fff;color:var(--c)}' +
      '.empty,.loading{text-align:center;color:var(--mut);padding:26px 8px}.empty .ic{font-size:30px;margin-bottom:8px}' +
      '.list-hd{display:flex;justify-content:space-between;align-items:center;font-size:13px}.link.sm{margin:0;font-size:12px}' +
      '.tickets{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}' +
      '.tk{border:1px solid var(--bd);border-radius:10px;padding:10px 12px;background:var(--in)}' +
      '.tk-top{display:flex;justify-content:space-between;align-items:center;gap:8px}.tk-no{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:var(--mut)}' +
      '.tk-sub{font-weight:600;margin:4px 0 2px;word-break:break-word}.tk-meta{font-size:12px;color:var(--mut)}' +
      '.pill{font-size:11px;font-weight:700;border-radius:999px;padding:2px 8px;white-space:nowrap}' +
      '.s-new{background:#e9f2ff;color:#0c66e4}.s-prog{background:#fff7d6;color:#a54800}.s-rev{background:#f3f0ff;color:#6e5dc6}' +
      '.s-wait{background:#ffeceb;color:#c9372c}.s-done{background:#dcfff1;color:#1f845a}.s-closed{background:#f1f2f4;color:#626f86}' +
      '.ok-actions{display:flex;flex-direction:column;align-items:center;gap:4px;margin-top:16px}' +
      '.ft{font-size:11px;color:var(--mut);text-align:center;padding:0 0 12px}.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}' +
      '@media (max-width:480px){.bubble .panel{left:8px!important;right:8px!important;bottom:84px;width:auto}}' +
      '@media (prefers-reduced-motion:reduce){.panel,.launcher{transition:none}}'
    )
  }

  function Widget(opts) {
    this.o = opts
    this.user = opts.user || {}
    this.metadata = opts.metadata || {}
    this.isOpen = opts.layout === 'inline'
    this.view = opts.view === 'mine' ? 'mine' : 'new'
    this.sending = false
    this.host = document.createElement('div')
    this.host.setAttribute('data-quinlist-widget', '')
    var mount = document.body
    if (opts.layout === 'inline') {
      var target = typeof opts.target === 'string' ? document.querySelector(opts.target) : opts.target
      if (!target) throw new Error('[QuinList] layout "inline" requiere un "target" existente')
      mount = target
    }
    mount.appendChild(this.host)
    this.root = this.host.attachShadow ? this.host.attachShadow({ mode: 'open' }) : this.host
    this.render()
    var self = this
    this.onKey = function (e) {
      if (e.key === 'Escape' && self.isOpen && self.o.layout !== 'inline') self.close()
    }
    document.addEventListener('keydown', this.onKey)
  }

  Widget.prototype.dark = function () {
    if (this.o.theme === 'dark') return true
    if (this.o.theme === 'auto') return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches
    return false
  }

  // ── Tickets propios (token secreto por ticket, guardado en este navegador) ──
  var memoryStore = {}
  function storeKey(o) { return 'quinlist_tickets_' + o.key }
  function readStore(o) {
    try {
      var raw = localStorage.getItem(storeKey(o))
      return raw ? JSON.parse(raw) : []
    } catch {
      return memoryStore[storeKey(o)] || []
    }
  }
  function writeStore(o, list) {
    var trimmed = list.slice(0, 50)
    memoryStore[storeKey(o)] = trimmed
    try { localStorage.setItem(storeKey(o), JSON.stringify(trimmed)) } catch { /* almacenamiento bloqueado */ }
  }

  var STATUS_CLASS = { todo: 's-new', in_progress: 's-prog', review: 's-rev', blocked: 's-wait', done: 's-done', closed: 's-closed' }

  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    } catch {
      return ''
    }
  }

  Widget.prototype.myTickets = function () {
    var email = (this.user.email || '').toLowerCase()
    return readStore(this.o).filter(function (t) { return !email || !t.e || t.e === email })
  }

  Widget.prototype.render = function () {
    var o = this.o
    var layoutClass = o.layout === 'inline' ? 'inline' : o.layout === 'tab' ? 'drawer' : 'bubble'
    var count = this.myTickets().length

    var launcher =
      o.layout === 'inline'
        ? ''
        : o.layout === 'tab'
          ? '<button class="tab" part="launcher" aria-haspopup="dialog" aria-expanded="false">' + esc(o.tabLabel || 'Soporte') + '</button>'
          : '<button class="launcher" part="launcher" aria-label="Abrir soporte" aria-haspopup="dialog" aria-expanded="false">' +
            '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></button>'

    this.root.innerHTML =
      '<style>' + css(o) + '</style>' +
      '<div class="ql ' + layoutClass + ' ' + (o.position === 'left' ? 'l' : 'r') + (this.dark() ? ' dark' : '') + '">' +
      launcher +
      '<section class="panel' + (this.isOpen ? ' open' : '') + '" role="' + (o.layout === 'inline' ? 'region' : 'dialog') + '" aria-label="' + esc(o.title) + '">' +
      '<header class="hd"><h2>' + esc(o.title) + '</h2><p>' + esc(o.greeting) + '</p>' +
      (o.layout === 'inline' ? '' : '<button class="x" aria-label="Cerrar">×</button>') +
      '<nav class="tabs" role="tablist">' +
      '<button role="tab" data-view="new" aria-selected="' + (this.view === 'new') + '">Nuevo ticket</button>' +
      '<button role="tab" data-view="mine" aria-selected="' + (this.view === 'mine') + '">Mis tickets' + (count ? ' <span class="cnt">' + count + '</span>' : '') + '</button>' +
      '</nav></header>' +
      '<div class="bd" data-body></div>' +
      '<div class="ft">Soporte con QuinList</div>' +
      '</section></div>'

    var self = this
    var launchBtn = this.root.querySelector('.launcher, .tab')
    if (launchBtn) launchBtn.addEventListener('click', function () { if (self.isOpen) self.close(); else self.open() })
    var x = this.root.querySelector('.x')
    if (x) x.addEventListener('click', function () { self.close() })
    Array.prototype.forEach.call(this.root.querySelectorAll('[data-view]'), function (b) {
      b.addEventListener('click', function () { self.setView(b.getAttribute('data-view')) })
    })
    this.renderBody()
  }

  Widget.prototype.setView = function (view) {
    this.view = view === 'mine' ? 'mine' : 'new'
    Array.prototype.forEach.call(this.root.querySelectorAll('[data-view]'), function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-view') === view))
    })
    this.renderBody()
  }

  Widget.prototype.refreshCount = function () {
    var tab = this.root.querySelector('[data-view="mine"]')
    var n = this.myTickets().length
    if (tab) tab.innerHTML = 'Mis tickets' + (n ? ' <span class="cnt">' + n + '</span>' : '')
  }

  Widget.prototype.renderBody = function () {
    if (this.view === 'mine') return this.renderMine()
    var u = this.user
    var known = Boolean(u.name && u.email)
    var initials = (u.name || '?').split(/\s+/).map(function (p) { return p[0] }).join('').slice(0, 2).toUpperCase()
    var body = this.root.querySelector('[data-body]')
    body.innerHTML =
      '<form novalidate>' +
      '<div class="bd" style="padding:0">' +
      (known
        ? '<div class="who"><span class="av">' + esc(initials) + '</span><span>Enviando como <strong>' + esc(u.name) + '</strong><br><span style="color:var(--mut)">' + esc(u.email) + '</span></span></div>'
        : '<div class="row"><div><label for="ql-n">Nombre</label><input id="ql-n" name="name" autocomplete="name" maxlength="120" value="' + esc(u.name) + '"></div>' +
          '<div><label for="ql-e">Correo</label><input id="ql-e" name="email" type="email" autocomplete="email" maxlength="254" value="' + esc(u.email) + '"></div></div>') +
      '<div><label for="ql-s">Asunto</label><input id="ql-s" name="subject" maxlength="140" placeholder="Ej. La aplicación no carga"></div>' +
      '<div><label for="ql-m">¿Qué está pasando?</label><textarea id="ql-m" name="message" maxlength="5000" placeholder="Describe el problema, qué esperabas y qué ocurrió."></textarea></div>' +
      '<div><label for="ql-p">Prioridad</label><select id="ql-p" name="priority"><option value="baja">Baja</option><option value="media" selected>Media</option><option value="alta">Alta / Urgente</option></select></div>' +
      '<div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>' +
      '<div data-msg></div>' +
      '<button class="send" type="submit">Enviar ticket</button>' +
      '</div></form>'
    var self = this
    body.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault()
      self.submit(e.target)
    })
  }

  Widget.prototype.renderMine = function () {
    var self = this
    var body = this.root.querySelector('[data-body]')
    var local = this.myTickets()
    if (!local.length && !this.o.preview) {
      body.innerHTML =
        '<div class="empty"><div class="ic">🎫</div><p>Aún no has enviado tickets desde este navegador.</p>' +
        '<button class="link" type="button" data-go-new>Crear un ticket</button></div>'
      body.querySelector('[data-go-new]').addEventListener('click', function () { self.setView('new') })
      return
    }
    body.innerHTML = '<div class="loading" role="status">Cargando tus tickets…</div>'

    var draw = function (tickets, note) {
      if (self.view !== 'mine') return
      body.innerHTML =
        '<div class="list-hd"><strong>' + tickets.length + ' ticket' + (tickets.length === 1 ? '' : 's') + '</strong>' +
        '<button class="link sm" type="button" data-refresh>Actualizar</button></div>' +
        (note ? '<div class="msg e">' + esc(note) + '</div>' : '') +
        '<ul class="tickets">' +
        tickets.map(function (t) {
          return '<li class="tk"><div class="tk-top"><span class="tk-no">#' + esc(t.ticketId) + '</span>' +
            '<span class="pill ' + (STATUS_CLASS[t.status] || 's-prog') + '">' + esc(t.statusLabel) + '</span></div>' +
            '<div class="tk-sub">' + esc(t.subject) + '</div>' +
            '<div class="tk-meta">Enviado ' + esc(fmtDate(t.createdAt)) +
            (t.status === 'done' && t.resolvedAt ? ' · Resuelto ' + esc(fmtDate(t.resolvedAt)) : '') + '</div></li>'
        }).join('') +
        '</ul>'
      body.querySelector('[data-refresh]').addEventListener('click', function () { self.renderMine() })
    }

    // Respaldo con lo guardado localmente si el servidor no responde.
    var fallback = local.map(function (t) {
      return { ticketId: t.n, subject: t.s, status: 'todo', statusLabel: 'Enviado', createdAt: t.c }
    })

    if (this.o.preview) {
      return draw([
        { ticketId: 'A1B2C3D4', subject: 'No puedo exportar el reporte', status: 'in_progress', statusLabel: 'En proceso', createdAt: new Date(Date.now() - 864e5).toISOString() },
        { ticketId: 'E5F6A7B8', subject: 'Error al iniciar sesión', status: 'done', statusLabel: 'Resuelto', createdAt: new Date(Date.now() - 4 * 864e5).toISOString(), resolvedAt: new Date(Date.now() - 3 * 864e5).toISOString() },
      ].concat(fallback.filter(function (t) { return t.ticketId !== 'VISTA-PREVIA' })))
    }

    fetch(this.o.api + '/api/widget/tickets/mine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: this.o.key, tokens: local.map(function (t) { return t.t }) }),
    })
      .then(function (res) {
        return res.json().then(function (json) {
          if (!res.ok) throw new Error(json.error || 'No se pudieron cargar tus tickets')
          return json
        })
      })
      .then(function (json) { draw(json.tickets || []) })
      .catch(function (err) { draw(fallback, err.message + ' Mostrando la última información guardada.') })
  }

  Widget.prototype.setOpen = function (value) {
    this.isOpen = value
    var panel = this.root.querySelector('.panel')
    var btn = this.root.querySelector('.launcher, .tab')
    if (panel) panel.classList.toggle('open', value)
    if (btn) btn.setAttribute('aria-expanded', String(value))
    if (value) {
      var first = this.root.querySelector('input:not([tabindex="-1"]),textarea')
      if (first) setTimeout(function () { first.focus() }, 120)
    } else if (btn) {
      btn.focus()
    }
  }
  Widget.prototype.open = function () { this.setOpen(true) }
  Widget.prototype.close = function () { if (this.o.layout !== 'inline') this.setOpen(false) }

  Widget.prototype.showError = function (text) {
    var box = this.root.querySelector('[data-msg]')
    if (box) box.innerHTML = text ? '<div class="msg e" role="alert">' + esc(text) + '</div>' : ''
  }

  Widget.prototype.submit = function (form) {
    if (this.sending) return
    var self = this
    var fd = new FormData(form)
    var u = this.user
    var payload = {
      key: this.o.key,
      name: (u.name && u.email ? u.name : fd.get('name')) || '',
      email: (u.name && u.email ? u.email : fd.get('email')) || '',
      company: u.company || '',
      phone: u.phone || '',
      subject: fd.get('subject') || '',
      message: fd.get('message') || '',
      priority: fd.get('priority') || 'media',
      website: fd.get('website') || '',
      pageUrl: location.href,
      metadata: Object.assign({}, this.metadata, u.id ? { userId: String(u.id) } : {}),
    }
    if (!String(payload.name).trim() || !/^\S+@\S+\.\S{2,}$/.test(String(payload.email).trim())) {
      return this.showError('Escribe tu nombre y un correo válido.')
    }
    if (String(payload.message).trim().length < 5) return this.showError('Describe el problema (mínimo 5 caracteres).')

    this.sending = true
    this.showError('')
    var btn = form.querySelector('.send')
    btn.disabled = true
    btn.textContent = 'Enviando…'

    if (this.o.preview) {
      setTimeout(function () {
        self.sending = false
        self.success({ ticketId: 'VISTA-PREVIA' }, payload)
      }, 600)
      return
    }

    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    var timer = setTimeout(function () { if (ctrl) ctrl.abort() }, 15000)

    fetch(this.o.api + '/api/widget/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined,
    })
      .then(function (res) {
        return res.json().catch(function () { return {} }).then(function (json) { return { res: res, json: json } })
      })
      .then(function (r) {
        if (!r.res.ok) throw new Error(r.json.error || 'No se pudo enviar el ticket')
        self.success(r.json, payload)
      })
      .catch(function (err) {
        self.showError(err && err.name === 'AbortError' ? 'El servidor tardó demasiado. Intenta de nuevo.' : err.message)
        btn.disabled = false
        btn.textContent = 'Enviar ticket'
      })
      .then(function () {
        clearTimeout(timer)
        self.sending = false
      })
  }

  Widget.prototype.success = function (result, payload) {
    var ticketId = result.ticketId
    if (result.token) {
      var list = readStore(this.o).filter(function (t) { return t.t !== result.token })
      list.unshift({
        t: result.token,
        n: ticketId,
        e: String(payload.email || '').trim().toLowerCase(),
        s: String(payload.subject || payload.message || '').trim().slice(0, 140),
        c: result.createdAt || new Date().toISOString(),
      })
      writeStore(this.o, list)
      this.refreshCount()
    }
    var body = this.root.querySelector('[data-body]')
    var self = this
    body.innerHTML =
      '<div class="ok" role="status"><div class="ic">✓</div><h3>¡Ticket enviado!</h3>' +
      '<p>Número de ticket <strong>#' + esc(ticketId) + '</strong>.<br>Puedes seguir su estado en <strong>Mis tickets</strong>.</p>' +
      '<div class="ok-actions"><button class="send" type="button" data-mine>Ver mis tickets</button>' +
      '<button class="link" type="button" data-new>Enviar otro ticket</button></div></div>'
    body.querySelector('[data-mine]').addEventListener('click', function () { self.setView('mine') })
    body.querySelector('[data-new]').addEventListener('click', function () { self.setView('new') })
    try {
      window.dispatchEvent(new CustomEvent('quinlist:ticket-created', { detail: { ticketId: ticketId } }))
    } catch { /* noop */ }
  }

  Widget.prototype.destroy = function () {
    document.removeEventListener('keydown', this.onKey)
    if (this.host.parentNode) this.host.parentNode.removeChild(this.host)
  }

  function resolveOptions(input) {
    var o = input || {}
    var userFromAttrs = {
      name: attr('user-name') || undefined,
      email: attr('user-email') || undefined,
      company: attr('user-company') || undefined,
      phone: attr('user-phone') || undefined,
      id: attr('user-id') || undefined,
    }
    return {
      key: o.key || attr('key') || '',
      layout: o.layout || attr('layout') || null,
      target: o.target || attr('target') || null,
      theme: o.theme || attr('theme') || 'light',
      color: o.color || attr('color') || null,
      position: o.position || attr('position') || null,
      title: o.title || attr('title') || null,
      greeting: o.greeting || attr('greeting') || null,
      tabLabel: o.tabLabel || attr('tab-label') || null,
      api: (o.api || attr('api') || scriptOrigin).replace(/\/$/, ''),
      user: Object.assign({}, userFromAttrs, o.user || {}),
      metadata: o.metadata || {},
      preview: Boolean(o.preview) || attr('preview') === 'true',
      view: o.view || attr('view') || 'new',
    }
  }

  function applyRemote(o, remote) {
    var t = (remote && remote.theme) || {}
    o.layout = ['bubble', 'tab', 'inline'].indexOf(o.layout) >= 0 ? o.layout : ['bubble', 'tab', 'inline'].indexOf(t.layout) >= 0 ? t.layout : 'bubble'
    o.color = safeColor(o.color || t.color, '#0c66e4')
    o.position = (o.position || t.position) === 'left' ? 'left' : 'right'
    o.title = o.title || t.title || (remote && remote.name) || 'Soporte'
    o.greeting = o.greeting || t.greeting || '¿Tienes un problema? Cuéntanos y lo resolvemos.'
    if (o.layout === 'inline' && !o.target) o.layout = 'bubble'
    return o
  }

  var api = {
    __loaded: true,
    init: function (input) {
      var o = resolveOptions(input)
      if (o.preview) {
        // Modo vista previa: sin servidor, para probar diseños.
        if (instance) instance.destroy()
        applyRemote(o, null)
        instance = new Widget(o)
        return Promise.resolve(api)
      }
      if (!/^qlw_[a-z0-9]{24,64}$/.test(o.key)) {
        console.error('[QuinList] Falta una clave de widget válida (data-key="qlw_…").')
        return Promise.resolve(null)
      }
      if (instance) instance.destroy()
      return fetch(o.api + '/api/widget/config/' + encodeURIComponent(o.key))
        .then(function (res) {
          return res.json().then(function (json) {
            if (!res.ok) throw new Error(json.error || 'Widget no disponible')
            return json
          })
        })
        .then(function (remote) {
          applyRemote(o, remote)
          var start = function () { instance = new Widget(o); return api }
          return document.body ? start() : new Promise(function (r) { document.addEventListener('DOMContentLoaded', function () { r(start()) }) })
        })
        .catch(function (err) {
          console.error('[QuinList] ' + err.message)
          return null
        })
    },
    identify: function (user) {
      if (!instance) return
      instance.user = Object.assign({}, instance.user, user || {})
      var wasOpen = instance.isOpen
      instance.render()
      if (wasOpen) instance.setOpen(true)
    },
    setMetadata: function (meta) { if (instance) instance.metadata = Object.assign({}, instance.metadata, meta || {}) },
    open: function () { if (instance) instance.open() },
    openTickets: function () { if (instance) { instance.open(); instance.setView('mine') } },
    close: function () { if (instance) instance.close() },
    destroy: function () { if (instance) { instance.destroy(); instance = null } },
  }
  window.QuinListWidget = api

  // Auto-init con data-key (o con window.QuinListWidgetSettings definido antes del script).
  var preset = window.QuinListWidgetSettings
  if (attr('key') || (preset && (preset.key || preset.preview))) {
    if (attr('auto') !== 'false') api.init(preset || {})
  }
})()

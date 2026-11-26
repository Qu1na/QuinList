-- =============================================================================
-- QuinList — Widget de soporte embebible (tickets → tareas)
-- Ejecutar en la consola SQL de MatuDB. Idempotente (IF NOT EXISTS).
-- =============================================================================

CREATE TABLE IF NOT EXISTS project_widgets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  -- Clave pública que va en el <script> del sitio del cliente (qlw_…).
  -- Solo permite crear tickets; nunca expone la API key de MatuDB.
  public_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT 'Soporte',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  -- Dominios autorizados: ["app.cliente.com", "*.cliente.com"]. Vacío = cualquiera.
  allowed_origins JSONB NOT NULL DEFAULT '[]',
  -- { "color": "#0c66e4", "layout": "bubble|tab|inline", "position": "right|left",
  --   "title": "…", "greeting": "…" }
  theme JSONB NOT NULL DEFAULT '{}',
  created_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_widgets_project ON project_widgets(project_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_project_widgets_key ON project_widgets(public_key);

-- Índices que aceleran las cargas por proyecto (rendimiento general).
CREATE INDEX IF NOT EXISTS idx_project_tasks_project ON project_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_project_milestones_project ON project_milestones(project_id);
CREATE INDEX IF NOT EXISTS idx_project_activities_project ON project_activities(project_id);
CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members(user_id);
CREATE INDEX IF NOT EXISTS idx_project_members_project ON project_members(project_id);
CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);

-- Tickets recibidos por cada widget (conteos + "Mis tickets" del cliente).
-- El estado se toma de la tarea (project_tasks) enlazada.
CREATE TABLE IF NOT EXISTS widget_tickets (
  id TEXT PRIMARY KEY,
  widget_id TEXT NOT NULL REFERENCES project_widgets(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  ticket_no TEXT NOT NULL,
  -- Token secreto que solo conoce el navegador que envió el ticket.
  access_token TEXT NOT NULL UNIQUE,
  requester_name TEXT DEFAULT '',
  requester_email TEXT DEFAULT '',
  subject TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_widget_tickets_widget ON widget_tickets(widget_id);
CREATE INDEX IF NOT EXISTS idx_widget_tickets_project ON widget_tickets(project_id);
CREATE INDEX IF NOT EXISTS idx_widget_tickets_task ON widget_tickets(task_id);

-- Realtime: reemplaza SCHEMA y PROJECT_ID (ver docs/migration-realtime.sql).
-- SELECT matudb_enable_realtime('SCHEMA', 'project_widgets', 'PROJECT_ID'::uuid);
-- SELECT matudb_enable_realtime('SCHEMA', 'widget_tickets', 'PROJECT_ID'::uuid);

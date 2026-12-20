-- QuinList — SQL completo de la vista de desarrollo
-- Ejecuta ESTE archivo en la consola SQL de MatuDB.
-- Es idempotente: se puede volver a correr sin borrar datos.
-- Lo nuevo de proyectos queda en application_id. Volver a correrlo agrega esa columna si falta.
-- No incluye realtime. El realtime se activa después, con el SCHEMA y el PROJECT_ID reales.
--
-- Qué deja listo:
--   modo de trabajo por usuario
--   issues, ciclos, proyectos, aplicaciones
--   bitácora de notas
--   automatizaciones
--   GitHub, Slack y conexiones extra (GitLab, Discord)
--   tokens de Cursor y Claude

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS work_mode TEXT NOT NULL DEFAULT 'classic';

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS work_mode_chosen BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN profiles.work_mode IS 'classic = tableros y proyectos · developer = issues de software';

CREATE TABLE IF NOT EXISTS dev_teams (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key TEXT NOT NULL DEFAULT 'QL',
  next_number INT NOT NULL DEFAULT 1,
  github_repo TEXT DEFAULT '',
  slack_webhook TEXT DEFAULT '',
  slack_channel TEXT DEFAULT '',
  created_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, key)
);

ALTER TABLE dev_teams ADD COLUMN IF NOT EXISTS slack_channel TEXT DEFAULT '';

CREATE TABLE IF NOT EXISTS dev_applications (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES dev_teams(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL DEFAULT '',
  description TEXT DEFAULT '',
  color TEXT NOT NULL DEFAULT '#2d7eb8',
  repo TEXT DEFAULT '',
  ticket_key TEXT,
  created_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, slug)
);

CREATE TABLE IF NOT EXISTS dev_cycles (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES dev_teams(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  goal TEXT DEFAULT '',
  starts_at DATE,
  ends_at DATE,
  status TEXT NOT NULL DEFAULT 'planned',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dev_projects (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES dev_teams(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planned',
  application_id TEXT REFERENCES dev_applications(id) ON DELETE SET NULL,
  created_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dev_labels (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES dev_teams(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#2d7eb8'
);

CREATE TABLE IF NOT EXISTS dev_issues (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES dev_teams(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  number INT NOT NULL,
  identifier TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'backlog',
  priority TEXT NOT NULL DEFAULT 'medium',
  estimate INT,
  assignee_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  project_id TEXT REFERENCES dev_projects(id) ON DELETE SET NULL,
  application_id TEXT REFERENCES dev_applications(id) ON DELETE SET NULL,
  cycle_id TEXT REFERENCES dev_cycles(id) ON DELETE SET NULL,
  parent_id TEXT REFERENCES dev_issues(id) ON DELETE SET NULL,
  label_ids JSONB DEFAULT '[]',
  due_date DATE,
  source TEXT NOT NULL DEFAULT 'user',
  created_by TEXT REFERENCES profiles(id),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (team_id, number),
  UNIQUE (workspace_id, identifier)
);

ALTER TABLE dev_issues ADD COLUMN IF NOT EXISTS application_id TEXT REFERENCES dev_applications(id) ON DELETE SET NULL;

ALTER TABLE dev_projects ADD COLUMN IF NOT EXISTS application_id TEXT REFERENCES dev_applications(id) ON DELETE SET NULL;

ALTER TABLE dev_applications ADD COLUMN IF NOT EXISTS ticket_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_dev_applications_ticket_key ON dev_applications(ticket_key);

CREATE TABLE IF NOT EXISTS dev_issue_comments (
  id TEXT PRIMARY KEY,
  issue_id TEXT NOT NULL REFERENCES dev_issues(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dev_issue_activity (
  id TEXT PRIMARY KEY,
  issue_id TEXT NOT NULL REFERENCES dev_issues(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  actor_id TEXT,
  actor_name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dev_issue_relations (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  issue_id TEXT NOT NULL REFERENCES dev_issues(id) ON DELETE CASCADE,
  related_id TEXT NOT NULL REFERENCES dev_issues(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'related',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (issue_id, related_id, kind)
);

CREATE TABLE IF NOT EXISTS dev_issue_links (
  id TEXT PRIMARY KEY,
  issue_id TEXT NOT NULL REFERENCES dev_issues(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  repo TEXT DEFAULT '',
  ref TEXT DEFAULT '',
  state TEXT DEFAULT '',
  checks_state TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dev_notes (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  application_id TEXT REFERENCES dev_applications(id) ON DELETE SET NULL,
  issue_id TEXT REFERENCES dev_issues(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT '',
  content TEXT DEFAULT '',
  color TEXT NOT NULL DEFAULT '#fef08a',
  style TEXT NOT NULL DEFAULT 'pin-single',
  rotation NUMERIC NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'user',
  created_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dev_automations (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  trigger_kind TEXT NOT NULL,
  action_kind TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, trigger_kind, action_kind)
);

CREATE TABLE IF NOT EXISTS dev_github_connections (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  team_id TEXT REFERENCES dev_teams(id) ON DELETE CASCADE,
  repo TEXT NOT NULL,
  token TEXT NOT NULL DEFAULT '',
  webhook_secret TEXT NOT NULL DEFAULT '',
  connected_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, repo)
);

CREATE TABLE IF NOT EXISTS dev_connections (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  label TEXT DEFAULT '',
  secret TEXT DEFAULT '',
  meta JSONB DEFAULT '{}',
  connected_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, provider)
);

CREATE TABLE IF NOT EXISTS dev_api_tokens (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Agente',
  token_prefix TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dev_teams_workspace ON dev_teams(workspace_id);
CREATE INDEX IF NOT EXISTS idx_dev_applications_workspace ON dev_applications(workspace_id);
CREATE INDEX IF NOT EXISTS idx_dev_issues_workspace ON dev_issues(workspace_id);
CREATE INDEX IF NOT EXISTS idx_dev_issues_assignee ON dev_issues(assignee_id);
CREATE INDEX IF NOT EXISTS idx_dev_issues_status ON dev_issues(status);
CREATE INDEX IF NOT EXISTS idx_dev_issues_application ON dev_issues(application_id);
CREATE INDEX IF NOT EXISTS idx_dev_cycles_team ON dev_cycles(team_id);
CREATE INDEX IF NOT EXISTS idx_dev_links_issue ON dev_issue_links(issue_id);
CREATE INDEX IF NOT EXISTS idx_dev_comments_issue ON dev_issue_comments(issue_id);
CREATE INDEX IF NOT EXISTS idx_dev_notes_workspace ON dev_notes(workspace_id);
CREATE INDEX IF NOT EXISTS idx_dev_automations_workspace ON dev_automations(workspace_id);
CREATE INDEX IF NOT EXISTS idx_dev_connections_workspace ON dev_connections(workspace_id);
CREATE INDEX IF NOT EXISTS idx_dev_tokens_hash ON dev_api_tokens(token_hash);

-- QuinList — Vista de desarrollo (issues, ciclos, GitHub, agentes)
-- Idempotente. Ejecutar en la consola SQL de MatuDB o con: npm run db:migrate
-- Después habilita realtime con docs/migration-developer-realtime.sql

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
  created_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, key)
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
  created_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dev_labels (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES dev_teams(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#5e6ad2'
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
CREATE INDEX IF NOT EXISTS idx_dev_issues_workspace ON dev_issues(workspace_id);
CREATE INDEX IF NOT EXISTS idx_dev_issues_assignee ON dev_issues(assignee_id);
CREATE INDEX IF NOT EXISTS idx_dev_issues_status ON dev_issues(status);
CREATE INDEX IF NOT EXISTS idx_dev_cycles_team ON dev_cycles(team_id);
CREATE INDEX IF NOT EXISTS idx_dev_links_issue ON dev_issue_links(issue_id);
CREATE INDEX IF NOT EXISTS idx_dev_comments_issue ON dev_issue_comments(issue_id);
CREATE INDEX IF NOT EXISTS idx_dev_tokens_hash ON dev_api_tokens(token_hash);

-- QuinList — Tableros vinculados a proyectos (idempotente)
ALTER TABLE boards ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_boards_project ON boards(project_id);

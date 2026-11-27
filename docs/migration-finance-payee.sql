-- QuinList — Finanzas: beneficiario / pagador de cada movimiento (idempotente)
ALTER TABLE project_costs ADD COLUMN IF NOT EXISTS payee TEXT DEFAULT '';
ALTER TABLE project_costs ADD COLUMN IF NOT EXISTS payee_user_id TEXT;
CREATE INDEX IF NOT EXISTS idx_project_costs_project ON project_costs(project_id);

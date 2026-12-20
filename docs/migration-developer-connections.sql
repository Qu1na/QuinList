-- QuinList — canal de Slack visible, sin exponer el webhook en la interfaz
-- Idempotente. Ejecutar después de docs/migration-developer.sql

ALTER TABLE dev_teams
  ADD COLUMN IF NOT EXISTS slack_channel TEXT DEFAULT '';

COMMENT ON COLUMN dev_teams.slack_channel IS 'Nombre del canal de Slack autorizado, por ejemplo #desarrollo';

-- QuinList — Canales de chat por proyecto (tipo Slack). Idempotente.
CREATE TABLE IF NOT EXISTS project_chat_channels (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  is_private BOOLEAN NOT NULL DEFAULT FALSE,
  -- Miembros del canal privado (los administradores siempre pueden entrar).
  member_ids JSONB NOT NULL DEFAULT '[]',
  created_by TEXT REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_channels_project ON project_chat_channels(project_id);

-- NULL = #general
ALTER TABLE project_chat_messages ADD COLUMN IF NOT EXISTS channel_id TEXT;
CREATE INDEX IF NOT EXISTS idx_chat_messages_channel ON project_chat_messages(project_id, channel_id);

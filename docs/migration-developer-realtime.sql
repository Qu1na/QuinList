-- QuinList — Realtime de la vista de desarrollo
-- Reemplaza SCHEMA y PROJECT_ID con los de tu proyecto MatuDB.
-- SCHEMA: schema del proyecto (ej. proj_cbe0ab2a_dd02_43eb_a394_5224ba49460c)
-- PROJECT_ID: UUID del proyecto (ej. cbe0ab2a-dd02-43eb-a394-5224ba49460c)

SELECT matudb_enable_realtime('SCHEMA', 'dev_teams', 'PROJECT_ID'::uuid);
SELECT matudb_enable_realtime('SCHEMA', 'dev_cycles', 'PROJECT_ID'::uuid);
SELECT matudb_enable_realtime('SCHEMA', 'dev_projects', 'PROJECT_ID'::uuid);
SELECT matudb_enable_realtime('SCHEMA', 'dev_labels', 'PROJECT_ID'::uuid);
SELECT matudb_enable_realtime('SCHEMA', 'dev_issues', 'PROJECT_ID'::uuid);
SELECT matudb_enable_realtime('SCHEMA', 'dev_issue_comments', 'PROJECT_ID'::uuid);
SELECT matudb_enable_realtime('SCHEMA', 'dev_issue_activity', 'PROJECT_ID'::uuid);
SELECT matudb_enable_realtime('SCHEMA', 'dev_issue_relations', 'PROJECT_ID'::uuid);
SELECT matudb_enable_realtime('SCHEMA', 'dev_issue_links', 'PROJECT_ID'::uuid);

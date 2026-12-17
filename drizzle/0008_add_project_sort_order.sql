ALTER TABLE projects ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE projects SET sort_order = (
  SELECT rn FROM (
    SELECT id, ROW_NUMBER() OVER (ORDER BY updated_at DESC, id DESC) - 1 AS rn FROM projects
  ) WHERE id = projects.id
);

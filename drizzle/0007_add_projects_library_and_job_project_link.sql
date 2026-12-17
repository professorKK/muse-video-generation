CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  title_auto INTEGER NOT NULL DEFAULT 1,
  theme TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN project_id INTEGER;
--> statement-breakpoint
ALTER TABLE jobs ADD COLUMN project_title TEXT;

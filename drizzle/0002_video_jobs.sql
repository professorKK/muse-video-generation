DROP TABLE IF EXISTS entries;
--> statement-breakpoint
DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
CREATE TABLE jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prompt TEXT NOT NULL,
  ratio TEXT NOT NULL DEFAULT '16:9',
  duration_secs REAL NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'generating',
  result_blob_key TEXT,
  error TEXT,
  task_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

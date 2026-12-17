CREATE TABLE storyboard_frames (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shot_key TEXT NOT NULL UNIQUE,
  prompt TEXT NOT NULL,
  ratio TEXT NOT NULL DEFAULT '16:9',
  status TEXT NOT NULL DEFAULT 'generating',
  result_blob_key TEXT,
  error TEXT,
  task_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

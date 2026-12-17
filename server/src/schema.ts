import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

// 一次 AI 视频生成任务：提示词来自工作台当前完整提示词，成片存 blobs。
export const jobs = sqliteTable("jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  prompt: text("prompt").notNull(),
  ratio: text("ratio").notNull().default("16:9"),
  durationSecs: real("duration_secs").notNull().default(10),
  status: text("status", { enum: ["generating", "done", "failed"] })
    .notNull()
    .default("generating"),
  resultBlobKey: text("result_blob_key"),
  error: text("error"),
  taskId: text("task_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

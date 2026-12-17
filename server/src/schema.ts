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
  // 被选作 Demo 展示的那条成片（同时只一条）；Demo 记录受保护，不可删除。
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  // 本次生成自动带入的分镜图参考张数（0 = 没有分镜图，只传了文字）。
  storyboardRefCount: integer("storyboard_ref_count").notNull().default(0),
  error: text("error"),
  taskId: text("task_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// 一个镜头的 AI 分镜图：shot_key 由项目+镜头内容哈希生成，内容改了 key 就变；
// 图存 blobs，本地分镜预演用它做运镜。刷新重开仍在。
export const storyboardFrames = sqliteTable("storyboard_frames", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  shotKey: text("shot_key").notNull().unique(),
  prompt: text("prompt").notNull(),
  ratio: text("ratio").notNull().default("16:9"),
  status: text("status", { enum: ["generating", "done", "failed"] })
    .notNull()
    .default("generating"),
  resultBlobKey: text("result_blob_key"),
  // Demo 自带的分镜图（v1.7.1）：「带入视频」开关默认关；KK 自己重新生成
  // 后清掉标记，按自生成图默认开。迁移把已有的火车 Demo 图标上。
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  error: text("error"),
  taskId: text("task_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

// 多项目库（v1.9.0）：每个项目一行，data 是八步草稿 deck 的 JSON
// （{d, si, pi, step}，与本机缓存/JSON 文件同一格式）。title_auto 为真时
// 标题随主题自动更新；用户重命名后置假，不再被主题覆盖。
export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  titleAuto: integer("title_auto", { mode: "boolean" }).notNull().default(true),
  // 主题摘要（列表展示用，避免为取主题解析整份草稿 JSON）。
  theme: text("theme").notNull().default(""),
  // 顶栏项目卡片顺序（v1.10.0）：拖动排序后按 0,1,2… 重写，刷新保持；
  // 新建项目排到最后。自动保存/重命名不改顺序。
  sortOrder: integer("sort_order").notNull().default(0),
  data: text("data").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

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
  // 所属项目（v1.9.0）：旧成片/Demo 为 null（未归属）；删项目不删成片，
  // project_title 是生成时的项目名快照，项目删掉后仍能显示原归属。
  projectId: integer("project_id"),
  projectTitle: text("project_title"),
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

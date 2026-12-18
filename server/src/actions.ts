import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, count, desc, eq, inArray, lt, max, ne } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { privilegedContracts } from "@space/privileged";
import * as schema from "./schema";

const statusEnum = z.enum(["generating", "done", "failed"]);

const jobShape = z.object({
  id: z.number(),
  prompt: z.string(),
  ratio: z.string(),
  durationSecs: z.number(),
  status: statusEnum,
  resultUrl: z.string().nullable(),
  error: z.string().nullable(),
  isDemo: z.boolean(),
  storyboardRefCount: z.number(),
  // 所属项目（v1.9.0）：旧成片/Demo 为 null；项目已删时 projectDeleted
  // 为真、projectTitle 是生成时的项目名快照。
  projectId: z.number().nullable(),
  projectTitle: z.string().nullable(),
  projectDeleted: z.boolean(),
  created_at: z.string(),
});

type JobRow = typeof schema.jobs.$inferSelect;

async function safeBlobUrl(ctx: Ctx, key: string): Promise<string | null> {
  try {
    return await ctx.blobs.getUrl(key);
  } catch {
    return null;
  }
}

async function jobToShape(
  ctx: Ctx,
  row: JobRow,
  currentProjectTitle?: string | null,
): Promise<z.infer<typeof jobShape>> {
  return {
    id: row.id,
    prompt: row.prompt,
    ratio: row.ratio,
    durationSecs: row.durationSecs,
    status: row.status,
    resultUrl: row.resultBlobKey ? await safeBlobUrl(ctx, row.resultBlobKey) : null,
    error: row.error,
    isDemo: row.isDemo,
    storyboardRefCount: row.storyboardRefCount,
    projectId: row.projectId,
    // 项目还在就显示当前项目名（重命名跟随），删了显示生成时快照。
    projectTitle: currentProjectTitle ?? row.projectTitle,
    projectDeleted: row.projectId != null && currentProjectTitle == null,
    created_at: row.createdAt.toISOString(),
  };
}

// 成片连同所属项目当前名一起查（左连接 projects，项目删了标题为 null）。
async function jobsWithProject(ctx: Ctx, rows: JobRow[]) {
  const ids = [...new Set(rows.map((r) => r.projectId).filter((v): v is number => v != null))];
  const titles = new Map<number, string>();
  if (ids.length) {
    const db = ctx.db<typeof schema>();
    const found = await db
      .select({ id: schema.projects.id, title: schema.projects.title })
      .from(schema.projects)
      .where(inArray(schema.projects.id, ids));
    for (const f of found) titles.set(f.id, f.title);
  }
  return Promise.all(
    rows.map((row) =>
      jobToShape(ctx, row, row.projectId != null ? (titles.get(row.projectId) ?? null) : null),
    ),
  );
}


const frameShape = z.object({
  id: z.number(),
  shotKey: z.string(),
  ratio: z.string(),
  status: statusEnum,
  imageUrl: z.string().nullable(),
  // Demo 自带分镜图（带入视频默认关）；KK 自己生成的为 false（默认开）。
  isDemo: z.boolean(),
  error: z.string().nullable(),
  updated_at: z.string(),
});

type FrameRow = typeof schema.storyboardFrames.$inferSelect;
// 列表只查展示需要的列，不把 prompt 正文读进内存（v1.11.0）。
type FrameSummaryRow = Pick<
  FrameRow,
  "id" | "shotKey" | "ratio" | "status" | "resultBlobKey" | "isDemo" | "error" | "updatedAt"
>;
const frameSummaryCols = {
  id: schema.storyboardFrames.id,
  shotKey: schema.storyboardFrames.shotKey,
  ratio: schema.storyboardFrames.ratio,
  status: schema.storyboardFrames.status,
  resultBlobKey: schema.storyboardFrames.resultBlobKey,
  isDemo: schema.storyboardFrames.isDemo,
  error: schema.storyboardFrames.error,
  updatedAt: schema.storyboardFrames.updatedAt,
};

async function frameToShape(ctx: Ctx, row: FrameSummaryRow): Promise<z.infer<typeof frameShape>> {
  return {
    id: row.id,
    shotKey: row.shotKey,
    ratio: row.ratio,
    status: row.status,
    imageUrl: row.resultBlobKey ? await safeBlobUrl(ctx, row.resultBlobKey) : null,
    isDemo: row.isDemo,
    error: row.error,
    updated_at: row.updatedAt.toISOString(),
  };
}

const okResponse = z.object({ ok: z.literal(true) });

// 参考图副本回收（v1.11.0）：生成完成/失败后 refs/job-<id> 就没用了，
// 立刻删，不等删成片；删失败不影响成片本身。
async function cleanupRefFrames(ctx: Ctx, jobId: number): Promise<void> {
  await ctx
    .executePrivileged(privilegedContracts.removeReferenceFrames, {
      spaceDir: ctx.spaceDir,
      jobId,
    })
    .catch(() => undefined);
}

// 多项目库（v1.9.0）：data 是八步草稿 deck JSON（{d, si, pi, step}），
// 与本机缓存、JSON 打开/保存同一格式。服务端只做结构校验后原样存，
// 不改写用户草稿；校验不过如实报错，绝不存半成品。
const projectSummaryShape = z.object({
  id: z.number(),
  title: z.string(),
  titleAuto: z.boolean(),
  theme: z.string(),
  sortOrder: z.number(),
  created_at: z.string(),
  updated_at: z.string(),
});
type ProjectRow = typeof schema.projects.$inferSelect;
// 摘要列（不含 data 草稿正文）：列表/排序/重命名等只查这些（v1.11.0，
// 原先 listProjects 把全部草稿正文查出来再丢弃）。
type ProjectSummaryRow = Pick<
  ProjectRow,
  "id" | "title" | "titleAuto" | "theme" | "sortOrder" | "createdAt" | "updatedAt"
>;
const projectSummaryCols = {
  id: schema.projects.id,
  title: schema.projects.title,
  titleAuto: schema.projects.titleAuto,
  theme: schema.projects.theme,
  sortOrder: schema.projects.sortOrder,
  createdAt: schema.projects.createdAt,
  updatedAt: schema.projects.updatedAt,
};
function projectSummary(row: ProjectSummaryRow): z.infer<typeof projectSummaryShape> {
  return {
    id: row.id,
    title: row.title,
    titleAuto: row.titleAuto,
    theme: row.theme,
    sortOrder: row.sortOrder,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}
const deckData = z
  .string()
  .min(2)
  .max(12_000_000)
  .refine(
    (raw) => {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return false;
        const deck = parsed as { d?: unknown };
        if (!deck.d || typeof deck.d !== "object") return false;
        const d = deck.d as { version?: unknown; shots?: unknown; people?: unknown };
        return d.version === 1 && Array.isArray(d.shots) && d.shots.length > 0 && Array.isArray(d.people);
      } catch {
        return false;
      }
    },
    { message: "项目草稿格式不正确，没有保存" },
  );
const projectTitleInput = z.string().trim().min(1).max(80);

// AI 自动补全（v1.8.0，KK 要求）：用户用一段话说想法，AI 把八步流程
// 全部补全成现有字段结构，用户再在此基础上修改。结构化生成 + 字段校验，
// 校验不过如实报错，绝不把半成品填进工作台。
const aiText = (max = 800) => z.string().trim().min(1).max(max);
const aiProjectSchema = z.object({
  theme: aiText(1500),
  ratio: z.enum(["16:9", "9:16", "1:1", "4:3", "3:5", "5:3", "4:5", "3:4", "21:9"]),
  durationSecs: z.number().min(3).max(180),
  resolution: z.enum(["720P", "1080P", "2K", "4K"]),
  fps: z.union([
    z.literal(24),
    z.literal(25),
    z.literal(30),
    z.literal(50),
    z.literal(60),
  ]),
  // 画面风格
  style: aiText(200),
  color: aiText(),
  texture: aiText(),
  motion: aiText(),
  mood: aiText(),
  // 场景环境
  time: aiText(),
  place: aiText(),
  weather: aiText(),
  light: aiText(),
  front: aiText(),
  middle: aiText(),
  back: aiText(),
  layout: aiText(),
  world: aiText(),
  // 人物设定
  people: z
    .array(
      z.object({
        name: aiText(200),
        look: aiText(),
        clothes: aiText(),
        nature: aiText(),
        signature: aiText(),
      }),
    )
    .min(1)
    .max(12),
  consistency: aiText(1200),
  // 分镜脚本
  shots: z
    .array(
      z.object({
        title: aiText(100),
        len: z.number().min(0.5).max(60),
        size: z.enum(["大远景", "远景", "全景", "中远景", "中景", "中近景", "近景", "特写", "大特写"]),
        angle: z.enum(["平视", "仰视", "俯视", "鸟瞰", "侧视", "过肩", "背面", "第一人称"]),
        move: z.enum([
          "固定镜头",
          "缓慢推进",
          "缓慢拉远",
          "向右平移",
          "向左平移",
          "向上摇镜",
          "向下摇镜",
          "跟随拍摄",
          "环绕运镜",
          "手持镜头",
        ]),
        action: aiText(1500),
        face: aiText(),
        change: aiText(),
        lines: aiText(1200),
        cut: z.enum(["直接切换", "淡入淡出", "叠化", "跟随转场", "匹配剪辑", "一镜到底", "黑场收尾"]),
        note: aiText(),
      }),
    )
    .min(2)
    .max(12),
  // 声音设计
  voice: aiText(),
  narration: aiText(),
  ambient: aiText(),
  sound: aiText(),
  music: aiText(),
  space: aiText(),
  sync: aiText(),
  // 负向提示词（只能从工作台现有清单里选）
  exclude: z
    .array(
      z.enum([
        "人物外貌变化",
        "服装变化",
        "人物数量变化",
        "多余肢体",
        "面部变形",
        "手指畸形",
        "画面闪烁",
        "画质模糊",
        "过度曝光",
        "过度运动模糊",
        "动作僵硬",
        "物体变形",
        "镜头跳切",
        "镜头剧烈抖动",
        "场景突变",
        "道具凭空消失",
        "背景穿帮",
        "字幕",
        "水印",
        "文字说明",
        "多余对白",
        "背景音乐",
        "无关音效",
      ]),
    )
    .min(3)
    .max(23),
  avoid: aiText(1200),
  // 核心创意
  message: aiText(),
  feeling: aiText(),
  conflict: aiText(),
  purpose: aiText(1200),
  ending: aiText(),
});

// 把各镜头时长等比缩放到总时长，0.1 秒取整，保证时间段连续不重叠、
// 总和与 durationSecs 严格相等（模型算术差一点也不把错时间填给用户）。
function fitShotLengths(lens: number[], totalSecs: number): number[] {
  const units = Math.round(totalSecs * 10);
  const rawSum = lens.reduce((a, b) => a + b, 0) || 1;
  const exact = lens.map((l) => (l / rawSum) * units);
  const fitted = exact.map((u) => Math.max(5, Math.floor(u)));
  let diff = units - fitted.reduce((a, b) => a + b, 0);
  const byFrac = exact
    .map((u, i) => ({ i, frac: u - Math.floor(u) }))
    .sort((a, b) => b.frac - a.frac);
  let k = 0;
  while (diff > 0 && byFrac.length) {
    const idx = byFrac[k % byFrac.length]?.i ?? 0;
    fitted[idx] = (fitted[idx] ?? 5) + 1;
    diff -= 1;
    k += 1;
  }
  while (diff < 0) {
    const idx = fitted.indexOf(Math.max(...fitted));
    if ((fitted[idx] ?? 5) <= 5) break;
    fitted[idx] = (fitted[idx] ?? 5) - 1;
    diff += 1;
  }
  return fitted.map((u) => u / 10);
}

export const Actions = {
  listJobs: defineAction({
    description:
      "Lists AI video generation jobs newest first with cursor pagination (pass the previous nextCursor as cursor to load older films), each with its owning project.",
    request: z.object({
      limit: z.number().int().positive().max(50).default(10),
      cursor: z.number().int().positive().optional(),
    }),
    response: z.object({
      jobs: z.array(jobShape),
      hasMore: z.boolean(),
      nextCursor: z.number().nullable(),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const base = db.select().from(schema.jobs);
      const rows = await (args.cursor
        ? base.where(lt(schema.jobs.id, args.cursor))
        : base
      )
        .orderBy(desc(schema.jobs.id))
        .limit(args.limit + 1);
      const page = rows.slice(0, args.limit);
      const totals = await db.select({ n: count() }).from(schema.jobs);
      return {
        jobs: await jobsWithProject(ctx, page),
        hasMore: rows.length > args.limit,
        nextCursor: page.length ? (page[page.length - 1]?.id ?? null) : null,
        total: totals[0]?.n ?? page.length,
      };
    },
  }),

  getDemoJob: defineAction({
    description:
      "Returns the pinned Demo film on its own, so it always shows no matter how many newer films exist.",
    request: z.object({}),
    response: z.object({ job: jobShape.nullable() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.jobs)
        .where(eq(schema.jobs.isDemo, true))
        .orderBy(desc(schema.jobs.id))
        .limit(1);
      const row = rows[0];
      if (!row) return { job: null };
      const shaped = await jobsWithProject(ctx, [row]);
      return { job: shaped[0] ?? null };
    },
  }),

  generateVideo: defineAction({
    description:
      "Creates a video generation job from the storyboard workspace's current prompt, automatically attaching any existing storyboard frames as reference images, and spawns a background agent task that generates the video with Muse and calls back completeVideoJob.",
    privileged: [
      privilegedContracts.writeReferenceFrames,
      privilegedContracts.removeReferenceFrames,
    ],
    request: z.object({
      prompt: z.string().trim().min(1).max(20000),
      // 所属项目（v1.9.0）：当前项目 id + 名字快照（重试旧成片时传原归属）。
      projectId: z.number().int().positive().nullable().default(null),
      projectTitle: z.string().trim().max(80).nullable().default(null),
      ratio: z.string().trim().min(1).max(20).default("16:9"),
      durationSecs: z.number().min(1).max(120).default(10),
      // 自动规则（无开关）：已有分镜图时客户端把当前分镜图一并提交，
      // 服务端落盘后随后台任务交给视频工具当参考；没有分镜图时为空数组，只传文字。
      storyboardRefs: z
        .array(
          z.object({
            shotIndex: z.number().int().min(0).max(63),
            title: z.string().max(200).default(""),
            mimeType: z.enum(["image/webp", "image/png", "image/jpeg", "image/gif"]),
            dataBase64: z.string().min(1).max(6_000_000),
          }),
        )
        .max(12)
        .default([]),
    }),
    response: z.object({ job: jobShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const refs = [...args.storyboardRefs]
        .sort((a, b) => a.shotIndex - b.shotIndex)
        .filter((r, i, all) => all.findIndex((x) => x.shotIndex === r.shotIndex) === i);
      // 项目还在就以库里当前名为快照；项目已删（重试旧成片）保留传入的
      // 原归属 id 与名字快照，成片列表显示「原项目（已删除）」。
      let projectTitleSnapshot = args.projectTitle;
      if (args.projectId != null) {
        const found = await db
          .select({ title: schema.projects.title })
          .from(schema.projects)
          .where(eq(schema.projects.id, args.projectId));
        if (found[0]) projectTitleSnapshot = found[0].title;
      }
      const inserted = await db
        .insert(schema.jobs)
        .values({
          prompt: args.prompt,
          ratio: args.ratio,
          durationSecs: args.durationSecs,
          status: "generating",
          storyboardRefCount: refs.length,
          projectId: args.projectId,
          projectTitle: projectTitleSnapshot,
        })
        .returning();
      const job = inserted[0];
      if (!job) throw new Error("创建生成任务失败，请重试");

      // 有分镜图就先落盘成后台任务能读的本地文件；落盘失败如实标失败，
      // 绝不退回纯文字生成假装带了图。
      let refPaths: { shotIndex: number; path: string }[] = [];
      if (refs.length) {
        try {
          const written = await ctx.executePrivileged(privilegedContracts.writeReferenceFrames, {
            spaceDir: ctx.spaceDir,
            jobId: job.id,
            frames: refs.map((r) => ({
              shotIndex: r.shotIndex,
              mimeType: r.mimeType,
              dataBase64: r.dataBase64,
            })),
          });
          refPaths = written.paths;
          if (refPaths.length !== refs.length) throw new Error("分镜图落盘张数不对");
        } catch (e) {
          await db
            .update(schema.jobs)
            .set({
              status: "failed",
              error: `分镜图参考没能准备好，本次没有生成：${e instanceof Error ? e.message : "未知错误"}`,
              updatedAt: new Date(),
            })
            .where(eq(schema.jobs.id, job.id));
          await cleanupRefFrames(ctx, job.id);
          const fresh = await db.select().from(schema.jobs).where(eq(schema.jobs.id, job.id));
          ctx.invalidateQueries();
          return { job: await jobToShape(ctx, fresh[0] ?? job, projectTitleSnapshot) };
        }
      }

      const secs = Math.round(args.durationSecs);
      const refLines = refPaths.map((p) => {
        const ref = refs.find((r) => r.shotIndex === p.shotIndex);
        return `- 镜头 ${String(p.shotIndex + 1).padStart(2, "0")}${ref?.title ? `「${ref.title}」` : ""}：${p.path}`;
      });
      const message = [
        `请生成一条视频，并把结果回存到「Muse视频生成」空间（slug: museshi-pin-sheng-cheng）的第 ${job.id} 号生成任务。`,
        `用 media.generate_video 生成，提示词原样使用下面这段工作台提示词，不要改写、不要删减分镜：`,
        `---提示词开始---\n${args.prompt}\n---提示词结束---`,
        `画幅比例：${args.ratio}，务必按这个比例生成。时长约 ${secs} 秒；若生成工具单条上限低于 ${secs} 秒，就按上限生成并把分镜节奏等比压缩，不要丢镜头。`,
        ...(refPaths.length
          ? [
              `本次带了 ${refPaths.length} 张分镜图参考（已有分镜图自动带入）。调用 media.generate_video 时，把下面这些文件按所列顺序放进 files 参数，它们依次对应各镜头，用作对应镜头的参考图/首帧参考：每个镜头的构图、主体位置和色调尽量贴合对应分镜图，镜头之间按文字分镜的时间段过渡：`,
              ...refLines,
              `如果 media.generate_video 不接受参考图文件、或张数超出它的上限，不要退回纯文字生成假装带了图：直接调用 failVideoJob 如实说明原因。`,
            ]
          : [`本次没有分镜图，只按上面的文字提示词生成，不要自己另找参考图。`]),
        `你最多可以生成 1 条视频，不要多生成。`,
        `生成成功后，调用该空间的 completeVideoJob 动作回存：参数 jobId = ${job.id}，mimeType = "video/mp4"，dataBase64 字段传 {"$file": "<生成的视频文件本地路径>"}。`,
        `如果生成失败（包括视频额度耗尽、被限流），调用 failVideoJob 动作：参数 jobId = ${job.id}，error 用中文写清真实失败原因；额度类错误把重置时间也写上。不要假装成功，不要拿本地预演或旧视频充数。`,
      ].join("\n");
      const spawned = await ctx.agent.spawnTask(message, {
        expectsAction: "completeVideoJob",
        dedupeKey: `muse-video-job-${job.id}`,
      });
      if (spawned.ok) {
        await db
          .update(schema.jobs)
          .set({ taskId: spawned.taskId, updatedAt: new Date() })
          .where(eq(schema.jobs.id, job.id));
      } else {
        await db
          .update(schema.jobs)
          .set({
            status: "failed",
            error: spawned.error || "视频生成任务没能启动，请稍后再试",
            updatedAt: new Date(),
          })
          .where(eq(schema.jobs.id, job.id));
        if (refPaths.length) await cleanupRefFrames(ctx, job.id);
      }

      const fresh = await db.select().from(schema.jobs).where(eq(schema.jobs.id, job.id));
      ctx.invalidateQueries();
      return { job: await jobToShape(ctx, fresh[0] ?? job, projectTitleSnapshot) };
    },
  }),

  completeVideoJob: defineAction({
    description:
      "Callback for the background video-generation task: stores the finished video file on its job and marks it done.",
    privileged: [privilegedContracts.removeReferenceFrames],
    request: z.object({
      jobId: z.number().int().positive(),
      // 上限约 105MB 文件（v1.11.0）：防异常大文件整份进内存。
      dataBase64: z.string().min(1).max(140_000_000),
      mimeType: z.string().min(1).max(100).default("video/mp4"),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0) throw new Error("视频文件是空的");
      if (bytes.length > 110_000_000) throw new Error("视频文件太大了，没有回存");
      const key = `results/${args.jobId}-${crypto.randomUUID()}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.jobs)
        .set({ status: "done", resultBlobKey: key, error: null, updatedAt: new Date() })
        .where(eq(schema.jobs.id, args.jobId));
      await cleanupRefFrames(ctx, args.jobId);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  failVideoJob: defineAction({
    description:
      "Callback for the background video-generation task: marks its job failed with the given reason.",
    privileged: [privilegedContracts.removeReferenceFrames],
    request: z.object({
      jobId: z.number().int().positive(),
      error: z.string().min(1).max(1000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.jobs)
        .set({ status: "failed", error: args.error, updatedAt: new Date() })
        .where(eq(schema.jobs.id, args.jobId));
      await cleanupRefFrames(ctx, args.jobId);
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  pinDemo: defineAction({
    description:
      "Pins one finished generation job as the Demo shown at the top of the AI results panel; the pinned record is protected from deletion. Idempotent.",
    request: z.object({ jobId: z.number().int().positive() }),
    response: z.object({ ok: z.boolean(), jobId: z.number().nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.jobs).where(eq(schema.jobs.id, args.jobId));
      const row = rows[0];
      if (!row || row.status !== "done" || !row.resultBlobKey) {
        return { ok: false, jobId: null };
      }
      await db.update(schema.jobs).set({ isDemo: false });
      await db
        .update(schema.jobs)
        .set({ isDemo: true, updatedAt: new Date() })
        .where(eq(schema.jobs.id, args.jobId));
      ctx.invalidateQueries();
      return { ok: true, jobId: args.jobId };
    },
  }),

  deleteJob: defineAction({
    description: "Deletes one generation job record and its stored video file.",
    privileged: [privilegedContracts.removeReferenceFrames],
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.jobs).where(eq(schema.jobs.id, args.id));
      const row = rows[0];
      if (row?.isDemo) throw new Error("这条成片是 Demo 展示，不能删除");
      if (row?.resultBlobKey) {
        await ctx.blobs.delete(row.resultBlobKey).catch(() => undefined);
      }
      if (row && row.storyboardRefCount > 0) {
        await ctx
          .executePrivileged(privilegedContracts.removeReferenceFrames, {
            spaceDir: ctx.spaceDir,
            jobId: args.id,
          })
          .catch(() => undefined);
      }
      await db.delete(schema.jobs).where(eq(schema.jobs.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),
  listStoryboard: defineAction({
    description:
      "Lists AI storyboard frames for the given shot keys, with playable image URLs and real generation status.",
    request: z.object({
      shotKeys: z.array(z.string().min(1).max(200)).max(64).default([]),
    }),
    response: z.object({ frames: z.array(frameShape) }),
    async handler(ctx, args) {
      if (!args.shotKeys.length) return { frames: [] };
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select(frameSummaryCols)
        .from(schema.storyboardFrames)
        .where(inArray(schema.storyboardFrames.shotKey, args.shotKeys));
      return { frames: await Promise.all(rows.map((row) => frameToShape(ctx, row))) };
    },
  }),

  generateStoryboard: defineAction({
    description:
      "Generates one AI storyboard image per requested shot from its storyboard script and stores each as that shot's reference frame for the local preview; status is tracked per frame.",
    request: z.object({
      frames: z
        .array(
          z.object({
            shotKey: z.string().min(1).max(200),
            title: z.string().max(200).default(""),
            prompt: z.string().trim().min(1).max(8000),
            ratio: z.string().trim().min(1).max(20).default("16:9"),
          }),
        )
        .min(1)
        .max(24),
    }),
    response: z.object({ frames: z.array(frameShape) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows: FrameSummaryRow[] = [];
      for (const f of args.frames) {
        const existing = await db
          .select({
            id: schema.storyboardFrames.id,
            resultBlobKey: schema.storyboardFrames.resultBlobKey,
          })
          .from(schema.storyboardFrames)
          .where(eq(schema.storyboardFrames.shotKey, f.shotKey));
        const old = existing[0];
        if (old) {
          if (old.resultBlobKey) {
            await ctx.blobs.delete(old.resultBlobKey).catch(() => undefined);
          }
          const updated = await db
            .update(schema.storyboardFrames)
            .set({
              prompt: f.prompt,
              ratio: f.ratio,
              status: "generating",
              resultBlobKey: null,
              // KK 自己重新生成的不再是 Demo 图，带入视频按自生成图默认开。
              isDemo: false,
              error: null,
              updatedAt: new Date(),
            })
            .where(eq(schema.storyboardFrames.id, old.id))
            .returning(frameSummaryCols);
          if (updated[0]) rows.push(updated[0]);
        } else {
          const inserted = await db
            .insert(schema.storyboardFrames)
            .values({ shotKey: f.shotKey, prompt: f.prompt, ratio: f.ratio, status: "generating" })
            .returning(frameSummaryCols);
          if (inserted[0]) rows.push(inserted[0]);
        }
      }
      if (!rows.length) throw new Error("创建分镜图任务失败，请重试");

      // 孤儿分镜图回收（v1.11.0）：改镜头内容会产生新 shot_key，旧帧变孤儿
      // 无人清理。非 Demo、非生成中的帧只保留最近 200 张，更旧的连图一起删；
      // Demo 图和正在生成的永不动，当前项目刚生成的也在保留内。
      try {
        const keep = await db
          .select({
            id: schema.storyboardFrames.id,
            resultBlobKey: schema.storyboardFrames.resultBlobKey,
          })
          .from(schema.storyboardFrames)
          .where(
            and(
              eq(schema.storyboardFrames.isDemo, false),
              ne(schema.storyboardFrames.status, "generating"),
            ),
          )
          .orderBy(desc(schema.storyboardFrames.updatedAt), desc(schema.storyboardFrames.id));
        const excess = keep.slice(200);
        if (excess.length) {
          for (const old of excess) {
            if (old.resultBlobKey) {
              await ctx.blobs.delete(old.resultBlobKey).catch(() => undefined);
            }
          }
          await db
            .delete(schema.storyboardFrames)
            .where(inArray(schema.storyboardFrames.id, excess.map((r) => r.id)));
        }
      } catch {
        // 回收失败不影响本次生成，下次再清。
      }

      const list = rows
        .map((row, i) => {
          const f = args.frames[i];
          return [
            `【分镜图 ${i + 1}/${rows.length}】frameId = ${row.id}，画幅比例 ${row.ratio}${f?.title ? `，镜头名「${f.title}」` : ""}`,
            `提示词原样使用，不要改写：`,
            f?.prompt ?? "",
          ].join("\n");
        })
        .join("\n\n");
      const message = [
        `请为「Muse视频生成」空间（slug: museshi-pin-sheng-cheng）生成 ${rows.length} 张分镜图，一张对应一个镜头，并逐张回存。`,
        `每张用 media.image_gen 生成，size 按画幅比例选（例如 3:5 用 960x1600，9:16 用 900x1600，16:9 用 1600x900，1:1 用 1280x1280），提示词原样使用下面给定的，不要改写、不要加文字水印。`,
        `每生成完一张，立刻调用该空间的 completeStoryboardFrame 动作回存：参数 frameId = 对应编号，mimeType 按实际文件（一般 "image/webp"），dataBase64 字段传 {"$file": "<生成的图片文件本地路径>"}。不要等全部生成完再一起回存。`,
        `某一张生成失败（包括额度耗尽、被限流），调用 failStoryboardFrame 动作：参数 frameId = 对应编号，error 用中文写清真实失败原因；额度类错误把重置时间也写上。然后继续生成其余的。不要假装成功，不要拿别的图片充数。`,
        `最多生成 ${rows.length} 张图片，不要多生成。`,
        ``,
        list,
      ].join("\n");
      const spawned = await ctx.agent.spawnTask(message, {
        expectsAction: "completeStoryboardFrame",
        dedupeKey: `muse-storyboard-${rows.map((r) => r.id).join("-")}-${crypto.randomUUID()}`,
      });
      if (spawned.ok) {
        for (const row of rows) {
          await db
            .update(schema.storyboardFrames)
            .set({ taskId: spawned.taskId, updatedAt: new Date() })
            .where(eq(schema.storyboardFrames.id, row.id));
        }
      } else {
        for (const row of rows) {
          await db
            .update(schema.storyboardFrames)
            .set({
              status: "failed",
              error: spawned.error || "分镜图生成任务没能启动，请稍后再试",
              updatedAt: new Date(),
            })
            .where(eq(schema.storyboardFrames.id, row.id));
        }
      }
      const fresh = await db
        .select(frameSummaryCols)
        .from(schema.storyboardFrames)
        .where(inArray(schema.storyboardFrames.id, rows.map((r) => r.id)));
      ctx.invalidateQueries();
      return { frames: await Promise.all(fresh.map((row) => frameToShape(ctx, row))) };
    },
  }),

  completeStoryboardFrame: defineAction({
    description:
      "Callback for the background storyboard task: stores the finished storyboard image on its frame and marks it done.",
    request: z.object({
      frameId: z.number().int().positive(),
      // 上限约 15MB 文件（v1.11.0）。
      dataBase64: z.string().min(1).max(20_000_000),
      mimeType: z.string().min(1).max(100).default("image/webp"),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0) throw new Error("分镜图文件是空的");
      if (bytes.length > 16_000_000) throw new Error("分镜图文件太大了，没有回存");
      const key = `storyboard/${args.frameId}-${crypto.randomUUID()}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.storyboardFrames)
        .set({ status: "done", resultBlobKey: key, error: null, updatedAt: new Date() })
        .where(eq(schema.storyboardFrames.id, args.frameId));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  failStoryboardFrame: defineAction({
    description:
      "Callback for the background storyboard task: marks its frame failed with the given reason.",
    request: z.object({
      frameId: z.number().int().positive(),
      error: z.string().min(1).max(1000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.storyboardFrames)
        .set({ status: "failed", error: args.error, updatedAt: new Date() })
        .where(eq(schema.storyboardFrames.id, args.frameId));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  // 项目导入还原分镜图（v1.12.0，KK 要求导入后完整还原成一个项目）：
  // 导出文件里带的已生成分镜图按 shot_key 回存 blobs，导入的项目打开
  // 就能看到分镜图、生成视频也能自动带入。已有同 key 的完成图不覆盖
  // （内容哈希相同即同一镜头），生成中/失败的旧帧才替换。
  restoreStoryboardFrames: defineAction({
    description:
      "Restores storyboard frame images carried inside an imported project file, keyed by shot key, so the imported project shows its storyboard images again; existing finished frames for the same shot are kept.",
    request: z.object({
      frames: z
        .array(
          z.object({
            shotKey: z.string().min(1).max(200),
            title: z.string().max(200).default(""),
            ratio: z.string().trim().min(1).max(20).default("16:9"),
            isDemo: z.boolean().default(false),
            mimeType: z.enum(["image/webp", "image/png", "image/jpeg", "image/gif"]),
            dataBase64: z.string().min(1).max(16_000_000),
          }),
        )
        .min(1)
        .max(24),
    }),
    response: z.object({ restored: z.number(), kept: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      let restored = 0;
      let kept = 0;
      for (const f of args.frames) {
        const bytes = Buffer.from(f.dataBase64, "base64");
        if (bytes.length === 0 || bytes.length > 12_000_000) {
          throw new Error(`镜头「${f.title || f.shotKey}」的分镜图文件不对，没有还原`);
        }
        const existing = await db
          .select({
            id: schema.storyboardFrames.id,
            status: schema.storyboardFrames.status,
            resultBlobKey: schema.storyboardFrames.resultBlobKey,
          })
          .from(schema.storyboardFrames)
          .where(eq(schema.storyboardFrames.shotKey, f.shotKey));
        const old = existing[0];
        if (old?.status === "done" && old.resultBlobKey) {
          kept += 1;
          continue;
        }
        const key = `storyboard/${f.shotKey}-${crypto.randomUUID()}`;
        await ctx.blobs.put(key, bytes, { contentType: f.mimeType });
        if (old) {
          if (old.resultBlobKey) {
            await ctx.blobs.delete(old.resultBlobKey).catch(() => undefined);
          }
          await db
            .update(schema.storyboardFrames)
            .set({
              prompt: `导入项目时还原的分镜图${f.title ? `（镜头「${f.title}」）` : ""}`,
              ratio: f.ratio,
              status: "done",
              resultBlobKey: key,
              isDemo: f.isDemo,
              error: null,
              updatedAt: new Date(),
            })
            .where(eq(schema.storyboardFrames.id, old.id));
        } else {
          await db.insert(schema.storyboardFrames).values({
            shotKey: f.shotKey,
            prompt: `导入项目时还原的分镜图${f.title ? `（镜头「${f.title}」）` : ""}`,
            ratio: f.ratio,
            status: "done",
            resultBlobKey: key,
            isDemo: f.isDemo,
          });
        }
        restored += 1;
      }
      ctx.invalidateQueries();
      return { restored, kept };
    },
  }),

  // 多项目库（v1.9.0，KK 要求真正的多项目库）：八步草稿存服务端，
  // 顶栏列表新建/切换/重命名/删除；删项目只删草稿，不动成片。
  listProjects: defineAction({
    description: "Lists saved storyboard projects in top-bar card order (drag-to-reorder order; summaries only, no draft bodies).",
    request: z.object({}),
    response: z.object({ projects: z.array(projectSummaryShape) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select(projectSummaryCols)
        .from(schema.projects)
        .orderBy(asc(schema.projects.sortOrder), desc(schema.projects.updatedAt), asc(schema.projects.id));
      return { projects: rows.map(projectSummary) };
    },
  }),

  getProject: defineAction({
    description: "Returns one saved project's full eight-step draft JSON for opening it in the workspace.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({
      project: projectSummaryShape.extend({ data: z.string() }).nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.id, args.id));
      const row = rows[0];
      return { project: row ? { ...projectSummary(row), data: row.data } : null };
    },
  }),

  createProject: defineAction({
    description: "Creates a new saved storyboard project from a draft JSON (also used to migrate the pre-library local draft as the first project).",
    request: z.object({
      title: projectTitleInput,
      titleAuto: z.boolean().default(true),
      theme: z.string().max(500).default(""),
      data: deckData,
      // 首次迁移本机草稿时为真：两个标签页/设备同时首次打开、草稿
      // 完全相同时只建一个项目；草稿不同则各建一个，不丢任何一份。
      onlyIfEmpty: z.boolean().default(false),
    }),
    response: z.object({ project: projectSummaryShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (args.onlyIfEmpty) {
        // 数据库内比对草稿是否相同，只回摘要列，不把全部正文读进内存。
        const same = await db
          .select(projectSummaryCols)
          .from(schema.projects)
          .where(eq(schema.projects.data, args.data))
          .limit(1);
        if (same[0]) return { project: projectSummary(same[0]) };
      }
      // 新项目卡片排到最后（像浏览器新标签）；当前项目始终在顶栏露出。
      const top = await db
        .select({ m: max(schema.projects.sortOrder) })
        .from(schema.projects);
      const inserted = await db
        .insert(schema.projects)
        .values({
          title: args.title,
          titleAuto: args.titleAuto,
          theme: args.theme.slice(0, 500),
          sortOrder: (top[0]?.m ?? -1) + 1,
          data: args.data,
        })
        .returning(projectSummaryCols);
      const row = inserted[0];
      if (!row) throw new Error("创建项目失败，请重试");
      ctx.invalidateQueries();
      return { project: projectSummary(row) };
    },
  }),

  saveProject: defineAction({
    description: "Auto-saves the current project's eight-step draft JSON (debounced by the client); title only updates for auto-titled projects.",
    request: z.object({
      id: z.number().int().positive(),
      title: projectTitleInput.optional(),
      theme: z.string().max(500).default(""),
      data: deckData,
    }),
    response: z.object({ project: projectSummaryShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({ id: schema.projects.id, titleAuto: schema.projects.titleAuto })
        .from(schema.projects)
        .where(eq(schema.projects.id, args.id));
      const row = rows[0];
      if (!row) throw new Error("这个项目已经不在项目库里了，草稿还保存在本机");
      const updated = await db
        .update(schema.projects)
        .set({
          // 手动重命名过的标题不被自动保存覆盖。
          ...(args.title && row.titleAuto ? { title: args.title } : {}),
          theme: args.theme.slice(0, 500),
          data: args.data,
          updatedAt: new Date(),
        })
        .where(eq(schema.projects.id, args.id))
        .returning(projectSummaryCols);
      const fresh = updated[0];
      if (!fresh) throw new Error("这个项目已经不在项目库里了，草稿还保存在本机");
      ctx.invalidateQueries();
      return { project: projectSummary(fresh) };
    },
  }),

  renameProject: defineAction({
    description: "Renames a saved project; the new name is kept and no longer follows theme edits.",
    request: z.object({
      id: z.number().int().positive(),
      title: projectTitleInput,
    }),
    response: z.object({ project: projectSummaryShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const updated = await db
        .update(schema.projects)
        .set({ title: args.title, titleAuto: false, updatedAt: new Date() })
        .where(eq(schema.projects.id, args.id))
        .returning(projectSummaryCols);
      const row = updated[0];
      if (!row) throw new Error("这个项目已经不在项目库里了");
      ctx.invalidateQueries();
      return { project: projectSummary(row) };
    },
  }),

  deleteProject: defineAction({
    description: "Deletes one saved project's draft only; its generated films are kept and keep showing the former project name.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.projects).where(eq(schema.projects.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  reorderProjects: defineAction({
    description:
      "Persists the top-bar project card order after drag-to-reorder: pass every project id in the new order.",
    request: z.object({
      ids: z.array(z.number().int().positive()).min(1).max(500),
    }),
    response: z.object({ projects: z.array(projectSummaryShape) }),
    async handler(ctx, args) {
      if (new Set(args.ids).size !== args.ids.length) {
        throw new Error("项目顺序里有重复，没有保存排序");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ id: schema.projects.id })
        .from(schema.projects);
      const existingIds = new Set(existing.map((r) => r.id));
      if (
        existingIds.size !== args.ids.length ||
        args.ids.some((id) => !existingIds.has(id))
      ) {
        throw new Error("项目列表已变化，刷新后再拖动排序");
      }
      // 一批原子写入（v1.11.0）：不再逐行顺序 update，中途失败不会留半套顺序。
      const statements: BatchItem<"sqlite">[] = args.ids.map((id, i) =>
        db
          .update(schema.projects)
          .set({ sortOrder: i })
          .where(eq(schema.projects.id, id)),
      );
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      const rows = await db
        .select(projectSummaryCols)
        .from(schema.projects)
        .orderBy(asc(schema.projects.sortOrder), asc(schema.projects.id));
      ctx.invalidateQueries();
      return { projects: rows.map(projectSummary) };
    },
  }),

  aiFillProject: defineAction({
    description:
      "AI auto-fill: turns the user's one-paragraph idea into a complete eight-step storyboard project (basic params, style, environment, characters, shots, sound, negatives, core idea) in the workspace's existing field structure, validated before returning.",
    request: z.object({
      idea: z.string().trim().min(1).max(2000),
      // 当前工作台设置：想法里没提到的比例/时长/分辨率/帧率沿用这些。
      ratio: z.string().trim().min(1).max(20).default("16:9"),
      durationSecs: z.number().min(3).max(180).default(20),
      resolution: z.string().trim().min(1).max(20).default("1080P"),
      fps: z.number().int().min(1).max(240).default(30),
    }),
    response: z.object({ project: aiProjectSchema }),
    async handler(ctx, args) {
      const prompt = [
        `你是影视分镜提示词工作台的编剧助手。用户用一段话说了他想拍的视频，请把整个八步流程补全成一份完整、可直接拿去生成视频的分镜方案。用户擅长修改、不擅长从零写，所以每一项都要写具体、写满，不要留空，不要写「待定」「可选」「视情况」。`,
        ``,
        `用户的想法（原样，核心创意必须保留，不要换成别的故事）：`,
        `「${args.idea}」`,
        ``,
        `当前工作台设置：画幅比例 ${args.ratio}，总时长约 ${args.durationSecs} 秒，分辨率 ${args.resolution}，帧率 ${args.fps} FPS。想法里明确提到的比例、时长、风格、人物数量、对白台词、结尾等必须照办；没提到的沿用当前设置，并按故事需要合理创作补全。`,
        ``,
        `补全要求：`,
        `1. theme（视频主题）：一到三句话讲清这个故事拍什么、怎么发展、怎么收尾，保留用户原意的核心。`,
        `2. 画面风格 style/color/texture/motion/mood：给出明确的艺术风格、色彩、质感、动态节奏与氛围，写成能指导画面的具体描述，不要只写一个词。`,
        `3. 场景环境 time/place/weather/light/front/middle/back/layout/world：时间、地点、天气、光照、前景、中景、远景、空间布局、环境动态全部写清，空间关系要能画出来。`,
        `4. 人物设定 people：想法里有几个人物就逐个写（name/look/clothes/nature/signature，外貌服装要具体到发型、衣着、配饰，方便跨镜头保持一致）；纯风景或纯产品、没有人物时，people 给一条 name 以「视觉主体：」开头的条目，描述画面主体。consistency 写明跨镜头一致性要求（人物数量、外貌、服装、道具、场景等不许变）。`,
        `5. 分镜脚本 shots：按总时长 durationSecs 拆成 2–12 个镜头，每个镜头 len 是秒数、所有 len 之和必须等于 durationSecs，时间段首尾相接、连续不重叠；重要段落多给时间、过渡段落少给，不要平均切。每个镜头写清 title、size、angle、move、action（谁在做什么、动作先后与速度，写具体可拍）、face（表情情绪；无人物时写情绪如何由画面传递）、change（环境变化）、lines（这一镜头里的对白原文与音效，写明在镜头内什么时刻出现；无对白就写音效）、cut、note（构图/焦距/运镜速度等其他要求）。`,
        `6. 声音设计 voice/narration/ambient/sound/music/space/sync：人物声音、旁白、环境音、动作音效、背景音乐、声音空间、音画同步全部写清；没有对白或旁白时也要明确写「无人物对白」之类，不要留空。`,
        `7. 负向提示词 exclude 从给定清单里挑最相关的几项，avoid 补一句针对这个故事的额外限制。负向不要与正向自相矛盾（比如正向要背景音乐，负向就不能选「背景音乐」）。`,
        `8. 核心创意 message/feeling/conflict/purpose/ending：故事主题、情绪基调、剧情冲突、核心表达、结尾寓意，结尾要回应开头。`,
        `9. 全部字段互相自洽：风格、场景、人物、镜头、声音、负向、创意讲的是同一个故事，人物外貌服装在各镜头里一致，时间点（第几秒发生什么）在镜头、声音、创意里对得上。`,
        `10. 除非用户的想法明确要求画面里出现文字，否则不要设计字幕、标志、水印或画面文字。`,
        `用中文填写所有文本字段。`,
      ].join("\n");
      let project: z.infer<typeof aiProjectSchema>;
      try {
        project = await ctx.inference.complete(prompt, {
          schema: aiProjectSchema,
          timeout_secs: 120,
        });
      } catch (e) {
        // 结构校验失败、超时、额度等问题都如实报，不填半成品。
        throw new Error(
          `AI 自动补全失败：${e instanceof Error ? e.message : "未知错误"}。当前草稿没有改动，可以再试一次。`,
        );
      }
      const fitted = fitShotLengths(
        project.shots.map((s) => s.len),
        project.durationSecs,
      );
      return {
        project: {
          ...project,
          exclude: [...new Set(project.exclude)],
          shots: project.shots.map((s, i) => ({ ...s, len: fitted[i] ?? s.len })),
        },
      };
    },
  }),

} satisfies ActionsModule;

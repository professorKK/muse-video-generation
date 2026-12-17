import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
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

async function jobToShape(ctx: Ctx, row: JobRow): Promise<z.infer<typeof jobShape>> {
  return {
    id: row.id,
    prompt: row.prompt,
    ratio: row.ratio,
    durationSecs: row.durationSecs,
    status: row.status,
    resultUrl: row.resultBlobKey ? await safeBlobUrl(ctx, row.resultBlobKey) : null,
    error: row.error,
    created_at: row.createdAt.toISOString(),
  };
}

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  listJobs: defineAction({
    description: "Lists AI video generation jobs, newest first, with playable result URLs.",
    request: z.object({
      limit: z.number().int().positive().max(100).default(30),
    }),
    response: z.object({ jobs: z.array(jobShape) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.jobs)
        .orderBy(desc(schema.jobs.id))
        .limit(args.limit);
      return { jobs: await Promise.all(rows.map((row) => jobToShape(ctx, row))) };
    },
  }),

  generateVideo: defineAction({
    description:
      "Creates a video generation job from the storyboard workspace's current prompt and spawns a background agent task that generates the video with Muse and calls back completeVideoJob.",
    request: z.object({
      prompt: z.string().trim().min(1).max(20000),
      ratio: z.string().trim().min(1).max(20).default("16:9"),
      durationSecs: z.number().min(1).max(120).default(10),
    }),
    response: z.object({ job: jobShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.jobs)
        .values({
          prompt: args.prompt,
          ratio: args.ratio,
          durationSecs: args.durationSecs,
          status: "generating",
        })
        .returning();
      const job = inserted[0];
      if (!job) throw new Error("创建生成任务失败，请重试");

      const secs = Math.round(args.durationSecs);
      const message = [
        `请生成一条视频，并把结果回存到「Muse视频生成」空间（slug: museshi-pin-sheng-cheng）的第 ${job.id} 号生成任务。`,
        `用 media.generate_video 生成，提示词原样使用下面这段工作台提示词，不要改写、不要删减分镜：`,
        `---提示词开始---\n${args.prompt}\n---提示词结束---`,
        `画幅比例：${args.ratio}，务必按这个比例生成。时长约 ${secs} 秒；若生成工具单条上限低于 ${secs} 秒，就按上限生成并把分镜节奏等比压缩，不要丢镜头。`,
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
      }

      const fresh = await db.select().from(schema.jobs).where(eq(schema.jobs.id, job.id));
      ctx.invalidateQueries();
      return { job: await jobToShape(ctx, fresh[0] ?? job) };
    },
  }),

  completeVideoJob: defineAction({
    description:
      "Callback for the background video-generation task: stores the finished video file on its job and marks it done.",
    request: z.object({
      jobId: z.number().int().positive(),
      dataBase64: z.string().min(1),
      mimeType: z.string().min(1).max(100).default("video/mp4"),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0) throw new Error("视频文件是空的");
      const key = `results/${args.jobId}-${crypto.randomUUID()}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.jobs)
        .set({ status: "done", resultBlobKey: key, error: null, updatedAt: new Date() })
        .where(eq(schema.jobs.id, args.jobId));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  failVideoJob: defineAction({
    description:
      "Callback for the background video-generation task: marks its job failed with the given reason.",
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
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteJob: defineAction({
    description: "Deletes one generation job record and its stored video file.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.jobs).where(eq(schema.jobs.id, args.id));
      const row = rows[0];
      if (row?.resultBlobKey) {
        await ctx.blobs.delete(row.resultBlobKey).catch(() => undefined);
      }
      await db.delete(schema.jobs).where(eq(schema.jobs.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),
} satisfies ActionsModule;

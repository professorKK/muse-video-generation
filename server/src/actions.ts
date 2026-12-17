import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq, inArray } from "drizzle-orm";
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
    isDemo: row.isDemo,
    storyboardRefCount: row.storyboardRefCount,
    created_at: row.createdAt.toISOString(),
  };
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

async function frameToShape(ctx: Ctx, row: FrameRow): Promise<z.infer<typeof frameShape>> {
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
      "Creates a video generation job from the storyboard workspace's current prompt, automatically attaching any existing storyboard frames as reference images, and spawns a background agent task that generates the video with Muse and calls back completeVideoJob.",
    privileged: [privilegedContracts.writeReferenceFrames],
    request: z.object({
      prompt: z.string().trim().min(1).max(20000),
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
      const inserted = await db
        .insert(schema.jobs)
        .values({
          prompt: args.prompt,
          ratio: args.ratio,
          durationSecs: args.durationSecs,
          status: "generating",
          storyboardRefCount: refs.length,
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
          const fresh = await db.select().from(schema.jobs).where(eq(schema.jobs.id, job.id));
          ctx.invalidateQueries();
          return { job: await jobToShape(ctx, fresh[0] ?? job) };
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
        .select()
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
      const rows: FrameRow[] = [];
      for (const f of args.frames) {
        const existing = await db
          .select()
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
            .returning();
          if (updated[0]) rows.push(updated[0]);
        } else {
          const inserted = await db
            .insert(schema.storyboardFrames)
            .values({ shotKey: f.shotKey, prompt: f.prompt, ratio: f.ratio, status: "generating" })
            .returning();
          if (inserted[0]) rows.push(inserted[0]);
        }
      }
      if (!rows.length) throw new Error("创建分镜图任务失败，请重试");

      const list = rows
        .map((row, i) => {
          const f = args.frames[i];
          return [
            `【分镜图 ${i + 1}/${rows.length}】frameId = ${row.id}，画幅比例 ${row.ratio}${f?.title ? `，镜头名「${f.title}」` : ""}`,
            `提示词原样使用，不要改写：`,
            row.prompt,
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
        .select()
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
      dataBase64: z.string().min(1),
      mimeType: z.string().min(1).max(100).default("image/webp"),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0) throw new Error("分镜图文件是空的");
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

} satisfies ActionsModule;

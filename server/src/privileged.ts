import { mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, relative, resolve } from "node:path";
import { definePrivilegedContracts, definePrivilegedHandlers, z } from "@hatch/space-sdk";

// 分镜图参考的本地落盘：视频生成走后台 agent + media.generate_video，
// 它只接受 workspace 本地文件路径。点「生成视频」时若已有分镜图，
// 客户端把当前分镜图随提交一并送来，这里写到 refs/job-<id>/ 下，
// 后台任务再按镜头顺序把这些文件传给视频工具当参考图。
// 没有分镜图时不调用本模块，纯文字生成（自动规则，无开关）。

const EXT_BY_MIME: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
};

export const privilegedContracts = definePrivilegedContracts({
  writeReferenceFrames: {
    request: z.object({
      spaceDir: z.string().min(1).max(500),
      jobId: z.number().int().positive(),
      frames: z
        .array(
          z.object({
            shotIndex: z.number().int().min(0).max(63),
            mimeType: z.enum(["image/webp", "image/png", "image/jpeg", "image/gif"]),
            dataBase64: z.string().min(1).max(6_000_000),
          }),
        )
        .min(1)
        .max(12),
    }),
    response: z.object({
      paths: z.array(z.object({ shotIndex: z.number(), path: z.string() })),
    }),
  },
  removeReferenceFrames: {
    request: z.object({
      spaceDir: z.string().min(1).max(500),
      jobId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.boolean() }),
  },
});

function jobRefsDir(spaceDir: string, jobId: number): string {
  return join(resolve(spaceDir), "refs", `job-${jobId}`);
}

export const privilegedHandlers = definePrivilegedHandlers(privilegedContracts, {
  async writeReferenceFrames(args) {
    const dir = jobRefsDir(args.spaceDir, args.jobId);
    await mkdir(dir, { recursive: true });
    const paths: { shotIndex: number; path: string }[] = [];
    for (const frame of args.frames) {
      const bytes = Buffer.from(frame.dataBase64, "base64");
      if (bytes.length === 0) throw new Error(`镜头 ${frame.shotIndex + 1} 的分镜图是空的`);
      if (bytes.length > 4_500_000) throw new Error(`镜头 ${frame.shotIndex + 1} 的分镜图太大了`);
      const ext = EXT_BY_MIME[frame.mimeType] ?? "webp";
      const file = join(dir, `shot-${String(frame.shotIndex + 1).padStart(2, "0")}.${ext}`);
      await writeFile(file, bytes);
      const rel = relative(homedir(), file);
      paths.push({ shotIndex: frame.shotIndex, path: rel.startsWith("..") ? file : rel });
    }
    paths.sort((a, b) => a.shotIndex - b.shotIndex);
    return { paths };
  },
  async removeReferenceFrames(args) {
    await rm(jobRefsDir(args.spaceDir, args.jobId), { recursive: true, force: true });
    return { ok: true };
  },
});

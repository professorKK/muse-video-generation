import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { ORIGINAL_CSS, ORIGINAL_HTML } from "./original";
import { startWorkbench } from "./original-script";
import jollyLogo from "./assets/jolly-logo.webp";
import storyboardTrain1 from "./assets/storyboard-train-1.webp";
import storyboardTrain2 from "./assets/storyboard-train-2.webp";
import storyboardTrain3 from "./assets/storyboard-train-3.webp";

type ProjectShot = {
  title: string; size: string; angle: string; move: string; action: string;
  face: string; change: string; note: string; image: string;
};
type Project = {
  theme: string; ratio: string; style: string; color: string; texture: string;
  motion: string; mood: string; time: string; place: string; weather: string;
  light: string; front: string; middle: string; back: string; layout: string;
  world: string; consistency: string; avoid: string;
  people: { name: string; look: string; clothes: string; signature: string }[];
  shots: ProjectShot[];
};

function framePrompt(d: Project, s: ProjectShot, i: number): string {
  const parts = [
    `${d.style || "电影写实"}分镜图，画幅比例 ${d.ratio}，单张画面，不要拼图。`,
    d.theme ? `视频主题：${d.theme}` : "",
    [d.color && `色彩：${d.color}`, d.texture && `质感：${d.texture}`, d.mood && `氛围：${d.mood}`].filter(Boolean).join("；"),
    [d.time && `时间：${d.time}`, d.place && `地点：${d.place}`, d.weather && `天气：${d.weather}`, d.light && `光照：${d.light}`].filter(Boolean).join("；"),
    [d.front && `前景：${d.front}`, d.middle && `中景：${d.middle}`, d.back && `远景：${d.back}`, d.layout && `空间布局：${d.layout}`, d.world && `环境动态：${d.world}`].filter(Boolean).join("；"),
    d.people.length
      ? `出镜主体：${d.people.map((p) => [p.name, p.look, p.clothes, p.signature].filter(Boolean).join("，")).join("；")}`
      : "",
    d.consistency ? `一致性要求：${d.consistency}` : "",
    `这是镜头 ${i + 1}${s.title ? `「${s.title}」` : ""} 的定格画面。`,
    [s.size && `景别：${s.size}`, s.angle && `拍摄角度：${s.angle}`, s.move && `镜头运动（定格取其中最有代表性的一瞬）：${s.move}`].filter(Boolean).join("；"),
    s.action ? `画面内容：${s.action}` : "",
    s.face ? `表情/情绪：${s.face}` : "",
    s.change ? `环境变化：${s.change}` : "",
    s.note ? `其他要求：${s.note}` : "",
    d.avoid ? `避免：${d.avoid}` : "",
    "画面中不要出现任何文字、字幕、标志或水印。",
  ];
  return parts.filter(Boolean).join("\n").slice(0, 7800);
}

type Job = ApiResponse<typeof api, "listJobs">["jobs"][number];

declare global {
  interface Window {
    __museGenerateVideo?: (prompt: string, ratio: string, durationSecs: number) => void;
    __museWorkbenchStarted?: boolean;
    __museBuiltinFrames?: string[];
    __museStoryboardImages?: Record<string, string>;
    __museGetProject?: () => Project;
    __museShotKeys?: () => string[];
    __museRefreshPreview?: () => void;
  }
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Demo 标题从该成片提示词的「视频主题 · …」首行动态取，换 Demo 自动跟随；
// 主题往往是一整句描述，只取第一个句号/分号/冒号前的短题。
function demoTitle(prompt: string): string {
  const m = prompt.match(/视频主题\s*·\s*([^\n]+)/);
  const theme = (m?.[1] ?? "").split(/[。；：]/)[0]?.trim() ?? "";
  return theme ? `Demo · ${theme.slice(0, 24)}` : "Demo";
}

function waitedText(iso: string, now: number): string {
  const secs = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (secs < 60) return `已等 ${secs} 秒`;
  if (secs < 3600) return `已等 ${Math.floor(secs / 60)} 分 ${secs % 60} 秒`;
  return `已等 ${Math.floor(secs / 3600)} 小时 ${Math.floor((secs % 3600) / 60)} 分`;
}

export function App() {
  const queryClient = useQueryClient();
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const [sbMount, setSbMount] = useState<HTMLElement | null>(null);
  const [notice, setNotice] = useState("");
  const startedRef = useRef(false);
  const hostRef = useRef<HTMLDivElement | null>(null);

  const jobs = useQuery({
    queryKey: ["jobs"],
    queryFn: () => api.listJobs({ limit: 30 }),
    refetchInterval: (query) =>
      query.state.data?.jobs.some((j) => j.status === "generating") ? 5000 : false,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["jobs"] });

  const generate = useMutation({
    mutationFn: (args: { prompt: string; ratio: string; durationSecs: number }) =>
      api.generateVideo(args),
    onSuccess: () => {
      setNotice("");
      invalidate();
    },
    onError: (e) => setNotice(`提交失败：${e instanceof Error ? e.message : "请稍后再试"}`),
  });
  const generateRef = useRef(generate);
  generateRef.current = generate;

  const remove = useMutation({
    mutationFn: (id: number) => api.deleteJob({ id }),
    onSuccess: invalidate,
    onError: () => setNotice("删除失败，请稍后再试"),
  });

  // 分镜图：轮询工作台当前项目（镜头内容变了 shot_key 就变），按 key 查已生成的分镜图。
  const [project, setProject] = useState<Project | null>(null);
  const [shotKeys, setShotKeys] = useState<string[]>([]);
  useEffect(() => {
    const tick = () => {
      const keys = window.__museShotKeys?.() ?? [];
      setShotKeys((prev) => (prev.join("|") === keys.join("|") ? prev : keys));
      const proj = window.__museGetProject?.() ?? null;
      setProject((prev) =>
        JSON.stringify(prev) === JSON.stringify(proj) ? prev : proj,
      );
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const storyboard = useQuery({
    queryKey: ["storyboard", shotKeys.join("|")],
    queryFn: () => api.listStoryboard({ shotKeys }),
    enabled: shotKeys.length > 0,
    refetchInterval: (query) =>
      query.state.data?.frames.some((f) => f.status === "generating") ? 4000 : false,
  });
  const frames = storyboard.data?.frames ?? [];
  const frameByKey = new Map(frames.map((f) => [f.shotKey, f]));

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const f of frames) if (f.status === "done" && f.imageUrl) map[f.shotKey] = f.imageUrl;
    window.__museStoryboardImages = map;
    window.__museRefreshPreview?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyboard.data]);

  const [sbNotice, setSbNotice] = useState("");
  const genStoryboard = useMutation({
    mutationFn: (indices: number[]) => {
      if (!project) throw new Error("工作台还没准备好");
      return api.generateStoryboard({
        frames: indices.slice(0, 24).map((i) => ({
          shotKey: shotKeys[i] ?? "",
          title: project.shots[i]?.title ?? "",
          prompt: framePrompt(project, project.shots[i] as ProjectShot, i),
          ratio: project.ratio,
        })),
      });
    },
    onSuccess: () => {
      setSbNotice("");
      queryClient.invalidateQueries({ queryKey: ["storyboard"] });
    },
    onError: (e) => setSbNotice(`提交失败：${e instanceof Error ? e.message : "请稍后再试"}`),
  });

  // 挂载原版工作台：样式 + 结构 + 脚本，只跑一次。
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    // 手动挂载原版结构：不用 dangerouslySetInnerHTML，避免 React 重渲染重置它。
    const host = hostRef.current;
    if (host && !host.firstChild) host.innerHTML = ORIGINAL_HTML;

    // 顶栏 logo：原版橙色几何标换成 Muse 吉祥物 Jolly（奶油色毛茸茸圆脸、粉脸颊）。
    const brandMark = host?.querySelector(".brand svg");
    if (brandMark) {
      const img = document.createElement("img");
      img.src = jollyLogo;
      img.alt = "Muse 吉祥物 Jolly";
      img.width = 38;
      img.height = 38;
      img.style.cssText =
        "width:38px;height:38px;object-fit:contain;flex:none;filter:drop-shadow(0 1px 3px rgba(0,0,0,.45))";
      brandMark.replaceWith(img);
    }

    window.__museGenerateVideo = (prompt, ratio, durationSecs) => {
      const text = prompt.trim();
      if (!text) {
        setNotice("提示词是空的，先写主题或载入示例。");
        return;
      }
      if (generateRef.current.isPending) {
        setNotice("正在提交，稍等一下。");
        return;
      }
      setNotice("正在提交生成…");
      generateRef.current.mutate({ prompt: text, ratio, durationSecs });
    };

    const style = document.createElement("style");
    style.textContent =
      ORIGINAL_CSS +
      "@media(max-width:860px){.bar{gap:2px;padding:0 6px}.bar .brand{font-size:12px;gap:2px;white-space:nowrap;letter-spacing:0}.brand span{font-size:9px!important;white-space:nowrap;margin-left:0!important}.brand img{width:24px!important;height:24px!important}.bar .history{display:none}#stepsBtn{padding:0 3px;font-size:11px;gap:2px}.bar .previewjump{width:28px;flex:none}#fileButton,.btnnew{padding:0 4px;min-width:32px}#fileButton span,.btnnew span{display:none}}" +
      ".muse-dot{width:9px;height:9px;border-radius:50%;flex:none}" +
      ".muse-dot-gen{background:#ff8055;animation:musePulse 1.2s ease-in-out infinite}" +
      "@keyframes musePulse{0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(255,128,85,.45)}50%{opacity:.55;box-shadow:0 0 0 5px rgba(255,128,85,0)}}" +
      ".muse-progress{height:4px;border-radius:2px;background:#2a2a2f;overflow:hidden}" +
      ".muse-progress>div{height:100%;width:38%;border-radius:2px;background:#ff8055;animation:museSlide 1.4s ease-in-out infinite}" +
      "@keyframes museSlide{0%{transform:translateX(-110%)}100%{transform:translateX(280%)}}" +
      "@media(prefers-reduced-motion:reduce){.muse-dot-gen,.muse-progress>div{animation:none}}";
    document.head.appendChild(style);

    window.__museBuiltinFrames = [storyboardTrain1, storyboardTrain2, storyboardTrain3];
    try {
      startWorkbench();
    } catch (e) {
      setNotice(`工作台启动失败：${e instanceof Error ? e.message : "未知错误"}`);
    }

    setMount(document.getElementById("aiMount"));
    setSbMount(document.getElementById("sbMount"));
  }, []);

  const list = jobs.data?.jobs ?? [];
  const demo = list.find((j) => j.isDemo && j.status === "done" && j.resultUrl);
  const hasGenerating = list.some((j) => j.status === "generating");

  // 生成中每秒跳动已等时长（轮询仍约 5 秒刷新状态本身）。
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!hasGenerating) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hasGenerating]);

  const panel = (
    <section aria-label="AI 成片" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {demo ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 6 }}>
          <div className="spread panelhead">
            <h2>{demoTitle(demo.prompt)}</h2>
            <small>{demo.ratio}</small>
          </div>
          <video
            src={demo.resultUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            aria-label={`${demoTitle(demo.prompt)} 视频`}
            style={{
              width: "100%",
              maxHeight: "62vh",
              objectFit: "contain",
              borderRadius: 12,
              background: "#000",
              border: "1px solid #303037",
            }}
          />
        </div>
      ) : null}
      <div className="spread panelhead">
        <h2>AI 成片</h2>
      </div>
      {notice ? (
        <p role="status" style={{ fontSize: 13, color: "#ffb59d", margin: 0 }}>
          {notice}
        </p>
      ) : null}
      {jobs.isPending ? <small>正在读取…</small> : null}
      {jobs.isError ? (
        <small>
          读取失败。
          <button type="button" className="hyper" onClick={() => jobs.refetch()}>
            重试
          </button>
        </small>
      ) : null}
      {!jobs.isPending && !jobs.isError && list.length === 0 ? <small>还没有成片</small> : null}
      {list.map((job) => (
        <JobCard
          key={job.id}
          job={job}
          now={now}
          onDelete={() => remove.mutate(job.id)}
          onRetry={() =>
            generate.mutate({
              prompt: job.prompt,
              ratio: job.ratio,
              durationSecs: job.durationSecs,
            })
          }
          retrying={generate.isPending}
        />
      ))}
    </section>
  );

  const shots = project?.shots ?? [];
  const isTrainDemo = /^火车窗外/.test(project?.theme ?? "");
  const shotState = shots.map((s, i) => {
    if (s.image) return "参考图";
    const f = frameByKey.get(shotKeys[i] ?? "");
    if (f?.status === "done" && f.imageUrl) return "已生成";
    if (f?.status === "generating") return "生成中";
    if (f?.status === "failed") return "失败";
    if (isTrainDemo && i < 3) return "已生成";
    return "未生成";
  });
  const doneCount = shotState.filter((x) => x === "已生成" || x === "参考图").length;
  const genCount = shotState.filter((x) => x === "生成中").length;
  const failFrame = frames.find((f) => f.status === "failed");
  const missing = shots.map((_, i) => i).filter((i) => shotState[i] === "未生成" || shotState[i] === "失败");
  const sbPanel = (
    <section aria-label="分镜图" style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          className="btn outline compact"
          style={{ flex: 1, height: 38 }}
          disabled={!shots.length || genStoryboard.isPending || genCount > 0}
          onClick={() => genStoryboard.mutate(missing.length ? missing : shots.map((_, i) => i))}
        >
          {genStoryboard.isPending
            ? "正在提交…"
            : genCount > 0
              ? "分镜图生成中…"
              : missing.length
                ? `生成分镜图（${missing.length} 个镜头）`
                : "重新生成分镜图"}
        </button>
      </div>
      <small role="status" style={{ color: "#aaaab3" }}>
        分镜图 {doneCount}/{shots.length}
        {genCount ? ` · ${genCount} 个生成中` : ""}
        {failFrame ? ` · 有镜头生成失败，可重试` : ""}
        {sbNotice ? ` · ${sbNotice}` : ""}
      </small>
      {failFrame?.error ? (
        <small role="alert" style={{ color: "#ff9d8a", overflowWrap: "anywhere" }}>
          {failFrame.error}
        </small>
      ) : null}
      {shots.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {shots.map((s, i) => (
            <span
              key={i}
              style={{
                display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12,
                border: "1px solid #303037", borderRadius: 999, padding: "2px 4px 2px 9px",
                color: shotState[i] === "失败" ? "#ff9d8a" : "#d8d8de",
              }}
            >
              {String(i + 1).padStart(2, "0")} {s.title || "镜头"} · {shotState[i]}
              <button
                type="button"
                className="btn ghost compact"
                style={{ minHeight: 22, padding: "0 6px", fontSize: 12 }}
                disabled={genStoryboard.isPending || shotState[i] === "生成中"}
                onClick={() => genStoryboard.mutate([i])}
                aria-label={`重新生成镜头 ${i + 1} 分镜图`}
                title="重新生成这一镜"
              >
                重生成
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );

  return (
    <>
      <div ref={hostRef} />
      {sbMount ? createPortal(sbPanel, sbMount) : null}
      {mount ? createPortal(panel, mount) : null}
    </>
  );
}

function JobCard({
  job,
  now,
  onDelete,
  onRetry,
  retrying,
}: {
  job: Job;
  now: number;
  onDelete: () => void;
  onRetry: () => void;
  retrying: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const meta = `${job.ratio} · 约 ${Math.round(job.durationSecs)} 秒`;
  const label =
    job.status === "generating" ? "生成中" : job.status === "done" ? "已完成" : "生成失败";
  const dotStyle =
    job.status === "generating"
      ? undefined
      : { background: job.status === "done" ? "#4ade80" : "#f87171" };

  return (
    <article
      style={{
        border: "1px solid #303037",
        borderRadius: 12,
        background: "#1a1a1d",
        padding: "10px 12px",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <span
          className={job.status === "generating" ? "muse-dot muse-dot-gen" : "muse-dot"}
          style={dotStyle}
          aria-hidden="true"
        />
        <strong style={{ fontSize: 14, whiteSpace: "nowrap" }}>{label}</strong>
        <small style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {job.status === "generating"
            ? `${waitedText(job.created_at, now)} · ${meta}`
            : job.status === "done"
              ? `${fmtTime(job.created_at)} · ${meta}`
              : meta}
        </small>
        <span style={{ flex: 1 }} />
        {job.isDemo ? (
          <small
            style={{
              color: "#ff9069",
              border: "1px solid #ff784755",
              borderRadius: 6,
              padding: "1px 7px",
              fontSize: 12,
              whiteSpace: "nowrap",
            }}
          >
            Demo
          </small>
        ) : confirming ? (
          <>
            <button
              type="button"
              className="btn compact"
              style={{ minHeight: 28, padding: "0 8px", fontSize: 12 }}
              onClick={onDelete}
            >
              确认删除
            </button>
            <button
              type="button"
              className="btn ghost compact"
              style={{ minHeight: 28, padding: "0 8px", fontSize: 12 }}
              onClick={() => setConfirming(false)}
            >
              取消
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn ghost compact"
            style={{ minHeight: 28, width: 28, padding: 0, fontSize: 15, lineHeight: 1 }}
            onClick={() => setConfirming(true)}
            aria-label={`删除记录 ${job.id}`}
            title="删除"
          >
            ×
          </button>
        )}
      </div>

      {job.status === "generating" ? (
        <div className="muse-progress" role="progressbar" aria-label="生成中">
          <div />
        </div>
      ) : null}

      {job.status === "failed" ? (
        <>
          <p
            role="alert"
            style={{ fontSize: 13, color: "#ff9d8a", margin: 0, overflowWrap: "anywhere" }}
          >
            {job.error ?? "生成失败，请重试。"}
          </p>
          <div>
            <button type="button" className="btn compact" onClick={onRetry} disabled={retrying}>
              重新生成
            </button>
          </div>
        </>
      ) : null}

      {job.status === "done" && job.resultUrl && !job.isDemo ? (
        <>
          <video
            src={job.resultUrl}
            controls
            playsInline
            preload="metadata"
            aria-label={`成片 ${job.id}`}
            style={{ width: "100%", borderRadius: 9, background: "#000" }}
          />
          <div>
            <a
              className="btn compact"
              href={job.resultUrl}
              download={`muse视频-${job.id}.mp4`}
              aria-label={`下载成片 ${job.id}`}
            >
              下载视频
            </a>
          </div>
        </>
      ) : null}
      {job.status === "done" && !job.resultUrl ? (
        <>
          <small>成片文件找不到。</small>
          <div>
            <button type="button" className="btn compact" onClick={onRetry} disabled={retrying}>
              重新生成
            </button>
          </div>
        </>
      ) : null}
    </article>
  );
}

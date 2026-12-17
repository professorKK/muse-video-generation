import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bytesToBase64 } from "@hatch/space-sdk/client";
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

type StoryboardRef = {
  shotIndex: number;
  title: string;
  mimeType: "image/webp" | "image/png" | "image/jpeg" | "image/gif";
  dataBase64: string;
};

const REF_MIMES = ["image/webp", "image/png", "image/jpeg", "image/gif"] as const;
const MAX_REFS = 12;

async function fetchAsRef(
  shotIndex: number,
  title: string,
  url: string,
): Promise<StoryboardRef> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`镜头 ${shotIndex + 1} 的分镜图读取失败（${res.status}）`);
  const blob = await res.blob();
  const mime = (REF_MIMES as readonly string[]).includes(blob.type)
    ? (blob.type as StoryboardRef["mimeType"])
    : url.startsWith("data:image/png")
      ? "image/png"
      : url.startsWith("data:image/jpeg")
        ? "image/jpeg"
        : url.startsWith("data:image/gif")
          ? "image/gif"
          : "image/webp";
  const buf = new Uint8Array(await blob.arrayBuffer());
  return { shotIndex, title, mimeType: mime, dataBase64: bytesToBase64(buf) };
}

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
    mutationFn: (args: {
      prompt: string;
      ratio: string;
      durationSecs: number;
      storyboardRefs: StoryboardRef[];
    }) => api.generateVideo(args),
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
  // 分镜图区挂在第 05 步「分镜脚本」下方（#form 之后），只在该步显示。
  const [onStoryboardStep, setOnStoryboardStep] = useState(false);
  useEffect(() => {
    const tick = () => {
      const stepNum = document.querySelector(".stepNum")?.textContent?.trim();
      setOnStoryboardStep((prev) => (prev === (stepNum === "05") ? prev : stepNum === "05"));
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

  // 逐图开关（v1.7.0，KK 要求）：每张分镜图单独控制生成视频时带不带入。
  // 默认值（v1.7.1，KK 纠正）：只有默认火车 Demo 的三张内置分镜图默认关、
  // 不带入，KK 需要时自己打开哪张带哪张；KK 自己生成的分镜图、手动参考图
  // 以及其他示例一律默认开。手动切换过的选择按 shotKey+来源记在本机，
  // 打开 Demo 内置图后刷新仍记住。
  const [refChoice, setRefChoice] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem("museStoryboardRefChoice");
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const out: Record<string, boolean> = {};
          for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
            if (typeof v === "boolean") out[k] = v;
          }
          return out;
        }
        return {};
      }
      // 一次性迁移 v1.7.0 的 museStoryboardRefOff：它只存「关掉」的 key，
      // 当时的默认开是隐含的、不迁移，所以 Demo 内置图不会被旧记录带成开；
      // 旧的关掉选择按用户图保留（Demo 内置图本来就默认关，不受影响）。
      const legacyRaw = localStorage.getItem("museStoryboardRefOff");
      const legacy: unknown = legacyRaw ? JSON.parse(legacyRaw) : {};
      const migrated: Record<string, boolean> = {};
      if (legacy && typeof legacy === "object") {
        for (const [k, v] of Object.entries(legacy as Record<string, unknown>)) {
          if (v === true) migrated[`${k}:user`] = false;
        }
      }
      return migrated;
    } catch {
      return {};
    }
  });
  // 当前镜头实际用的图是不是 Demo 自带的图：数据库里已存的 Demo 分镜图
  // （isDemo 标记，迁移时按火车 Demo 提示词标上）或无已生成图时轮到的
  // 内置图。KK 自己重新生成后标记清掉、换手动参考图也不算 Demo 图，
  // 都按自生成图默认开；只有 Demo 自带图默认关。
  const isDemoFrame = (i: number) => {
    const s = project?.shots[i];
    if (!s || s.image) return false;
    const f = frameByKey.get(shotKeys[i] ?? "");
    if (f?.status === "done" && f.imageUrl) return f.isDemo;
    if (f?.status === "generating" && !f.isDemo) return false;
    return /^火车窗外/.test(project?.theme ?? "") && i < 3;
  };
  const refChoiceKey = (i: number) =>
    `${shotKeys[i] ?? ""}:${isDemoFrame(i) ? "demo" : "user"}`;
  const isRefOn = (i: number) => {
    const key = shotKeys[i] ?? "";
    if (!key) return true;
    const choice = refChoice[refChoiceKey(i)];
    if (typeof choice === "boolean") return choice;
    return !isDemoFrame(i);
  };
  const toggleRef = (i: number) => {
    const key = shotKeys[i] ?? "";
    if (!key) return;
    const choiceKey = refChoiceKey(i);
    const nextValue = !isRefOn(i);
    setRefChoice((prev) => {
      const next = { ...prev, [choiceKey]: nextValue };
      try {
        localStorage.setItem("museStoryboardRefChoice", JSON.stringify(next));
      } catch {
        // 本机存储不可用时本次会话内仍生效
      }
      return next;
    });
  };

  // 带入规则：开关开着的分镜图带入视频生成当参考（自生成图默认开、
  // Demo 内置图默认关，见上），一张都不带时只传文字。
  // 每镜头取图优先级与本地预演一致：手动参考图 > 已生成分镜图 > 火车示例内置图。
  const collectStoryboardRefs = async (): Promise<StoryboardRef[]> => {
    const shots = project?.shots ?? [];
    const isTrain = /^火车窗外/.test(project?.theme ?? "");
    const builtin = [storyboardTrain1, storyboardTrain2, storyboardTrain3];
    const sources: { shotIndex: number; title: string; url: string }[] = [];
    shots.forEach((s, i) => {
      if (!isRefOn(i)) return; // 这张图被 KK 关掉了带入，不上传
      const f = frameByKey.get(shotKeys[i] ?? "");
      const url =
        s.image ||
        (f?.status === "done" && f.imageUrl ? f.imageUrl : "") ||
        (isTrain && i < 3 ? (builtin[i] ?? "") : "");
      if (url) sources.push({ shotIndex: i, title: s.title ?? "", url });
    });
    return Promise.all(
      sources.slice(0, MAX_REFS).map((s) => fetchAsRef(s.shotIndex, s.title, s.url)),
    );
  };
  const collectRef = useRef(collectStoryboardRefs);
  collectRef.current = collectStoryboardRefs;
  const submittingRef = useRef(false);

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const f of frames) if (f.status === "done" && f.imageUrl) map[f.shotKey] = f.imageUrl;
    window.__museStoryboardImages = map;
    window.__museRefreshPreview?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyboard.data]);

  const [sbNotice, setSbNotice] = useState("");
  // 分镜图用得少（v1.7.0，KK 要求）：默认折叠成一行标题，点开才展开生成区。
  const [sbOpen, setSbOpen] = useState(false);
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
      if (generateRef.current.isPending || submittingRef.current) {
        setNotice("正在提交，稍等一下。");
        return;
      }
      submittingRef.current = true;
      setNotice("正在提交生成…");
      // 已有分镜图自动带入参考；读取失败就如实提示并停下，不静默丢图。
      collectRef
        .current()
        .then((storyboardRefs) => {
          generateRef.current.mutate(
            { prompt: text, ratio, durationSecs, storyboardRefs },
            { onSettled: () => (submittingRef.current = false) },
          );
        })
        .catch((e) => {
          submittingRef.current = false;
          setNotice(
            `分镜图读取失败，本次没有提交：${e instanceof Error ? e.message : "请稍后再试"}`,
          );
        });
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

  const shotHasImage = (s: ProjectShot, i: number) => {
    if (s.image) return true;
    const f = frameByKey.get(shotKeys[i] ?? "");
    if (f?.status === "done" && f.imageUrl) return true;
    return /^火车窗外/.test(project?.theme ?? "") && i < 3;
  };
  const availableRefs = (project?.shots ?? []).filter(shotHasImage).length;
  // 实际将带入的张数：有图且开关开着的（逐图开关，默认开）。
  const includedRefs = (project?.shots ?? []).filter(
    (s, i) => shotHasImage(s, i) && isRefOn(i),
  ).length;
  const refStatusText =
    availableRefs === 0
      ? "还没有分镜图，生成视频只传文字"
      : includedRefs === 0
        ? `已有 ${availableRefs} 张分镜图，带入 0 张，生成视频只传文字`
        : includedRefs < availableRefs
          ? `已有 ${availableRefs} 张分镜图，带入 ${includedRefs} 张（其余已关掉），点「生成视频」会自动带入参考${includedRefs > MAX_REFS ? `（最多带 ${MAX_REFS} 张）` : ""}`
          : `已有 ${availableRefs} 张分镜图，点「生成视频」会自动带入参考${availableRefs > MAX_REFS ? `（最多带 ${MAX_REFS} 张）` : ""}`;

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
      <small role="status" style={{ color: "#aaaab3", fontSize: 12.5 }}>
        {refStatusText}
      </small>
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
          onRetry={() => {
            // 重新生成同样走自动规则：当前有分镜图就自动带入。
            collectStoryboardRefs()
              .then((storyboardRefs) =>
                generate.mutate({
                  prompt: job.prompt,
                  ratio: job.ratio,
                  durationSecs: job.durationSecs,
                  storyboardRefs,
                }),
              )
              .catch((e) =>
                setNotice(
                  `分镜图读取失败，本次没有提交：${e instanceof Error ? e.message : "请稍后再试"}`,
                ),
              );
          }}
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
  const missing = shots.map((_, i) => i).filter((i) => shotState[i] === "未生成" || shotState[i] === "失败");
  const builtinFrames = [storyboardTrain1, storyboardTrain2, storyboardTrain3];
  const shotThumb = shots.map((s, i) => {
    if (s.image) return s.image;
    const f = frameByKey.get(shotKeys[i] ?? "");
    if (f?.status === "done" && f.imageUrl) return f.imageUrl;
    if (isTrainDemo && i < 3) return builtinFrames[i] ?? "";
    return "";
  });
  const statusColor = (st: string) =>
    st === "失败" ? "#ff9d8a" : st === "生成中" ? "#ffb59d" : st === "未生成" ? "#aaaab3" : "#4ade80";
  // 折叠标题行也要看得出状态：生成中 / 已有几张会自动带入 / 未生成。
  const sbTitle =
    genCount > 0
      ? `分镜图（可选）· 生成中…（${genCount} 个）`
      : availableRefs === 0
        ? "分镜图（可选）· 未生成"
        : includedRefs === 0
          ? `分镜图（可选）· 已有 ${availableRefs} 张，带入 0 张，只传文字`
          : includedRefs < availableRefs
            ? `分镜图（可选）· 已有 ${availableRefs} 张，带入 ${includedRefs} 张`
            : `分镜图（可选）· 已有 ${availableRefs} 张，生成视频会自动带入`;
  const sbPanel = onStoryboardStep ? (
    <section
      aria-label="分镜图"
      style={{
        display: "flex", flexDirection: "column", gap: 10, marginTop: 18,
        border: "1px solid #303037", borderRadius: 14, background: "#17171a",
        padding: sbOpen ? 14 : "4px 14px",
      }}
    >
      <button
        type="button"
        aria-expanded={sbOpen}
        aria-label={sbOpen ? "收起分镜图" : "展开分镜图"}
        onClick={() => setSbOpen((v) => !v)}
        style={{
          display: "flex", alignItems: "center", gap: 8, width: "100%",
          minHeight: 44, padding: 0, background: "none", border: "none",
          color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            flex: "none", color: "#ff9069", fontSize: 14, lineHeight: 1,
            transform: sbOpen ? "rotate(90deg)" : "none",
            transition: "transform .15s ease",
          }}
        >
          ▸
        </span>
        <span
          style={{
            fontSize: 15, fontWeight: 700, minWidth: 0, lineHeight: 1.35,
            whiteSpace: "normal", overflowWrap: "anywhere",
          }}
        >
          {sbTitle}
        </span>
        <span style={{ flex: 1 }} />
        <small style={{ color: "#aaaab3", fontSize: 12.5, flex: "none" }}>
          {sbOpen ? "收起" : "展开"}
        </small>
      </button>
      {sbOpen ? (
        <>
          <small role="status" style={{ color: "#aaaab3", fontSize: 13 }}>
            分镜图 {doneCount}/{shots.length}
            {genCount ? ` · ${genCount} 个生成中` : ""}
            {sbNotice ? ` · ${sbNotice}` : ""}
          </small>
      <button
        type="button"
        className="btn hot"
        style={{ width: "100%", height: 48, fontSize: 15, fontWeight: 700 }}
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
      {genCount > 0 ? (
        <div className="muse-progress" role="progressbar" aria-label="分镜图生成中">
          <div />
        </div>
      ) : null}
      <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6, color: "#aaaab3" }}>
        一般情况下不建议生成分镜图：文字分镜已经足够，生成视频只传文字即可；只有需要精确控制画面构图时再生成，自己生成的分镜图默认带入视频生成。Demo 里的分镜图默认不带入，需要时打开对应镜头的「带入视频」开关。
      </p>
      <small role="status" style={{ color: "#aaaab3", fontSize: 12.5 }}>
        {refStatusText}
      </small>
      {shots.map((s, i) => {
        const st = shotState[i] ?? "未生成";
        const frame = frameByKey.get(shotKeys[i] ?? "");
        return (
          <div
            key={i}
            style={{
              display: "flex", alignItems: "center", gap: 10, minWidth: 0,
              borderTop: i ? "1px solid #26262c" : "none", paddingTop: i ? 10 : 0,
            }}
          >
            {shotThumb[i] ? (
              <img
                src={shotThumb[i]}
                alt={`镜头 ${i + 1} 分镜图`}
                style={{
                  width: 44, height: 58, objectFit: "cover", borderRadius: 8,
                  border: "1px solid #303037", flex: "none", background: "#000",
                }}
              />
            ) : (
              <span
                aria-hidden="true"
                style={{
                  width: 44, height: 58, borderRadius: 8, flex: "none",
                  border: "1px dashed #3a3a42", display: "flex",
                  alignItems: "center", justifyContent: "center",
                  color: "#77777f", fontSize: 12,
                }}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {String(i + 1).padStart(2, "0")} {s.title || "镜头"}
              </div>
              <small style={{ color: statusColor(st), fontSize: 13 }}>{st}</small>
              {st === "失败" && frame?.error ? (
                <small role="alert" style={{ display: "block", color: "#ff9d8a", overflowWrap: "anywhere" }}>
                  {frame.error}
                </small>
              ) : null}
            </div>
            {shotThumb[i] ? (
              <button
                type="button"
                role="switch"
                aria-checked={isRefOn(i)}
                aria-label={`镜头 ${i + 1} 分镜图带入视频`}
                onClick={() => toggleRef(i)}
                style={{
                  flex: "none", display: "flex", flexDirection: "column",
                  alignItems: "center", gap: 3, minHeight: 42, padding: "2px 0",
                  background: "none", border: "none", cursor: "pointer",
                  color: isRefOn(i) ? "#ffb59d" : "#77777f", fontSize: 11,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 38, height: 22, borderRadius: 11, position: "relative",
                    background: isRefOn(i) ? "#ff7847" : "#2a2a2f",
                    border: `1px solid ${isRefOn(i) ? "#ff7847" : "#3a3a42"}`,
                    transition: "background .15s ease",
                  }}
                >
                  <span
                    style={{
                      position: "absolute", top: 2, left: isRefOn(i) ? 18 : 2,
                      width: 16, height: 16, borderRadius: "50%", background: "#fff",
                      transition: "left .15s ease",
                    }}
                  />
                </span>
                带入视频
              </button>
            ) : null}
            <button
              type="button"
              className="btn outline"
              style={{ minHeight: 42, padding: "0 16px", fontSize: 14, flex: "none" }}
              disabled={genStoryboard.isPending || st === "生成中"}
              onClick={() => genStoryboard.mutate([i])}
              aria-label={`${st === "未生成" ? "生成" : "重新生成"}镜头 ${i + 1} 分镜图`}
            >
              {st === "未生成" ? "生成" : "重生成"}
            </button>
          </div>
        );
      })}
        </>
      ) : null}
    </section>
  ) : null;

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
  const meta = `${job.ratio} · 约 ${Math.round(job.durationSecs)} 秒 · ${
    job.storyboardRefCount > 0 ? `带分镜图 ×${job.storyboardRefCount}` : "纯文字"
  }`;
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
        <small style={{ minWidth: 0, overflowWrap: "anywhere" }}>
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

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bytesToBase64 } from "@hatch/space-sdk/client";
import { api, type ApiResponse } from "./api";
import { ORIGINAL_CSS, ORIGINAL_HTML } from "./original";
import { startWorkbench } from "./original-script";
import jollyLogo from "./assets/jolly-logo.webp";
import storyboardTrain1 from "./assets/storyboard-train-1.webp";
import storyboardTrain2 from "./assets/storyboard-train-2.webp";
import storyboardTrain3 from "./assets/storyboard-train-3.webp";
// v1.11.0 性能优化：44×58 分镜缩略图用小图（每张几 KB），全图只供预演/带入；
// 日落示例图抽成独立资源懒加载，不再 617KB 内嵌进 JS 包。
import storyboardTrainThumb1 from "./assets/storyboard-train-1-thumb.webp";
import storyboardTrainThumb2 from "./assets/storyboard-train-2-thumb.webp";
import storyboardTrainThumb3 from "./assets/storyboard-train-3-thumb.webp";
import sunsetArt from "./assets/sunset-art.webp";
import sunsetArtThumb from "./assets/sunset-art-thumb.webp";

type ProjectShot = {
  title: string; len: number; size: string; angle: string; move: string; action: string;
  face: string; change: string; note: string; image: string;
};
type Project = {
  theme: string; ratio: string; resolution: string; fps: number;
  style: string; color: string; texture: string;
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
type ProjectSummary = ApiResponse<typeof api, "listProjects">["projects"][number];
// 整份草稿 deck：与本机缓存 yingxu.deck.v1、JSON 打开/保存同一格式。
type Deck = { d: Project & Record<string, unknown>; si: number; pi: number; step: number };

// 项目名默认取主题首句（迁移/新建后随主题自动更新，重命名后固定）。
function deriveTitle(theme: string): string {
  const head = (theme ?? "").split(/[。；：\n]/)[0]?.trim() ?? "";
  return head ? head.slice(0, 24) : "未命名项目";
}

// 项目导入/导出（v1.12.0，KK 要求）：导出成一个文件，别的 Muse 的
// 「Muse视频生成」空间导入后完整还原成一个新项目——八步全部内容
// （基础参数/画面风格/场景环境/人物设定/分镜脚本/声音设计/负向提示词/
// 核心创意）、镜头手动参考图（在 deck 里）、已生成的分镜图（单独带上，
// 导入时按 shot_key 还原）与项目名都进文件；导入不覆盖现有项目，
// 而是新建一个项目并切过去。旧版「保存 JSON」的裸项目文件、整份 deck
// 文件也能导入（兼容以前导出的文件）。
const APP_VERSION = "v1.12.0";
const PROJECT_FILE_FORMAT = "muse-video-project";

type ExportedFrame = {
  shotIndex: number;
  shotKey: string;
  title: string;
  ratio: string;
  isDemo: boolean;
  mimeType: "image/webp" | "image/png" | "image/jpeg" | "image/gif";
  dataBase64: string;
};
type ParsedImport = {
  title: string | null;
  titleAuto: boolean;
  deck: Deck;
  frames: ExportedFrame[];
};

// 与工作台 shotKey 同一算法（original-script.ts），导出非当前项目、
// 导入还原分镜图时按镜头内容算 key，必须保持一致。
function computeShotKey(d: Record<string, unknown>, s: Record<string, unknown>): string {
  const raw = JSON.stringify([
    d.theme, d.ratio, d.style, d.color, d.texture, d.time, d.place, d.weather,
    d.light, d.front, d.middle, d.back, d.layout,
    s.title, s.size, s.angle, s.move, s.action, s.face, s.change, s.note,
  ]);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let k = 0; k < raw.length; k++) {
    h1 = Math.imul(h1 ^ raw.charCodeAt(k), 0x01000193);
    h2 = Math.imul(h2 + raw.charCodeAt(k), 0x85ebca6b);
  }
  return `sb-${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

// 把任意一层包装解到 deck：新版导出文件 {format, project, deck,
// storyboardFrames}、整份 deck {d, si, pi, step}、旧版裸项目 d、
// 以及 {project:{...}} / {data:{...}} 这类顺手写的包装都认。
function parseProjectImport(text: string): ParsedImport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("这不是一个能读的项目文件（内容不是完整的 JSON）。请选「导出项目」导出的文件，或把整份文件内容原样粘贴进来，不要只粘一部分。");
  }
  if (!isRecord(parsed)) throw new Error("项目文件格式不对：最外层应该是一个 JSON 对象。");
  let title: string | null = null;
  let titleAuto = true;
  let frames: ExportedFrame[] = [];
  let node: Record<string, unknown> = parsed;
  for (let depth = 0; depth < 4; depth++) {
    if (typeof node.title === "string" && node.title.trim()) {
      title = node.title.trim().slice(0, 80);
      if (typeof node.titleAuto === "boolean") titleAuto = node.titleAuto;
    }
    if (isRecord(node.project)) {
      if (typeof node.project.title === "string" && node.project.title.trim()) {
        title = node.project.title.trim().slice(0, 80);
        if (typeof node.project.titleAuto === "boolean") titleAuto = node.project.titleAuto;
      }
    }
    if (Array.isArray(node.storyboardFrames)) {
      frames = node.storyboardFrames.filter(
        (f): f is ExportedFrame =>
          isRecord(f) &&
          typeof f.dataBase64 === "string" &&
          f.dataBase64.length > 0 &&
          typeof f.shotIndex === "number",
      ) as ExportedFrame[];
    }
    if (isRecord(node.deck)) {
      node = node.deck;
      continue;
    }
    if (isRecord(node.d)) break;
    if (Array.isArray(node.shots)) break;
    if (isRecord(node.project) && (isRecord(node.project.d) || Array.isArray(node.project.shots))) {
      node = node.project;
      continue;
    }
    if (isRecord(node.data)) {
      node = node.data;
      continue;
    }
    break;
  }
  const dRaw: unknown = isRecord(node.d) ? node.d : node;
  if (!isRecord(dRaw) || !Array.isArray(dRaw.shots) || dRaw.shots.length === 0) {
    throw new Error("项目文件里没有分镜脚本（shots），不是完整的 Muse视频生成 项目文件，没有导入。");
  }
  if (!dRaw.shots.every((s) => isRecord(s))) {
    throw new Error("项目文件里的分镜脚本格式不对，没有导入。");
  }
  const d: Record<string, unknown> = {
    ...dRaw,
    version: 1,
    people: Array.isArray(dRaw.people) ? dRaw.people.filter(isRecord) : [],
    // 镜头参考图只认文件里内嵌的 data 图片；外部链接一律清掉，
    // 不让导入文件把查看者的浏览器带去加载第三方地址。
    shots: (dRaw.shots as Record<string, unknown>[]).map((s) => ({
      ...s,
      image:
        typeof s.image === "string" &&
        /^data:image\/(jpeg|webp|png);base64,[\w+/=]+$/.test(s.image)
          ? s.image
          : "",
    })),
  };
  const deck: Deck = {
    d: d as Deck["d"],
    si: typeof node.si === "number" ? node.si : 0,
    pi: typeof node.pi === "number" ? node.pi : 0,
    step: typeof node.step === "number" ? node.step : 0,
  };
  return { title, titleAuto: title ? titleAuto : true, deck, frames: frames.slice(0, 24) };
}

function safeFileName(title: string): string {
  const cleaned = title.replace(/[\\/:*?"<>|]/g, "").trim().slice(0, 40);
  return `${cleaned || "未命名项目"}-Muse视频项目.json`;
}

function downloadTextFile(text: string, name: string): void {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function fmtSavedAt(date: Date): string {
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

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
    // AI 自动补全（v1.8.0）：工作台按钮调 __museAiFill 打开 React 弹窗；
    // 补全中状态同步回按钮，补全结果经 __museApplyProject 填入（可撤销）。
    // 多项目库（v1.9.0）：整份草稿读写、空白草稿、保存状态、顶栏新建。
    __museGetDeck?: () => Deck;
    // v1.11.0 事件桥：工作台编辑时通知版本号，React 按需读引用（不深拷贝），
    // 替代原先每秒整份草稿深拷贝+全量 JSON 比对的轮询。
    __musePeekDeck?: () => Deck & { version: number };
    __museDeckChanged?: (version: number) => void;
    __museArtUrl?: string;
    __museArtThumbUrl?: string;
    __museBlankDeck?: () => Deck;
    __museLoadDeck?: (deck: Deck) => boolean;
    __museSetSaveStatus?: (text: string, err?: boolean) => void;
    __museToast?: (text: string) => void;
    __museNewProject?: () => void;
    // 项目导入/导出（v1.12.0）：顶栏「项目文件」菜单经此桥接 React。
    __museImportProject?: () => void;
    __museExportProject?: () => void;
    __museAiFill?: () => void;
    __museSetAiFillBusy?: (busy: boolean) => void;
    __museApplyProject?: (project: unknown) => boolean;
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

// 放大播放（v1.7.2，KK 要求）：空间嵌在宿主 iframe 里、未授予 fullscreen
// 权限时，浏览器会把原生播放器的全屏键置灰。给 Demo 与每条已完成成片加
// 明确的「放大播放」按钮，KK 点击时直接调用浏览器全屏权限
// video.requestFullscreen()（iOS 用 webkitEnterFullscreen）；被拒或
// fullscreenEnabled 为 false 时，自动改用页面内全屏遮罩放大播放，
// 打开/关闭都同步播放进度与状态，不丢进度。
type EnlargedVideo = {
  src: string;
  title: string;
  inline: HTMLVideoElement | null;
};

function requestEnlarged(
  video: HTMLVideoElement | null,
  openOverlay: () => void,
): void {
  if (!video) {
    openOverlay();
    return;
  }
  const v = video as HTMLVideoElement & {
    webkitRequestFullscreen?: () => void;
    webkitEnterFullscreen?: () => void;
  };
  // 先直接调用浏览器全屏权限（KK 的点击就是用户手势）。
  if (document.fullscreenEnabled) {
    const request = (v.requestFullscreen ?? v.webkitRequestFullscreen)?.bind(v);
    if (request) {
      let settled = false;
      const onError = () => {
        if (!settled) {
          settled = true;
          openOverlay();
        }
      };
      const clearErrorListener = () =>
        document.removeEventListener("fullscreenerror", onError);
      document.addEventListener("fullscreenerror", onError, { once: true });
      try {
        const result = request() as unknown as Promise<void> | undefined;
        if (result && typeof result.then === "function") {
          result.then(
            () => {
              settled = true;
              clearErrorListener();
            },
            () => {
              clearErrorListener();
              onError();
            },
          );
        } else {
          // 老浏览器 requestFullscreen 无 Promise：等 fullscreenchange 确认，
          // 超时仍未进入全屏就遮罩兜底。
          const onChange = () => {
            if (document.fullscreenElement) {
              settled = true;
              clearErrorListener();
              document.removeEventListener("fullscreenchange", onChange);
            }
          };
          document.addEventListener("fullscreenchange", onChange);
          window.setTimeout(() => {
            document.removeEventListener("fullscreenchange", onChange);
            clearErrorListener();
            if (!document.fullscreenElement) onError();
          }, 1200);
        }
      } catch {
        clearErrorListener();
        onError();
      }
      return;
    }
  }
  // iOS Safari 没有标准 requestFullscreen、fullscreenEnabled 为 false，
  // 用 video 自己的 webkitEnterFullscreen 申请原生全屏。
  if (typeof v.webkitEnterFullscreen === "function") {
    try {
      v.webkitEnterFullscreen();
      return;
    } catch {
      // 落到下面的遮罩兜底
    }
  }
  // 宿主 iframe 未授予 fullscreen 权限等情况：页面内遮罩放大。
  openOverlay();
}

// 页面内全屏遮罩：fixed 铺满、黑底、object-fit contain，关闭按钮 + Esc 关闭。
// 打开时接管内嵌播放器的进度/音量/播放状态并暂停它（避免双声），
// 关闭时把进度与状态同步回内嵌播放器。
function EnlargedPlayer({
  enlarged,
  onClose,
}: {
  enlarged: EnlargedVideo;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const closeRef = useRef<() => void>(() => {});
  const close = () => {
    const v = videoRef.current;
    const inline = enlarged.inline;
    if (v && inline && inline.isConnected) {
      try {
        inline.currentTime = v.currentTime;
      } catch {
        // 内嵌播放器元数据未就绪时忽略，不阻塞关闭
      }
      inline.muted = v.muted;
      inline.volume = v.volume;
      inline.playbackRate = v.playbackRate;
      if (!v.paused && !v.ended) void inline.play().catch(() => {});
      else inline.pause();
    }
    onClose();
  };
  closeRef.current = close;

  useEffect(() => {
    const v = videoRef.current;
    const inline = enlarged.inline;
    if (v && inline) {
      const resumeAt = inline.currentTime;
      const wasPlaying = !inline.paused && !inline.ended;
      v.muted = inline.muted;
      v.volume = inline.volume;
      v.playbackRate = inline.playbackRate;
      inline.pause();
      const apply = () => {
        try {
          v.currentTime = resumeAt;
        } catch {
          // 元数据刚就绪时个别浏览器仍可能拒绝 seek，忽略即可
        }
        if (wasPlaying) void v.play().catch(() => {});
      };
      if (v.readyState >= 1) apply();
      else v.addEventListener("loadedmetadata", apply, { once: true });
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
    // 只在遮罩打开时接管一次播放状态
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${enlarged.title} 放大播放`}
      style={{ position: "fixed", inset: 0, zIndex: 9999, background: "#000" }}
    >
      <video
        ref={videoRef}
        src={enlarged.src}
        controls
        playsInline
        preload="auto"
        aria-label={`${enlarged.title} 视频（放大播放）`}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          background: "#000",
          display: "block",
        }}
      />
      <button
        type="button"
        onClick={close}
        aria-label="关闭放大播放"
        style={{
          position: "absolute",
          top: "calc(12px + env(safe-area-inset-top, 0px))",
          right: 12,
          minHeight: 40,
          padding: "0 16px",
          borderRadius: 999,
          border: "1px solid rgba(255,255,255,.35)",
          background: "rgba(0,0,0,.55)",
          color: "#fff",
          fontSize: 14,
          cursor: "pointer",
        }}
      >
        关闭 ✕
      </button>
    </div>,
    document.body,
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const [sbMount, setSbMount] = useState<HTMLElement | null>(null);
  const [notice, setNotice] = useState("");
  // 放大播放遮罩（原生全屏被拒时的兜底，见 requestEnlarged）。
  const [enlarged, setEnlarged] = useState<EnlargedVideo | null>(null);
  const demoVideoRef = useRef<HTMLVideoElement | null>(null);
  const enlarge = (video: HTMLVideoElement | null, src: string, title: string) =>
    requestEnlarged(video, () => setEnlarged({ src, title, inline: video }));
  const startedRef = useRef(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  // 工作台当前草稿的引用镜像（事件桥同步时更新），生成/补全等动作读它，
  // 不等 React 状态刷新也不会拿到旧草稿。
  const projectRef = useRef<Project | null>(null);
  const shotKeysRef = useRef<string[]>([]);
  const syncDeckRef = useRef<() => void>(() => {});
  const scheduleSyncRef = useRef<() => void>(() => {});

  // AI 成片分页（v1.9.0）：游标分页 +「加载更多」，不再只取最新 30 条；
  // Demo 单独查询置顶，成片再多也不会被挤掉。
  const jobs = useInfiniteQuery({
    queryKey: ["jobs"],
    queryFn: ({ pageParam }) => api.listJobs({ limit: 10, cursor: pageParam }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
    refetchInterval: (query) =>
      query.state.data?.pages.some((pg) => pg.jobs.some((j) => j.status === "generating"))
        ? 5000
        : false,
  });
  const demoQuery = useQuery({
    queryKey: ["demoJob"],
    queryFn: () => api.getDemoJob({}),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["jobs"] });
    queryClient.invalidateQueries({ queryKey: ["demoJob"] });
  };

  const generate = useMutation({
    mutationFn: (args: {
      prompt: string;
      projectId: number | null;
      projectTitle: string | null;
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

  // 多项目库（v1.9.0，KK 要求真正的多项目库）：八步草稿存服务端 projects
  // 表，顶栏项目卡片新建/切换/重命名/删除（v1.10.0 卡片化）；编辑防抖自动保存到当前
  // 项目并显示已保存状态；新建/切换前先保存当前草稿，保存失败不切换；
  // 首次打开把本机现有草稿迁移为第一个项目，不丢当前草稿。
  const [projMount, setProjMount] = useState<HTMLElement | null>(null);
  // 「···」三点挂载点（v1.10.1）：顶栏末尾单独一个 div，三点固定靠右。
  const [projDotsMount, setProjDotsMount] = useState<HTMLElement | null>(null);
  const [currentProjectId, setCurrentProjectId] = useState<number | null>(null);
  const [projOpen, setProjOpen] = useState(false);
  const [projBusy, setProjBusy] = useState(false);
  const [projError, setProjError] = useState("");
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameText, setRenameText] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  // 卡片小 × 删除（KK 要求）：确认框挂在卡片条下方，与三点面板里的
  // 删除确认分开，点 × 不误触切换/拖动。
  const [cardDeletingId, setCardDeletingId] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<"loading" | "saved" | "dirty" | "saving" | "error">(
    "loading",
  );
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const currentIdRef = useRef<number | null>(null);
  const currentTitleRef = useRef<string | null>(null);
  const projectsRef = useRef<ProjectSummary[]>([]);
  const syncDoneRef = useRef(false);
  const initStartedRef = useRef(false);
  const lastSavedJsonRef = useRef<string | null>(null);
  const pendingSaveRef = useRef<{ id: number; json: string; theme: string } | null>(null);
  const saveTimerRef = useRef<number | undefined>(undefined);
  const flushingRef = useRef<Promise<boolean> | null>(null);
  const projBusyRef = useRef(false);
  // 顶栏项目卡片（v1.10.0，KK 要求）：按顶栏可用宽度放卡片、放不下的
  // 进「···」，卡片可拖动排序并持久化到服务端 sort_order。
  const [stripWidth, setStripWidth] = useState(0);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dragOrder, setDragOrder] = useState<number[] | null>(null);
  const dragInfoRef = useRef<{
    id: number;
    startX: number;
    centers: { id: number; cx: number }[];
    origIds: number[];
    visibleIds: number[];
    start: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(0);
  // 拖动动效（KK 要求）：拖着的卡片跟手移动、略放大带阴影，其他卡片
  // FLIP 平滑让位，松手落位过渡，不生硬跳变。
  const [dragShift, setDragShift] = useState(0);
  const cardElsRef = useRef(new Map<number, HTMLElement>());
  const prevCardLeftRef = useRef(new Map<number, number>());
  const orderAnimRef = useRef(0);
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const measure = () => setStripWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [projMount]);

  // 拖动/上下移后的新顺序：先本地乐观更新，再存服务端；失败回滚并提示。
  const applyProjectOrder = async (ids: number[]) => {
    orderAnimRef.current = Date.now();
    const prev = projectsRef.current;
    if (ids.join(",") === prev.map((p) => p.id).join(",")) return;
    const byId = new Map(prev.map((p) => [p.id, p]));
    const optimistic = ids
      .map((id) => byId.get(id))
      .filter((p): p is ProjectSummary => Boolean(p));
    queryClient.setQueryData<{ projects: ProjectSummary[] }>(["projects"], {
      projects: optimistic,
    });
    try {
      const res = await api.reorderProjects({ ids });
      queryClient.setQueryData<{ projects: ProjectSummary[] }>(["projects"], {
        projects: res.projects,
      });
    } catch (e) {
      queryClient.setQueryData<{ projects: ProjectSummary[] }>(["projects"], {
        projects: prev,
      });
      window.__museToast?.(
        `排序没保存成功，已恢复原顺序：${e instanceof Error ? e.message : "请稍后再试"}`,
      );
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
    }
  };
  const moveProject = (id: number, dir: -1 | 1) => {
    const ids = projectsRef.current.map((p) => p.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    const next = [...ids];
    const [moved] = next.splice(i, 1);
    if (moved == null) return;
    next.splice(j, 0, moved);
    void applyProjectOrder(next);
  };

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.listProjects({}),
  });
  const projectList = projectsQuery.data?.projects ?? [];
  projectsRef.current = projectList;
  const currentProject = projectList.find((p) => p.id === currentProjectId) ?? null;
  currentTitleRef.current = currentProject?.title ?? null;

  const saveStatusText =
    saveState === "loading"
      ? "项目库打开中…"
      : saveState === "dirty"
        ? "未保存…"
        : saveState === "saving"
          ? "保存中…"
          : saveState === "error"
            ? "保存失败 · 本机已缓存"
            : savedAt
              ? `已保存 ${fmtSavedAt(savedAt)}`
              : "已保存";
  const saveStatusRef = useRef(saveStatusText);
  saveStatusRef.current = saveStatusText;
  useEffect(() => {
    window.__museSetSaveStatus?.(saveStatusText, saveState === "error");
  }, [saveStatusText, saveState]);

  const setCurrentProject = (id: number) => {
    currentIdRef.current = id;
    setCurrentProjectId(id);
    try {
      localStorage.setItem("museCurrentProjectId", String(id));
    } catch {
      // 本机存储不可用时本次会话内仍记住当前项目
    }
  };

  // 当前草稿序列化（只在真正保存/比对时做一次，不再每秒深拷贝比对）。
  const currentDeckJson = (): string | null => {
    const peek = window.__musePeekDeck?.();
    if (!peek) return null;
    return JSON.stringify({ d: peek.d, si: peek.si, pi: peek.pi, step: peek.step });
  };

  // 把当前工作台草稿抓进待保存队列（切换/新建前调用，保证最后一秒的
  // 编辑也先保存）。
  const capturePending = () => {
    if (!syncDoneRef.current || !currentIdRef.current) return;
    const peek = window.__musePeekDeck?.();
    const json = currentDeckJson();
    if (!peek || json == null) return;
    if (json === lastSavedJsonRef.current) {
      pendingSaveRef.current = null;
      setSaveState((prev) => (prev === "dirty" ? "saved" : prev));
      return;
    }
    pendingSaveRef.current = {
      id: currentIdRef.current,
      json,
      theme: peek.d.theme ?? "",
    };
  };

  const flushSave = async (): Promise<boolean> => {
    capturePending();
    if (flushingRef.current) {
      const ok = await flushingRef.current;
      if (!pendingSaveRef.current) return ok;
      if (!ok) return false;
    }
    if (!pendingSaveRef.current) return true;
    const run = (async (): Promise<boolean> => {
      while (pendingSaveRef.current) {
        const pending = pendingSaveRef.current;
        if (pending.json === lastSavedJsonRef.current) {
          pendingSaveRef.current = null;
          break;
        }
        setSaveState("saving");
        try {
          const summary = projectsRef.current.find((p) => p.id === pending.id);
          const res = await api.saveProject({
            id: pending.id,
            title: summary?.titleAuto ? deriveTitle(pending.theme) : undefined,
            theme: pending.theme.slice(0, 500),
            data: pending.json,
          });
          lastSavedJsonRef.current = pending.json;
          if (pendingSaveRef.current?.json === pending.json) pendingSaveRef.current = null;
          setSavedAt(new Date());
          setSaveState(pendingSaveRef.current ? "dirty" : "saved");
          setProjError("");
          queryClient.setQueryData<{ projects: ProjectSummary[] }>(["projects"], (old) =>
            old
              ? {
                  projects: old.projects.map((p) =>
                    p.id === res.project.id ? res.project : p,
                  ),
                }
              : old,
          );
        } catch (e) {
          setSaveState("error");
          setProjError(
            `自动保存失败：${e instanceof Error ? e.message : "请稍后再试"}。草稿还保存在本机，点「重试保存」。`,
          );
          return false;
        }
      }
      return true;
    })();
    flushingRef.current = run;
    try {
      return await run;
    } finally {
      if (flushingRef.current === run) flushingRef.current = null;
    }
  };
  const flushSaveRef = useRef(flushSave);
  flushSaveRef.current = flushSave;

  // 编辑自动保存（防抖，v1.11.0 事件桥）：工作台每次编辑只发版本号通知，
  // 这里只标脏并重置 900ms 计时；到点 flush 时才序列化一次并与已保存比对，
  // 内容没变（比如撤销回原样）就不发请求。带参考图的大草稿不再每秒克隆。
  const scheduleAutosave = () => {
    if (!syncDoneRef.current || !currentIdRef.current || projBusyRef.current) return;
    setSaveState((prev) => (prev === "saving" ? prev : "dirty"));
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => void flushSaveRef.current(), 900);
  };
  const scheduleAutosaveRef = useRef(scheduleAutosave);
  scheduleAutosaveRef.current = scheduleAutosave;

  // 打开某个已存项目到工作台（切换/删当前后落点共用）。
  const loadProjectById = async (id: number) => {
    const res = await api.getProject({ id });
    if (!res.project) throw new Error("这个项目已经不在项目库里了");
    let deck: Deck;
    try {
      deck = JSON.parse(res.project.data) as Deck;
    } catch {
      throw new Error("这个项目的草稿读不出来，没有切换");
    }
    if (!window.__museLoadDeck?.(deck)) throw new Error("这个项目的草稿格式不对，没有切换");
    setCurrentProject(id);
    pendingSaveRef.current = null;
    lastSavedJsonRef.current = currentDeckJson() ?? JSON.stringify(deck);
    setSavedAt(new Date(res.project.updated_at));
    setSaveState("saved");
    return res.project;
  };

  const switchProject = async (id: number) => {
    if (projBusyRef.current) return;
    if (id === currentIdRef.current) {
      setProjOpen(false);
      return;
    }
    projBusyRef.current = true;
    setProjBusy(true);
    setProjError("");
    try {
      window.clearTimeout(saveTimerRef.current);
      // 切换前自动保存当前草稿；保存失败就停留在当前项目，不丢内容。
      if (!(await flushSaveRef.current())) {
        throw new Error("当前项目没保存成功，已停留在当前项目，没有切换。");
      }
      const opened = await loadProjectById(id);
      setProjOpen(false);
      setRenamingId(null);
      setDeletingId(null);
      window.__museToast?.(`已切换到「${opened.title}」`);
    } catch (e) {
      setProjError(e instanceof Error ? e.message : "切换失败，请稍后再试");
    } finally {
      projBusyRef.current = false;
      setProjBusy(false);
    }
  };

  const newProject = async () => {
    if (projBusyRef.current) return;
    if (!syncDoneRef.current) {
      setProjError("项目库还没打开，先稍等一下再新建。");
      setProjOpen(true);
      return;
    }
    projBusyRef.current = true;
    setProjBusy(true);
    setProjError("");
    try {
      window.clearTimeout(saveTimerRef.current);
      // 新建前自动保存当前草稿；保存失败不新建，免得当前内容无处安放。
      if (!(await flushSaveRef.current())) {
        setProjOpen(true);
        throw new Error("当前项目没保存成功，没有新建项目。");
      }
      const blank = window.__museBlankDeck?.();
      if (!blank) throw new Error("工作台还没准备好");
      const created = await api.createProject({
        title: "未命名项目",
        titleAuto: true,
        theme: "",
        data: JSON.stringify(blank),
      });
      if (!window.__museLoadDeck?.(blank)) throw new Error("新项目没能打开");
      setCurrentProject(created.project.id);
      pendingSaveRef.current = null;
      lastSavedJsonRef.current = currentDeckJson() ?? JSON.stringify(blank);
      setSavedAt(new Date());
      setSaveState("saved");
      setProjOpen(false);
      setRenamingId(null);
      setDeletingId(null);
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      window.__museToast?.("已新建项目，上一个项目已自动保存");
      window.setTimeout(() => document.getElementById("theme")?.focus(), 60);
    } catch (e) {
      setProjError(e instanceof Error ? e.message : "新建项目失败，请稍后再试");
      setProjOpen(true);
    } finally {
      projBusyRef.current = false;
      setProjBusy(false);
    }
  };
  const newProjectRef = useRef(newProject);
  newProjectRef.current = newProject;

  const renameProject = async (id: number) => {
    const title = renameText.trim();
    if (!title) {
      setProjError("项目名不能为空，写一个名字再保存。");
      return;
    }
    if (projBusyRef.current) return;
    projBusyRef.current = true;
    setProjBusy(true);
    setProjError("");
    try {
      const res = await api.renameProject({ id, title: title.slice(0, 80) });
      queryClient.setQueryData<{ projects: ProjectSummary[] }>(["projects"], (old) =>
        old
          ? { projects: old.projects.map((p) => (p.id === id ? res.project : p)) }
          : old,
      );
      setRenamingId(null);
      window.__museToast?.(`已重命名为「${res.project.title}」`);
    } catch (e) {
      setProjError(e instanceof Error ? e.message : "重命名失败，请稍后再试");
    } finally {
      projBusyRef.current = false;
      setProjBusy(false);
    }
  };

  const deleteProject = async (id: number) => {
    if (projBusyRef.current) return;
    const target = projectsRef.current.find((p) => p.id === id);
    const wasCurrent = id === currentIdRef.current;
    projBusyRef.current = true;
    setProjBusy(true);
    setProjError("");
    try {
      if (wasCurrent) {
        // 删当前项目：未保存编辑随草稿一起删（确认文案已明示），不再回存。
        window.clearTimeout(saveTimerRef.current);
        pendingSaveRef.current = null;
      }
      await api.deleteProject({ id });
      setDeletingId(null);
      setCardDeletingId(null);
      setRenamingId(null);
      const remaining = projectsRef.current.filter((p) => p.id !== id);
      queryClient.setQueryData<{ projects: ProjectSummary[] }>(["projects"], {
        projects: remaining,
      });
      if (wasCurrent) {
        const delIdx = projectsRef.current.findIndex((p) => p.id === id);
        const next = remaining[Math.min(Math.max(delIdx, 0), remaining.length - 1)];
        if (next) {
          await loadProjectById(next.id);
        } else {
          // 删掉最后一个项目后自动建一个空白项目，免得下次打开把本机
          // 缓存里的已删草稿又迁移回来。
          const blank = window.__museBlankDeck?.();
          if (!blank) throw new Error("工作台还没准备好");
          const created = await api.createProject({
            title: "未命名项目",
            titleAuto: true,
            theme: "",
            data: JSON.stringify(blank),
          });
          if (!window.__museLoadDeck?.(blank)) throw new Error("新项目没能打开");
          setCurrentProject(created.project.id);
          lastSavedJsonRef.current = currentDeckJson() ?? JSON.stringify(blank);
          setSavedAt(new Date());
          setSaveState("saved");
          await queryClient.invalidateQueries({ queryKey: ["projects"] });
        }
      }
      window.__museToast?.(
        `已删除项目「${target?.title ?? ""}」，AI 成片保留`,
      );
    } catch (e) {
      setProjError(e instanceof Error ? e.message : "删除项目失败，请稍后再试");
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
    } finally {
      projBusyRef.current = false;
      setProjBusy(false);
    }
  };

  // 项目导入/导出（v1.12.0，KK 要求）：导出当前或指定项目成一个文件，
  // 别的 Muse 的空间导入后完整还原成一个新项目（不覆盖现有项目）。
  const [importOpen, setImportOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [exportBusyId, setExportBusyId] = useState<number | "current" | null>(null);

  const exportProject = async (id: number | null) => {
    if (exportBusyId != null) return;
    setExportBusyId(id ?? "current");
    setProjError("");
    try {
      let title: string;
      let titleAuto: boolean;
      let deck: Deck;
      if (id == null || id === currentIdRef.current) {
        // 导出的是屏幕上这份最新草稿；顺手自动保存，保存失败也不挡导出。
        void flushSaveRef.current();
        const peek = window.__musePeekDeck?.();
        if (!peek) throw new Error("工作台还没准备好，稍等一下再导出。");
        deck = JSON.parse(
          JSON.stringify({ d: peek.d, si: peek.si, pi: peek.pi, step: peek.step }),
        ) as Deck;
        const cur = projectsRef.current.find((p) => p.id === currentIdRef.current);
        title = cur?.title ?? deriveTitle(deck.d.theme ?? "");
        titleAuto = cur?.titleAuto ?? true;
      } else {
        const res = await api.getProject({ id });
        if (!res.project) throw new Error("这个项目已经不在项目库里了，没有导出。");
        deck = JSON.parse(res.project.data) as Deck;
        title = res.project.title;
        titleAuto = res.project.titleAuto;
      }
      // 已生成的分镜图一并带上，导入那边打开就能看到、生成视频也能带入。
      const shots = Array.isArray(deck.d.shots) ? deck.d.shots : [];
      const keys = shots.map((s) =>
        computeShotKey(
          deck.d as unknown as Record<string, unknown>,
          s as unknown as Record<string, unknown>,
        ),
      );
      const frames: ExportedFrame[] = [];
      let frameMissed = 0;
      if (keys.length) {
        const listed = await api.listStoryboard({ shotKeys: keys });
        const byKey = new Map(listed.frames.map((f) => [f.shotKey, f]));
        for (let i = 0; i < shots.length; i++) {
          const f = byKey.get(keys[i] ?? "");
          if (!f || f.status !== "done" || !f.imageUrl) continue;
          try {
            const ref = await fetchAsRef(i, shots[i]?.title ?? "", f.imageUrl);
            frames.push({
              shotIndex: i,
              shotKey: keys[i] ?? "",
              title: shots[i]?.title ?? "",
              ratio: f.ratio,
              isDemo: f.isDemo,
              mimeType: ref.mimeType,
              dataBase64: ref.dataBase64,
            });
          } catch {
            frameMissed += 1;
          }
        }
      }
      const file = {
        format: PROJECT_FILE_FORMAT,
        formatVersion: 1,
        app: "Muse视频生成",
        appVersion: APP_VERSION,
        exportedAt: new Date().toISOString(),
        project: { title, titleAuto, theme: (deck.d.theme ?? "").slice(0, 500) },
        deck,
        storyboardFrames: frames,
      };
      downloadTextFile(JSON.stringify(file, null, 2), safeFileName(title));
      setProjOpen(false);
      window.__museToast?.(
        `已导出项目「${title}」：八步内容${frames.length ? `和 ${frames.length} 张分镜图` : ""}都在这一个文件里，在另一个 Muse 的「Muse视频生成」里点「导入项目」选它即可完整还原${frameMissed ? `（${frameMissed} 张分镜图没能读出来，未带上）` : ""}`,
      );
    } catch (e) {
      setProjError(e instanceof Error ? e.message : "导出项目失败，请稍后再试");
      setProjOpen(true);
    } finally {
      setExportBusyId(null);
    }
  };
  const exportProjectRef = useRef(exportProject);
  exportProjectRef.current = exportProject;

  const importProject = async (text: string) => {
    if (importBusy || projBusyRef.current) return;
    setImportBusy(true);
    setImportError("");
    try {
      if (!syncDoneRef.current) throw new Error("项目库还没打开，先稍等一下再导入。");
      if (text.length > 40_000_000) throw new Error("这个项目文件太大了（超过 40MB），没有导入。");
      const parsed = parseProjectImport(text);
      projBusyRef.current = true;
      setProjBusy(true);
      try {
        window.clearTimeout(saveTimerRef.current);
        // 导入前先保存当前项目；保存失败就不导入，免得当前内容被顶掉。
        if (!(await flushSaveRef.current())) {
          throw new Error("当前项目没保存成功，没有导入。先点「重试保存」，保存好再导入。");
        }
        // 同名项目已存在就加后缀，不和原来的混在一起。
        const baseTitle = parsed.title ?? deriveTitle(parsed.deck.d.theme ?? "");
        const existing = new Set(projectsRef.current.map((p) => p.title));
        let title = baseTitle;
        if (existing.has(title)) {
          title = `${baseTitle}（导入）`.slice(0, 80);
          let n = 2;
          while (existing.has(title)) {
            title = `${baseTitle}（导入${n}）`.slice(0, 80);
            n += 1;
          }
        }
        const created = await api.createProject({
          title,
          titleAuto: parsed.title ? parsed.titleAuto : true,
          theme: (parsed.deck.d.theme ?? "").slice(0, 500),
          data: JSON.stringify(parsed.deck),
        });
        if (!window.__museLoadDeck?.(parsed.deck)) {
          throw new Error("导入的项目草稿格式不对，已建的项目卡片可以删掉重试。");
        }
        setCurrentProject(created.project.id);
        pendingSaveRef.current = null;
        lastSavedJsonRef.current = currentDeckJson() ?? JSON.stringify(parsed.deck);
        setSavedAt(new Date());
        setSaveState("saved");
        await queryClient.invalidateQueries({ queryKey: ["projects"] });
        // 还原导出文件里带的分镜图（按镜头序号对到导入后的 shot_key）。
        let frameNote = "";
        if (parsed.frames.length) {
          const peek = window.__musePeekDeck?.();
          const shots = peek?.d.shots ?? parsed.deck.d.shots ?? [];
          const keys = shots.map((s) =>
            computeShotKey(
              (peek?.d ?? parsed.deck.d) as unknown as Record<string, unknown>,
              s as unknown as Record<string, unknown>,
            ),
          );
          const toRestore = parsed.frames
            .filter((f) => f.shotIndex >= 0 && f.shotIndex < keys.length)
            .map((f) => ({
              shotKey: keys[f.shotIndex] ?? f.shotKey,
              title: typeof f.title === "string" ? f.title.slice(0, 200) : "",
              ratio: typeof f.ratio === "string" ? f.ratio.slice(0, 20) : "16:9",
              isDemo: f.isDemo === true,
              mimeType: (REF_MIMES as readonly string[]).includes(f.mimeType)
                ? f.mimeType
                : ("image/webp" as const),
              dataBase64: f.dataBase64,
            }))
            .filter((f) => f.shotKey);
          if (toRestore.length) {
            try {
              const res = await api.restoreStoryboardFrames({ frames: toRestore });
              frameNote = `，${res.restored + res.kept} 张分镜图已还原`;
              await queryClient.invalidateQueries({ queryKey: ["storyboard"] });
            } catch (e) {
              frameNote = `；分镜图没能还原（${e instanceof Error ? e.message : "请稍后再试"}），项目文字内容已完整导入`;
            }
          }
        }
        setImportOpen(false);
        setProjOpen(false);
        setRenamingId(null);
        setDeletingId(null);
        const shotCount = parsed.deck.d.shots?.length ?? 0;
        const peopleCount = parsed.deck.d.people?.length ?? 0;
        window.__museToast?.(
          `已导入项目「${title}」：环境、人物 ${peopleCount} 个、分镜 ${shotCount} 个镜头等八步内容已完整还原${frameNote}`,
        );
      } finally {
        projBusyRef.current = false;
        setProjBusy(false);
      }
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "导入项目失败，请稍后再试");
    } finally {
      setImportBusy(false);
    }
  };
  const openImportRef = useRef(() => {});
  openImportRef.current = () => {
    setImportError("");
    setImportOpen(true);
  };

  // 首次打开项目库：库为空时把本机现有草稿迁移为第一个项目（标题取
  // 主题）；库里已有项目时打开上次的当前项目，本机缓存与服务端不一致
  // 时以本机为准回存（关页面前没来得及自动保存的编辑不丢）；本机没有
  // 当前项目记录（新设备）则打开第一张项目卡片，不另建重复项目。
  useEffect(() => {
    if (initStartedRef.current) return;
    if (projectsQuery.isError) {
      setSaveState("error");
      setProjError("项目库读取失败，草稿保存在本机。点「重试打开项目库」。");
      return;
    }
    if (!projectsQuery.data) return;
    initStartedRef.current = true;
    const list = projectsQuery.data.projects;
    void (async () => {
      try {
        let peek = window.__musePeekDeck?.();
        for (let i = 0; !peek && i < 50; i++) {
          await new Promise((r) => setTimeout(r, 100));
          peek = window.__musePeekDeck?.();
        }
        const deck: Deck | undefined = peek
          ? { d: peek.d, si: peek.si, pi: peek.pi, step: peek.step }
          : undefined;
        if (!deck) throw new Error("工作台还没准备好");
        if (!list.length) {
          const created = await api.createProject({
            title: deriveTitle(deck.d.theme ?? ""),
            titleAuto: true,
            theme: (deck.d.theme ?? "").slice(0, 500),
            data: JSON.stringify(deck),
            onlyIfEmpty: true,
          });
          setCurrentProject(created.project.id);
          lastSavedJsonRef.current = JSON.stringify(deck);
          syncDoneRef.current = true;
          setSavedAt(new Date());
          setSaveState("saved");
          await queryClient.invalidateQueries({ queryKey: ["projects"] });
          return;
        }
        let localId: number | null = null;
        try {
          const raw = localStorage.getItem("museCurrentProjectId");
          localId = raw ? Number(raw) || null : null;
        } catch {
          localId = null;
        }
        const chosen = list.find((p) => p.id === localId) ?? list[0];
        if (!chosen) throw new Error("项目库是空的");
        if (chosen.id === localId) {
          // 本机草稿就是这个项目的最新状态：与服务端比对，不一致就回存。
          setCurrentProject(chosen.id);
          syncDoneRef.current = true;
          const localJson = JSON.stringify(deck);
          const server = await api.getProject({ id: chosen.id });
          if (server.project && server.project.data !== localJson) {
            pendingSaveRef.current = {
              id: chosen.id,
              json: localJson,
              theme: deck.d.theme ?? "",
            };
            setSaveState("dirty");
            await flushSaveRef.current();
          } else {
            lastSavedJsonRef.current = localJson;
            setSavedAt(new Date(chosen.updated_at));
            setSaveState("saved");
          }
        } else {
          await loadProjectById(chosen.id);
          syncDoneRef.current = true;
        }
      } catch (e) {
        initStartedRef.current = false;
        syncDoneRef.current = false;
        setSaveState("error");
        setProjError(
          `项目库打开失败：${e instanceof Error ? e.message : "请稍后再试"}。草稿保存在本机，点「重试打开项目库」。`,
        );
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectsQuery.data, projectsQuery.isError]);

  // 点项目库外面或按 Esc 收起列表。
  useEffect(() => {
    if (!projOpen && cardDeletingId == null) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("#projMount, #projDotsMount")) {
        setProjOpen(false);
        setCardDeletingId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProjOpen(false);
        setCardDeletingId(null);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [projOpen, cardDeletingId]);

  // 分镜图：事件桥同步工作台当前项目（v1.11.0，替代 1 秒轮询深拷贝）。
  // 工作台编辑时发版本号通知，150ms 合并后读引用同步：浅拷贝触发渲染，
  // 镜头/人物等嵌套对象共享引用不克隆（图片字符串更不会复制）。
  const [project, setProject] = useState<Project | null>(null);
  const [shotKeys, setShotKeys] = useState<string[]>([]);
  // 分镜图区挂在第 05 步「分镜脚本」下方（#form 之后），只在该步显示。
  const [onStoryboardStep, setOnStoryboardStep] = useState(false);
  const syncTimerRef = useRef<number | undefined>(undefined);
  const syncDeckNow = () => {
    const peek = window.__musePeekDeck?.();
    if (!peek) return;
    projectRef.current = peek.d;
    setProject({ ...peek.d });
    const keys = window.__museShotKeys?.() ?? [];
    shotKeysRef.current = keys;
    setShotKeys((prev) => (prev.join("|") === keys.join("|") ? prev : keys));
    setOnStoryboardStep(peek.step === 4);
  };
  syncDeckRef.current = syncDeckNow;
  scheduleSyncRef.current = () => {
    window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => syncDeckRef.current(), 150);
  };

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
    const proj = projectRef.current ?? project;
    const keys = shotKeysRef.current.length ? shotKeysRef.current : shotKeys;
    const s = proj?.shots[i];
    if (!s || s.image) return false;
    const f = frameByKey.get(keys[i] ?? "");
    if (f?.status === "done" && f.imageUrl) return f.isDemo;
    if (f?.status === "generating" && !f.isDemo) return false;
    return /^火车窗外/.test(proj?.theme ?? "") && i < 3;
  };
  const refChoiceKey = (i: number) =>
    `${(shotKeysRef.current.length ? shotKeysRef.current : shotKeys)[i] ?? ""}:${isDemoFrame(i) ? "demo" : "user"}`;
  const isRefOn = (i: number) => {
    const key = (shotKeysRef.current.length ? shotKeysRef.current : shotKeys)[i] ?? "";
    if (!key) return true;
    const choice = refChoice[refChoiceKey(i)];
    if (typeof choice === "boolean") return choice;
    return !isDemoFrame(i);
  };
  const toggleRef = (i: number) => {
    const key = (shotKeysRef.current.length ? shotKeysRef.current : shotKeys)[i] ?? "";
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
    syncDeckRef.current();
    const proj = projectRef.current ?? project;
    const keys = shotKeysRef.current.length ? shotKeysRef.current : shotKeys;
    const shots = proj?.shots ?? [];
    const isTrain = /^火车窗外/.test(proj?.theme ?? "");
    const builtin = [storyboardTrain1, storyboardTrain2, storyboardTrain3];
    const sources: { shotIndex: number; title: string; url: string }[] = [];
    shots.forEach((s, i) => {
      if (!isRefOn(i)) return; // 这张图被 KK 关掉了带入，不上传
      const f = frameByKey.get(keys[i] ?? "");
      const url =
        s.image ||
        (f?.status === "done" && f.imageUrl ? f.imageUrl : "") ||
        (isTrain && i < 3 ? (builtin[i] ?? "") : "");
      if (url) sources.push({ shotIndex: i, title: s.title ?? "", url });
    });
    // 逐张读取转 base64，避免 12 张图同时驻留 blob+字节+base64 三份。
    const refs: StoryboardRef[] = [];
    for (const src of sources.slice(0, MAX_REFS)) {
      refs.push(await fetchAsRef(src.shotIndex, src.title, src.url));
    }
    return refs;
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
      syncDeckRef.current();
      const proj = projectRef.current ?? project;
      const keys = shotKeysRef.current.length ? shotKeysRef.current : shotKeys;
      if (!proj) throw new Error("工作台还没准备好");
      return api.generateStoryboard({
        frames: indices.slice(0, 24).map((i) => ({
          shotKey: keys[i] ?? "",
          title: proj.shots[i]?.title ?? "",
          prompt: framePrompt(proj, proj.shots[i] as ProjectShot, i),
          ratio: proj.ratio,
        })),
      });
    },
    onSuccess: () => {
      setSbNotice("");
      queryClient.invalidateQueries({ queryKey: ["storyboard"] });
    },
    onError: (e) => setSbNotice(`提交失败：${e instanceof Error ? e.message : "请稍后再试"}`),
  });

  // AI 自动补全（v1.8.0，KK 要求）：第 01 步「找灵感」右手边的按钮打开
  // 这个弹窗，用户用一段话说想法，服务端把八步流程全部补全后填入现有
  // 字段（覆盖当前草稿，填入作为一步可撤销），用户再在此基础上修改。
  const [aiOpen, setAiOpen] = useState(false);
  const [aiIdea, setAiIdea] = useState("");
  const [aiError, setAiError] = useState("");
  const aiFill = useMutation({
    mutationFn: (idea: string) => {
      syncDeckRef.current();
      const proj = projectRef.current ?? project;
      const total = (proj?.shots ?? []).reduce((n, s) => n + (s.len || 0), 0);
      return api.aiFillProject({
        idea,
        ratio: proj?.ratio || "16:9",
        durationSecs: Math.min(180, Math.max(3, Math.round(total * 10) / 10 || 20)),
        resolution: proj?.resolution || "1080P",
        fps: proj?.fps || 30,
      });
    },
    onSuccess: (data) => {
      const applied = window.__museApplyProject?.(data.project) ?? false;
      if (applied) {
        setAiError("");
        setAiOpen(false);
      } else {
        setAiError("补全结果没能填入工作台，当前草稿未改动，请再试一次。");
      }
    },
    onError: (e) =>
      setAiError(e instanceof Error ? e.message : "AI 自动补全失败，请稍后再试。"),
  });
  const openAiFill = () => {
    if (aiFill.isPending) return;
    syncDeckRef.current();
    // 预填当前主题：用户多半已经把想法写在主题框里，确认或改一句即可。
    setAiIdea((prev) => prev || ((projectRef.current ?? project)?.theme ?? "").slice(0, 2000));
    setAiError("");
    setAiOpen(true);
  };
  const openAiFillRef = useRef(openAiFill);
  openAiFillRef.current = openAiFill;
  useEffect(() => {
    window.__museSetAiFillBusy?.(aiFill.isPending);
  }, [aiFill.isPending]);
  const submitAiFill = () => {
    const idea = aiIdea.trim();
    if (!idea) {
      setAiError("先用一句话说说你想拍什么，再点开始补全。");
      return;
    }
    setAiError("");
    aiFill.mutate(idea);
  };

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
      // 生成前顺手把当前草稿自动保存落盘（不阻塞生成，归属按当前项目记）。
      void flushSaveRef.current();
      // 已有分镜图自动带入参考；读取失败就如实提示并停下，不静默丢图。
      collectRef
        .current()
        .then((storyboardRefs) => {
          generateRef.current.mutate(
            {
              prompt: text,
              projectId: currentIdRef.current,
              projectTitle: currentTitleRef.current,
              ratio,
              durationSecs,
              storyboardRefs,
            },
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

    window.__museAiFill = () => openAiFillRef.current();
    window.__museNewProject = () => void newProjectRef.current();
    window.__museImportProject = () => openImportRef.current();
    window.__museExportProject = () => void exportProjectRef.current(null);

    const style = document.createElement("style");
    style.textContent =
      ORIGINAL_CSS +
      "@media(max-width:860px){.bar{gap:2px;padding:0 6px}.bar .brand{font-size:12px;gap:2px;white-space:nowrap;letter-spacing:0}.brand span{font-size:9px!important;white-space:nowrap;margin-left:0!important}.brand img{width:24px!important;height:24px!important}.bar .history{display:none}#stepsBtn{padding:0 3px;font-size:11px;gap:2px}.bar .previewjump{width:28px;flex:none}}" +
      // 顶栏项目卡片条（v1.10.0）：去掉「影视分镜提示词工作台」后，
      // 顶栏主要放项目卡片；卡片区吃掉全部可用宽度，放几张由 JS 量宽决定。
      "#projMount{flex:1 1 0;min-width:0;position:relative;margin-left:4px}" +
      // 「···」固定顶栏最右（v1.10.1，KK 要求）：挂载点在顶栏末尾，
      // 不随卡片多少移动；面板从三点下方右对齐展开。
      "#projDotsMount{flex:none;position:relative;display:flex;align-items:center}" +
      ".bar .brand{flex:none;white-space:nowrap}.bar .grow{display:none}.bar .btnnew{display:none!important}" +
      ".muse-proj-card:focus-visible{outline:2px solid #ff9069;outline-offset:2px}.muse-proj-card button:hover{background:#ffffff14!important;color:#ff9d8a!important}" +
      ".muse-proj-panel{position:absolute;top:calc(100% + 10px);right:0;width:min(440px,94vw);max-height:min(72dvh,640px);overflow:auto;background:#1d1d21;border:1px solid #3b3b41;border-radius:14px;box-shadow:0 22px 58px #0009;padding:14px;z-index:60;color:#f5f4f2;text-align:left}" +
      "@media(max-width:1100px){.bar .status{display:none}.bar .menu{display:none}}" +
      // 手机窄屏：顶栏两行——第一行品牌+步骤按钮，第二行整行放项目
      // 卡片（少放几张、多进三点），卡片名可辨认、按钮不重叠。
      "@media(max-width:860px){:root{--bar:108px}.bar{flex-wrap:wrap;height:var(--bar);align-content:center;row-gap:6px;padding:6px 10px}#projMount{order:10;flex:1 1 calc(100% - 76px);margin-left:0}#projDotsMount{order:11}#stepsBtn{margin-left:auto}.muse-proj-panel{position:fixed;left:8px;right:8px;top:calc(var(--bar) + 6px);width:auto;max-height:calc(100dvh - var(--bar) - 20px)}#fileButton{display:none!important}}" +
      ".muse-dot{width:9px;height:9px;border-radius:50%;flex:none}" +
      ".muse-dot-gen{background:#ff8055;animation:musePulse 1.2s ease-in-out infinite}" +
      "@keyframes musePulse{0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(255,128,85,.45)}50%{opacity:.55;box-shadow:0 0 0 5px rgba(255,128,85,0)}}" +
      ".muse-progress{height:4px;border-radius:2px;background:#2a2a2f;overflow:hidden}" +
      ".muse-progress>div{height:100%;width:38%;border-radius:2px;background:#ff8055;animation:museSlide 1.4s ease-in-out infinite}" +
      "@keyframes museSlide{0%{transform:translateX(-110%)}100%{transform:translateX(280%)}}" +
      "@media(prefers-reduced-motion:reduce){.muse-dot-gen,.muse-progress>div{animation:none}}" +
      "@media(max-width:480px){.topicfoot{gap:6px}.topicfoot .btn{padding:0 10px}.topicfoot #count{font-size:11px}}";
    document.head.appendChild(style);

    window.__museBuiltinFrames = [storyboardTrain1, storyboardTrain2, storyboardTrain3];
    // 日落示例图只传 URL，工作台需要时才下载（v1.11.0 懒加载）。
    window.__museArtUrl = sunsetArt;
    window.__museArtThumbUrl = sunsetArtThumb;
    // 事件桥（v1.11.0）：编辑通知只带版本号，自动保存标脏+防抖，
    // 草稿同步 150ms 合并读引用，不再每秒深拷贝整份草稿。
    window.__museDeckChanged = () => {
      scheduleAutosaveRef.current();
      scheduleSyncRef.current();
    };
    try {
      startWorkbench();
    } catch (e) {
      setNotice(`工作台启动失败：${e instanceof Error ? e.message : "未知错误"}`);
    }
    syncDeckRef.current();

    setMount(document.getElementById("aiMount"));
    setSbMount(document.getElementById("sbMount"));
    setProjMount(document.getElementById("projMount"));
    // 「···」挂载点追加到顶栏末尾（v1.10.1）：三点固定在顶栏最右侧，
    // 已保存状态/撤销/项目文件都在它左侧。
    const bar = host?.querySelector(".bar");
    let dotsMount = document.getElementById("projDotsMount");
    if (bar && !dotsMount) {
      dotsMount = document.createElement("div");
      dotsMount.id = "projDotsMount";
      bar.appendChild(dotsMount);
    }
    setProjDotsMount(dotsMount);
    window.__museSetSaveStatus?.(saveStatusRef.current, false);
  }, []);

  const list = jobs.data?.pages.flatMap((pg) => pg.jobs) ?? [];
  const jobsTotal = jobs.data?.pages[0]?.total ?? list.length;
  const demoJob = demoQuery.data?.job ?? null;
  const demo =
    demoJob && demoJob.status === "done" && demoJob.resultUrl ? demoJob : null;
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
            <small>
              {demo.ratio} ·{" "}
              {demo.projectTitle
                ? `项目：${demo.projectTitle}${demo.projectDeleted ? "（已删除）" : ""}`
                : "未归属项目"}
            </small>
          </div>
          <video
            ref={demoVideoRef}
            src={demo.resultUrl ?? undefined}
            controls
            playsInline
            preload="none"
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
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn hot compact"
              style={{ minHeight: 38, padding: "0 16px", fontSize: 14, fontWeight: 700 }}
              aria-label={`放大播放 ${demoTitle(demo.prompt)}`}
              onClick={() => {
                if (demo.resultUrl)
                  enlarge(demoVideoRef.current, demo.resultUrl, demoTitle(demo.prompt));
              }}
            >
              放大播放
            </button>
            <a
              className="btn compact"
              style={{
                minHeight: 38,
                padding: "0 16px",
                fontSize: 14,
                display: "inline-flex",
                alignItems: "center",
              }}
              href={demo.resultUrl ?? undefined}
              download={`muse视频-demo-${demo.id}.mp4`}
              aria-label={`下载视频 ${demoTitle(demo.prompt)}`}
            >
              下载视频
            </a>
          </div>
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
                  projectId: job.projectId,
                  projectTitle: job.projectTitle,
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
          onEnlarge={(video) => {
            if (job.resultUrl) enlarge(video, job.resultUrl, `成片 ${job.id}`);
          }}
        />
      ))}
      {list.length ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            marginTop: 4,
          }}
        >
          <small style={{ color: "#aaaab3" }}>
            已显示 {list.length} / 共 {jobsTotal} 条
          </small>
          {jobs.hasNextPage ? (
            <button
              type="button"
              className="btn outline compact"
              style={{ minHeight: 38, padding: "0 16px", fontSize: 14 }}
              disabled={jobs.isFetchingNextPage}
              onClick={() => void jobs.fetchNextPage()}
              aria-label="加载更多成片"
            >
              {jobs.isFetchingNextPage ? "加载中…" : "加载更多成片"}
            </button>
          ) : jobsTotal > list.length ? null : (
            <small style={{ color: "#77777f" }}>已全部显示</small>
          )}
        </div>
      ) : null}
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
  const builtinFrames = [storyboardTrainThumb1, storyboardTrainThumb2, storyboardTrainThumb3];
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
                loading="lazy"
                decoding="async"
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

  // 顶栏项目卡片（v1.10.0，KK 要求）：顶栏主要放项目卡片（像浏览器
  // 标签），按可用宽度能放多少放多少（不固定数量），放不下的收进
  // 「···」；当前项目卡片高亮且始终露出（窗口随当前项目滑动）；
  // 卡片可拖动排序（指针事件，触屏可拖），顺序存服务端 sort_order。
  // 「···」面板里是全部项目（溢出的都在里面）+ 重命名/删除/上下移 +
  // 项目文件动作，手机上顶栏隐藏的入口都在这里；v1.10.1 起「···」
  // 按钮固定顶栏最右（见下方 dotsPanel），不在卡片条里排队。
  const triggerWorkbench = (act: string) => {
    setProjOpen(false);
    const el = document.querySelector(`.bar [data-act="${act}"]`);
    if (el instanceof HTMLElement) el.click();
  };
  const orderedProjects = dragOrder
    ? dragOrder
        .map((id) => projectList.find((p) => p.id === id))
        .filter((p): p is ProjectSummary => Boolean(p))
    : projectList;
  const CARD_GAP = 6;
  const stripReserve = 36 + CARD_GAP; // 只留「＋」；··· 在顶栏最右，不占卡片条宽度（v1.10.1）
  const minCardW = stripWidth < 560 ? 76 : 112;
  const maxVisible =
    stripWidth > 0
      ? Math.max(
          1,
          Math.floor((stripWidth - stripReserve + CARD_GAP) / (minCardW + CARD_GAP)),
        )
      : 1;
  const visibleCount = Math.min(maxVisible, orderedProjects.length);
  const currentIdx = Math.max(
    0,
    orderedProjects.findIndex((p) => p.id === currentProjectId),
  );
  const windowStart =
    visibleCount > 0
      ? Math.max(
          0,
          Math.min(currentIdx - visibleCount + 1, orderedProjects.length - visibleCount),
        )
      : 0;
  const visibleProjects = orderedProjects.slice(windowStart, windowStart + visibleCount);
  const visibleIds = new Set(visibleProjects.map((p) => p.id));
  const overflowCount = orderedProjects.length - visibleProjects.length;
  const visibleKey = visibleProjects.map((p) => p.id).join(",");
  // 其他卡片平滑让位（FLIP）：顺序变化后从旧位置滑到新位置。
  useLayoutEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animate =
      !reduced && (dragId != null || Date.now() - orderAnimRef.current < 500);
    const nextLeft = new Map<number, number>();
    for (const [id, el] of cardElsRef.current) {
      if (!el.isConnected) continue;
      const left = el.offsetLeft;
      nextLeft.set(id, left);
      const prev = prevCardLeftRef.current.get(id);
      if (animate && prev != null && prev !== left && id !== dragId) {
        el.animate(
          [
            { transform: `translateX(${prev - left}px)` },
            { transform: "translateX(0px)" },
          ],
          { duration: 200, easing: "cubic-bezier(.2,.8,.25,1)" },
        );
      }
    }
    prevCardLeftRef.current = nextLeft;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleKey, dragId]);

  const onCardPointerDown = (e: ReactPointerEvent<HTMLElement>, id: number) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const cards = stripRef.current?.querySelectorAll<HTMLElement>("[data-proj-card]");
    const centers = Array.from(cards ?? []).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: Number(el.dataset.projCard), cx: r.left + r.width / 2 };
    });
    setDragShift(0);
    dragInfoRef.current = {
      id,
      startX: e.clientX,
      centers,
      origIds: orderedProjects.map((p) => p.id),
      visibleIds: visibleProjects.map((p) => p.id),
      start: windowStart,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onCardPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const info = dragInfoRef.current;
    if (!info) return;
    if (!info.moved && Math.abs(e.clientX - info.startX) < 7) return;
    info.moved = true;
    setDragId(info.id);
    // 以按下时各卡中心为锚算插入位，预览重排不抖。
    const others = info.centers.filter((c) => c.id !== info.id);
    const target = others.filter((c) => e.clientX > c.cx).length;
    const newVisible = info.visibleIds.filter((v) => v !== info.id);
    newVisible.splice(target, 0, info.id);
    const spacing =
      info.centers.length > 1
        ? (info.centers[1]?.cx ?? 0) - (info.centers[0]?.cx ?? 0)
        : 120;
    const origIdx = info.visibleIds.indexOf(info.id);
    setDragShift(e.clientX - info.startX - (target - origIdx) * spacing);
    const next = [...info.origIds];
    next.splice(info.start, info.visibleIds.length, ...newVisible);
    setDragOrder((prev) =>
      prev && prev.join(",") === next.join(",") ? prev : next,
    );
  };
  const onCardPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    const info = dragInfoRef.current;
    dragInfoRef.current = null;
    if (info?.moved) {
      suppressClickRef.current = Date.now();
      // 松手落位：从跟手位置平滑滑进槽位，不跳变。
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        e.currentTarget.animate(
          [
            { transform: `translateX(${dragShift}px) scale(1.045)` },
            { transform: "translateX(0px) scale(1)" },
          ],
          { duration: 210, easing: "cubic-bezier(.2,.8,.25,1)" },
        );
      }
      if (dragOrder) void applyProjectOrder(dragOrder);
    }
    setDragId(null);
    setDragOrder(null);
    setDragShift(0);
  };

  const projPanel = (
    <div ref={stripRef} style={{ position: "relative", minWidth: 0 }}>
      <div
        style={{ display: "flex", alignItems: "center", gap: CARD_GAP, minWidth: 0 }}
        role="tablist"
        aria-label="项目卡片，可拖动排序"
      >
        {visibleProjects.map((proj) => {
          const isCurrent = proj.id === currentProjectId;
          const isDragging = dragId === proj.id;
          return (
            <div
              key={proj.id}
              ref={(el) => {
                if (el) cardElsRef.current.set(proj.id, el);
                else cardElsRef.current.delete(proj.id);
              }}
              role="tab"
              tabIndex={0}
              className="muse-proj-card"
              data-proj-card={proj.id}
              aria-selected={isCurrent}
              aria-current={isCurrent ? "true" : undefined}
              aria-label={
                isCurrent
                  ? `当前项目 ${proj.title}，可拖动排序`
                  : `切换到项目「${proj.title}」，可拖动排序`
              }
              title={`${proj.title}${proj.theme ? ` · ${proj.theme.slice(0, 40)}` : ""}（拖动排序）`}
              aria-disabled={projBusy && !isDragging ? true : undefined}
              onPointerDown={(e) => onCardPointerDown(e, proj.id)}
              onPointerMove={onCardPointerMove}
              onPointerUp={onCardPointerUp}
              onPointerCancel={onCardPointerUp}
              onClick={() => {
                if (projBusy) return;
                if (Date.now() - suppressClickRef.current < 350) return;
                void switchProject(proj.id);
              }}
              onKeyDown={(e) => {
                if (e.altKey && e.key === "ArrowLeft") {
                  e.preventDefault();
                  moveProject(proj.id, -1);
                } else if (e.altKey && e.key === "ArrowRight") {
                  e.preventDefault();
                  moveProject(proj.id, 1);
                } else if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (!projBusy) void switchProject(proj.id);
                }
              }}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                maxWidth: 176,
                height: 40,
                minHeight: 40,
                display: "flex",
                alignItems: "center",
                gap: 7,
                padding: "0 5px 0 12px",
                borderRadius: 10,
                border: `1px solid ${isCurrent ? "#ff8055" : "#34343b"}`,
                background: isCurrent ? "#ff784422" : "#1b1b1f",
                color: isCurrent ? "#ffb59d" : "#c9c9d1",
                fontSize: 14,
                fontWeight: isCurrent ? 700 : 500,
                cursor: isDragging ? "grabbing" : "grab",
                position: "relative",
                zIndex: isDragging ? 5 : undefined,
                transform: isDragging
                  ? `translateX(${dragShift}px) scale(1.045)`
                  : undefined,
                transition: isDragging
                  ? "none"
                  : "background .15s ease, border-color .15s ease, color .15s ease",
                boxShadow: isDragging
                  ? "0 10px 26px #000a, 0 2px 8px #0007"
                  : undefined,
                touchAction: "pan-y",
                userSelect: "none",
                WebkitUserSelect: "none",
              }}
            >
              {isCurrent ? (
                <span
                  aria-hidden="true"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "#ff8055",
                    flex: "none",
                  }}
                />
              ) : null}
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  minWidth: 0,
                  flex: 1,
                }}
              >
                {proj.title}
              </span>
              <button
                type="button"
                aria-label={`删除项目卡片「${proj.title}」`}
                title="删除这个项目"
                disabled={projBusy}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setProjOpen(false);
                  setDeletingId(null);
                  setRenamingId(null);
                  setCardDeletingId(proj.id);
                }}
                style={{
                  flex: "none",
                  width: 22,
                  height: 22,
                  minHeight: 22,
                  borderRadius: "50%",
                  border: "none",
                  background: "none",
                  color: isCurrent ? "#ffb59d" : "#8f8f9e",
                  fontSize: 14,
                  lineHeight: 1,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 0,
                }}
              >
                ×
              </button>
            </div>
          );
        })}
        {orderedProjects.length === 0 ? (
          <span style={{ fontSize: 13, color: "#aaaab3", whiteSpace: "nowrap" }}>
            项目库打开中…
          </span>
        ) : null}
        <button
          type="button"
          disabled={projBusy}
          onClick={() => void newProject()}
          aria-label="新建项目"
          title="新建项目"
          style={{
            flex: "none",
            width: 36,
            height: 40,
            minHeight: 40,
            borderRadius: 10,
            border: "1px dashed #4a4a52",
            background: "none",
            color: "#ff9d7a",
            fontSize: 20,
            lineHeight: 1,
            cursor: "pointer",
          }}
        >
          ＋
        </button>
      </div>
      {cardDeletingId != null
        ? (() => {
            const target = projectList.find((p) => p.id === cardDeletingId);
            if (!target) return null;
            const isCurrent = target.id === currentProjectId;
            return (
              <div
                role="alertdialog"
                aria-label={`删除项目「${target.title}」确认`}
                style={{
                  position: "absolute",
                  top: "calc(100% + 10px)",
                  left: 0,
                  width: "min(380px,94vw)",
                  background: "#241a16",
                  border: "1px solid #ff784766",
                  borderRadius: 14,
                  boxShadow: "0 22px 58px #0009",
                  padding: 14,
                  zIndex: 61,
                  color: "#f5f4f2",
                }}
              >
                <span style={{ fontSize: 14, lineHeight: 1.65, display: "block" }}>
                  删除项目「{target.title}」？只删这个项目的八步草稿，
                  <strong>不删 AI 成片</strong>，成片会保留并显示原项目名。
                  {isCurrent
                    ? projectList.length > 1
                      ? "删除后自动切到相邻项目。"
                      : "这是最后一个项目，删除后会自动新建一个空白项目。"
                    : ""}
                </span>
                {projError ? (
                  <span
                    role="alert"
                    style={{ display: "block", marginTop: 8, fontSize: 13, color: "#ff9d8a" }}
                  >
                    {projError}
                  </span>
                ) : null}
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn hot compact"
                    style={{ minHeight: 40, padding: "0 16px", fontSize: 14, fontWeight: 700 }}
                    disabled={projBusy}
                    onClick={() => void deleteProject(target.id)}
                    aria-label={`确认删除项目「${target.title}」`}
                  >
                    {projBusy ? "删除中…" : "确认删除"}
                  </button>
                  <button
                    type="button"
                    className="btn outline compact"
                    style={{ minHeight: 40, padding: "0 14px", fontSize: 14 }}
                    disabled={projBusy}
                    onClick={() => setCardDeletingId(null)}
                    aria-label="取消删除项目"
                  >
                    取消
                  </button>
                </div>
              </div>
            );
          })()
        : null}
    </div>
  );
  // 「···」三点固定顶栏最右（v1.10.1，KK 要求靠右显示）：按钮与面板
  // 单独 portal 到顶栏末尾 #projDotsMount，不随卡片条排版；卡片从左排、
  // 「＋」跟在卡片后，中间留空三点也靠右。手机两行顶栏时三点在第二行
  // （卡片行）最右。已保存状态/撤销/项目文件在三点左侧，不挤三点。
  const dotsPanel = (
    <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <button
          type="button"
          aria-expanded={projOpen}
          aria-label={
            overflowCount > 0
              ? `其余 ${overflowCount} 个项目与项目操作`
              : "项目操作（重命名、删除、项目文件）"
          }
          title={
            overflowCount > 0
              ? `还有 ${overflowCount} 个项目在这里`
              : "重命名、删除、项目文件"
          }
          onClick={() => {
            setProjOpen((v) => !v);
            if (!projOpen) void queryClient.invalidateQueries({ queryKey: ["projects"] });
          }}
          style={{
            flex: "none",
            minWidth: 48,
            height: 40,
            minHeight: 40,
            padding: "0 8px",
            borderRadius: 10,
            border: `1px solid ${projOpen ? "#ff8055" : "#34343b"}`,
            background: projOpen ? "#ff784422" : "#1b1b1f",
            color: projOpen ? "#ffb59d" : "#c9c9d1",
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: 1,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 5,
          }}
        >
          <span aria-hidden="true">···</span>
          {overflowCount > 0 ? (
            <span
              aria-hidden="true"
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: 0,
                background: "#ff8055",
                color: "#241108",
                borderRadius: 999,
                padding: "1px 6px",
                lineHeight: 1.5,
              }}
            >
              {overflowCount}
            </span>
          ) : null}
        </button>
      {projOpen ? (
        <div className="muse-proj-panel" role="dialog" aria-label="项目库">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h2 style={{ fontSize: 16, margin: 0, flex: 1 }}>
              项目{projectList.length ? `（${projectList.length}）` : ""}
            </h2>
            <button
              type="button"
              className="btn hot compact"
              style={{ minHeight: 38, padding: "0 14px", fontSize: 14, fontWeight: 700 }}
              disabled={projBusy}
              onClick={() => void newProject()}
              aria-label="新建项目"
            >
              ＋ 新建项目
            </button>
          </div>
          <p style={{ margin: "8px 0 0", fontSize: 12.5, color: "#8f8f9e", lineHeight: 1.6 }}>
            顶栏卡片可拖动排序；放不下的项目都在这里，点名字切换。
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            <button
              type="button"
              className="btn hot compact"
              style={{ minHeight: 40, padding: "0 16px", fontSize: 14, fontWeight: 700 }}
              disabled={projBusy}
              onClick={() => {
                setProjOpen(false);
                openImportRef.current();
              }}
              aria-label="导入项目"
            >
              导入项目
            </button>
            <button
              type="button"
              className="btn outline compact"
              style={{ minHeight: 40, padding: "0 16px", fontSize: 14, fontWeight: 700 }}
              disabled={projBusy || exportBusyId != null || !currentProject}
              onClick={() => void exportProject(null)}
              aria-label="导出当前项目"
            >
              {exportBusyId === "current" ? "导出中…" : "导出当前项目"}
            </button>
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "#8f8f9e", lineHeight: 1.6 }}>
            导出成一个文件，环境、人物、分镜脚本等八步内容和分镜图都在里面；在另一个 Muse
            的这个空间点「导入项目」选这个文件，就能完整还原成一个新项目，不覆盖原有项目。
          </p>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
              marginTop: 8,
            }}
          >
            <small role="status" style={{ color: saveState === "error" ? "#ff9d8a" : "#aaaab3" }}>
              {currentProject ? `当前「${currentProject.title}」· ` : ""}
              {saveStatusText}
            </small>
            {saveState === "error" ? (
              <>
                <button
                  type="button"
                  className="btn compact"
                  style={{ minHeight: 32, padding: "0 12px", fontSize: 13 }}
                  onClick={() => void flushSaveRef.current()}
                  aria-label="重试保存"
                >
                  重试保存
                </button>
                <button
                  type="button"
                  className="btn outline compact"
                  style={{ minHeight: 32, padding: "0 12px", fontSize: 13 }}
                  onClick={() => {
                    initStartedRef.current = false;
                    setSaveState("loading");
                    setProjError("");
                    void projectsQuery.refetch();
                  }}
                  aria-label="重试打开项目库"
                >
                  重试打开项目库
                </button>
              </>
            ) : null}
          </div>
          {projError ? (
            <p
              role="alert"
              style={{
                margin: "10px 0 0",
                fontSize: 13.5,
                lineHeight: 1.6,
                color: "#ff9d8a",
                overflowWrap: "anywhere",
              }}
            >
              {projError}
            </p>
          ) : null}
          {projectsQuery.isPending ? (
            <p style={{ margin: "12px 0 4px", fontSize: 14, color: "#aaaab3" }}>
              正在打开项目库…
            </p>
          ) : null}
          <div style={{ display: "flex", flexDirection: "column", marginTop: 6 }}>
            {projectList.map((proj, projIdx) => {
              const isCurrent = proj.id === currentProjectId;
              const inOverflow = overflowCount > 0 && !visibleIds.has(proj.id);
              return (
                <div
                  key={proj.id}
                  style={{
                    borderTop: "1px solid #2c2c32",
                    padding: "10px 0",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 6, minWidth: 0, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      disabled={projBusy}
                      onClick={() => void switchProject(proj.id)}
                      aria-label={
                        isCurrent ? `当前项目 ${proj.title}` : `切换到项目「${proj.title}」`
                      }
                      aria-current={isCurrent ? "true" : undefined}
                      style={{
                        flex: "1 1 150px",
                        minWidth: 0,
                        minHeight: 44,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        justifyContent: "center",
                        gap: 2,
                        background: "none",
                        border: "none",
                        padding: "2px 4px",
                        textAlign: "left",
                        cursor: projBusy ? "default" : "pointer",
                        color: "inherit",
                        font: "inherit",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 15,
                          fontWeight: isCurrent ? 700 : 500,
                          color: isCurrent ? "#ffb59d" : "#f5f4f2",
                          maxWidth: "100%",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {proj.title}
                        {isCurrent ? " · 当前" : ""}
                        {inOverflow ? " · 在三点里" : ""}
                      </span>
                      <span
                        style={{
                          fontSize: 12.5,
                          color: "#aaaab3",
                          maxWidth: "100%",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {fmtTime(proj.updated_at)} 更新
                        {proj.theme ? ` · ${proj.theme.slice(0, 24)}` : ""}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn ghost compact"
                      style={{ minHeight: 36, width: 34, padding: 0, fontSize: 14, flex: "none" }}
                      disabled={projBusy || projIdx === 0}
                      onClick={() => moveProject(proj.id, -1)}
                      aria-label={`把项目「${proj.title}」往前移`}
                      title="往前移"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn ghost compact"
                      style={{ minHeight: 36, width: 34, padding: 0, fontSize: 14, flex: "none" }}
                      disabled={projBusy || projIdx === projectList.length - 1}
                      onClick={() => moveProject(proj.id, 1)}
                      aria-label={`把项目「${proj.title}」往后移`}
                      title="往后移"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn ghost compact"
                      style={{ minHeight: 36, padding: "0 10px", fontSize: 13, flex: "none" }}
                      disabled={projBusy || exportBusyId != null}
                      onClick={() => void exportProject(proj.id)}
                      aria-label={`导出项目「${proj.title}」`}
                      title="导出成一个文件，可在另一个 Muse 的空间导入还原"
                    >
                      {exportBusyId === proj.id ? "导出中…" : "导出"}
                    </button>
                    <button
                      type="button"
                      className="btn ghost compact"
                      style={{ minHeight: 36, padding: "0 10px", fontSize: 13, flex: "none" }}
                      disabled={projBusy}
                      onClick={() => {
                        setDeletingId(null);
                        setRenamingId(proj.id);
                        setRenameText(proj.title);
                      }}
                      aria-label={`重命名项目「${proj.title}」`}
                    >
                      重命名
                    </button>
                    <button
                      type="button"
                      className="btn ghost compact"
                      style={{
                        minHeight: 36,
                        padding: "0 10px",
                        fontSize: 13,
                        flex: "none",
                        color: "#ff9d8a",
                      }}
                      disabled={projBusy}
                      onClick={() => {
                        setRenamingId(null);
                        setDeletingId(proj.id);
                      }}
                      aria-label={`删除项目「${proj.title}」`}
                    >
                      删除
                    </button>
                  </div>
                  {renamingId === proj.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void renameProject(proj.id);
                      }}
                      style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
                    >
                      <input
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        maxLength={80}
                        autoFocus
                        aria-label="项目新名字"
                        placeholder="项目新名字"
                        style={{
                          flex: 1,
                          minWidth: 140,
                          minHeight: 40,
                          background: "#141417",
                          border: "1px solid #36363d",
                          borderRadius: 9,
                          padding: "0 12px",
                          color: "#f5f4f2",
                          fontSize: 15,
                        }}
                      />
                      <button
                        type="submit"
                        className="btn hot compact"
                        style={{ minHeight: 40, padding: "0 16px", fontSize: 14, fontWeight: 700 }}
                        disabled={projBusy}
                        aria-label="保存项目名"
                      >
                        保存名字
                      </button>
                      <button
                        type="button"
                        className="btn outline compact"
                        style={{ minHeight: 40, padding: "0 14px", fontSize: 14 }}
                        onClick={() => setRenamingId(null)}
                        aria-label="取消重命名"
                      >
                        取消
                      </button>
                    </form>
                  ) : null}
                  {deletingId === proj.id ? (
                    <div
                      role="alert"
                      style={{
                        background: "#2a1a16",
                        border: "1px solid #ff784755",
                        borderRadius: 10,
                        padding: "10px 12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: 14, lineHeight: 1.6 }}>
                        删除项目「{proj.title}」？只删这个项目的八步草稿，
                        <strong>不删 AI 成片</strong>，成片会保留并显示原项目名。
                        {isCurrent
                          ? projectList.length > 1
                            ? "删除后自动切到相邻项目。"
                            : "这是最后一个项目，删除后会自动新建一个空白项目。"
                          : ""}
                      </span>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn hot compact"
                          style={{ minHeight: 40, padding: "0 16px", fontSize: 14, fontWeight: 700 }}
                          disabled={projBusy}
                          onClick={() => void deleteProject(proj.id)}
                          aria-label={`确认删除项目「${proj.title}」`}
                        >
                          {projBusy ? "删除中…" : "确认删除"}
                        </button>
                        <button
                          type="button"
                          className="btn outline compact"
                          style={{ minHeight: 40, padding: "0 14px", fontSize: 14 }}
                          disabled={projBusy}
                          onClick={() => setDeletingId(null)}
                          aria-label="取消删除项目"
                        >
                          取消
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div
            style={{
              borderTop: "1px solid #2c2c32",
              paddingTop: 12,
              marginTop: 4,
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="btn outline compact"
              style={{ minHeight: 36, padding: "0 12px", fontSize: 13 }}
              disabled={projBusy}
              onClick={() => {
                setProjOpen(false);
                openImportRef.current();
              }}
              aria-label="导入项目文件"
            >
              导入项目
            </button>
            <button
              type="button"
              className="btn outline compact"
              style={{ minHeight: 36, padding: "0 12px", fontSize: 13 }}
              disabled={projBusy || exportBusyId != null || !currentProject}
              onClick={() => void exportProject(null)}
              aria-label="导出当前项目文件"
            >
              导出项目
            </button>
            {(
              [
                ["txt", "导出 TXT"],
                ["samples", "载入示例"],
                ["help", "使用说明"],
              ] as const
            ).map(([act, label]) => (
              <button
                key={act}
                type="button"
                className="btn outline compact"
                style={{ minHeight: 36, padding: "0 12px", fontSize: 13 }}
                onClick={() => triggerWorkbench(act)}
                aria-label={label}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
  return (
    <>
      <div ref={hostRef} />
      {projMount ? createPortal(projPanel, projMount) : null}
      {projDotsMount ? createPortal(dotsPanel, projDotsMount) : null}
      {sbMount ? createPortal(sbPanel, sbMount) : null}
      {mount ? createPortal(panel, mount) : null}
      {enlarged ? (
        <EnlargedPlayer enlarged={enlarged} onClose={() => setEnlarged(null)} />
      ) : null}
      {importOpen ? (
        <ImportProjectDialog
          error={importError}
          busy={importBusy}
          onImport={(text) => void importProject(text)}
          onClose={() => setImportOpen(false)}
        />
      ) : null}
      {aiOpen ? (
        <AiFillDialog
          idea={aiIdea}
          onIdeaChange={setAiIdea}
          error={aiError}
          pending={aiFill.isPending}
          onSubmit={submitAiFill}
          onClose={() => setAiOpen(false)}
        />
      ) : null}
    </>
  );
}

// 导入项目弹窗（v1.12.0）：选「导出项目」导出的文件，或把整份文件
// 内容粘贴进来；导入后新建一个项目完整还原，不覆盖现有项目。
function ImportProjectDialog({
  error,
  busy,
  onImport,
  onClose,
}: {
  error: string;
  busy: boolean;
  onImport: (text: string) => void;
  onClose: () => void;
}) {
  const [fileName, setFileName] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [localError, setLocalError] = useState("");
  const fileTextRef = useRef<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setLocalError("");
    if (file.size > 40_000_000) {
      setLocalError("这个项目文件太大了（超过 40MB），没有导入。");
      return;
    }
    try {
      fileTextRef.current = await file.text();
      setFileName(file.name);
      setPasteText("");
    } catch {
      setLocalError("这个文件读不出来，换一个项目文件再试。");
    }
  };
  const submit = () => {
    const text = fileTextRef.current ?? pasteText.trim();
    if (!text) {
      setLocalError("先选一个导出的项目文件，或把整份项目文件内容粘贴进来，再点导入。");
      return;
    }
    setLocalError("");
    onImport(text);
  };
  const shownError = localError || error;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="导入项目"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9998,
        background: "rgba(0,0,0,.62)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 560,
          maxHeight: "88vh",
          overflowY: "auto",
          background: "#1b1b1f",
          border: "1px solid #36363d",
          borderRadius: 16,
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 12,
          color: "#f5f4f2",
          boxShadow: "0 18px 50px rgba(0,0,0,.55)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <h2 style={{ fontSize: 18, margin: 0, flex: 1 }}>导入项目</h2>
          <button
            type="button"
            className="btn ghost compact"
            aria-label="关闭导入项目"
            disabled={busy}
            onClick={onClose}
            style={{ minHeight: 34, width: 34, padding: 0, fontSize: 16 }}
          >
            ×
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: "#c9c9d1" }}>
          选择在另一个 Muse 的「Muse视频生成」里用「导出项目」导出的文件，导入后会新建一个项目，把基础参数、画面风格、场景环境、人物设定、分镜脚本、声音设计、负向提示词、核心创意和分镜图完整还原，不会覆盖你现有的项目。
        </p>
        <label htmlFor="importProjectFile" style={{ fontSize: 14, fontWeight: 600 }}>
          项目文件
        </label>
        <input
          id="importProjectFile"
          type="file"
          accept="application/json,.json"
          aria-label="选择要导入的项目文件"
          disabled={busy}
          onChange={(e) => void pickFile(e.target.files?.[0])}
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "#141417",
            border: "1px solid #36363d",
            borderRadius: 10,
            padding: "10px 12px",
            color: "#f5f4f2",
            fontSize: 14,
          }}
        />
        {fileName ? (
          <p role="status" style={{ margin: 0, fontSize: 13.5, color: "#ffb59d" }}>
            已选文件「{fileName}」，点下面「导入项目」即可还原。
          </p>
        ) : null}
        <label htmlFor="importProjectPaste" style={{ fontSize: 14, fontWeight: 600 }}>
          或者粘贴整份项目文件内容
        </label>
        <textarea
          id="importProjectPaste"
          value={pasteText}
          onChange={(e) => {
            setPasteText(e.target.value);
            if (e.target.value.trim()) {
              fileTextRef.current = null;
              setFileName("");
            }
          }}
          rows={5}
          disabled={busy}
          placeholder="把导出的项目文件内容整份粘贴到这里（从 { 开始到 } 结束）"
          aria-label="粘贴整份项目文件内容"
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "#141417",
            border: "1px solid #36363d",
            borderRadius: 10,
            padding: "10px 12px",
            color: "#f5f4f2",
            fontSize: 13,
            lineHeight: 1.6,
            resize: "vertical",
          }}
        />
        {busy ? (
          <>
            <div className="muse-progress" role="progressbar" aria-label="导入项目中" />
            <p role="status" style={{ margin: 0, fontSize: 14, color: "#ffb59d" }}>
              正在导入并完整还原项目…
            </p>
          </>
        ) : null}
        {shownError ? (
          <p
            role="alert"
            style={{
              margin: 0,
              fontSize: 14,
              lineHeight: 1.6,
              color: "#ff9d8a",
              overflowWrap: "anywhere",
            }}
          >
            {shownError}
          </p>
        ) : null}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn outline"
            onClick={onClose}
            disabled={busy}
            style={{ minHeight: 44, padding: "0 18px", fontSize: 15 }}
          >
            取消
          </button>
          <button
            type="button"
            className="btn hot"
            onClick={submit}
            disabled={busy}
            aria-label="确认导入项目"
            style={{ minHeight: 44, padding: "0 22px", fontSize: 15, fontWeight: 700 }}
          >
            {busy ? "导入中…" : "导入项目"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// AI 自动补全弹窗：一段话输入 + 覆盖提醒（补全后可撤销）+ 真实状态
// （补全中进度、失败原因可重试）。补全中可以先关闭弹窗，完成后自动填入
// 并由工作台 toast 提示（含撤销按钮）。
function AiFillDialog({
  idea,
  onIdeaChange,
  error,
  pending,
  onSubmit,
  onClose,
}: {
  idea: string;
  onIdeaChange: (v: string) => void;
  error: string;
  pending: boolean;
  onSubmit: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI 自动补全"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9998,
        background: "rgba(0,0,0,.62)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 560,
          maxHeight: "88vh",
          overflowY: "auto",
          background: "#1b1b1f",
          border: "1px solid #36363d",
          borderRadius: 16,
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 12,
          color: "#f5f4f2",
          boxShadow: "0 18px 50px rgba(0,0,0,.55)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <h2 style={{ fontSize: 18, margin: 0, flex: 1 }}>AI 自动补全</h2>
          <button
            type="button"
            className="btn ghost compact"
            aria-label="关闭 AI 自动补全"
            onClick={onClose}
            style={{ minHeight: 34, width: 34, padding: 0, fontSize: 16 }}
          >
            ×
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: "#c9c9d1" }}>
          用一段话说说你想拍什么，AI 会把八个步骤全部补全：基础参数、画面风格、场景环境、人物设定、分镜脚本、声音设计、负向提示词、核心创意。补全后你再在此基础上修改就行。
        </p>
        <label
          htmlFor="aiFillIdea"
          style={{ fontSize: 14, fontWeight: 600 }}
        >
          你的想法
        </label>
        <textarea
          id="aiFillIdea"
          value={idea}
          onChange={(e) => onIdeaChange(e.target.value)}
          rows={5}
          maxLength={2000}
          autoFocus
          disabled={pending}
          placeholder="例如：一只夜班送信的猫，穿过霓虹小巷，把一封迟到十年的信交到收件人手中，20 秒竖屏，温暖治愈。"
          aria-label="你的想法"
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "#141417",
            border: "1px solid #36363d",
            borderRadius: 10,
            padding: "10px 12px",
            color: "#f5f4f2",
            fontSize: 15,
            lineHeight: 1.6,
            resize: "vertical",
          }}
        />
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 8,
            fontSize: 12.5,
            color: "#aaaab3",
          }}
        >
          <span>补全会覆盖当前草稿，填入后可点「撤销」恢复。</span>
          <span className="mono" style={{ flex: "none" }}>
            {idea.length} / 2000
          </span>
        </div>
        {pending ? (
          <>
            <div className="muse-progress" role="progressbar" aria-label="AI 补全中">
              <div />
            </div>
            <p role="status" style={{ margin: 0, fontSize: 14, color: "#ffb59d" }}>
              AI 正在补全八个步骤，通常需要几十秒。可以先关闭弹窗，补全完会自动填入。
            </p>
          </>
        ) : null}
        {error ? (
          <p
            role="alert"
            style={{
              margin: 0,
              fontSize: 14,
              lineHeight: 1.6,
              color: "#ff9d8a",
              overflowWrap: "anywhere",
            }}
          >
            {error}
          </p>
        ) : null}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn outline"
            onClick={onClose}
            style={{ minHeight: 44, padding: "0 18px", fontSize: 15 }}
          >
            {pending ? "先关闭" : "取消"}
          </button>
          <button
            type="button"
            className="btn hot"
            onClick={onSubmit}
            disabled={pending}
            aria-label="开始补全"
            style={{ minHeight: 44, padding: "0 22px", fontSize: 15, fontWeight: 700 }}
          >
            {pending ? "AI 补全中…" : error ? "重新补全" : "开始补全"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function JobCard({
  job,
  now,
  onDelete,
  onRetry,
  retrying,
  onEnlarge,
}: {
  job: Job;
  now: number;
  onDelete: () => void;
  onRetry: () => void;
  retrying: boolean;
  onEnlarge: (video: HTMLVideoElement | null) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  // 成片视频点击才挂载（v1.11.0）：加载再多成片，页面上也只有一个个
  // 轻量占位，不再每条都挂 video 元素占解码器；放大播放不受影响。
  const [mounted, setMounted] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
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
        // 离屏成片卡跳过渲染，成片多了滚动也不掉帧。
        contentVisibility: "auto",
        containIntrinsicSize: "auto 300px",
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

      <small style={{ color: "#aaaab3", fontSize: 12.5 }}>
        {job.projectTitle
          ? job.projectDeleted
            ? `原项目：${job.projectTitle}（项目已删除，成片保留）`
            : `项目：${job.projectTitle}`
          : "未归属项目"}
      </small>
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
          {mounted ? (
            <video
              ref={videoRef}
              src={job.resultUrl}
              controls
              playsInline
              autoPlay
              preload="auto"
              aria-label={`成片 ${job.id}`}
              style={{ width: "100%", borderRadius: 9, background: "#000" }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setMounted(true)}
              aria-label={`播放成片 ${job.id}`}
              style={{
                width: "100%",
                aspectRatio: job.ratio.replace(":", " / "),
                maxHeight: 320,
                borderRadius: 9,
                background: "#000",
                border: "1px solid #26262c",
                color: "#ffb59d",
                fontSize: 15,
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              ▶ 播放成片
            </button>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn hot compact"
              style={{ minHeight: 38, padding: "0 16px", fontSize: 14, fontWeight: 700 }}
              aria-label={`放大播放成片 ${job.id}`}
              onClick={() => onEnlarge(videoRef.current)}
            >
              放大播放
            </button>
            <a
              className="btn compact"
              style={{
                minHeight: 38,
                padding: "0 16px",
                fontSize: 14,
                display: "inline-flex",
                alignItems: "center",
              }}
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

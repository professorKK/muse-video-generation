import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { ORIGINAL_CSS, ORIGINAL_HTML } from "./original";
import { startWorkbench } from "./original-script";
import jollyLogo from "./assets/jolly-logo.webp";

type Job = ApiResponse<typeof api, "listJobs">["jobs"][number];

declare global {
  interface Window {
    __museGenerateVideo?: (prompt: string, ratio: string, durationSecs: number) => void;
    __museWorkbenchStarted?: boolean;
  }
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function waitedText(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  return mins < 1 ? "刚刚提交" : `已等待约 ${mins} 分钟`;
}

export function App() {
  const queryClient = useQueryClient();
  const [mount, setMount] = useState<HTMLElement | null>(null);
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
      setNotice("已提交生成，成片出来后会出现在下面，可以先继续改分镜。");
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
        setNotice("提示词是空的：先写视频主题或载入示例，再点生成视频。");
        return;
      }
      if (generateRef.current.isPending) {
        setNotice("正在提交上一条生成，稍等一下。");
        return;
      }
      setNotice("正在提交生成…");
      generateRef.current.mutate({ prompt: text, ratio, durationSecs });
    };

    const style = document.createElement("style");
    style.textContent =
      ORIGINAL_CSS +
      "@media(max-width:860px){.bar{gap:3px;padding:0 8px}.bar .brand{font-size:14px;gap:4px;white-space:nowrap;letter-spacing:0}.brand span{font-size:11px!important;white-space:nowrap}.brand img{width:26px!important;height:26px!important}.bar .history{display:none}#stepsBtn{padding:0 4px;font-size:11px}#fileButton,.btnnew{padding:0 5px}#fileButton span,.btnnew span{display:none}}";
    document.head.appendChild(style);

    try {
      startWorkbench();
    } catch (e) {
      setNotice(`工作台启动失败：${e instanceof Error ? e.message : "未知错误"}`);
    }

    setMount(document.getElementById("aiMount"));
  }, []);

  const list = jobs.data?.jobs ?? [];

  const panel = (
    <section aria-label="AI 成片" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="spread panelhead">
        <h2>AI 成片</h2>
        <small>{list.length ? `${list.length} 条` : ""}</small>
      </div>
      {notice ? (
        <p role="status" style={{ fontSize: 13, color: "#ffb59d", margin: 0 }}>
          {notice}
        </p>
      ) : null}
      {jobs.isPending ? <small>正在读取成片…</small> : null}
      {jobs.isError ? (
        <small>
          成片列表读取失败。
          <button type="button" className="hyper" onClick={() => jobs.refetch()}>
            重试
          </button>
        </small>
      ) : null}
      {!jobs.isPending && !jobs.isError && list.length === 0 ? (
        <small>还没有成片。点上面的「生成视频」，用当前提示词真生成一条。</small>
      ) : null}
      {list.map((job) => (
        <JobCard
          key={job.id}
          job={job}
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

  return (
    <>
      <div ref={hostRef} />
      {mount ? createPortal(panel, mount) : null}
    </>
  );
}

function JobCard({
  job,
  onDelete,
  onRetry,
  retrying,
}: {
  job: Job;
  onDelete: () => void;
  onRetry: () => void;
  retrying: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <article
      style={{
        border: "1px solid #303037",
        borderRadius: 13,
        background: "#1a1a1d",
        padding: 14,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div className="spread">
        <strong style={{ fontSize: 14 }}>
          {job.status === "generating"
            ? "生成中…"
            : job.status === "done"
              ? "成片"
              : "生成失败"}
        </strong>
        <small>
          {fmtTime(job.created_at)} · {job.ratio} · 约 {Math.round(job.durationSecs)} 秒
        </small>
      </div>

      {job.status === "generating" ? (
        <small>
          {waitedText(job.created_at)}，视频生成通常要几分钟。刷新页面不会丢，好了会自动出现在这里。
        </small>
      ) : null}

      {job.status === "failed" ? (
        <p role="alert" style={{ fontSize: 13, color: "#ff9d8a", margin: 0, whiteSpace: "pre-wrap" }}>
          {job.error ?? "生成失败，原因不明，请重试。"}
        </p>
      ) : null}

      {job.status === "done" && job.resultUrl ? (
        <video
          src={job.resultUrl}
          controls
          playsInline
          preload="metadata"
          aria-label={`成片 ${job.id}`}
          style={{ width: "100%", borderRadius: 9, background: "#000" }}
        />
      ) : null}
      {job.status === "done" && !job.resultUrl ? (
        <small>成片文件找不到了，可以重新生成一条。</small>
      ) : null}

      <details>
        <summary style={{ fontSize: 13, color: "#aaaab3", cursor: "pointer" }}>
          这条用的提示词
        </summary>
        <p
          style={{
            fontSize: 13,
            color: "#d1d1d9",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            maxHeight: 220,
            overflow: "auto",
            margin: "8px 0 0",
          }}
        >
          {job.prompt}
        </p>
      </details>

      <div className="row" style={{ flexWrap: "wrap" }}>
        {job.status === "done" && job.resultUrl ? (
          <a
            className="btn compact"
            href={job.resultUrl}
            download={`muse视频-${job.id}.mp4`}
            aria-label={`下载成片 ${job.id}`}
          >
            下载视频
          </a>
        ) : null}
        {job.status === "failed" || (job.status === "done" && !job.resultUrl) ? (
          <button type="button" className="btn compact" onClick={onRetry} disabled={retrying}>
            重新生成
          </button>
        ) : null}
        {confirming ? (
          <>
            <button type="button" className="btn compact" onClick={onDelete}>
              确认删除
            </button>
            <button
              type="button"
              className="btn ghost compact"
              onClick={() => setConfirming(false)}
            >
              取消
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn ghost compact"
            onClick={() => setConfirming(true)}
            aria-label={`删除记录 ${job.id}`}
          >
            删除
          </button>
        )}
      </div>
    </article>
  );
}

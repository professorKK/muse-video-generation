# Data Plan（脱敏版，随复刻包分发）

## Context provenance
- 作者要求：按上传的原版 HTML「映序·结构化影视分镜提示词工作台」复刻，新空间名称「Muse视频生成」，加上作者和版本号（顶栏「作者 kk · v1.1.1」，橙色加粗）。
- 作者要求：篝火示例补故事主题「无脑跟风AI，别人说什么就信什么」，并实现真生成视频功能，用工作台生成的提示词。
- 作者要求：网页顶栏 logo 用 Muse 吉祥物 Jolly。
- 作者要求（v1.3.0，2026-12-17）：默认示例改为火车窗外版——20 秒、3:5 竖屏，视角在车厢内前进方向右手边侧拍右侧车窗往外看，先隧道内后冲出看空旷野生世界，玻璃干净通透；篝火示例保留可手动载入。
- 作者要求（v1.3.1，2026-12-17）：隧道内时间不要太长，只给 4 秒，时间都留在展示窗外原始森林——默认示例总时长仍 20 秒，三镜头改为 0–4 秒隧道内、4–8 秒冲出隧道、8–20 秒窗外原始森林全景（12 秒占大头），相关字段时间点同步，顶栏版本 v1.3.1。
- 作者要求（v1.4.0，2026-12-17）：把已完成的那条火车出隧道成片（job 1，22:23 提交、22:29 完成，20 秒 3:5，旧版车外视角提示词生成）当 Demo 展示，不重新生成。右侧栏「AI 成片」区顶部加 Demo 展示位「Demo · 火车出隧道」可直接播放；jobs 表加 is_demo 列，pinDemo 幂等标记，post_submit_action 对 job 1 执行；Demo 记录删除保护（UI 无删除按钮、服务端拒绝），引用原 result blob 不另存副本；原成片记录保留。顶栏版本 v1.4.0。
- 作者要求（v1.4.1，2026-12-17）：把 Demo 换成最新那条窗外版成片（job 2，22:37 提交、已完成），已用 pinDemo(jobId=2) 切换，job 1 不再是 Demo 且恢复可删除（未删除任何记录）；Demo 展示标题改为从当前 Demo 提示词「视频主题 · …」首行动态取短题（如「Demo · 火车窗外·出隧道」），不再写死；不重新生成、不改默认示例。顶栏版本 v1.4.1。
- 作者要求（v1.5.0，2026-12-17）：把分镜功能做成真正可用——新增「生成分镜图」按每镜头分镜脚本真生成 AI 分镜图并持久保存（storyboard_frames 表 + spawnTask 逐张回调，状态生成中/已完成/失败真实显示可重试，shot_key 内容哈希失效），本地预演用分镜图运镜；默认火车 demo 三张分镜图实际生成内置（assets/storyboard-train-1/2/3.webp，960×1600）；无分镜图时中性占位，日落图只留「最后一束光」示例。顶栏版本 v1.5.0。
- 作者要求（v1.5.1，2026-12-17）：移除顶栏「作者 kk」署名（覆盖原「作者署名不可删除」规则），顶栏只留 Jolly logo +「Muse视频生成」+ 版本号 v1.5.1；其他功能、默认示例、Demo、分镜图、成片记录不动，不重新生成任何内容。
- 作者要求（v1.5.2，2026-12-17）：生成分镜头的按键应该在分镜脚本下面，请重新规划（此前在右栏提示词预览下方，KK 找不到）。分镜图面板整体移到第 05 步「分镜脚本」下方：整宽醒目主按钮（生成分镜图（N 个镜头）/重新生成分镜图/生成中禁用）、分镜图 X/N 计数、每镜头一行（缩略图+镜头名+状态+失败原因+大号生成/重生成按钮）；右栏只留提示词预览、生成视频、本地分镜预演、AI 成片/Demo。功能行为不变，不替 KK 触发重新生成。顶栏版本 v1.5.2。
- 作者要求（v1.6.0，2026-12-17）：分镜图上传功能加上但不加开关，自动判断——已生成分镜图则点「生成视频」自动带入当参考，没生成只传文字；界面显示带图张数，分镜图面板加小字「一般情况下不建议生成分镜图：文字分镜已经足够，生成视频只传文字即可；只有需要精确控制画面构图时再生成，生成后会自动带入视频生成。」实现：客户端随 generateVideo 提交当前分镜图（手动参考图>已生成图>火车内置图），服务端 privileged 落盘 refs/job-<id>/，spawn 指令要求 media.generate_video 以 files 参数按镜头顺序参考，失败如实标失败不假装；jobs.storyboard_ref_count 记录张数，成片行显示带分镜图 ×N/纯文字。顶栏版本 v1.6.0。
- 作者要求（v1.7.0，2026-12-17）：下面的分镜做折叠——用得少、不重要，默认折叠，需要时点击展开分镜与分镜生成；且每一张分镜图单独加开关控制生成视频时上传还是不上传，已生成也可关掉不用。第 05 步分镜图面板默认只显示一行标题（「分镜图（可选）· 已有 N 张，生成视频会自动带入」/「已有 N 张，带入 M 张」/「未生成」/「生成中…」+箭头），点开才是提示小字、生成/重新生成按钮、每镜头缩略图与状态及「带入视频」开关（默认开、按 shotKey 记 localStorage，手动参考图与内置火车图同样受控，全部关掉只传文字），再点收起；折叠标题行与右栏状态行显示实际带入张数，成片记录按实际带入计。顶栏版本 v1.7.0。
- 作者要求（v1.7.1，2026-12-17）：Demo 里默认是不带的——只有默认火车 Demo 的三张内置分镜图「带入视频」开关默认关、不带入，KK 需要时自己打开哪张带哪张，手动打开后记住；KK 自己生成的分镜图默认开（带入视频），手动参考图与其他示例也一律默认开，不扩大到 Demo 以外。实现：开关选择改存 localStorage `museStoryboardRefChoice`（按 shotKey+来源记手动切换值），无手动选择时按来源取默认值（Demo 图关、用户图开）；数据库里已存的 Demo 分镜图用 `storyboard_frames.is_demo` 标记（迁移 0006 按提示词含「火车窗外」标上），KK 重新生成时清掉标记按自生成图默认开；v1.7.0 旧记录只存关掉的 key、隐含的默认开不迁移，Demo 首次/默认显示「已有 3 张，带入 0 张，只传文字」。顶栏版本 v1.7.1。
- 教训：静态版无法调用视频生成，故重建为 TypeScript 服务端版；额度错误如实显示，不假装成功；本地分镜预演与真生成分开命名。

## Tested sources
### 原版 HTML 文件
**Used by**: 客户端工作台（样式/结构/脚本原样嵌入，改品牌、示例故事主题、生成按钮接线）
**Sample output**: title「映序 · 结构化影视分镜提示词工作台」；篝火示例 sample(1) 主题为原始人膜拜 AI、四堆篝火，故事主题（message）原为空；原版生成按钮只调本地预演 `preview()`；完整提示词由 `txt(d,0)` 生成。
**Processing**: 提取 style/body/script 生成 `client/src/original.ts` 与 `client/src/original-script.ts`；补丁：品牌改「Muse视频生成」、顶栏加作者与版本号、sample(1) 加 message「无脑跟风AI，别人说什么就信什么」、generate 动作改调 `window.__museGenerateVideo` 把提示词+比例+总时长交给 React、另加「本地分镜预演」按钮保留原 preview()、预演说明文案写明不是 AI 成片。原版 HTML 随包放在 `original/映序原版.html`。

### 视频生成接入方式
**Used by**: server actions generateVideo / completeVideoJob / failVideoJob / listJobs / deleteJob
**Sample output**: 视频走 `ctx.agent.spawnTask(message, { expectsAction: 'completeVideoJob', dedupeKey })`，后台 agent 用 `media.generate_video` 生成后以 `dataBase64: {"$file": 路径}` 回调 completeVideoJob 存 blobs；失败回调 failVideoJob 写中文原因；同步媒体工具只出图片，不用于视频。
**Processing**: jobs 表存 prompt/ratio/duration/status/resultBlobKey/error/taskId；spawn 指令要求原样使用工作台提示词、按比例与时长生成、最多 1 条、失败（含额度耗尽）如实回调原因；成片存 blobs，listJobs 返回播放 URL，刷新保留，可下载/删除。

### 顶栏 logo：Muse 吉祥物 Jolly（v1.1.1）
**Used by**: 顶栏 .brand logo（App.tsx 挂载后把原版橙色几何 SVG 换成 img）
**Processing**: 取 Jolly 形象图，裁头部方形、抠透明底、缩到 256×256 存 `client/src/assets/jolly-logo.webp` 自有字节渲染；桌面 38px、手机 26px。版本号 v1.1.0 → v1.1.1。

## Long-term data behavior
- **Refresh policy**: 无外部数据刷新；生成中任务由客户端轮询 listJobs（约 5 秒）直到 done/failed。
- **Growth**: 每次点生成新增一条 job；用户可删除成片记录与文件。
- **Ordering**: 成片列表按 id 倒序（最新在前）。
- **Time semantics**: created_at 为创建时刻，页面按本地时间显示。

## Rejected approaches
- **Tried**: 静态页直接生成视频
  **Why rejected**: 静态版无法调用视频生成，已删除重建为服务端版。
- **Tried**: 同步媒体工具出视频
  **Why rejected**: 该工具只出图片；视频须经 spawnTask + media.generate_video + 回调回存。

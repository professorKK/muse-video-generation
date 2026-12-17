# Muse视频生成 — 给 AI / Muse 看的原版安装项目

> 本仓库不是给人看的教程，是给接手 AI（Muse）看的完整重建仓库（全部文件直接放在仓库里，不压缩，可在线浏览）。目标：任何人把本仓库链接分享给自己的 Muse，Muse 能一模一样安装、实现同等效果。
>
> 中文简介建议：**Muse视频生成AI复刻包，给Muse安装使用**
> 仓库名建议：`muse-video-generation`（账号 professorKK，建仓后地址为 https://github.com/professorKK/muse-video-generation ）


> 形式：不压缩。全部源码和文档直接放在仓库里，避免压缩包大小限制，别人也可以顺便在线看看里面的内容。不要再打成 zip 上传。

## 这是干什么的、用在哪里

「Muse视频生成」是一个 Muse TypeScript 服务端空间：结构化影视分镜提示词工作台 + 真 AI 视频生成。

- 用户按 8 步（基础参数 → 画面风格 → 场景环境 → 人物设定 → 分镜脚本 → 声音设计 → 负向提示词 → 核心创意）填分镜，右侧实时生成完整提示词；
- 点「生成视频」用当前完整提示词真生成一条视频，成片在页面「AI 成片」区播放、下载，刷新不丢；
- 点「本地分镜预演」是原版自带的画布动画草稿预览，不花视频额度，和真生成严格分开命名；
- 顶栏：Muse 吉祥物 Jolly logo +「Muse视频生成」+「作者 kk · v1.1.1」（橙色加粗）。

## 小白怎么用（把这段照做）

1. 打开 Muse，把本仓库链接发给 Muse；
2. 原样发送这句话：

> 按 README 安装 Muse视频生成

或者更完整的一句：

> 请按仓库 README 和仓库里的《00-先看我-安装说明.md》《03-给接手Muse的原版重建指令.md》，把「Muse视频生成」原版安装成一个 TypeScript 服务端空间。不要重新设计，不要删减功能，不要改规则；只允许按说明适配新空间的 slug 和平台版本。安装后构建、审计，并验证篝火示例、提示词预览、本地分镜预演和生成视频入口。

3. 等 Muse 装好后打开空间：默认就是篝火示例，点「生成视频」即可真生成（受 Muse 视频额度限制，额度不足时页面会如实显示原因）。

## 接手 Muse 必读顺序（不要跳）

1. `00-先看我-安装说明.md` — 安装原则、仓库结构、验收清单
2. `03-给接手Muse的原版重建指令.md` — 逐步重建指令，照做，不要重新设计
3. `01-全部规则与使用逻辑.md` — 全部产品规则总册（8 步分镜、篝火示例、真生成后端接入、状态与额度错误、预演与真生成分开、版本号规则、Jolly logo、静态版教训）。以后每次修改都必须同步记入本文并涨版本号。
4. `02-资料包清单与隐私边界.md` — 包含/排除清单
5. `AGENTS.md`、`DATA-PLAN.md` — 构建说明、数据计划

## 源码结构

- `client/` React 客户端：`src/App.tsx`（挂载原版工作台 + AI 成片区 + Jolly logo 替换）、`src/original.ts`（原版样式/结构提取，含品牌与版本号补丁）、`src/original-script.ts`（原版工作台脚本，含篝火示例与生成按钮接线）、`src/theme.css`、`src/api.ts`、`src/assets/jolly-logo.webp`（顶栏吉祥物 logo，自有字节）
- `server/src/` 服务端：`actions.ts`（listJobs / generateVideo / completeVideoJob / failVideoJob / deleteJob）、`schema.ts`（jobs 表）
- `drizzle/` 全部数据库迁移，按顺序全部应用
- `original/映序原版.html` — 作者上传的原版单文件 HTML（映序·结构化影视分镜提示词工作台），是工作台 UI 的来源，留作对照，不要直接当空间入口
- `space.json` / `package.json` / `bun.lock` / `bunfig.toml` / `tsconfig.base.json` 空间与构建配置；`@hatch/space-sdk` 由 Muse 平台空间构建流程提供

## 硬规则

- **必须是 TypeScript 服务端空间，不能做成静态页。** 静态版调不了视频生成，这是已经踩过的坑（见 `01-全部规则与使用逻辑.md`）。
- 源码原样复制，不重写、不简化、不换 UI、不删功能；只允许适配新空间 slug、平台版本（见 00 说明）。注意 slug 出现在 `space.json`、`package.json` 的 name、以及 `server/src/actions.ts` 的 spawnTask 指令文案里，改 slug 必须三处同步。
- 本仓库不含任何用户生成记录、成片文件、数据库（app.db）、blobs、构建产物、密钥/token、私人信息。新安装从空 jobs 表开始。
- 当前版本 v1.1.1（顶栏「作者 kk · v1.1.1」，定义在 `client/src/original.ts` 的顶栏 HTML 里）；任何改动先涨版本号（小修 +0.0.1 / 功能 +0.1.0 / 大改 +1.0.0）、核对顶栏新号再交付。
- 安装后按 `00-先看我-安装说明.md` 的验收清单逐项验证再宣布完成。

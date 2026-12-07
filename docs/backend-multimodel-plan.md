# 前后端与多模型改造 · 开发计划

> 状态：技术选型已确认，待实施
> 范围：纯前端 → 前后端；MiMo 单模型 → 多模型
> 关联：`docs/story-mode-plan.md`（故事模式）
> 使用范围：单人使用，固定访问口令，不做多用户账号体系

---

## 1. 背景与目标

当前项目是纯前端应用：

- Vite + React + TypeScript；
- 浏览器直接调用 MiMo Chat Completions；
- API Key 存在 `localStorage`；
- 对话、话题、TTS 缓存都在 IndexedDB；
- 部署为静态站点。

下一阶段要支持：

- 故事模式；
- 根据用户故事生成下一幕图片；
- 多模型切换；
- 固定访问口令；
- 服务端保存模型 Key，浏览器不再接触厂商 Key。

因此需要把项目改造成前后端结构：

```text
Browser（React）
   ↓ /api/*
Backend（Node.js + TypeScript）
   ↓
Chat / Image / ASR / TTS Providers
```

目标：

1. 浏览器不接触任何模型厂商 Key。
2. 支持多模型、多厂商、按任务选模型、失败 fallback。
3. 支持图片生成和长任务。
4. 固定访问口令鉴权，单人使用。
5. 保持现有话题练习、历史、设置、词典功能。
6. 为故事模式提供稳定接口。

非目标（本期不做）：

- 多用户账号、注册、密码找回；
- 付费、订阅、账单；
- 跨设备同步；
- 服务端保存全部对话历史（第一阶段不做）；
- 模型市场、模型评测、微调；
- 公开 API；
- 多租户配额。

---

## 2. 总体架构

```text
┌──────────────────────────────────────────────┐
│ Browser                                      │
│  React + Vite                                │
│  IndexedDB：话题、故事、消息、TTS 缓存         │
│  只调用同源 /api/*                            │
└──────────────────────┬───────────────────────┘
                       │ HTTPS
┌──────────────────────▼───────────────────────┐
│ Backend                                      │
│  Node.js + TypeScript + Fastify              │
│                                              │
│  Auth         固定访问口令 / HttpOnly Cookie   │
│  Routes       chat / audio / story / jobs     │
│  Registry     模型能力、默认模型、fallback     │
│  Providers    Chat / Image / ASR / TTS        │
│  Services     prompt、图片生成、任务、压缩     │
│  Storage      临时文件；生成图转存腾讯云 COS   │
└──────────────────────┬───────────────────────┘
                       │
        ┌──────────────┼──────────────┬──────────────┐
        ▼              ▼              ▼              ▼
   Chat APIs      Image APIs      Audio APIs     Tencent COS
```

### 2.1 推荐技术栈

| 层 | 选择 | 理由 |
| --- | --- | --- |
| 后端运行时 | Node.js 20+ | 与前端同语言，类型可共享 |
| 后端框架 | Fastify | 性能好，schema / multipart / SSE 生态完整 |
| 语言 | TypeScript | 与前端共享类型 |
| 参数校验 | zod | 请求 / 响应 / 环境变量校验 |
| 图片处理 | sharp | 压缩、缩放、格式转换、去元数据 |
| 对象存储 | cos-nodejs-sdk-v5 | 生成图上传腾讯云 COS |
| 日志 | pino | 结构化日志，支持脱敏 |
| 测试 | vitest + fastify.inject | 与前端工具链一致 |
| 部署 | Docker + 常驻 Node 服务 | 适合图片生成等长任务 |

如果团队更偏好 Python，可以把后端换成 FastAPI；但本项目前端是 TypeScript，推荐 Node/TS，减少上下文切换。

### 2.2 仓库结构

推荐保持单仓库，新增 `server/`，不强制拆成 monorepo：

```text
.
├─ src/                    # 前端（现有）
├─ server/
│  ├─ package.json
│  ├─ tsconfig.json
│  └─ src/
│     ├─ index.ts
│     ├─ config.ts
│     ├─ auth/
│     ├─ routes/
│     ├─ providers/
│     │  ├─ chat/
│     │  ├─ image/
│     │  └─ audio/
│     ├─ services/
│     │  ├─ storyService.ts
│     │  ├─ imageService.ts
│     │  ├─ jobService.ts
│     │  └─ usageService.ts
│     ├─ prompts/
│     └─ lib/
├─ shared/                 # 前后端共享类型（可选）
├─ public/
├─ docs/
└─ package.json            # 根脚本
```

根脚本建议：

```json
{
  "scripts": {
    "dev": "vite",
    "dev:server": "npm --prefix server run dev",
    "dev:all": "concurrently \"npm run dev\" \"npm run dev:server\"",
    "build": "tsc --noEmit && vite build && npm --prefix server run build",
    "start": "npm --prefix server run start"
  }
}
```

开发期 Vite 代理：

```ts
server: {
  proxy: {
    '/api': 'http://localhost:8787',
  },
}
```

生产期由后端托管 `dist/` 静态文件，前后端同源，不需要 CORS。

---

## 3. 鉴权：固定访问口令

单人使用，不做账号体系。采用固定口令 + HttpOnly Cookie。

### 3.1 环境变量

```env
APP_ACCESS_PASSWORD=change-me
SESSION_SECRET=long-random-string
SESSION_TTL_DAYS=30
```

- `APP_ACCESS_PASSWORD` 不写入仓库。
- `SESSION_SECRET` 用于签名 session token。
- 生产环境必须 HTTPS。

### 3.2 登录流程

```text
POST /api/auth/login
{ "password": "..." }

成功：
Set-Cookie: session=<signed-token>; HttpOnly; Secure; SameSite=Lax; Path=/
{ "ok": true }

失败：
401 { "error": "invalid_password" }
```

- 登录成功后，前端不需要保存 token。
- 所有 `/api/*`（除 `/api/health`、`POST /api/auth/login`）都要求有效 cookie。
- `GET /api/auth/status` 返回是否已登录。
- `POST /api/auth/logout` 清除 cookie。

### 3.3 安全细节

- 登录失败限流：同一 IP 每分钟最多 5 次，失败后指数退避。
- Cookie 使用 `HttpOnly`、`Secure`（生产）、`SameSite=Lax`。
- 对状态变更请求校验 `Origin` / `Referer`，防止 CSRF。
- 不使用 localStorage 存 token。
- 口令只存在服务端环境变量。
- 可选：`APP_ACCESS_PASSWORD` 支持从 Docker secret / 系统环境变量读取。

### 3.4 前端

- 增加登录页 / 登录浮层。
- 应用启动时调用 `/api/auth/status`；未登录则显示口令输入。
- 所有 API 请求失败返回 401 时，清空当前页面状态并回到登录。
- 设置页删除「API Key」输入；改为「模型设置」和「退出登录」。

---

## 4. 多模型抽象

### 4.1 模型能力

```ts
export type Modality = 'chat' | 'image' | 'asr' | 'tts';

export interface ModelCapabilities {
  streaming?: boolean;
  jsonMode?: boolean;
  vision?: boolean;
  referenceImages?: boolean;
  maxReferenceImages?: number;
  aspectRatios?: string[];
  asyncTasks?: boolean;
  maxOutputTokens?: number;
}

export interface ModelDescriptor {
  id: string;
  provider: string;
  modality: Modality;
  label: string;
  capabilities: ModelCapabilities;
  pricing?: {
    inputPerMillion?: number;
    outputPerMillion?: number;
    perImage?: number;
  };
}
```

### 4.2 Provider Adapter

```ts
export interface ChatProvider {
  complete(req: ChatRequest): Promise<ChatResponse>;
  stream?(req: ChatRequest): AsyncIterable<ChatChunk>;
}

export interface ImageProvider {
  generate(req: ImageRequest): Promise<ImageResponse>;
  edit?(req: ImageEditRequest): Promise<ImageResponse>;
}

export interface AudioProvider {
  transcribe(req: AsrRequest): Promise<AsrResponse>;
  speech(req: TtsRequest): Promise<TtsResponse>;
}
```

适配器职责：

- 厂商请求格式转换；
- 图片 URL / base64 / multipart 差异；
- 流式协议差异；
- 错误码归一化；
- usage 归一化；
- 超时、重试、fallback；
- 能力校验（例如模型不支持 JSON 时拒绝该任务）。

### 4.3 注册表与默认模型（已确定首批 Provider）

配置建议放在 `server/src/config/models.ts`，从 `.env` 读取 Key。当前 `.env` 已配置三个 Key，变量名分别是：

```env
mimo=...
deepseek=...
cobaba=...
```

Provider 映射：

| 能力 | Provider | Key 变量 | Base URL | 模型 / 接口 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 文本 / 纠错 / 故事对话 | DeepSeek | `deepseek` | `https://api.deepseek.com` | `deepseek-flash` | 即 DeepSeek-V4.1-Flash；OpenAI 兼容 `/chat/completions`；支持 `response_format: {type:'json_object'}` |
| 图片生成 | CobabaAi | `cobaba` | `https://cobabaai.com/v1` | `gpt-image-2` | `POST /api/generate`；支持 `images` 参考图；`replyType: async`；`aspectRatio: 3:2` |
| ASR | MiMo | `mimo` | `https://api.xiaomimimo.com/v1` | `mimo-v2.5-asr` | 沿用现有 Chat Completions 音频输入 |
| TTS | MiMo | `mimo` | `https://api.xiaomimimo.com/v1` | `mimo-v2.5-tts` | 沿用现有音频输出 |

```ts
export const MODELS = [
  {
    id: 'deepseek-flash',
    provider: 'deepseek',
    modality: 'chat',
    label: 'DeepSeek V4.1 Flash',
    capabilities: {
      jsonMode: true,
      streaming: true,
      maxOutputTokens: 8192,
    },
  },
  {
    id: 'gpt-image-2',
    provider: 'cobaba',
    modality: 'image',
    label: 'Cobaba gpt-image-2',
    capabilities: {
      referenceImages: true,
      maxReferenceImages: 2,
      aspectRatios: ['3:2'],
      asyncTasks: true,
    },
  },
  {
    id: 'mimo-v2.5-asr',
    provider: 'mimo',
    modality: 'asr',
    label: 'MiMo ASR',
    capabilities: {},
  },
  {
    id: 'mimo-v2.5-tts',
    provider: 'mimo',
    modality: 'tts',
    label: 'MiMo TTS',
    capabilities: {},
  },
];
```

DeepSeek 调用要点：

- 模型名使用 `deepseek-flash`，当前由 DeepSeek-V4.1-Flash-1017 提供服务。
- 请求 JSON 输出时：
  - `response_format: { type: 'json_object' }`；
  - system / user prompt 中必须出现 "json" 字样并给出结构示例。
- 纠错 / 故事对话请求显式关闭思考，降低延迟：
  ```json
  { "thinking": { "type": "disabled" } }
  ```
- 如果以后启用 thinking，需要按官方要求把 `reasoning_content` 回传，当前不启用。

Cobaba 调用要点：

- 生成接口：`POST https://cobabaai.com/v1/api/generate`
- 查询接口：`GET https://cobabaai.com/v1/api/result?id=<taskId>`
- 请求示例：
  ```json
  {
    "model": "gpt-image-2",
    "prompt": "...",
    "images": ["<base64 或 url>", "<base64 或 url>"],
    "aspectRatio": "3:2",
    "quality": "auto",
    "replyType": "async"
  }
  ```
- `replyType` 只支持 `json` 或 `async`，不支持 `stream`；本项目使用 `async`，避免长 HTTP 请求。
- `images` 支持 base64 与 URL；本项目由后端把原图和最新图压缩后以 base64 传入，具体 data URI / 裸 base64 格式在 Phase 0 实测确认。
- 结果 URL 有效期约 2 小时，后端必须**立即下载**并转存/压缩到 COS；前端只保存 COS 公网 URL，不能保存 Cobaba 临时 URL。
- `gpt-image-2` 支持 `3:2`（1536×1024）和 `quality: auto`；如果需要更高质量，可后续切换 `gpt-image-2.5-flare`，但它只接受像素值，例如 `2048x1360`，不支持比例参数。

任务默认模型：

```ts
export const TASK_DEFAULTS = {
  practiceChat: 'deepseek-flash',
  storyChat: 'deepseek-flash',
  storyExtract: 'deepseek-flash',
  imageGeneration: 'gpt-image-2',
  asr: 'mimo-v2.5-asr',
  tts: 'mimo-v2.5-tts',
};
```

Fallback 链：

```ts
export const FALLBACKS = {
  practiceChat: ['deepseek-flash'],
  storyChat: ['deepseek-flash'],
  storyExtract: ['deepseek-flash'],
  imageGeneration: ['gpt-image-2'],
  asr: ['mimo-v2.5-asr'],
  tts: ['mimo-v2.5-tts'],
};
```

当前只有一个文本 Provider 和一个图片 Provider，fallback 链先保持单元素；后续接入第二家时再加备选。

### 4.4 能力发现

```text
GET /api/models
```

返回安全的模型描述（不含 Key、不含内部 endpoint）：

```json
{
  "chat": [{ "id": "deepseek-flash", "label": "DeepSeek V4.1 Flash", "capabilities": {...} }],
  "image": [{ "id": "gpt-image-2", "label": "Cobaba gpt-image-2", "capabilities": {...} }],
  "asr": [{ "id": "mimo-v2.5-asr", "label": "MiMo ASR", "capabilities": {} }],
  "tts": [{ "id": "mimo-v2.5-tts", "label": "MiMo TTS", "capabilities": {} }]
}
```

前端设置页根据返回值渲染可选模型，不硬编码厂商名。

### 4.5 首批接入（已确定）

| 能力 | 选择 | 备注 |
| --- | --- | --- |
| 文本 | DeepSeek `deepseek-flash` | 日常纠错、故事对话、下一幕提取 |
| 图片 | Cobaba `gpt-image-2` | 支持 base64/URL 参考图、异步任务 |
| 图片存储 | 腾讯云 COS | 生成图转存，返回公网 URL |
| ASR | MiMo `mimo-v2.5-asr` | 保持现有语音识别 |
| TTS | MiMo `mimo-v2.5-tts` | 保持现有语音合成 |

不再保留“先接 1 个 OpenAI-compatible 通用接口”的占位方案。首批直接按上表实现，但 Provider 抽象仍保留，方便以后接入第二家文本或图片模型。

---

## 5. API 设计

### 5.1 通用约定

- 所有接口前缀 `/api`。
- 除 `GET /api/health`、`POST /api/auth/login` 外，都要求登录。
- 请求 / 响应使用 JSON；图片上传使用 `multipart/form-data`。
- 错误统一格式：

```json
{
  "error": {
    "code": "provider_timeout",
    "message": "图片生成超时，请重试。",
    "retryable": true
  }
}
```

- 响应头或 body 返回 `provider`、`model`、`latencyMs`、`usage`。

### 5.2 接口列表

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| POST | `/api/auth/login` | 固定口令登录 |
| POST | `/api/auth/logout` | 退出 |
| GET | `/api/auth/status` | 登录状态 |
| GET | `/api/models` | 可用模型与能力 |
| POST | `/api/practice/correct-and-reply` | 现有话题练习一轮 |
| POST | `/api/story/correct-and-reply` | 故事模式一轮 |
| POST | `/api/story/extract-next-scene` | 提取下一幕 |
| POST | `/api/story/generate-next-scene` | 生成下一幕（异步） |
| GET | `/api/jobs/:id` | 查询图片任务 |
| POST | `/api/audio/transcribe` | ASR |
| POST | `/api/audio/speech` | TTS |
| GET | `/api/usage/today` | 可选：今日用量 |

### 5.3 Chat 请求 / 响应

```json
POST /api/story/correct-and-reply
{
  "model": "deepseek-flash",
  "history": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ],
  "utterance": "The old man is waiting for the bus."
}
```

响应：

```json
{
  "corrections": [
    {
      "original": "The old man are waiting",
      "corrected": "The old man is waiting",
      "reason_zh": "主语是单数，be 动词用 is。",
      "type": "grammar"
    }
  ],
  "optimized_full_sentence": "The old man is waiting for the bus.",
  "reply_text": "A rainy bus stop and a worried man. What is he thinking about?",
  "reply_translation_zh": "一个雨天的公交站，一个焦虑的老人。他在想什么？",
  "meta": {
    "provider": "deepseek",
    "model": "deepseek-flash",
    "latencyMs": 1234,
    "usage": { "inputTokens": 800, "outputTokens": 220 }
  }
}
```

### 5.4 图片生成请求

```text
POST /api/story/generate-next-scene
Content-Type: multipart/form-data

fields:
- model: gpt-image-2
- next_event_en: "..."
- next_event_zh: "..."
- story_summary: "..."
- aspect_ratio: "3:2"
- original_image: file
- latest_image: file
```

响应：

```json
{
  "jobId": "job_abc123",
  "status": "pending"
}
```

查询：

```json
GET /api/jobs/job_abc123
{
  "status": "done",
  "image": {
    "url": "https://<bucket>.cos.<region>.myqcloud.com/story-scenes/2026/12/<threadId>/<sceneId>.webp",
    "key": "story-scenes/2026/12/<threadId>/<sceneId>.webp",
    "width": 1536,
    "height": 1024,
    "mimeType": "image/webp"
  },
  "meta": { "provider": "cobaba", "model": "gpt-image-2", "latencyMs": 49028 }
}
```

失败：

```json
{
  "status": "failed",
  "error": { "code": "content_policy", "message": "这个画面无法生成，请换一种说法。", "retryable": false }
}
```

### 5.5 Prompt 归属

建议把提示词放在后端 `server/src/prompts/`，而不是前端：

- 前端只发送对话历史、用户文本、场景信息；
- 后端负责拼 system prompt、JSON schema、图片 prompt；
- 多模型适配时可以按 provider 微调；
- 前端不暴露完整 prompt；
- 便于统一测试和版本管理。

现有话题练习的 prompt 可以在迁移时一并搬到后端；如果希望降低风险，第一阶段也可以保留前端 prompt，通过通用 `/api/chat` 代理调用。但故事模式建议直接使用后端 domain endpoint。

---

## 6. 图片生成服务

### 6.1 输入处理

- 接收 multipart：`original_image`、`latest_image`。
- 限制单文件大小（例如 8 MB）和总请求大小。
- 校验 MIME，拒绝非图片。
- 用 sharp 读取，限制最大像素，防止解压炸弹。
- 压缩参考图到长边 1280px、WebP/JPEG，降低上游请求体积。
- 去除 EXIF。

### 6.2 参考图策略

- 第一幕：只传原图。
- 后续：传原图 + 最新图。
- Cobaba `images` 数组顺序固定为：
  1. 原图（角色身份 / 画风锚点）；
  2. 最新图（当前状态锚点）。
- 参考图在后端压缩到长边 1280px，转成 base64 后传入 `images`；具体使用 `data:image/webp;base64,...` 还是裸 base64，在 Phase 0 实测确认。
- 如果 provider 只支持单参考图：
  - 优先传最新图；
  - prompt 中用文字补充原图的人物/服装/场景锚点；
  - 在 `meta` 中记录降级。
- 如果 provider 不支持参考图：
  - 退化为纯文生图；
  - 前端不提示技术细节，只显示"视觉可能有些变化"。

### 6.3 任务模型

图片生成通常 30 秒到 3 分钟（实测单参考图约 50 秒，双参考图可能接近 3 分钟），不建议用一个长 HTTP 请求硬等。

Cobaba 支持 `replyType: "async"`，因此后端任务分两层：

```text
前端 jobId
   ↓
后端 Job
   ↓
Cobaba taskId
   ↓
Cobaba GET /v1/api/result?id=<taskId>
```

第一版：

- 提交 Cobaba 时使用 `replyType: "async"`；
- 进程内 `Map<jobId, Job>` 保存后端 job 与 Cobaba taskId 的映射；
- 后端定时轮询 Cobaba 结果，或前端轮询后端时由后端顺带查询；
- Cobaba 返回的图片 URL 有效期约 2 小时，成功后必须立即下载；
- 下载后用 sharp 归一化；
- 归一化后上传腾讯云 COS，返回 COS 公网 URL；
- 临时文件只用于处理，上传成功后删除；
- 服务重启会导致进行中的任务丢失，前端提示重试。

如果后续需要更稳：

- 换 SQLite 存任务状态；
- 或引入 Redis / BullMQ；
- 但单人使用第一版不必上队列系统。

### 6.4 图片归一化

生成成功后：

- 用 sharp 统一转 WebP；
- 长边 1200-1600px；
- 目标大小 ≤ 300KB；
- 去除元数据；
- 返回尺寸、MIME、大小；
- 可选：生成缩略图用于历史列表。

### 6.5 腾讯云 COS 存储

COS 同时存放两类图片：

- 内置场景图：`scenes/builtin/<sceneId>.webp`，由 `npm run upload:scenes` 上传；
- 下一幕生成图：`story-scenes/<yyyy>/<mm>/<threadId>/<sceneId>.webp`，由图片任务上传。

参考实现：上级目录 `bilibili-downloader-core` 的：

- `packages/adapters/src/cos/cos-client.ts`
- `packages/cloud-server/src/knowledge/cos-store.service.ts`

采用同样的 `cos-nodejs-sdk-v5` + `CosClient` 薄封装。

环境变量：

```env
TENCENT_COS_SECRET_ID=...
TENCENT_COS_SECRET_KEY=...
TENCENT_COS_REGION=...
TENCENT_COS_BUCKET=...
# 可选：自定义公网 URL 前缀
TENCENT_COS_PUBLIC_URL_PREFIX=...
```

- `TENCENT_COS_BUCKET` 需要 `BucketName-APPID` 格式。
- 默认公网 URL：
  `https://<bucket>.cos.<region>.myqcloud.com/<key>`
- 如果要直接给前端 URL，Bucket 需要**公有读私有写**；这与参考项目一致。
- 如果希望私有读，需要改为后端签发临时 URL 或通过 `/api/images/:id` 代理，首版不采用。

上传流程：

```text
Cobaba 结果 URL
   ↓
后端下载到内存 / 临时文件
   ↓
sharp 转 WebP、压缩、去元数据
   ↓
COS putObject
   key: story-scenes/<yyyy>/<mm>/<threadId>/<sceneId>.webp
   ContentType: image/webp
   ↓
返回 COS 公网 URL
   ↓
前端保存 imageUrl，不保存大 Blob
```

要点：

- COS Key 使用稳定、可读的路径，避免把用户输入直接拼进 Key。
- 建议 Key：`story-scenes/{yyyy}/{mm}/{threadId}/{sceneId}.webp`。
- 上传失败时，任务标记失败，前端提示重试；不要返回 Cobaba 的临时 URL（约 2 小时过期）。
- 上传成功后删除临时文件。
- `TENCENT_COS_*` 只存在服务端 `.env`，不进入前端、不写日志、不提交仓库。
- 如果 Bucket 是公有读，生成图片 URL 理论上可被访问；这是单人使用的简化取舍。需要私密时再改用签名 URL。

### 6.6 内容安全

- 图片 prompt 加 family-friendly 约束；
- 使用 provider 自带 moderation（如有）；
- 对明显违规请求直接拒绝，返回 `content_policy`；
- 失败时允许用户继续文字聊天，不阻塞故事；
- 不把用户生成图片公开分享；即使 COS 公有读，也不提供分享入口或公开列表。

---

## 7. 用量、配额与错误

### 7.1 用量

后端统一归一化 usage：

```ts
interface NormalizedUsage {
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  imageCount?: number;
  audioSeconds?: number;
  ttsChars?: number;
  estimatedCost?: number;
}
```

- Chat / ASR / TTS / Image 都返回 `meta.usage`。
- 前端继续在设置页展示本机估算费用。
- 图片按张计费；在 UI 中显示"本次生成 1 张"。
- 价格表由后端配置维护，前端只展示。

### 7.2 配额

单人使用，但仍需要防止误操作和 Key 泄露后的滥用：

- 每日图片生成上限（建议 20-30 张，可配置）；
- 每分钟 chat 请求上限；
- 登录失败限流；
- 单次请求大小上限；
- 单条消息长度上限。

### 7.3 错误归一化

| 场景 | 错误码 | 前端提示 |
| --- | --- | --- |
| 未登录 | `unauthorized` | 回到登录页 |
| 口令错误 | `invalid_password` | 口令不正确 |
| 模型不存在 | `model_not_found` | 模型不可用，请换一个 |
| 模型不支持能力 | `capability_unsupported` | 当前模型不支持该功能 |
| Provider 401 | `provider_auth_failed` | 服务端模型配置有误 |
| Provider 429 | `provider_rate_limited` | 请求太频繁，稍后重试 |
| 超时 | `provider_timeout` | 请求超时，请重试 |
| 图片内容违规 | `content_policy` | 这个画面无法生成 |
| 图片任务不存在 | `job_not_found` | 任务已过期，请重试 |
| 网络失败 | `network_error` | 网络连接失败 |

---

## 8. 前端改造

### 8.1 API 客户端

`src/lib/api.ts` 从"直接请求 MiMo"改为"请求同源后端"：

- 移除 `API_BASE_URL`、`Authorization: Bearer <用户 Key>`；
- 统一 `credentials: 'include'`；
- 401 时触发登录；
- 解析后端统一错误格式；
- 保留现有宽松 JSON 解析和字段归一化，避免模型输出异常导致白屏。

### 8.2 设置

- 删除「MiMo API Key」输入和本地存储。
- 新增「模型设置」：
  - 对话模型；
  - 故事模型；
  - 图片模型；
  - 语音模型。
- 新增「退出登录」。
- 保留音色、主题、自动播放、引导开关。
- 旧 `spoken-english:settings` 中的 `apiKey` 做一次性清理或忽略。

### 8.3 登录

- 新增登录页 / 浮层；
- 输入固定访问口令；
- 登录成功后进入应用；
- 刷新时调用 `/api/auth/status`；
- 口令错误显示明确提示；
- 不把口令存 localStorage。

### 8.4 用量

- Chat / ASR / TTS / Image 响应带 `meta.usage`；
- 前端 `trackUsage` 改为累加后端返回的 usage；
- 图片生成按张计数；
- 价格表可以继续放前端展示，也可以从后端 `/api/models` 获取。

### 8.5 故事模式

- 按 `docs/story-mode-plan.md` 接入：
  - `/api/story/correct-and-reply`
  - `/api/story/extract-next-scene`
  - `/api/story/generate-next-scene`
  - `/api/jobs/:id`
- 故事模式不直接调用模型厂商。

---

## 9. 配置与部署

### 9.1 环境变量

```env
# Provider keys（当前 .env 已配置，变量名保持小写）
mimo=...
deepseek=...
cobaba=...

# Auth
APP_ACCESS_PASSWORD=change-me
SESSION_SECRET=long-random-string
SESSION_TTL_DAYS=30

# Server
PORT=8787
NODE_ENV=production
PUBLIC_ORIGIN=https://your-domain.example

# Text: DeepSeek V4.1 Flash
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash

# Image: Cobaba
COBABA_BASE_URL=https://cobabaai.com/v1
COBABA_IMAGE_MODEL=gpt-image-2
COBABA_IMAGE_ASPECT_RATIO=3:2

# Tencent COS（生成图存储）
# Bucket 需 BucketName-APPID 格式；首版需配置「公有读私有写」
TENCENT_COS_SECRET_ID=...
TENCENT_COS_SECRET_KEY=...
TENCENT_COS_REGION=...
TENCENT_COS_BUCKET=...
# 可选：自定义公网 URL 前缀；缺省用 bucket+region 推导
# TENCENT_COS_PUBLIC_URL_PREFIX=https://your-cdn.example.com

# Audio: MiMo
MIMO_BASE_URL=https://api.xiaomimimo.com/v1
MIMO_ASR_MODEL=mimo-v2.5-asr
MIMO_TTS_MODEL=mimo-v2.5-tts

# Limits
MAX_IMAGE_GENERATIONS_PER_DAY=30
MAX_UPLOAD_MB=8
```

- `.env` 已有 `mimo`、`deepseek`、`cobaba` 三个模型 Key，以及 `TENCENT_COS_*` 四项 COS 配置；服务端直接读取，不要把值写进文档、日志或前端。
- `.env` 不提交；提供 `.env.example` 时只写占位符。
- 启动时用 zod 校验必填项，缺失直接失败。
- 日志中不打印 Key、Cookie、完整消息内容。

### 9.2 开发

```bash
npm install
npm install --prefix server
npm run dev:all
```

- 前端 `http://localhost:5173`
- 后端 `http://localhost:8787`
- Vite 代理 `/api` 到后端。

### 9.3 生产

推荐 Docker 单容器：

- 多阶段构建：前端 `vite build` → 后端编译 → 运行；
- 后端托管 `dist/` 静态文件；
- 同源部署，无 CORS；
- 反向代理负责 HTTPS；
- 健康检查 `/api/health`；
- 临时目录挂载卷，定期清理。

Docker 草案：

```dockerfile
FROM node:20-alpine AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS server
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY server .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=web /app/dist ./dist
COPY --from=server /app/server/dist ./server/dist
COPY --from=server /app/server/node_modules ./server/node_modules
COPY server/package.json ./server/package.json
ENV NODE_ENV=production
EXPOSE 8787
CMD ["node", "server/dist/index.js"]
```

如果部署在 Vercel / Serverless：

- 图片生成长任务可能超时；
- 需要异步任务平台或对象存储；
- 不推荐作为第一版部署方案。

`cos-nodejs-sdk-v5` 是纯 JS 依赖，不需要原生编译；确保它进入 server 运行时依赖即可。

---

## 10. 迁移步骤

### Phase 0：技术验证（1-2 天）

目标：确认 DeepSeek / Cobaba / MiMo 三条链路可行。

1. 起一个最小 Fastify 服务，读取 `.env` 的 `deepseek`、`cobaba`、`mimo` 和 `TENCENT_COS_*`；
2. DeepSeek：调用 `https://api.deepseek.com/chat/completions`，模型 `deepseek-flash`，跑通现有纠错 JSON（`response_format: json_object` + `thinking: disabled`）；
3. Cobaba：调用 `https://cobabaai.com/v1/api/generate`，模型 `gpt-image-2`，`replyType: async`，`aspectRatio: 3:2`；
4. 用「原图 + 上一张图」的 base64 参考图生成一张下一幕；
5. 验证 Cobaba 返回的 `results[0].url` 能立即下载，并确认 URL 过期时间；
6. 下载后用 sharp 转 WebP，上传腾讯云 COS，确认公网 URL 可访问；
7. MiMo：验证现有 ASR / TTS 通过后端代理仍可用；
8. 记录：耗时、成本、失败率、人物一致性、是否出现文字/水印；
9. 验证固定口令登录和 Cookie。

通过后再进入正式改造。

### Phase 1：后端骨架 + 鉴权 + Chat/ASR/TTS

1. `server/` 初始化，Fastify + zod + pino；
2. 固定口令登录、session cookie、限流；
3. Provider registry 和 ModelDescriptor；
4. Chat / ASR / TTS 适配器；
5. 前端 API 客户端切换；
6. 删除前端 API Key，增加登录页；
7. 现有话题练习跑通。

### Phase 2：图片生成 + 任务

1. `/api/story/extract-next-scene`；
2. `/api/story/generate-next-scene`；
3. 任务 Map + 临时文件 + 轮询；
4. sharp 压缩 / 归一化；
5. 上传腾讯云 COS，返回公网 URL；
6. 失败、超时、内容违规处理；
7. 前端接入下一幕。

### Phase 3：多模型设置与 fallback

1. `/api/models`；
2. 设置页模型选择；
3. 任务级默认模型；
4. fallback 链；
5. usage / 成本展示；
6. 配额和限流。

### Phase 4：部署与加固

1. Dockerfile / compose；
2. HTTPS / 反向代理；
3. 日志脱敏；
4. 健康检查；
5. 备份 / 清理临时文件；
6. README、部署文档、`.env.example`。

---

## 11. 验收标准

### 11.1 鉴权

- 未登录访问 `/api/*` 返回 401；
- 输入正确口令后获得 HttpOnly Cookie；
- 错误口令有明确提示并限流；
- 刷新页面保持登录；
- 退出登录后清除 cookie；
- 浏览器 localStorage / 网络请求中不出现厂商 Key。

### 11.2 多模型

- `GET /api/models` 返回可用模型和能力；
- 设置页可以切换默认模型；
- 切换模型不需要改代码；
- 模型不支持 JSON / 参考图时有明确降级或错误提示；
- 主模型失败时可以 fallback；
- 响应中带 provider、model、latency、usage。

### 11.3 Chat / ASR / TTS

- 现有话题练习通过后端跑通；
- 故事模式通过后端跑通；
- ASR 音频上传、TTS 音频返回正常；
- 错误映射与现有中文提示一致；
- TTS 缓存仍有效。

### 11.4 图片生成

- 支持 multipart 上传原图 + 最新图；
- 支持异步任务和轮询；
- 生成成功后返回统一 WebP；
- 生成失败可重试；
- 内容违规有明确提示；
- 参考图不支持时有降级；
- 生成图上传腾讯云 COS，返回公网 URL，前端在历史中展示。

### 11.5 工程

- `npm run typecheck` 通过；
- `npm run build` 通过；
- `server` 构建通过；
- Docker 镜像可启动；
- `/api/health` 正常；
- COS 配置校验通过，测试图片可上传并公网访问；
- 现有功能无回归；
- 文档更新：README、`.env.example`、部署说明。

---

## 12. 风险与对策

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 图片模型不支持参考图 | 人物一致性差 | 能力检测 + 单图降级 + 文字锚点 |
| 图片生成超时 | 用户体验差 | 异步任务 + 轮询 + 重试 + 可取消 |
| 图片成本高 | 费用失控 | 每日配额 + 每场景重画限制 + 用量展示 |
| 固定口令泄露 | 服务被滥用 | HTTPS、限流、每日配额、可轮换口令 |
| 服务端 Key 泄露 | 费用和安全风险 | 环境变量、日志脱敏、最小权限 Key |
| Serverless 超时 | 图片任务失败 | 首版用 Docker 常驻服务 |
| 多厂商协议差异 | 适配成本高 | 统一接口 + 能力描述 + 只接必要的 provider |
| 前端改动范围大 | 回归风险 | Phase 1 先做代理，不改业务流程；逐步迁移 |
| 本地历史与后端不一致 | 数据混乱 | 第一阶段后端无状态；历史仍以 IndexedDB 为准 |
| 生成内容不安全 | 合规风险 | family-friendly prompt + provider moderation + 拒绝策略 |
| COS 上传失败 | 生成图无法回显 | 任务失败 + 重试；不返回 Cobaba 临时 URL |
| COS Bucket 私有读 | 图片 403 | 首版配置公有读私有写；私有桶改用签名 URL |
| COS Key 泄露 | 对象被覆盖/删除 | 服务端环境变量、最小权限、日志脱敏 |

---

## 13. 待确认

1. 部署目标：腾讯云 / 其他 VPS / Docker 平台。
2. 图片每日配额（建议 20-30 张/天）。
3. 是否需要保留“自带 Key”模式（单人使用建议不需要，统一服务端 Key）。
4. 是否需要流式 Chat（建议第一阶段不做，保持现有 JSON 一次性返回）。
5. 是否需要在未来把对话历史迁移到后端（本期不做，保留 IndexedDB）。
6. Cobaba 参考图 base64 的具体格式（data URI / 裸 base64）与单次请求大小限制，Phase 0 实测确认。
7. Cobaba 是否对参考图数量有上限；当前按 2 张设计。
8. COS 读写策略：首版建议按参考项目配置「公有读私有写」；是否接受生成图 URL 可被直接访问？若需私有，改为后端签名 URL。
9. COS 对象清理策略：删除故事线程时是否同步删除对象；本期先保留，后续加清理任务。

# 口语搭子 · Spoken English

一个**移动端优先**的英语口语练习 Web App：说一句或打一句英文，语音会先经 ASR 转写，文字则进入 LLM 纠错并回复，再由 TTS 读出来。原有话题练习仍可直接调用 MiMo；故事模式、语音代理和图片生成已迁移到本地 Node 服务，通过服务端调用 DeepSeek / MiMo / Cobaba。练习记录和语音缓存保存在浏览器 IndexedDB。

**在线体验**：<https://talk-pal-free.vercel.app/>

**当前自部署**：<https://lbmang.com/english/>

- 技术栈：Vite + React 18 + TypeScript + Tailwind CSS 3
- 本地服务：Node.js + Fastify + TypeScript
- 存储：IndexedDB（Dexie）+ localStorage；生成图片存腾讯云 COS
- 录音：MediaRecorder，录音后自动转成 16 kHz 单声道 WAV 再发给 ASR
- 图标：lucide-react

---

## 快速开始

要求 Node.js ≥ 18。

```bash
npm install
npm run dev
```

故事模式和本地服务需要同时启动后端。先准备根目录 `.env`（可参考 `.env.example`），然后：

```bash
npm install --prefix server
npm run dev:server
```

另开一个终端：

```bash
npm run dev
```

打开终端输出的地址（默认 `http://localhost:5173`）。Vite 会把 `/api` 代理到 `http://localhost:8787`。

生产构建：

```bash
npm run build
npm run build:server
```

### Docker 部署

镜像内包含 Nginx + Node，宿主机只需映射一个独占端口（默认 `18088`），应用挂在 `/english/` 路径下，不会和已有项目的 Nginx 配置冲突：

```bash
docker compose build
docker compose up -d
```

完整说明见 `docs/docker-deploy.md`。

> 如果 `npm install` 后缺少 `vite` / `tailwindcss`（某些机器全局配置了 `omit=dev`），执行：
> `npm install --include=dev`

### 手机上打开

麦克风需要**安全上下文**：`localhost` 或 HTTPS。用手机通过局域网 IP 访问 `http://192.168.x.x:5173` 时，浏览器会拒绝录音，可以：

1. 用 HTTPS 隧道（如 Cloudflare Tunnel / ngrok）暴露本地 5173；或
2. 把构建产物部署到任意 HTTPS 静态托管（Vercel / Netlify / Cloudflare Pages 等）；或
3. 只在桌面 Chrome 的 localhost 上先体验。

Vite 已配置 `host: true`，同一 Wi-Fi 下可直接访问（但录音仍需 HTTPS）。

---

## 故事模式（开发中）

「故事」Tab 是一个轻量的看图讲故事模式：

- 用户自己从内置场景中选一张图片；
- 页面给一句固定提示，用户先说第一句；
- AI 只做语法、用词、搭配和自然度纠错，不判断故事是否与图片相关、是否符合现实逻辑；
- 对话可以无限继续，历史页可继续聊；
- 用户可以说“接下来发生什么”，再主动点「生成下一幕」，由 Cobaba `gpt-image-2` 生成新场景，后端转存腾讯云 COS。

访问口令、模型 Key 和 COS Key 都只在服务端 `.env` 中配置。详见：

- `docs/story-mode-plan.md`
- `docs/backend-multimodel-plan.md`

---

## 复习本

「复习」Tab 是一个本地生词/短语/句子本：

- 在页面任意位置选中文字，会浮出「加入复习本」；
- AI 纠错卡片下方有「加入复习本」，只保存修正后的表达和中文原因；
- 条目左滑可从右侧滑出单条删除按钮；右上角「选择」可进入多选，底部批量删除；
- 也可以在复习页手动输入；
- 支持搜索、全部/待复习/已复习筛选、标记复习、删除；
- 数据只存在本机 IndexedDB，不调用 LLM。

---

## 配置访问口令与模型 Key

模型调用已迁移到本地 `server/`。浏览器不再保存厂商 API Key，设置页也不再要求粘贴 Key。

在根目录 `.env` 中配置：

```env
mimo=...
deepseek=...
cobaba=...
TENCENT_COS_SECRET_ID=...
TENCENT_COS_SECRET_KEY=...
TENCENT_COS_REGION=...
TENCENT_COS_BUCKET=...
APP_ACCESS_PASSWORD=你的访问口令
SESSION_SECRET=一段长随机字符串
PUBLIC_ORIGIN=http://localhost:5173
```

完整模板见 `.env.example`。服务端启动时校验必填项；生产环境必须配置访问口令和 session secret。

首次运行或更新内置场景图片后，执行一次：

```bash
npm run upload:scenes
```

它会把 `assets/scenes/` 下的源图压缩为 WebP、上传到 COS `scenes/builtin/`，并生成 `src/data/scenes.generated.ts`。前端运行时只使用 COS URL，`assets/scenes/` 不参与构建。

---

## 模型调用说明（服务端）

当前分工：

| 能力 | Provider | 模型 |
| --- | --- | --- |
| 文本 / 纠错 / 话题 / 故事 | DeepSeek | `deepseek-flash`（V4.1 Flash） |
| 图片生成 | CobabaAi | `gpt-image-2` |
| 内置场景 / 生成图存储 | 腾讯云 COS | `scenes/builtin/...`、`story-scenes/...` |
| ASR / TTS | MiMo | `mimo-v2.5-asr` / `mimo-v2.5-tts` |

前端只调用同源 `/api/*`，由 `server/` 负责鉴权、模型适配、图片任务和 COS 上传。

> 下面保留的 MiMo 直连说明是早期纯前端版本的实现记录，仅用于参考；当前实际请求路径以 `server/src/providers/` 为准。

---

## MiMo API 集成说明

### 1. ASR（语音识别）

- 模型：`mimo-v2.5-asr`
- 端点：`POST /v1/chat/completions`（MiMo 的 ASR/TTS 都走 Chat Completions）
- 浏览器录音格式通常是 `webm/opus` 或 `mp4/aac`，而官方目前只支持 **wav / mp3**。因此前端会：
  1. `MediaRecorder` 录音；
  2. 用 Web Audio `decodeAudioData` 解码；
  3. 重采样为 **16 kHz 单声道 16-bit PCM WAV**；
  4. 转 base64，按官方 Data URL 形式发送。

请求体（`server/src/providers/mimo.ts`）：

```json
{
  "model": "mimo-v2.5-asr",
  "messages": [
    {
      "role": "user",
      "content": [
        {
          "type": "input_audio",
          "input_audio": { "data": "data:audio/wav;base64,...." }
        }
      ]
    }
  ],
  "asr_options": { "language": "en" }
}
```

识别结果从 `choices[0].message.content` 读取。60 秒录音转 WAV 后 base64 约 2.6 MB，低于官方 10 MB 限制。

识别文本会再经过 `src/lib/transcript.ts` 做一层轻量清理：去掉时间戳、分段编号，并把句首常见的 ASR 数字归一化还原，例如 `1 want to go` → `I want to go`、`0, I forgot` → `Oh, I forgot`；同时会跳过 `1 hour`、`1.5 hours`、`0.5`、`0:30` 等真实数字场景。

> **ASR 请求格式请以官方文档为准**：<https://mimo.mi.com/static/docs/quick-start/usage-guide/audio/Speech-Recognition.md>
> 若官方以后调整字段，只需修改 `server/src/providers/mimo.ts` 的 `transcribeMimo`。

### 2. LLM 纠错 + 回复（一次请求）

- 模型：`mimo-v2.6-flash`（在 `src/config/models.ts` 可换成 `mimo-v2.6-pro`）
- `response_format: { "type": "json_object" }`
- `max_completion_tokens: 1800`
- 系统提示词完整定义了 JSON schema，并要求只输出 JSON。
- 最近几轮对话会作为真实的 `messages`（`assistant`/`user`）传入；当前话题放在 system 提示词里，最后一条 user 消息只包含本次转写文本的 JSON，避免每轮重复话题、把回复锚回开场。

返回结构（前端会做宽松解析和字段归一化，避免模型偶尔加 markdown 代码块导致白屏）：

```json
{
  "corrections": [
    {
      "original": "用户原句中的错误片段",
      "corrected": "最标准/自然的英语说法",
      "reason_zh": "中文解释",
      "type": "grammar | word_choice | collocation | other"
    }
  ],
  "optimized_full_sentence": "整句优化后的标准英语",
  "reply_text": "AI 的英文回复（用于对话延续和 TTS）",
  "reply_translation_zh": "reply_text 的中文翻译",
  "next_hint_zh": "一句中文，提示学习者下一句可以说什么；引导关闭时为空字符串"
}
```

`next_hint_zh` 是「场景对话引导」用的字段，和 `reply_text` 在同一次请求里生成——引导必须承接同一句回复，拆成两次请求时模型看不到那句话，只能猜，容易给出突兀的建议。最近历史放宽到 40 条消息，引导才能贴住上下文。

### 3. TTS（语音合成）

- 模型：`mimo-v2.5-tts`
- 端点：`POST /v1/chat/completions`
- 要朗读的文本必须放在 `assistant` 消息里；`user` 消息用于控制语气。
- 音色通过 `audio.voice` 指定，输出 mp3。
- 返回音频在 `choices[0].message.audio.data`（base64）。

```json
{
  "model": "mimo-v2.5-tts",
  "messages": [
    { "role": "user", "content": "Speak as a warm, friendly English conversation partner..." },
    { "role": "assistant", "content": "Sure, I can help with that. Which museum..." }
  ],
  "audio": { "format": "mp3", "voice": "Mia" }
}
```

**音频缓存**：以 `voice + 文本长度 + 文本哈希` 作为 key，把音频 Blob 存进 IndexedDB 的 `audioCache`。同一段回复再次播放会直接读缓存，不再请求 TTS；播放控件支持播放 / 暂停。缓存最多保留 120 条，超出后按创建时间清理最旧的。

### 4. 费用估算

本项目仍不提供服务端余额查询：各厂商的财务接口不统一，设置页只保留按本机用量估算的模型费用。余额请直接到对应厂商控制台查看。

- LLM：使用响应里的 `prompt_tokens`、`completion_tokens` 和 `prompt_tokens_details.cached_tokens`，分别按输入、缓存命中、输出计价。
- ASR：按实际发送的 16kHz WAV 时长（秒）折算，`¥0.5 / 小时`。
- TTS：当前限时免费，只统计字符数。
- `mimo-v2.6-flash` 国内价格：输入 ¥1 / 百万 tokens，缓存命中 ¥0.02 / 百万，输出 ¥2 / 百万。

价格为 2026-10-21 版，集中配置在 `src/lib/pricing.ts`。旧版本记录没有输入/输出拆分和音频时长，会按总量折算并标注为估算值；最终扣费请以 MiMo 控制台账单为准。

---

## 场景对话引导（初学者模式）

初学者的第一障碍往往不是语法，而是**不知道说什么**。所以在话题之上加了一层纯中文引导，把"想内容"的成本降到接近零，让注意力落在"怎么用英语说"上。

- **开场方向**：话题生成时一并产出 2~3 条中文思路（`hints_zh`），随话题记录保存。练习页顶部默认收起，点开才铺开。
- **每轮提示**：每轮回复后附一句中文 `next_hint_zh`，告诉学习者下一句可以怎么接。它和 `reply_text` 在同一次 LLM 调用里生成，因此**构造上**保证承接（不会出现"AI 问东、提示说西"的断裂）。
- **硬约束**：只给中文意图，**永远不出现英文示范句、英文关键词或句式模板**。否则用户会照着念，纠错就没事可做了。`server/src/services/practice.ts` 的 `normalizeHints` / `normalizeRoundHint` 会直接丢弃夹带英文或超长的结果。

开关分两层，作用域不同：

| 开关 | 位置 | 作用域 |
| --- | --- | --- |
| 场景对话引导 | 设置页 | 只影响**新开启**的会话。进入练习页时把当时的取值快照进 `TopicRecord.hintsEnabled`，之后改设置不影响已打开的话题 |
| 面板展开 / 收起 | 练习页提示面板标题 | 只作用于当前页面，刷新或换话题后复位 |

降级一律静默：话题没有 `hints_zh`、生成失败、字段被清洗掉，都只是不显示引导区，不报错、不占位、不重试。老数据不做迁移。

调参入口是 `src/config/hints.ts`（条数、字数上限、是否每轮给）；具体文案规则在 `src/lib/schemas.ts` 的 `GUIDANCE_ON_PROMPT` 与两个话题 prompt 里。

## 英汉词典（右侧抽屉）

练习页右缘有一个竖排「查词」按钮，点开从右侧滑出本地词典抽屉：

- 输入中文单词/词组 → 显示英文释义
- 输入英文单词/词组 → 显示中文释义
- 英文词条显示 IPA 音标，中文词条不显示拼音
- 点击喇叭用浏览器自带 `SpeechSynthesis` 发音，不请求 MiMo TTS、不计费
- 不调用 LLM，不需要 API Key，查词不产生 token 费用

数据来源：

| 方向 | 词库 | 许可证 |
| --- | --- | --- |
| 中 → 英 | CC-CEDICT | CC BY-SA 4.0 |
| 英 → 中 | FreeDict `eng-zho` | CC BY-SA 3.0 |

实现方式：

- 构建脚本 `scripts/build_dictionary.py` 把两本词典转换成静态分片：
  - 中文按首字 Unicode 码点 `% 256` 分成 256 个分片
  - 英文按前两个字母/数字分片
- 查询时只加载命中的一个分片，约几十 KB；分片在模块内缓存，重复查同一个词不再请求。
- 词条数据在 `public/dict/`，由 `npm run build:dict` 生成；来源、版本和许可证写在 `manifest.json` / `NOTICE.txt`。
- 发音只用系统语音包，质量取决于设备；不支持 `SpeechSynthesis` 的浏览器会显示提示，但不影响查词。
- 查词独立于对话：不读写 `sessions`，不进入当前话题上下文，也不影响正在进行的练习。

## 数据存储

IndexedDB 数据库名：`spoken-english`（Dexie，定义在 `src/lib/db.ts`）。

| 表 | 主键 | 内容 |
| --- | --- | --- |
| `topics` | `dateKey`（`YYYY-MM-DD`） | 当天话题，每天一条 |
| `sessions` | 自增 `id` + `dateKey` / `topicId` 索引 | 每一轮练习：原文、纠错、优化句、AI 回复、音色、TTS 缓存 key、时间。历史页会把同一天同一话题的多轮合并为一条记录 |
| `audioCache` | `key` | TTS 音频 Blob 及其文本 / 音色 |
| `meta` | `key` | 用量与计费明细（`usage:*`）以及 AI 话题队列（`topic:queue`，未来几天待用的话题） |

localStorage 只存设置：音色、主题、自动播放、引导开关。

「设置 → 清除本地数据并重置」会清空以上 IndexedDB 表和 `spoken-english:*` 的 localStorage 键。

---

## 目录结构

```text
.
├─ index.html
├─ package.json
├─ vite.config.ts
├─ tailwind.config.js
├─ postcss.config.js
├─ tsconfig.json
├─ public/
│  └─ favicon.svg
└─ src/
   ├─ main.tsx                 # 入口
   ├─ App.tsx                  # 路由外壳 + 底部导航
   ├─ index.css                # Tailwind + 设计变量 + 深色模式
   ├─ types.ts                 # 所有领域类型
   ├─ components/
   │  ├─ BottomNav.tsx
   │  ├─ ConfirmDialog.tsx
   │  ├─ CorrectionList.tsx
   │  ├─ CorrectionsPanel.tsx # 默认收起的纠错展开面板
   │  ├─ DictionaryDrawer.tsx # 右侧竖排入口 + 本地英汉词典抽屉
   │  ├─ EmptyState.tsx
   │  ├─ ErrorBanner.tsx
   │  ├─ ErrorBoundary.tsx
   │  ├─ HintPanel.tsx        # 开场中文方向卡（默认收起）
   │  ├─ PageHeader.tsx
   │  ├─ HoldToTalk.tsx        # 按住说话、上滑取消
   │  ├─ PracticeChat.tsx      # 练习对话气泡与自动播放控制
   │  ├─ ReplyCard.tsx
   │  ├─ SentenceCompare.tsx  # 原句 / 优化句对照
   │  ├─ Spinner.tsx
   │  ├─ Toast.tsx
   │  ├─ TopicCard.tsx
   │  ├─ TopicFilter.tsx      # 自定义历史话题筛选
   │  └─ VoiceSelect.tsx      # 自定义分组音色选择器
   ├─ config/
   │  ├─ hints.ts              # 中文思路引导的条数 / 字数 / 频率
   │  ├─ models.ts             # Base URL、模型名、录音限制、纠错类型配色
   │  └─ voices.ts             # 音色集中配置
   ├─ data/
   │  └─ topics.ts             # 24 个内置兜底话题 + 风格示例
   ├─ hooks/
   │  ├─ useAppRoute.ts       # /english/today | /english/practice | /english/history ...
   │  ├─ usePractice.tsx       # App 级练习流程（切换页面不中断 ASR/LLM）
   │  ├─ usePronunciation.ts   # 浏览器语音合成（词典发音）
   │  ├─ useRecorder.ts        # MediaRecorder + 权限 + 计时 + 自动停止
   │  ├─ useSettings.tsx       # 设置 Context + 主题应用
   │  ├─ useStickyBleed.ts     # 固定头部/底栏滚动淡出效果
   │  └─ useTts.ts             # TTS 播放 / 暂停 + 缓存
   ├─ lib/
   │  ├─ backend.ts            # 本地服务 API 客户端、登录、故事/练习请求
   │  ├─ audio.ts              # 转 16k 单声道 WAV、base64、MIME 选择
   │  ├─ db.ts                 # Dexie schema 与读写封装
   │  ├─ dictionary.ts         # 本地词典分片加载 / 中英方向判断 / 查询
   │  ├─ pricing.ts            # 官方价格表与费用估算
   │  ├─ schemas.ts            # 纠错 / 话题提示词与 JSON schema
   │  ├─ settings.ts           # localStorage 设置 + 主题
   │  ├─ topicService.ts       # 每日话题生成 / 换话题（含并发去重）
   │  ├─ transcript.ts         # ASR 文本清理（时间戳/分段/句首 1→I、0→Oh）
   │  └─ utils.ts              # 日期、计时、streak、缓存 key 等
   └─ pages/
      ├─ TodayPage.tsx
      ├─ PracticePage.tsx
      ├─ HistoryPage.tsx
      └─ SettingsPage.tsx
```

`public/dict/` 是词典构建产物；`scripts/build_dictionary.py` 负责从 CC-CEDICT 和 FreeDict 生成分片。

---

## 如何新增话题

内置话题池现在主要作为**兜底和风格示例**，每日话题由 AI 自行生成。编辑 `src/data/topics.ts`，往 `TOPIC_POOL` 数组追加一项，字段全部必填：

```ts
{
  id: 'unique-id',                    // 唯一，用于兜底场景避让
  scene: 'Ordering coffee',           // 英文场景（≤8 词）
  sceneZh: '咖啡店点单',
  titleEn: 'A complicated coffee order',
  titleZh: '一杯有要求的咖啡',
  promptZh: '告诉对方你要点什么，并提出两个具体要求。',
  icebreakerEn: 'Hi, could I get a latte with oat milk and less sugar?',
  icebreakerZh: '你好，可以给我一杯燕麦奶、少糖的拿铁吗？',
}
```

- `icebreaker_en` / `icebreaker_zh` 是「由谁先说」的开场白，用 `icebreaker_role` 区分：
  - `'learner'`（内置话题池和新生成的话题都用这个）：练习页把它显示成「开场提示 · 你可以这样说」，不会进入 LLM 历史；用户真正说出（或写出）第一句后，AI 才在同一轮里生成纠错和回复。
  - `'assistant'`（旧版本保存的话题没有该字段，按此处理）：开场白就是 AI 的第一条消息，直接展示在聊天里，并作为 assistant 消息进入 LLM 历史。
- 每天首次打开 App 时，会从本地话题队列取一个 AI 生成的话题；队列为空或只剩 2 个时，后台一次批量生成 8 个全新话题。
- 批量生成会把最近 60 个话题的标题、场景和标签作为去重上下文，并在本地再过滤一遍重复或高度相似的话题。
- 服务端未配置或批量生成失败时，会从内置话题池取一个最近没用过的场景兜底（页面会提示）。
- 点「换一个」会立即取队列里的下一个话题；队列为空时才触发生成，正常情况下不需要等 LLM。
- 话题卡下方还有一行不显眼的入口「想聊别的？输入关键词生成话题」，输入关键词后会让 LLM 生成一个自定义话题，保存为今天的话题并直接替换卡片内容。
- 内置池子里的兜底话题**没有**中文思路（`TopicPoolItem` 不带 `hints_zh`）：命中兜底时练习页不显示引导区。需要的话给 `TopicPoolItem` 加字段并在 `fallbackTodayTopic` 里透传即可。

## 如何调整纠错 schema

1. `src/lib/schemas.ts`
   - `CORRECTION_JSON_SCHEMA`：给模型看的 schema 文本；
   - `CORRECTION_SYSTEM_PROMPT`：纠错规则、语气、输出要求；
   - `GUIDANCE_ON_PROMPT` / `GUIDANCE_OFF_PROMPT`：每轮中文提示的生成规则（承接、不复述、不重复、语气对齐场景）；
   - `TTS_STYLE_INSTRUCTION`：TTS 的语气指令。
2. `src/types.ts` 的 `CorrectionResult` / `Correction`：前端类型。
3. `server/src/services/practice.ts`
   - `normalizeCorrections`：字段归一化（新增字段要在这里补）；
   - `correctAndReply`：解析和兜底。
4. `src/components/CorrectionList.tsx`：渲染；新增类型时，在 `src/config/models.ts` 的 `CORRECTION_TYPE_META` 里加配色与中文标签。

## 如何新增音色

只改 `src/config/voices.ts`，往 `VOICES` 加一项即可；设置页下拉框、TTS 缓存 key 和播放都会自动读取。当前内置：

| 英文 | 中文 |
| --- | --- |
| Mia、Chloe、Milo、Dean | 冰糖、茉莉、苏打、白桦 |

---

## 交互与界面

- 移动端单列，最大宽度 520px，桌面居中；`safe-area` 适配。
- 底部导航：今日 / 练习 / 历史 / 设置；内容区预留底部空间，不被导航遮挡。
- 练习流程运行在 App 级 Provider 中：等待 AI 回复时切换页面不会中断请求，回到练习页仍能看到结果，记录也会正常写入。
- 练习页输入区像聊天软件一样固定在底部导航上方：每次进入默认语音输入，左侧按钮切换语音 / 文字；文字输入跳过 ASR 直接交给 LLM，单行输入框会随内容增高；语音输入按住说话，上滑取消，松开提交。
- 练习页是一条连续的对话：你的消息靠右、AI 回复靠左，不分轮次、不折叠；「更自然的说法」和具体纠错收在你说的话旁边的纠错图标里，AI 回复的中文翻译默认折叠；刷新或切页回来会从 IndexedDB 完整恢复。
- 引导只出现在两处：话题卡下方的「N 个思路」面板（默认收起，点开才展开），以及每轮 AI 回复下方的一行灰色中文提示。两者都不判对错、不要求完成，历史页不展示。
- 历史页按日期分组，同一天同一话题的多轮对话合并为一条记录，展开后按 Round 顺序查看每一轮的原句、纠错和 AI 回复。
- 录音：按住「按住说话」开始，松开结束并提交；手指上滑超过一定距离后松开会取消本次录音；最长 60 秒自动结束。
- 原句与 AI 优化句使用明显不同的样式：你说的句子用右侧品牌色气泡、正文字体，「更自然的说法」点开你说的话旁边的小按钮查看，用衬线字体强调。
- AI 纠错默认收起：练习页点你说的话旁边的「N 处纠错」按钮展开，历史页点「AI 纠错」按钮展开，避免页面和对话记录过长。
- AI 回复只在**新回复刚产生时**自动播放一次；切换页面再回来不会重新播放旧语音。播放控件支持播放 / 暂停，再次播放走本地缓存。
- 深色模式：跟随系统或手动切换。
- 空状态、加载状态、401 / 402 / 429 / 网络失败 / 超时都有中文提示；另有 ErrorBoundary 兜底，避免白屏。

---

## 验收清单（逐条说明）

1. **录音 → ASR → 纠错 → TTS 完整流程**：已实现。录音经 Web Audio 转 16 kHz WAV，ASR 结果自动进入 LLM，结果页渲染纠错与 AI 回复，TTS 可播放。配置好服务端 Key 后即可走通；开发时已用真实 DeepSeek / Cobaba / COS 跑通文本、图片和存储链路。
2. **同一回复第二次播放不重复请求 TTS**：是。音频 Blob 按 `voice + 文本 hash` 存入 IndexedDB；首次播放触发 1 次 TTS 请求，暂停后再次播放或播放结束后重新播放都直接使用本地音频，不会重复请求。
3. **纠错 JSON 能被解析并渲染为卡片**：是。兼容纯 JSON、```json 代码块、前后夹杂说明文字；字段非法时归一化，缺失 `reply_text` 会给出友好错误而非崩溃。
4. **话题每天自动生成一次 + 手动换一个**：是。`topics` 表按本地日期存一条；每日从本地队列取一个 AI 话题，队列只剩 2 个时后台预生成 8 个；「换一个」立即从队列取下一个，不需要等 LLM。
5. **API 错误友好降级**：是。401 提示重新输入访问口令，402 提示余额，429 提示频率/额度，5xx 与网络失败、超时均有中文提示；结果页不会白屏。已验证 401 场景。
6. **移动端无横向滚动 + 底部导航不遮挡**：是。390px 视口实测 `scrollWidth === clientWidth`；内容区 `pb-28` 并适配 safe-area。
7. **历史记录刷新不丢、按日期可追溯**：是。每轮结果写入 IndexedDB，刷新/重开浏览器仍在；历史页按日期分组，同一天同一话题的多轮对话合并成一条记录，展开即可逐轮查看原句、纠错和回复并播放，也支持按话题筛选。

---

## 已知限制

- **麦克风需要 HTTPS 或 localhost**，局域网 HTTP 地址无法录音。
- 浏览器自动播放策略可能拦截 AI 回复的自动播放，此时会出现提示，手动点播放即可（也可在设置关闭自动播放）。
- 模型调用经过本地服务端；服务端需要配置访问口令、session secret 和各厂商 Key。
- 用量是按各 API 返回的 tokens / ASR 时长 / TTS 字符估算的参考值，实际计费以各厂商控制台为准。
- ASR 官方目前只支持 wav/mp3；如果未来格式变化，请按官方文档调整 `server/src/providers/mimo.ts` 和 `src/lib/audio.ts`。

---

## 隐私

- 录音、对话文本、TTS 请求会经本地服务端转发给对应模型厂商：文本走 DeepSeek，语音走 MiMo，生图走 Cobaba。
- 故事图片生成后会转存腾讯云 COS；COS Bucket 首版按「公有读私有写」配置，生成图 URL 可被直接访问。
- 不接入第三方埋点或统计。
- 历史、话题、TTS 缓存保存在本机 IndexedDB；清除浏览器数据或使用设置页的「清除本地数据」即可删除本地记录（不会自动删除 COS 对象）。

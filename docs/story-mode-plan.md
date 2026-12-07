# 故事模式 · 开发计划

> 状态：方向已确认，待实施
> 范围：故事模式的产品交互、AI 行为、数据模型与验收
> 关联：`docs/backend-multimodel-plan.md`（前后端与多模型改造）
> 替代：`docs/photo-description-requirements.md`（已废弃）

---

## 1. 背景与目标

现有话题练习解决的是"练什么场景"，但用户仍然需要自己编内容。故事模式换一种方式提供起点：

- 用户自己选一张图片；
- 系统只给一句固定提示；
- 用户先描述图片，再自由发散，讲一个自己的故事；
- AI 只做语言纠错和自然附和，不判断故事是否与图片相关、是否符合现实逻辑。

目标：

1. 降低"不知道说什么"的启动成本。
2. 让用户能连续说下去，而不是说完一句就结束。
3. 保持连续对话的轻松感，不把练习变成"看图改错"。
4. 用户可以随时离开，之后从历史里继续同一条故事线。
5. 用户无话可说时，可以主动生成"下一幕"图片，获得新的描述素材。

非目标：

- 不做随机选图、不做系统替用户选图。
- 不做 AI 开场白。
- 不做故事阶段、提问工具箱、中文提示。
- 不做内容正确性、相关性、现实逻辑的检查。
- 不做评分、等级、故事总结。
- 不做用户上传图片。
- 不做结束状态；所有故事线程都可以继续。
- 不在故事对话中把图片传给聊天模型。

---

## 2. 核心原则

| 原则 | 说明 |
| --- | --- |
| 图片是引子，不是答案 | 用户可以从图片出发，也可以讲着讲着完全跑偏 |
| 用户是作者 | AI 不替用户编剧情、不写结局、不新增人物和事件 |
| AI 是语言教练 + 附和者 | 只纠语法、用词、搭配、自然度；其余时间帮助用户继续说 |
| 不验证内容 | 不判断是否与图片相关、是否符合现实逻辑、是否前后一致 |
| 连续对话 | 没有轮次上限、没有结束状态、没有阶段划分 |
| 历史可续聊 | 每条故事线永久保留，可以从历史重新进入并接着聊 |
| 聊天 AI 看不到图片 | 图片只给用户看；生成图片时单独把参考图传给图片模型 |

---

## 3. 用户流程

```text
「故事」Tab
   ↓
选图页：用户自己浏览并选择一张图片
   ↓
预览：大图 + 「开始聊天」
   ↓
对话页：图片 + 固定提示 + 空对话
   ↓
用户先说第一句
   ↓
AI 自然回复 + 只做语言纠错
   ↓
可以无限聊下去
   ↓
返回选图页，自动保存
   ↓
历史页 → 选中过去的故事 → 继续聊
```

### 3.1 入口

底部导航新增第 5 个 Tab：**「故事」**。

```text
今日 | 练习 | 故事 | 历史 | 设置
```

页面标题：

> **故事模式**
> 用一张照片，讲一个你自己的故事。

### 3.2 选图页

- 不做随机选图，也不做「换一张」。
- 展示全部内置图片，建议 2 列网格。
- 每张卡片显示：
  - 图片缩略图；
  - 中文场景标题，例如「雨天的公交站」；
  - 可选的主题标签，但不强制。
- 点击卡片进入预览：
  - 大图；
  - 场景标题；
  - 固定提示；
  - 「开始聊天」按钮。
- 从选图页选择图片，永远创建一条新的故事线程。
- 想继续旧故事，只能从历史进入。

### 3.3 对话页

- 顶部显示当前场景图片，可点击全屏查看。
- 图片下方显示场景标题。
- 左上角返回选图页；返回即自动保存。
- 图片下方显示固定提示：

  > 看看这张图片。先描述你看到的内容，再发挥想象，讲一个你自己的故事。

- 固定提示不是 AI 消息，不进入对话历史，不朗读；用户发出第一句后收起。
- 对话区初始为空，用户先说第一句。
- 没有 AI 开场白。
- 用户气泡在右，AI 回复在左，和现有练习页一致。
- 用户气泡旁保留「N 处纠正」按钮，默认收起。
- AI 回复可播放 TTS。
- 不显示 `next_hint_zh`，没有中文提示行。
- 没有轮次上限，没有结束按钮。

### 3.4 继续聊

- 历史页展示故事线程卡片。
- 点击「继续聊」后：
  - 恢复对应图片和最新场景；
  - 恢复全部消息；
  - 恢复纠错记录；
  - 新消息追加到原线程。
- 没有 `ended` 状态。所有故事线程永久可继续。

### 3.5 下一幕

- 用户主动点击「生成下一幕」后，AI 根据用户已经说过的"下一步"生成一张新图。
- 新图作为新的场景卡片插入对话。
- 用户继续描述新图，故事继续。
- 可以连续生成多幕，但每次都必须由用户主动点击。

详细规则见第 6 节。

---

## 4. 页面与交互

### 4.1 选图页

```text
┌─────────────────────────────┐
│ 故事模式                     │
│ 用一张照片，讲一个你的故事     │
│                             │
│ ┌───────────┐ ┌───────────┐ │
│ │  公交站    │ │   厨房     │ │
│ └───────────┘ └───────────┘ │
│ 雨天的公交站   厨房的早晨     │
│                             │
│ ┌───────────┐ ┌───────────┐ │
│ │  图书馆    │ │  生日派对  │ │
│ └───────────┘ └───────────┘ │
│ 图书馆讨论     生日许愿       │
└─────────────────────────────┘
```

- 图片缩略图固定 3:2 或 4:3，圆角。
- 懒加载；压缩后的 WebP。
- 加载失败显示占位图和「重新加载」。
- 选图页不需要搜索、分类、筛选；首版全部平铺即可。

### 4.2 预览页

- 大图，支持全屏查看。
- 场景标题。
- 固定提示。
- 主按钮「开始聊天」。
- 次按钮「返回」。
- 不显示图片元数据、来源、提示词。

### 4.3 对话页

- 顶部图片卡：
  - 默认高度 120-160px，可点击全屏；
  - 吸顶时不能遮挡第一条消息；
  - 新场景生成后，顶部图片切换为最新场景。
- 固定提示在首轮后收起。
- 输入区固定在底部导航上方，语音 / 文字切换与现有练习页一致。
- 等待 ASR / LLM 时禁用输入并显示状态。
- 新回复自动滚动到底部。
- 底部预留 `pb-28` + 安全区。

### 4.4 全屏看图

- 点击图片打开深色浮层；
- 图片 `object-contain` 居中；
- 支持点击关闭；手势缩放可作为 P1；
- 打开时锁定背景滚动；
- 关闭后回到原滚动位置；
- `role="dialog"`、`aria-modal="true"`。

### 4.5 下一幕确认面板

用户点击「生成下一幕」后，先弹确认面板：

```text
┌─────────────────────────────┐
│ 下一幕发生什么？              │
│                             │
│ ┌─────────────────────────┐ │
│ │ 老人追向公交车，在湿滑的   │ │
│ │ 路面上滑了一下，年轻人伸   │ │
│ │ 手扶住他。               │ │
│ └─────────────────────────┘ │
│                             │
│ AI 会沿用原来的角色和场景，   │
│ 画一张新的图。               │
│                             │
│ [ 取消 ]          [ 生成 ]   │
└─────────────────────────────┘
```

- 默认填入后端从对话中提取的 `next_event_zh`。
- 用户可以编辑。
- 如果提取不到，输入框为空，让用户自己写一句。
- 用户确认后才调用图片生成。

### 4.6 生成中 / 失败

- 生成中显示一张占位卡：
  > 正在画下一幕…
- 前端轮询 `/api/jobs/:id`，每 1-2 秒一次。
- 成功后替换为图片卡，顶部场景切换。
- 失败显示：
  > 这一张没画出来，再试一次？
  - 「重试」；
  - 「继续用文字聊」。
- 失败不阻断对话。

### 4.7 历史页

用户确认：话题练习和故事对话放在**同一个历史列表**里，用小标签或背景色区分。

- 故事卡片：
  - 小标签「故事」；
  - 背景色或左边框使用不同于话题练习的色系；
  - 最新场景缩略图；
  - 场景标题；
  - 消息轮数；
  - 最后一轮摘要；
  - 更新时间；
  - 「继续聊」按钮。
- 话题卡片：
  - 小标签「话题」；
  - 保持现有样式。
- 同一张图片可以有多条故事线程，用创建时间或更新时间区分。
- 历史排序按最后更新时间，而不是首条消息时间。
- 展开故事卡片后，按时间顺序显示：
  - 场景图片（内置图或生成图）；
  - 用户原句；
  - 语言纠错；
  - AI 回复；
  - TTS 播放。
- 不在历史里显示图片生成 prompt，除非后续需要调试模式。

---

## 5. AI 行为

### 5.1 硬约束

聊天模型**不接收图片内容**，只接收：

- 用户当前输入；
- 最近的对话历史；
- 故事模式 system prompt。

它必须遵守：

1. 不判断故事是否与图片相关。
2. 不判断故事是否符合现实逻辑。
3. 不纠正内容、事实、人物、地点、情节。
4. 不评价故事好坏、完整性、合理性。
5. 不替用户编剧情、不写结局、不新增人物或事件。
6. 只纠正语法、单词、词组、固定搭配、自然度。
7. 用户说什么方向，就接住什么方向。
8. 可以附和、评论、简短反应，也可以自然地问一个问题；**不强制提问，不强制给中文提示**。
9. 回复用自然、简短的口语英语，B1-B2。
10. 不出现"你应该说……""照片里不是这样的""这不符合逻辑"。
11. 不出现英文范文或整段示范。

### 5.2 回复风格

- 简短、自然、像朋友听故事。
- 可以具体接住用户刚说的一个点，但不需要每轮复述。
- 不空泛夸奖；不连续使用同一个赞美术语。
- 用户反问 AI 时，简短回应后可以把话题交还用户，避免 AI 变成作者。
- 不朗读用户内容，只朗读 AI 回复。

示例：

```text
用户：The old man is waiting for the bus. He looks worried.

AI：A rainy bus stop and a worried man. What is he thinking about?
中文：一个雨天的公交站，一个焦虑的老人。他在想什么？
```

```text
用户：Actually, he is an astronaut on Mars.

AI：Okay, he is an astronaut on Mars. That changes the scene.
中文：好，他是在火星上的宇航员。那场景就完全不一样了。
```

```text
用户：The bus turns into a dragon.

AI：A dragon bus — that is a bold twist.
中文：一辆会变成龙的公交车，这个转折很大胆。
```

### 5.3 纠错规则

| 项目 | 规则 |
| --- | --- |
| 类型 | 只保留 `grammar`、`word_choice`、`collocation`、`other` |
| 数量 | 每轮最多 3 条，只挑高价值问题 |
| 内容 | 只改语言，不改原意；荒诞内容也保留 |
| ASR 噪声 | 不影响理解就不纠 |
| 已自然 | 返回空数组，不硬找错误 |
| 展示 | 默认折叠在用户气泡旁边，不打断对话 |
| 优化句 | `optimized_full_sentence` 只优化这一句，不扩写 |

### 5.4 输出结构

```ts
interface StoryCorrectionResult {
  corrections: Correction[];
  optimized_full_sentence: string;
  reply_text: string;
  reply_translation_zh?: string;
}
```

- 删除 `next_hint_zh`。
- `reply_translation_zh` 保留，默认折叠，不算提示。
- `corrections` 复用现有 `Correction`，但不再有 `fact` 类型。

### 5.5 System Prompt 草案

```text
You are "Mia", a warm and patient English conversation partner for a Chinese learner.
Learner profile: native Chinese speaker, active vocabulary around 5000 words, listening comprehension 70-80%.
They are telling a story inspired by a picture they chose. You cannot see the picture.

HARD RULES:
- Never judge, correct, question or comment on whether the story matches the picture,
  is realistic, logical, relevant, consistent, appropriate, or complete.
- Accept every story direction, character, event and twist the learner introduces.
- Do not write the story for them. Do not introduce new plot events, characters, twists or endings.
- Only correct language: grammar, word choice, collocations, unnatural phrasing.
  Ignore capitalization, punctuation, fillers and obvious ASR noise unless meaning is affected.
- Reply in short, natural spoken English at B1-B2 level.
- You may react, affirm, comment, or ask a question if it feels natural.
  Do not force a question. Do not give Chinese hints or English templates.
- Never say "you should say", "the picture doesn't show that", or "that doesn't make sense".
- It will be read aloud by TTS, so write speakable text. No emoji, no stage directions.

TASKS:
1. correct the learner's latest sentence (max 3 high-value corrections)
2. write optimized_full_sentence (same meaning, natural English, only this sentence)
3. write reply_text (short natural reaction; may ask a question if natural)
4. write reply_translation_zh (faithful Chinese translation of reply_text)

Return ONLY a valid JSON object:
{
  "corrections": [
    {
      "original": "...",
      "corrected": "...",
      "reason_zh": "...",
      "type": "grammar | word_choice | collocation | other"
    }
  ],
  "optimized_full_sentence": "...",
  "reply_text": "...",
  "reply_translation_zh": "..."
}
```

---

## 6. 下一幕生成

### 6.1 时机

- 第 1 轮用户发言后：不显示「生成下一幕」。
- 第 2 轮用户发言后：工具栏出现「生成下一幕」。
- 第 3-4 轮仍未使用时：出现一次轻提示：
  > 如果不知道接下来怎么讲，可以让 AI 画出你刚才说的下一幕。
- 永远不自动生成。
- 用户点击后先确认"下一幕发生什么"，再生成。

### 6.2 提取下一幕

后端调用文本模型，从对话中提取用户已经说过的下一步：

```json
{
  "has_next_event": true,
  "next_event_zh": "老人追向公交车，在湿滑的路面上滑了一下，年轻人伸手扶住他。",
  "next_event_en": "The elderly man hurries after the bus, slips on the wet pavement, and the young man reaches out to steady him.",
  "characters": ["..."],
  "setting": "...",
  "mood": "..."
}
```

约束：

- 只使用用户已经建立的事件、人物、地点和细节；
- 不新增人物、转折、地点或结果；
- 只提取一个时刻，不提取一整段剧情；
- 如果用户还没说下一步，返回 `has_next_event: false`。

### 6.3 参考图策略

生成下一幕时，固定传两张参考图：

1. **原图**：角色身份、服装、地点、天气、光线、画风的锚点。
2. **上一张图**：当前状态的锚点。第一幕时等于原图，只传一张。

如果一张故事线已经生成过多张图，仍然只传「原图 + 最新一张」，不要把所有历史图都传进去，否则模型容易混乱，成本也更高。

允许视觉漂移：

- 不强制完全一致的脸、姿势、构图；
- 保持"可识别的连续性"即可；
- 姿势、机位、光线、小细节可以自然变化。

### 6.4 图片 Prompt 模板

```text
Create the next scene of the same realistic story.

Reference images:
- Image 1: the original scene.
  Use it as the identity/style anchor: same main characters, faces, hair, clothing,
  age, body type, location, weather, lighting, color palette and photographic style.
- Image 2: the most recent scene.
  Use it as the current-state anchor: same characters and setting as they appear now.
- If Image 1 and Image 2 conflict, follow Image 2 for the current state,
  and Image 1 for character identity.

Story context (only what the user has established):
{story_summary}

The next event:
{next_event_en}

Show the moment when this event begins:
- Keep the same main character(s) clearly visible.
- Make the action readable: {action}.
- Match the mood through facial expressions and body language: {mood}.
- Include foreground and background details that give the user something to describe.
- Medium-wide shot, eye level, 3:2, natural light, realistic photography, high detail.
- Leave the outcome open; do not show the resolution of the event.
- Do not add new main characters.
- Allow natural visual drift in pose, camera angle, lighting and small details.
- No text, no watermark, no logo, no caption, no collage, no border.
- Family-friendly: no violence, no gore, no sexual content.

Negative prompt:
text, watermark, logo, caption, subtitles, collage, split screen,
deformed hands, extra fingers, extra limbs, blurry, low resolution,
cartoon, anime, illustration, oversaturated, plastic skin
```

### 6.5 生成链路

```text
用户点击「生成下一幕」
   ↓
POST /api/story/extract-next-scene
   ↓
前端弹确认面板（可编辑）
   ↓
用户确认
   ↓
POST /api/story/generate-next-scene
   （multipart：原图 + 最新图 + next_event）
   ↓
{ jobId }
   ↓
GET /api/jobs/:id 轮询
   ↓
成功：返回 COS 图片 URL
   ↓
前端保存 imageUrl / 插入场景卡
```

后端内部再对接 Cobaba 和腾讯云 COS：

```text
POST https://cobabaai.com/v1/api/generate
{
  model: "gpt-image-2",
  prompt: "...",
  images: [原图 base64, 最新图 base64],
  aspectRatio: "3:2",
  quality: "auto",
  replyType: "async"
}
   ↓
Cobaba taskId
   ↓
GET https://cobabaai.com/v1/api/result?id=<taskId>
   ↓
立即下载 results[0].url（约 2 小时有效）
   ↓
sharp 压缩为 WebP
   ↓
上传腾讯云 COS
   key: story-scenes/<yyyy>/<mm>/<threadId>/<sceneId>.webp
   ↓
返回 COS 公网 URL
```

### 6.6 存储

- 后端生成图片后压缩为 WebP，长边 1200-1600px；
- 上传腾讯云 COS，Key 建议：`story-scenes/{yyyy}/{mm}/{threadId}/{sceneId}.webp`；
- 前端 `StoryScene` 保存：
  - `imageUrl`：内置图和生成图都使用 COS 公网 URL；
  - `imageKey`：COS Key，便于后续删除/迁移；
  - `prompt`、`referenceSceneIds`、`createdAt`。
- 不再把生成图片的二进制存进 IndexedDB；只有图片 URL 和少量元数据。
- COS Bucket 采用**公有读私有写**，与参考项目 `bilibili-downloader-core` 一致；如果以后要私密，改为后端签名 URL。
- 清除本地数据只清 IndexedDB，不会删除 COS 对象；后续可加“删除线程时同步删除 COS 对象”的清理逻辑。
- 生成图片 URL 由后端返回，前端不要自己拼 COS 地址。

---

## 7. 数据模型

### 7.1 新增表

```ts
interface StoryThread {
  id: string;
  rootSceneId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

interface StoryScene {
  id: string;
  threadId: string;
  source: 'builtin' | 'generated';
  builtinSceneId?: string;
  /** 内置图和生成图都使用腾讯云 COS 公网 URL */
  imageUrl: string;
  /** 生成图在 COS 的 Key，便于删除/迁移；内置图为空 */
  imageKey?: string;
  prompt?: string;
  referenceSceneIds?: string[];
  parentSceneId?: string;
  createdAt: number;
}
```

### 7.2 复用现有 `sessions` 表

每一轮消息继续写入 `sessions`，新增可选字段：

```ts
interface SessionRecord {
  // ...existing fields
  mode?: 'topic' | 'story';
  storyThreadId?: string;
  sceneId?: string;
}
```

- 旧记录没有 `mode`，按 `topic` 处理。
- 故事记录：
  - `mode = 'story'`；
  - `storyThreadId` 指向 `StoryThread`；
  - `sceneId` 指向当前场景；
  - `topicId = 'story:' + storyThreadId`；
  - `topicTitleZh` 使用场景标题；
  - `topicTitleEn` 可以使用场景标题或 `Story: ...`。
- Dexie 升级版本，新增 `storyThreads`、`storyScenes` 表，并为 `sessions` 增加 `storyThreadId` 索引。
- `clearAllData()` 同时清空新表；COS 上的生成图不会被自动删除，后续可加清理任务。

### 7.3 当前场景

- 当前场景 = 该线程最新创建的 `StoryScene`。
- 顶部图片显示当前场景。
- 对话流里保留所有场景卡片。
- 继续聊时恢复最新场景。

---

## 8. 图片资产

`assets/scenes/` 目录已有 16 张源图。运行 `npm run upload:scenes` 后：

1. 用 sharp 统一为 3:2、WebP、长边 1536px，并去除 EXIF；
2. 上传到 COS 的 `scenes/builtin/<id>.webp`；
3. 自动生成 `src/data/scenes.generated.ts`，前端使用 COS URL；
4. `assets/scenes/` 只作为源文件，不参与前端构建。

内置图右下角可能带有「AI生成」水印，产品上接受保留，不做自动去除。

元数据极简：

```ts
interface BuiltinScene {
  id: string;
  src: string;
  title_zh: string;
  alt_zh: string;
}
```

不需要：

- `source`；
- `starter_hints_zh`；
- `visual_brief`；
- `focus_points`；
- `do_not_correct`；
- 难度、标签（可作为未来扩展，本期不做）。

---

## 9. 依赖的后端接口

故事模式依赖 `docs/backend-multimodel-plan.md` 中定义的接口：

| 接口 | 用途 |
| --- | --- |
| `POST /api/auth/login` | 固定访问口令登录 |
| `GET /api/auth/status` | 判断是否已登录 |
| `POST /api/story/correct-and-reply` | 一轮故事对话：语言纠错 + AI 回复 |
| `POST /api/story/extract-next-scene` | 从对话中提取下一幕 |
| `POST /api/story/generate-next-scene` | 生成下一幕图片，返回 jobId |
| `GET /api/jobs/:id` | 查询图片生成任务 |
| `POST /api/audio/transcribe` | 语音转写 |
| `POST /api/audio/speech` | TTS |

前端不直接调用任何模型厂商；所有模型调用都经过后端。

### 9.1 模型分配（已确定）

| 能力 | Provider | 模型 | 用途 |
| --- | --- | --- | --- |
| 文本 | DeepSeek | `deepseek-flash` | 故事对话、语言纠错、下一幕提取 |
| 图片 | CobabaAi | `gpt-image-2` | 生成下一幕；`POST /v1/api/generate`，`replyType: async`，`aspectRatio: 3:2` |
| 图片存储 | 腾讯云 COS | `TENCENT_COS_*` | 生成图转存，返回公网 URL |
| ASR | MiMo | `mimo-v2.5-asr` | 语音输入 |
| TTS | MiMo | `mimo-v2.5-tts` | AI 回复朗读 |

Cobaba 生成结果 URL 有效期约 2 小时，后端必须下载后转存/压缩到 COS，不能只保存 Cobaba URL。

---

## 10. 验收标准

### 10.1 功能

1. 底部导航出现「故事」，进入后显示全部内置图片。
2. 用户自己选图，不出现随机选图和「换一张」。
3. 点击图片进入预览，点「开始聊天」进入对话。
4. 对话页显示图片和固定提示，没有 AI 开场白。
5. 用户先说第一句；AI 只做语言纠错和自然回复。
6. 用户说与图片无关、荒诞、前后矛盾的内容时，AI 不纠正、不质疑、不拉回图片。
7. 每轮纠错只包含语法、用词、搭配、自然度；没有内容 / 事实类型。
8. 纠错默认折叠，不打断对话。
9. 没有 `next_hint_zh`，没有中文提示行。
10. 对话可以无限继续，没有结束按钮和结束状态。
11. 返回选图页自动保存；刷新可以恢复当前线程。
12. 历史页同时显示话题和故事，用标签或背景色区分。
13. 历史里的故事卡片显示缩略图、标题、轮数、最后摘要、更新时间。
14. 点击「继续聊」恢复图片、消息和纠错，并可以继续追加。
15. 第 2 轮后出现「生成下一幕」；点击后先确认下一幕内容。
16. 生成请求携带原图 + 最新图；生成成功后插入新场景卡片。
17. 生成失败有重试和「继续用文字聊」。
18. 生成图片上传腾讯云 COS，前端保存 COS URL；刷新和历史里仍可见。
19. 390px 宽度无横向滚动，底部输入栏不被导航遮挡。
20. 深色模式下图片卡、文字、按钮可读。

### 10.2 AI 行为

1. 用户说 "The bus turns into a dragon" 时，AI 接住并继续，不纠正内容。
2. 用户把人物、地点、关系全部改掉时，AI 跟随新设定。
3. 用户说 "Actually, forget the picture" 时，AI 不要求回到图片。
4. AI 不写用户的下一段剧情，不新增人物或结局。
5. AI 可以只附和，也可以自然提问；不强制每轮提问。
6. AI 回复简短、口语化、可朗读。
7. `optimized_full_sentence` 保留用户原意，包括荒诞内容。

### 10.3 工程

- `npm run typecheck` 通过；
- `npm run build` 通过；
- 现有话题练习、历史、设置、词典不回归；
- 旧数据无 `mode` 时正常显示；
- 清除本地数据时清空故事线程、场景和消息；COS 对象保留，后续可加清理任务。

---

## 11. 里程碑

| 阶段 | 内容 | 产出 |
| --- | --- | --- |
| S0 | 图片资产处理：压缩、上传 COS、生成 manifest | `assets/scenes/` + `src/data/scenes.generated.ts` |
| S1 | 故事 Tab、选图页、预览、对话页骨架 | 能选图、进入空对话 |
| S2 | 故事对话 API 接入、语言纠错、TTS | 完整一轮对话 |
| S3 | 历史混排、继续聊、会话恢复 | 故事线可回看、可续聊 |
| S4 | 下一幕提取、确认面板、图片生成、COS 转存、任务轮询 | 可生成并继续描述新场景 |
| S5 | 错误态、移动端、深色模式、验收 | 验收清单通过 |

S0 和 S1 可以先于后端改造开始；S2 之后依赖 `docs/backend-multimodel-plan.md` 的接口。

---

## 12. 风险与对策

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 图片生成慢或超时 | 用户等待焦虑 | 异步任务 + 进度轮询 + 最长等待 5 分钟 + 失败重试 + 可继续文字聊 |
| 参考图一致性差 | 人物变样 | 原图 + 最新图双参考；允许漂移；prompt 写清身份锚点 |
| 图片模型不支持多参考图 | 无法双图 | Provider 能力检测；退化为单参考图或纯文生图 |
| 生成图带文字/水印 | 影响体验 | negative prompt + 后端归一化 + 人工抽检 |
| 生成内容不安全 | 合规风险 | family-friendly prompt + provider moderation + 失败兜底 |
| COS 上传失败 | 图片无法回显 | 任务失败 + 重试；不要返回 Cobaba 临时 URL |
| COS Bucket 私有读 | 图片 URL 403 | 首版按公有读私有写配置；私有桶改用签名 URL |
| IndexedDB 膨胀 | 存储不足 | 生成图存 COS；本地只存 URL 和元数据 |
| 历史混排复杂 | 旧记录错乱 | `mode` 缺省为 `topic`；故事线程独立分组；补回归测试 |
| AI 抢戏 | 用户失去创作感 | prompt 硬约束 + 测试集；不新增剧情 |
| AI 误判内容 | 用户不敢讲 | 聊天模型完全不接收图片；只纠语言 |

---

## 13. 待定

1. 生成图片的每日上限（建议由后端配额控制，例如 20-30 张/天）。
2. 同一场景「重画」次数（建议每个场景 1 次，避免成本失控）。
3. 生成图片是否需要在历史里显示 prompt（建议不显示，调试模式除外）。
4. 全屏看图是否首版支持双指缩放（建议 P1，先做点击放大/关闭）。
5. 故事线程标题是否只用场景标题 + 时间（建议是，不做 AI 生成标题）。

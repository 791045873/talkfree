# 看图描述 · 需求文档（已废弃）

> **状态：已废弃。** 产品方向已改为故事模式，见 `docs/story-mode-plan.md`；前后端与多模型改造见 `docs/backend-multimodel-plan.md`。
>
> 以下内容仅保留作为历史记录，不再作为实现依据。
>
> 版本：v0.1（草案，待确认）
> 范围：产品需求与约束。本文不包含具体代码实现，实现方案在需求确认后另出。
> 关联现有能力：话题角色扮演、ASR / LLM / TTS、中文场景引导、纠错、历史记录。

---

## 1. 背景与问题

现有练习模式先给一个**话题**，用户围绕话题进行角色扮演。它能解决"练什么场景"，但没有解决另一个更前置的问题：

> 用户想开口练英语，却**不知道该说什么内容**。

话题只提供了场景和任务，具体内容仍然要用户自己编。对初学者来说，"编内容"和"用英语表达"是两种不同的认知负担，前者往往先把人卡住。

照片描述练习换一种方式提供内容：

- 照片本身就是一个**信息量大、边界明确、不需要用户虚构**的素材；
- 用户只需要把看到的东西说出来，不需要构思剧情；
- AI 可以基于照片事实，判断用户**说得对不对、全不全**，并引导用户继续观察和表达。

一句话：**用一张照片，把"无话可说"变成"有东西可描述"。**

---

## 2. 目标与非目标

### 2.1 目标

1. 用户进入功能后，系统**随机提供一张照片**，用户确认后以此照片为基础开始会话。
2. 用户是主要描述者；AI 不代替用户描述照片。
3. AI 能完成两类反馈：
   - **语言反馈**：语法、用词、搭配、自然度；
   - **内容反馈**：用户说的内容与照片事实不符时，指出并说明照片里实际是什么。
4. AI 能引导用户从"看到什么"逐步说到"在哪里、在做什么、有什么细节、可能是什么氛围/故事"，避免用户只描述一句就结束。
5. 保持现有产品的轻量、纯前端、移动端优先、本地存储等特征。
6. 照片会话可以保存、刷新恢复、在历史页回看。

### 2.2 非目标（本期不做）

- 不做用户上传照片。照片全部内置，保证事实卡可校对、版权可控。
- 不做 AI 生成照片描述给用户背诵。AI 只做纠错、追问和引导。
- 不做评分、等级、覆盖率百分比、排行榜。
- 不做多图对比、找不同、图片问答竞赛。
- 不做实时视觉理解（每轮把图片发给多模态模型）。本期用**预生成并人工校对的事实卡**。
- 不做社交分享、导出、云同步。
- 不做照片难度选择。照片本身可以有难度元数据，但本期不暴露给用户。
- 不改动现有话题练习的核心流程；看图描述是并列的新练习模式。

### 2.3 成功标准

本期不做埋点，以下标准通过内部试用和每张照片的固定测试集评估：

1. 用户从进入「看图」到说出第一句，操作路径不超过 3 步（进入 → 看照片 → 开始）。
2. 单次照片会话的中位轮次 ≥ 4 轮；内容不因为"没得说"而停在第一轮。
3. 事实纠错在固定测试集上的准确率 ≥ 95%，合理推测和事实卡未覆盖的内容不被误判。
4. AI 每轮只推进一步，用户不需要看英文示范就能继续描述。
5. 现有话题练习、历史、设置、词典功能无回归。

---

## 3. 用户画像与核心场景

### 3.1 目标用户

与现有产品一致：

- 中文母语，英语口语处于初中级到中级（约 B1-B2）；
- 能听懂简单英语，但开口时容易卡在"不知道说什么"；
- 希望练习日常、具体、可感知的表达，而不是抽象议论文；
- 主要在手机上使用，习惯语音输入。

### 3.2 典型场景

**场景 A：打开 App 不知道聊什么**

用户今天不想聊某个角色扮演话题，只想随便练几句。进入「看图」→ 看到一张内容丰富的照片 → 先说出第一眼看到的内容 → AI 纠正并追问一个还没描述到的细节。

**场景 B：描述到一半卡住**

用户说："There are some people in a market." 之后不知道还能说什么。AI 不直接给答案，而是用英文问一个具体问题，并用一行中文提示可以往哪个方向补充。

**场景 C：说错了照片内容**

用户说："A woman is cooking in the kitchen." 但照片里是两位老人在包饺子。AI 指出内容不符，用中文解释照片里实际是谁、在做什么，同时纠正这句话的英语表达。

**场景 D：回看练习**

用户第二天打开历史页，能看到昨天描述过的照片缩略图、每一轮原句、纠错、AI 追问和语音回放。

---

## 4. 功能总览

### 4.1 一句话定义

**随机给用户一张内置照片，用户用英语描述，AI 以教练身份纠正语言和事实错误，并用英文追问 + 中文提示引导用户继续描述。**

### 4.2 与现有话题练习的差异

| 维度 | 现有话题练习 | 看图描述 |
| --- | --- | --- |
| 练习起点 | 系统给话题 / 场景任务 | 系统给一张照片 |
| 用户角色 | 角色扮演中的一方 | 照片的描述者 |
| AI 角色 | 对话中的另一个人 | 描述教练 / 提问者 |
| 内容来源 | 用户和 AI 共同虚构 | 照片中真实存在的信息 |
| 纠错依据 | 语言是否自然 | 语言是否自然 + 内容是否符合照片 |
| 开场 | 用户先说（或 AI 开场白） | AI 用一句邀请开场，用户开始描述 |
| 会话边界 | 按天 / 按话题 | 按"一张照片的一次描述会话" |
| 结束方式 | 换日 / 换话题 | 换照片 / 主动结束 |

### 4.3 入口与信息架构（推荐方案，待确认）

**推荐：底部导航新增第 5 个 Tab「看图」**，位置在「练习」和「历史」之间。

```text
今日 | 练习 | 看图 | 历史 | 设置
```

理由：

- 「看图」不是某个话题的附属功能，而是一种并列的练习方式，放在底部导航最容易被发现；
- 不与现有「练习」页的状态耦合，避免把话题卡、照片卡、模式切换塞进同一页；
- 底部导航从 4 项变 5 项，移动端仍可容纳（每项文字 2 个字，图标 + 11px 标签）。

备选方案（不推荐作为首选）：

- 在「今日」页话题卡下方加入口卡片，点击进入 `#/photo`；
- 在「练习」页顶部加"话题 / 看图"模式切换。

如果产品上不希望改动底部导航，可采用备选方案，但需要在需求确认时明确。

---

## 5. 完整用户流程

### 5.1 页面状态

「看图」页只有三个状态：

| 状态 | 含义 | 页面表现 |
| --- | --- | --- |
| `ready` | 已随机选好一张照片，尚未开始描述 | 大图预览 + 描述方向 +「换一张」「开始描述」 |
| `active` | 正在描述 | 顶部照片卡（可展开）+ 对话 + 输入栏 |
| `ended` | 本次描述已结束 | 轻量结束卡 +「再练一张」「查看历史」 |

### 5.2 首次进入 / 选照片

1. 用户点击底部「看图」。
2. 系统从内置照片库中随机选一张，直接进入 `ready` 状态。
3. 页面展示：
   - 照片大图（3:2 或 4:3，宽度撑满内容区，圆角）；
   - 照片标题（中文为主，可附英文）；
   - 一句说明："先看照片，再用英语把你看到的说出来。"
   - 3 条中文描述方向（默认展开）；
   - 主按钮「开始描述」；
   - 次按钮「换一张」。
4. 随机规则：
   - 不与最近 2 次使用过的照片重复；
   - 「换一张」排除当前照片；
   - 照片库少于 3 张时，允许放宽到"不重复当前照片"。
5. 用户点「换一张」只更换预览照片，不产生会话记录。
6. 用户点「开始描述」：
   - 若未填写 API Key：停留在 `ready`，提示先去设置，不创建空会话；
   - 锁定当前照片；
   - 创建一条 `photoSession`（状态 `active`）；
   - 进入 `active` 状态；
   - 展示 AI 开场邀请（英文 + 中文翻译）；
   - 展示 3 条中文描述方向；
   - 输入区默认语音模式，可切换文字。

### 5.3 AI 开场

AI 开场**不调用 LLM**，使用固定文案，避免额外延迟和费用。建议：

```text
English: Take a look at this photo. What do you see first? Describe it in as much detail as you can.
中文: 看看这张照片。你第一眼看到了什么？尽量详细地描述一下。
```

约束：

- 开场只邀请，不描述照片内容；
- 不出现"照片里有一个男人和一个女人"这类具体信息；
- 不出现英文示范句；
- 中文翻译默认折叠或小字展示，和现有 AI 回复一致。

### 5.4 对话循环

用户每一轮说/写一句英文后：

1. 语音输入先走 ASR；文字输入跳过 ASR。
2. 调用 LLM，输入包含：
   - 照片事实卡；
   - 最近对话历史；
   - 本轮用户文本；
   - 已给过的中文提示（避免重复）。
3. LLM 返回：
   - `corrections`：语言纠错 + 事实纠错；
   - `optimized_full_sentence`：这一句更自然的英文；
   - `reply_text`：AI 的英文回应 + **一个**追问；
   - `reply_translation_zh`：英文回应的中文翻译；
   - `next_hint_zh`：一句中文，提示下一句可以补充什么。
4. 前端渲染：
   - 用户气泡右侧；
   - 用户气泡旁显示"N 处纠正"按钮（含事实纠错）；
   - AI 回复左侧，可播放 TTS；
   - AI 回复下方一行中文提示；
   - 新回复自动播放一次（遵循现有设置）。
5. 用户继续描述，直到主动结束或换照片。

### 5.5 结束与换照片

- `active` 状态下提供「结束本次」入口（右上角更多菜单或照片卡下方次按钮）。
- 点击后：
  - 若已有至少 1 轮记录：`photoSession.status = 'ended'`，`endedAt` 落库；
  - 若 0 轮：直接丢弃该空会话；
  - 进入 `ended` 状态，展示：
    - 照片缩略图；
    - "本次描述了 N 轮，纠正了 M 处"；
    - 「再练一张」→ 随机新照片，进入 `ready`；
    - 「查看历史」→ 历史页。
- `active` 状态下点击「换一张」：
  - 弹确认框："换照片会结束当前描述，已完成的轮次仍会保存在历史里。"
  - 确认后按"结束本次"处理，再随机新照片进入 `ready`。
- 结束不删除任何已完成轮次。

### 5.6 刷新与恢复

- `active` 会话必须持久化。刷新页面、切换 Tab、重新打开浏览器后：
  - 恢复同一张照片；
  - 恢复全部轮次；
  - 恢复输入状态以外的一切（输入框草稿不要求恢复）。
- 切换 Tab 期间如果正在等待 ASR/LLM，请求不能中断，结果要能回到看图页。实现上应复用现有 App 级 Provider 的思路。
- 超过 24 小时未活动的 `active` 会话：
  - 有轮次：自动标记 `ended`，下次进入显示 `ready` 并随机新照片；
  - 无轮次：直接丢弃。
- `ready` 状态的照片不要求跨刷新保持；刷新后可以重新随机。

### 5.7 页面状态流转

```text
进入「看图」
   │
   ├─ 有未过期的 active 会话 ──→ active（恢复照片与轮次）
   │
   └─ 无 ──→ ready（随机照片）
                │
                ├─ 换一张 ──→ ready（新照片）
                │
                └─ 开始描述 ──→ active
                                  │
                                  ├─ 每轮对话 ──→ active
                                  │
                                  ├─ 结束本次 ──→ ended
                                  │                 │
                                  │                 ├─ 再练一张 ──→ ready
                                  │                 └─ 查看历史 ──→ history
                                  │
                                  └─ 换一张（确认）──→ ended / ready
```

---

## 6. 照片库需求

### 6.1 规模

- **MVP：6 张**，覆盖不同场景和描述难度。
- **目标：8 张**，足够支撑随机练习且不频繁重复。
- 每张照片必须有完整、经过人工校对的事实卡；宁缺毋滥。

### 6.2 选片标准

照片要"内容够多，但不至于无法描述"。建议用以下清单筛选：

**硬性条件：**

1. 画面中至少有 **8 个可独立描述的视觉元素**（人物、动作、物体、环境细节）。
2. 有明确的**主体**和**动作**，不是纯风景空镜。
3. 有清晰的**前景 / 中景 / 背景**层次，能练习方位表达。
4. 至少有 **3 个可用的动作动词**（walking, holding, cooking, waiting...）。
5. 至少有 **2 组空间关系**（left/right, in front of/behind, near/far）。
6. 至少有 **2 个可合理推断的点**（心情、关系、天气、时间、接下来会发生什么）。
7. 画面清晰，曝光正常，主体不被裁切，手机小屏也能看清。
8. 不包含大段文字、二维码、品牌 Logo 作为主要内容。
9. 不包含色情、暴力、政治、宗教争议、医疗诊断等敏感内容。
10. 不包含可识别的私人个体；如有人物，优先使用可商用图库照片、AI 生成图或已获授权的照片。

**加分条件：**

- 有颜色鲜明的物体，便于练习颜色和衣物描述；
- 有天气、光线、时间线索；
- 有人物互动，便于练习关系和推测；
- 有"小故事感"，但不至于歧义太大。

**不建议的照片：**

- 纯人像特写（可描述内容太少）；
- 极简静物（一张桌子、一个杯子）；
- 信息过载的远景（人山人海，无法核对事实）；
- 依赖文字才能理解的截图、菜单、文件；
- 容易引发事实争议的新闻现场。

### 6.3 图片规格

| 项 | 要求 |
| --- | --- |
| 比例 | 3:2 或 4:3，统一一种；建议 3:2 |
| 宽度 | 1200-1600 px |
| 格式 | WebP（兼容性兜底可用 JPEG） |
| 单张大小 | ≤ 250 KB，整个照片库 ≤ 2 MB |
| 存放 | `public/photos/`，构建后随静态资源部署 |
| 命名 | `photo-<id>.webp`，id 使用短横线小写英文 |
| 裁切安全 | 主体不要贴边，避免移动端圆角裁切后丢失信息 |
| 版权 | 每张记录来源、作者、许可证、原始链接 |

### 6.4 版权与隐私

- 每张照片必须在 `public/photos/NOTICE.md` 或照片元数据中记录：
  - 来源平台；
  - 作者；
  - 许可证类型；
  - 原始链接；
  - 是否经过裁切/压缩。
- 优先使用：
  1. AI 生成图片（需确认生成平台商用条款）；
  2. Unsplash / Pexels 等允许商用的图库；
  3. 团队自摄并获授权的照片。
- 本期运行时**不把照片发送给任何 API**。照片只作为本地静态资源展示；LLM 只接收预先写好并校对过的事实卡。这是隐私优势，也是成本优势。
- 如果未来改为运行时视觉理解，必须在隐私说明中明确"照片会上传给 MiMo"。

### 6.5 照片元数据模型

建议新增 `src/data/photos.ts`：

```ts
export type PhotoTier = 'core' | 'detail' | 'inference';

export interface PhotoFocusPoint {
  id: string;
  tier: PhotoTier;
  /** 给模型看的英文标签，例如 "the vegetable stall in the foreground" */
  label_en: string;
  /** 给中文提示用的短标签，例如 "前景的蔬菜摊" */
  label_zh: string;
  /** 该焦点相关的已核对事实，英文，给模型看 */
  facts: string[];
}

export interface PhotoItem {
  id: string;
  src: string;
  width: number;
  height: number;
  title_zh: string;
  title_en: string;
  scene_zh: string;
  scene_en: string;
  /** 图片无障碍描述，中文 */
  alt_zh: string;
  /** 1-3，仅用于内容管理，不暴露给用户 */
  difficulty: 1 | 2 | 3;
  tags: string[];
  /** 150-250 词，完整但客观的画面描述，给模型做背景 */
  visual_brief_en: string;
  /** 6-10 个可引导的描述焦点，按 core → detail → inference 排列 */
  focus_points: PhotoFocusPoint[];
  /** 明确不要纠正的模糊点，例如人数、年龄、品牌 */
  do_not_correct: string[];
  /** 3 条纯中文描述方向，开场展示 */
  hints_zh: string[];
  source: {
    name: string;
    author?: string;
    url: string;
    license: string;
  };
}
```

要点：

- `visual_brief_en` 是模型的"眼睛"，必须客观、具体、可核对；不能写推测。
- `focus_points` 是引导的骨架。模型每次从未覆盖的焦点里选一个追问，优先 `core`，再 `detail`，最后 `inference`。
- `do_not_correct` 用于避免模型把模糊信息当事实纠正。例如："画面里的人数无法准确确认，不要纠正具体人数"。
- `hints_zh` 只描述**观察方向**，不出现英文，不出现照片答案。例如：
  - "先说出画面里最显眼的主体"
  - "描述离你最近的人在做什么"
  - "补充颜色、光线或你猜到的氛围"

### 6.6 示例照片清单

MVP 建议 6 张，覆盖不同描述重点：

| id | 场景 | 主要训练点 |
| --- | --- | --- |
| `morning-market` | 清晨露天市场 | 人物动作、物品、颜色、空间层次 |
| `family-dumplings` | 一家人包饺子 | 人物关系、手部动作、桌面物品、氛围 |
| `park-picnic` | 公园野餐 | 人物、食物、天气、远近关系 |
| `train-platform` | 火车站台 | 行李、等待、方向、时间感、推测 |
| `beach-sandcastle` | 海滩堆沙堡 | 动作、亲子关系、环境、光线 |
| `moving-day` | 搬家纸箱 | 物体、房间状态、情绪、下一步 |

每张照片的事实卡必须在入库前由人工逐条核对。可以先用多模态模型生成初稿，但**不能直接把模型输出当事实**。

---

## 7. 对话与教学内容设计

### 7.1 AI 的角色边界

AI 是**描述教练**，不是共同描述者，也不是导游。

必须遵守：

1. **不主动描述整张照片。** 不能出现"照片里有一个男人在做饭，旁边有一个女人在切菜"这种大段描述。
2. **不替用户说下一句。** 不提供完整英文示范段，不写"你可以说：……"。
3. **每次只问一个问题。** 追问要具体，指向一个尚未描述的焦点。
4. **不评判、不打分。** 不出现"很好，8 分""你已经覆盖 60%"。
5. **纠错是唯一评价。** 说得好就给简短肯定，说得不够就追问，不额外打分。
6. **用户是描述者。** 即使用户只说了一句，AI 也先接住这一句，再引导下一句，不抢过话头。
7. **用户卡住或说"不知道"时，降低问题难度。** 换一个更具体的焦点，或在中文提示里给观察方向，不连续追问同一个问题。
8. **用户重复同一内容时，换焦点。** 简短回应后转向另一个未描述的焦点，不原地打转。

### 7.2 描述阶梯

引导用户按以下顺序逐步展开，但不强制逐级完成：

| 层级 | 内容 | 示例问题方向 |
| --- | --- | --- |
| 1. 主体 | 谁 / 什么 / 在哪里 | What do you see first? |
| 2. 动作 | 在做什么 / 什么状态 | What is the person on the left doing? |
| 3. 细节 | 衣物、物品、数量、颜色 | What is the person in the middle holding? |
| 4. 空间 | 前后左右、远近、里外 | Where is the dog in relation to the table? |
| 5. 环境 | 天气、光线、时间、地点 | What does the light tell you about the time of day? |
| 6. 推断 | 心情、关系、故事、下一步 | What do you think will happen next? |

规则：

- 优先补齐 `core` 焦点，再进入 `detail`，最后才问 `inference`；
- 如果用户主动跳到推断，不打断，但后续可以回到未描述的核心细节；
- 不要求用户把 6 层全部说完；一张照片通常 5-8 轮足够；
- 每轮只推进一步，不一次抛多个问题。

### 7.3 纠错类型

在现有 `CorrectionType` 基础上新增一种：

```ts
type CorrectionType = 'grammar' | 'word_choice' | 'collocation' | 'fact' | 'other';
```

| 类型 | 中文标签 | 说明 | UI 颜色建议 |
| --- | --- | --- | --- |
| `grammar` | 语法 | 时态、单复数、冠词、句子结构 | 现有天蓝 |
| `word_choice` | 用词 | 词不达意、搭配不当 | 现有紫色 |
| `collocation` | 搭配 | 固定搭配、介词搭配 | 现有琥珀 |
| `fact` | 画面 | 说的内容与照片事实不符 | 新增玫红 / 红色 |
| `other` | 表达 | 不自然但不算明显错误 | 现有青色 |

`fact` 类型是看图描述区别于话题练习的核心。

### 7.4 事实纠错原则（关键）

这是最容易做错的部分，必须写死规则：

1. **只纠正明确矛盾。**
   只有用户的话与 `visual_brief_en` / `focus_points.facts` 明确冲突时，才给 `fact` 纠错。
2. **事实卡没写到的，不判错。**
   如果用户说了一个事实卡没有覆盖的细节，而它不违反已知事实，不要纠正，也不要假装确认。可以追问或中性回应。
3. **推测不算事实错误。**
   用户说 "It looks like they are brothers." / "Maybe it's going to rain." 这类有明确推断语气的句子，不判 `fact` 错误。
4. **模糊点不纠。**
   `do_not_correct` 里列出的人数、年龄、品牌、具体地点等，不纠正。
5. **ASR 噪声不纠。**
   明显是语音识别错误的词，如果用户意图清楚，不按事实错误处理；必要时在语言纠错里轻描淡写。
6. **事实纠错要说明"照片里实际是什么"。**
   `reason_zh` 用一句中文说清楚，例如："照片里其实是两位老人在包饺子，不是一位女士在做饭。"
7. **事实纠错数量优先。**
   一轮最多 4 条纠错，其中事实纠错优先展示；语言纠错只保留高价值的。
8. **`optimized_full_sentence` 可以吸收事实纠正。**
   它是"这一句更自然的英文"，允许在纠正语言的同时使用正确事实；但它只优化用户这一句，不扩写成整段照片描述。

### 7.5 引导设计

#### 开场方向（每张照片 3 条）

- 纯中文；
- 每条 ≤ 20 字；
- 只给观察方向，不给答案；
- 不出现英文；
- 不出现"你可以说""试着用"这类教学口吻；
- 三条按"主体 → 细节 → 推断"排序。

示例：

```text
先说出画面里最显眼的主体
描述最近的人在做什么
补充颜色、光线或你猜到的氛围
```

#### 每轮提示（`next_hint_zh`）

- 与 `reply_text` 的追问**同一次 LLM 调用生成**，保证承接；
- 一句中文，≤ 20 字；
- 不出现英文、不出现完整英文答案；
- 指向 `reply_text` 刚刚问的那个焦点；
- 如果用户这句话信息太少，把"缺的那块"折进同一句提示，不另起一条；
- 不重复开场提示和之前给过的提示；
- 引导关闭时返回空字符串，前端不显示。

示例：

```text
AI: Nice start. What is the man in the blue shirt holding?
提示: 说说他手里拿的东西
```

注意：提示不是让用户复述问题，而是告诉他"从哪个角度补信息"。

### 7.6 LLM 输出结构

在现有 `CorrectionResult` 基础上复用，不新增顶层字段：

```json
{
  "corrections": [
    {
      "original": "a woman is cooking",
      "corrected": "two elderly people are making dumplings",
      "reason_zh": "照片里其实是两位老人在包饺子，不是一位女士在做饭。",
      "type": "fact"
    },
    {
      "original": "There is some people",
      "corrected": "There are some people",
      "reason_zh": "people 是复数，be 动词要用 are。",
      "type": "grammar"
    }
  ],
  "optimized_full_sentence": "Two elderly people are making dumplings in the kitchen.",
  "reply_text": "Good start. What are they doing with their hands?",
  "reply_translation_zh": "不错的开始。他们的手在做什么？",
  "next_hint_zh": "描述他们手上的动作"
}
```

约束：

- `reply_text` 1-2 句，必须包含且只包含一个问句；
- `reply_text` 不描述整张照片，不复述用户原句；
- `reply_translation_zh` 忠实翻译；
- `optimized_full_sentence` 只针对用户这一句，不新增用户没提到的画面信息（事实纠正除外）；
- `next_hint_zh` 遵守 7.5。

### 7.7 Prompt 结构

系统提示词建议分为四段：

1. **角色与学习者画像**：耐心、鼓励、B1-B2、口语化。
2. **照片事实卡**：
   - `visual_brief_en`；
   - `focus_points`（含 tier 和 facts）；
   - `do_not_correct`；
   - 明确声明："你现在看不到图片，只能依据以下已核对事实。不要编造事实卡之外的信息。"
3. **任务与规则**：
   - 事实核对原则（7.4）；
   - 语言纠错规则（沿用现有）；
   - 每次只问一个未覆盖焦点；
   - 不描述整张照片、不替用户说；
   - 输出 JSON schema。
4. **引导模式**：
   - 开启 / 关闭；
   - 开场提示和已给过的提示列表，避免重复。

用户消息仍然只放本轮 `utterance` 和 `previous_hints`，历史对话用真实 `messages` 传入，和现有实现一致。

### 7.8 降级策略

| 情况 | 表现 |
| --- | --- |
| 照片事实卡缺失 / 不完整 | 该照片不应上线；开发期直接报错并阻止选择 |
| LLM 返回 `fact` 纠错但事实卡没有依据 | 前端无法判断，靠 prompt + 人工评测兜底；上线前逐张照片跑测试集 |
| `next_hint_zh` 夹带英文 / 超长 | 清洗丢弃，该轮不显示（沿用现有 `normalizeRoundHint`） |
| `reply_text` 缺失 | 报错"AI 返回的回复不完整"，不写入记录 |
| 引导关闭 | 不显示开场提示和每轮提示；AI 仍正常追问 |
| 无 API Key | 可以浏览照片和开始页，但不能开始对话；提示去设置 |
| 图片加载失败 | 显示占位图 + "照片加载失败，换一张试试" |
| 网络 / 401 / 402 / 429 | 沿用现有错误映射 |
| 空会话刷新 | 回到 `ready`，不产生历史记录 |

---

## 8. 技术方案约束（供后续实现方案参考）

### 8.1 视觉能力的选择

官方文档显示 MiMo-V2.6-Pro 支持图片输入（`image_url`，URL 或 base64），但本期**不建议**每轮把照片发给模型，原因：

- 每轮都传图片会增加 token 成本和延迟；
- 长对话中累积 base64 图片容易触发请求体过大 / 400；
- 内置照片数量有限，完全可以预生成并人工校对事实卡；
- 不传图意味着照片不出设备，隐私更好。

因此本期采用：

```text
照片（本地静态资源）
   │
   ├─ 离线：用多模态模型生成事实卡初稿
   │
   ├─ 人工：逐条校对 visual_brief_en / focus_points / do_not_correct
   │
   └─ 运行时：只把事实卡注入 system prompt，不传图片
```

离线脚本从环境变量读取 API Key（例如 `MIMO_API_KEY`），不把 Key 写进仓库，也不在前端运行。

运行时仍使用现有文本模型 `mimo-v2.6-flash`；离线生成事实卡时使用支持图片输入的模型（如 `mimo-v2.6-pro`），具体模型以实现时官方文档和真实 Key 验证为准。

**成本增量（估算）：**

| 项 | 增量 |
| --- | --- |
| 每轮输入 | 事实卡 + 焦点约 400-800 tokens |
| 每轮输出 | 纠错 + 回复 + 提示约 200-400 tokens |
| 图片 token | **0**（运行时不传图） |
| 请求数 | 与现有话题练习相同，**+0**（开场不调用 LLM） |
| 一次性成本 | 每张照片离线生成事实卡 1 次，之后可长期复用 |

如果未来要做"用户上传照片"，再引入运行时视觉理解，并单独评估成本、隐私和事实准确率。

### 8.2 数据模型建议

新增：

```ts
export type PracticeMode = 'topic' | 'photo';

export interface PhotoSessionRecord {
  id?: number;
  photoId: string;
  startedAt: number;
  endedAt?: number;
  status: 'active' | 'ended';
}
```

`SessionRecord` 增加可选字段（不破坏老数据）：

```ts
mode?: PracticeMode;          // 缺省视为 'topic'
photoId?: string;
photoSessionId?: number;
```

照片轮次仍然复用 `SessionRecord`，但必须填好现有必填字段，避免历史页和现有组件报错：

```ts
topicId: `photo:${photoId}`;
topicTitleEn: `Photo: ${title_en}`;
topicTitleZh: `看图 · ${title_zh}`;
```

这样现有 `TopicFilter`、历史搜索和摘要逻辑可以平滑兼容照片会话。

存储：

- 新增 `photoSessions` 表（Dexie 版本升级），主键自增，索引 `startedAt`、`photoId`；
- `sessions` 增加 `photoSessionId` 索引，便于历史页按会话分组；
- `clearAllData()` 需要同时清空 `photoSessions`；
- 活跃会话通过 `photoSessions.status = 'active'` 查询，不额外放 `meta`；
- 最近使用照片记录可放 `meta` 的 `photo:recent`，也可以查 `photoSessions` 最近 2 条。

老数据兼容：

- 旧 `SessionRecord` 没有 `mode`，按 `topic` 处理；
- 历史页分组时，`mode === 'photo'` 用 `photoSessionId` 分组，否则沿用现有 `dateKey + topicTitleEn` 分组；
- 旧记录不受影响，不需要迁移。

### 8.3 路由与页面

- `ROUTES` 增加 `'photo'`，hash 为 `#/photo`；
- 新增 `src/pages/PhotoPage.tsx`；
- 新增 `src/hooks/usePhotoPractice.tsx`（App 级 Provider，保证切页不中断请求）；
- `App.tsx` 挂载 Provider 和页面；
- `BottomNav` 改为 5 项，`grid-cols-5`，激活指示器宽度同步调整；
- `TodayPage` 的"今日练习"统计继续统计所有 `sessions`，包括看图轮次；
- `HistoryPage` 支持照片会话分组和缩略图。

### 8.4 复用与改动点

| 模块 | 处理方式 |
| --- | --- |
| ASR / TTS / 错误映射 | 直接复用 `src/lib/api.ts`、`useRecorder`、`useTts` |
| 录音与文字输入 | 复用 `HoldToTalk`、输入栏交互 |
| 对话气泡 | 复用 `PracticeChat`，但需要一个照片会话版本或参数化 |
| 纠错渲染 | 复用 `CorrectionList` / `CorrectionsPanel`，新增 `fact` 配色与标签 |
| 提示渲染 | 复用 `HintPanel`（开场）和 `PracticeChat` 中的每轮提示样式 |
| 历史 | 扩展 `HistoryPage` 分组逻辑，新增照片缩略图；`TopicFilterOption` 增加可选 `label`，让照片筛选项显示"看图 · 照片名"而不是英文 `topicTitleEn` |
| Prompt | 在 `schemas.ts` 新增 `buildPhotoSystemPrompt` / `buildPhotoUserPrompt` |
| API | 在 `api.ts` 新增 `correctAndReplyPhoto`，或让 `correctAndReply` 接受照片上下文 |
| TTS | 可复用现有 `TTS_STYLE_INSTRUCTION`；如需更贴合教练语气，新增照片版风格指令 |
| 设置 | 不新增设置项；中文引导沿用全局 `hintsEnabled` |

---

## 9. UI / 交互细节

### 9.1 选照片页（`ready`）

```text
┌─────────────────────────────┐
│ 看图描述                     │
│ 先看照片，再用英语说出来       │
│                             │
│ ┌─────────────────────────┐ │
│ │                         │ │
│ │         照片             │ │
│ │                         │ │
│ └─────────────────────────┘ │
│ 清晨的市场                   │
│ 热闹的露天菜市场             │
│                             │
│ ▸ 3 个观察方向（默认展开）    │
│                             │
│ [ 换一张 ]      [ 开始描述 ] │
└─────────────────────────────┘
```

- 照片使用 `object-cover`，固定 3:2 比例，圆角 `rounded-2xl`；
- 加载中显示骨架屏，失败显示占位图和重试；
- 「开始描述」为主按钮（品牌色），「换一张」为次按钮（描边）；
- 未填写 API Key 时：
  - 仍可看照片和切换；
  - 「开始描述」可用，但进入 `active` 后立即提示去设置；
  - 或在按钮下方显示"填写 API Key 后才能开始对话"。
  推荐后者，避免用户进入空会话。

### 9.2 对话页（`active`）

- 顶部照片卡：
  - 默认显示 16:9 或 3:2 缩略图，高度约 120-160px；
  - 点击图片打开全屏查看；
  - 照片卡可吸顶（sticky），但高度必须克制，避免挤压对话；
  - 照片卡下方显示标题和「结束本次」入口。
- 对话区：
  - 复用现有气泡样式；
  - 用户气泡旁显示纠错按钮；
  - AI 回复可播放 / 暂停；
  - AI 回复下显示中文提示；
  - 新回复自动滚动到底部。
- 观察方向：
  - `active` 状态下默认收起为一行「3 个观察方向」，点开才铺开；
  - 用户发出第一轮后自动收起，避免占用对话空间；
  - 和现有 `HintPanel` 一样，展开状态只在当前页面有效，刷新后复位。
- 输入区：
  - 固定在底部导航上方，和现有练习页一致；
  - 默认语音，可切换文字；
  - 录音最长 60 秒，上滑取消；
  - 等待 ASR / LLM 时禁用输入并显示状态。
- 页面滚动：
  - 照片卡吸顶时不能遮挡第一条消息；
  - 底部留出 `pb-28` + 安全区。

### 9.3 全屏看图

- 点击照片卡打开全屏浮层；
- 深色背景，照片 `object-contain` 居中；
- 支持双指缩放（优先使用浏览器原生手势；实现成本高时，MVP 可只做"点击放大 / 再点关闭"，不做手势缩放）；
- 右上角关闭按钮；
- 打开浮层时锁定背景滚动；
- 关闭后回到原滚动位置。

### 9.4 结束态（`ended`）

```text
┌─────────────────────────────┐
│ 这次描述完成了                │
│ [缩略图] 清晨的市场           │
│ 5 轮 · 3 处纠正              │
│                             │
│ [ 再练一张 ]   [ 查看历史 ]   │
└─────────────────────────────┘
```

- 轻量卡片，不做复杂统计；
- 不显示"得分""等级""覆盖率"；
- 轮次和纠错数来自本次会话记录。

### 9.5 移动端、深色模式与无障碍

- 最大宽度 520px，桌面居中；
- 无横向滚动；
- 深色模式下照片边框、文字、按钮对比度符合现有设计变量；
- 照片有 `alt`（`alt_zh`）；
- 所有图标按钮有 `aria-label`；
- 纠错按钮的 `aria-label` 包含"画面纠错"；
- 全屏浮层使用 `role="dialog"`、`aria-modal="true"`，支持 Esc 关闭。

---

## 10. 历史与统计

### 10.1 历史页

照片会话必须进入历史，否则用户会丢失练习记录。

- 分组：
  - `mode === 'photo'`：按 `photoSessionId` 分组；
  - `mode === 'topic'` 或旧数据：沿用现有 `dateKey + topicTitleEn` 分组。
- 卡片展示：
  - 照片缩略图（48-56px 正方形，圆角）；
  - 标题："看图 · 清晨的市场"；
  - 轮次数、纠错数；
  - 最后一轮 AI 回复摘要；
  - "看图"小徽标。
- 展开后：
  - 按 Round 展示原句、优化句、纠错（含 `fact` 类型）、AI 回复、TTS 播放；
  - 与现有话题历史一致。
- 筛选：
  - 现有 `TopicFilter` 的选项需要同时包含话题和照片；
  - 照片选项显示为"看图 · 清晨的市场"，按出现次数统计；
  - 或者增加一级模式筛选"全部 / 话题 / 看图"，再二级筛选具体话题/照片。MVP 推荐前者，改动更小。

### 10.2 今日统计

- 「今日练习」轮次统计包含看图轮次；
- 「连续打卡」不变；
- 可选 P1：在今日页增加"看图 N 轮"小指标，本期不做。

---

## 11. 验收标准

### 11.1 功能验收

1. 底部导航出现「看图」，点击进入后随机展示一张内置照片，不出现空白页。
2. 连续进入或点击「换一张」时，不会立刻重复上一张；照片库少于 3 张时至少不重复当前照片。
3. 点击「开始描述」后照片锁定，展示 AI 英文开场和中文翻译，展示 3 条纯中文观察方向。
4. 语音输入能走通 ASR → LLM；文字输入能跳过 ASR 直接进入 LLM。
5. 每轮 AI 回复：
   - 1-2 句英文；
   - 包含且只包含一个问句；
   - 不出现整段照片描述；
   - 有中文翻译；
   - 有至多一条中文 `next_hint_zh`，且不含英文。
6. 用户描述与照片事实冲突时，出现 `fact` 类型纠错，中文解释准确说明照片实际内容。
7. 用户做合理推测（"looks like / maybe"）时，不出现 `fact` 纠错。
8. 用户说到事实卡未覆盖且不矛盾的内容时，不被判错。
9. 纠错按钮显示总数，展开后 `fact` 纠错有独立标签和配色，排在语言纠错之前。
10. 照片在对话期间始终可查看，点击可全屏；全屏关闭后回到原位置。
11. 刷新页面后恢复同一张照片和全部轮次；切换 Tab 再回来不丢正在等待的回复。
12. 点击「结束本次」后进入结束态，显示轮次和纠错数；「再练一张」进入新照片；「查看历史」跳到历史页。
13. 历史页能看到照片会话：缩略图、标题、轮次、纠错；展开后能看每一轮并播放 TTS。
14. 历史页筛选能区分话题和照片。
15. 未填写 API Key 时，不能开始对话，有明确去设置的入口。
16. 图片加载失败、LLM 失败、ASR 失败均有中文提示，不白屏。
17. 390px 宽度下无横向滚动，底部输入栏不被导航遮挡。
18. 深色模式下照片卡、文字、按钮可读。

### 11.2 内容验收（每张照片上线前）

1. `visual_brief_en` 的每条事实都能在照片中核实。
2. `focus_points` 至少 6 个，覆盖 `core` / `detail` / `inference` 三档。
3. `do_not_correct` 列出至少 1 个模糊点（人数、年龄、品牌、地点等）。
4. `hints_zh` 3 条，纯中文、无英文、无答案泄露。
5. 用 5 条测试输入跑一遍：
   - 1 条正确描述；
   - 1 条语言错误；
   - 1 条事实错误；
   - 1 条合理推测；
   - 1 条事实卡未覆盖的内容。
   结果符合 7.3 / 7.4 的规则。
6. 版权信息完整，图片大小和格式符合 6.3。

### 11.3 工程验收

- `npm run typecheck` 通过；
- `npm run build` 通过；
- 不破坏现有话题练习、历史、设置、词典功能；
- 旧数据（无 `mode`）正常显示；
- 清除本地数据时同时清空照片会话；
- 新增代码不引入后端、不引入第三方埋点。

---

## 12. 风险与对策

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 事实卡不完整，模型把正确描述判错 | 用户不信任纠错 | 人工逐张校对；prompt 规定"事实卡没写到的不要判错"；`do_not_correct` 兜底；上线前用测试输入回归 |
| 模型自己描述整张照片 | 用户变成"看 AI 说"，失去练习意义 | prompt 硬约束 + 输出检查（`reply_text` 长度 / 问句数量）+ 人工评测 |
| 模型每轮问同一个焦点 | 对话原地打转 | 传入已给提示；prompt 要求选择未覆盖焦点；人工评测每张照片至少 6 轮 |
| 照片版权问题 | 无法公开部署 | 只用可商用图库 / AI 生成 / 自摄授权；每张记录许可证 |
| 图片太大导致移动端加载慢 | 首屏体验差 | WebP + ≤250KB + 懒加载 + 骨架屏 |
| 看图模式改动底部导航，影响现有布局 | 回归风险 | 5 项导航单独验收 390px / 430px / 桌面；保留 4 项方案作为回退 |
| 会话状态与现有 PracticeProvider 冲突 | 切页丢请求 | 独立 `PhotoPracticeProvider`，不复用话题状态；共享底层 API 和录音 hooks |
| 历史页分组逻辑变复杂 | 旧记录错乱 | `mode` 缺省为 `topic`；照片分组只认 `photoSessionId`；补迁移测试 |
| Token 成本上升 | 用户费用增加 | 事实卡只注入必要字段；历史限制 40 条；不每轮传图；在 README 说明增量 |
| 事实纠错语气生硬 | 打击积极性 | `reason_zh` 用"照片里其实是……"的中性说明；先肯定再纠正；每轮最多 4 条 |

---

## 13. 里程碑建议

| 阶段 | 内容 | 产出 |
| --- | --- | --- |
| M0 | 选片、版权确认、事实卡初稿与人工校对 | 6 张照片 + `photos.ts` + NOTICE |
| M1 | 数据模型、路由、选照片页、随机逻辑 | 能进入 `ready`、换照片、开始会话 |
| M2 | 照片会话 Provider、LLM prompt、纠错 schema、对话页 | 完整一轮描述 + 纠错 + 追问 |
| M3 | 刷新恢复、结束态、历史页、TTS | 会话可恢复、可回看 |
| M4 | 全屏看图、错误态、移动端/深色/无障碍、回归 | 验收清单全部通过 |

建议 M0 与 M1 并行：照片和事实卡是内容工作，路由和数据模型是工程工作。

---

## 14. 待确认问题

以下问题需要产品/需求方确认，确认后再进入实现方案：

1. **入口**：是否接受底部导航新增第 5 个 Tab「看图」？还是放在「今日」页入口 / 「练习」页模式切换？
2. **照片数量**：MVP 先做 6 张是否够？是否要求达到 8 张再上线？
3. **照片来源**：优先 AI 生成图，还是可商用图库？是否需要保留作者署名？
4. **AI 开场**：是否接受固定开场（不调用 LLM）？还是希望每张照片有定制开场？
5. **事实纠错展示**：是否需要在纠错卡片上用独立颜色和"画面"标签，把事实错误与语言错误明显区分？
6. **历史范围**：照片会话是否必须进入历史页？本期是否要做"全部 / 话题 / 看图"筛选？
7. **结束态**：是否需要结束页（轮次 + 纠错数 + 再练一张），还是点击"换一张"直接开始新照片即可？
8. **引导开关**：看图模式的中文提示是否跟随设置页的全局"场景对话引导"开关？还是看图模式强制开启？
9. **运行时视觉**：是否接受本期不把照片传给模型，只用人工校对事实卡？如果要求"AI 真的看图"，需要重新评估成本、隐私和请求体大小。
10. **照片上传**：是否确认本期不做用户上传？如果未来要做，事实核对和隐私策略需要单独设计。

---

## 附录 A：示例事实卡

以 `family-dumplings` 为例（示例，实际上线前需按真实照片校对）：

```ts
{
  id: 'family-dumplings',
  src: '/photos/photo-family-dumplings.webp',
  width: 1500,
  height: 1000,
  title_zh: '一起包饺子',
  title_en: 'Making Dumplings Together',
  scene_zh: '一家人围在餐桌旁包饺子',
  scene_en: 'A family making dumplings around a dining table',
  alt_zh: '两位老人在餐桌旁包饺子，桌上摆着面团、馅料和包好的饺子。',
  difficulty: 2,
  tags: ['family', 'food', 'cooking', 'home'],
  visual_brief_en:
    'Two elderly people are sitting at a wooden dining table in a bright home kitchen. ' +
    'The woman on the left is rolling dough with a wooden rolling pin. ' +
    'The man on the right is folding a dumpling with both hands. ' +
    'A plate of finished dumplings sits in the middle of the table. ' +
    'There is a bowl of green filling, a small dish of flour, and several chopsticks on the table. ' +
    'The background shows a window with soft daylight, a kettle, and a few hanging kitchen utensils. ' +
    'The mood is warm and relaxed.',
  focus_points: [
    {
      id: 'two-people',
      tier: 'core',
      label_en: 'the two elderly people at the table',
      label_zh: '桌旁的两位老人',
      facts: ['There are two people, an elderly woman and an elderly man.', 'They are sitting at a wooden table.'],
    },
    {
      id: 'rolling-dough',
      tier: 'core',
      label_en: 'the woman rolling dough',
      label_zh: '擀面的女士',
      facts: ['The woman on the left is rolling dough with a wooden rolling pin.'],
    },
    {
      id: 'folding-dumpling',
      tier: 'core',
      label_en: 'the man folding a dumpling',
      label_zh: '包饺子的男士',
      facts: ['The man on the right is folding a dumpling with both hands.'],
    },
    {
      id: 'table-items',
      tier: 'detail',
      label_en: 'the items on the table',
      label_zh: '桌上的东西',
      facts: [
        'A plate of finished dumplings is in the middle of the table.',
        'There is a bowl of green filling and a small dish of flour.',
        'Several chopsticks are on the table.',
      ],
    },
    {
      id: 'background',
      tier: 'detail',
      label_en: 'the kitchen background',
      label_zh: '厨房背景',
      facts: ['A window with soft daylight is in the background.', 'A kettle and a few kitchen utensils are visible.'],
    },
    {
      id: 'mood',
      tier: 'inference',
      label_en: 'the warm family atmosphere',
      label_zh: '温暖的家庭氛围',
      facts: ['The scene looks warm and relaxed; this is an inference, not a stated fact.'],
    },
  ],
  do_not_correct: [
    'The exact number of dumplings on the plate cannot be confirmed; do not correct a specific count.',
    'The exact age of the two people cannot be confirmed; do not correct age guesses.',
    'The city or country cannot be identified from the photo; do not correct location guesses.',
  ],
  hints_zh: [
    '先说出桌旁有谁',
    '描述两个人手上的动作',
    '补充桌上的东西和你的感受',
  ],
  source: {
    name: 'Example',
    author: 'Example',
    url: 'https://example.com',
    license: 'CC0',
  },
}
```

---

## 附录 B：Prompt 草案（关键片段）

以下只是约束示意，最终文案以实现时 `schemas.ts` 为准。

```text
You are "Mia", a patient and encouraging English picture-description coach for a Chinese learner.
Learner profile: native Chinese speaker, active vocabulary around 5000 words, listening 70-80%.
They are describing a photo in English. They are the describer; you are the coach, not a tour guide.

IMPORTANT: You cannot see the image directly. You must rely ONLY on the verified visual facts below.
Never invent details that are not in the facts. If something is not covered, do not treat it as wrong.

VERIFIED VISUAL FACTS:
{visual_brief_en}

FOCUS POINTS (choose one uncovered point for your follow-up question):
{focus_points}

DO NOT CORRECT:
{do_not_correct}

YOUR TASKS:
1. Check the learner's latest sentence against the verified facts.
   - Add a "fact" correction ONLY when the sentence clearly contradicts a verified fact.
   - Do not correct guesses, opinions, or details that are not covered by the facts.
   - Do not correct ASR noise if the intended meaning is clear.
2. Correct high-value language issues: grammar, word choice, collocations, unnatural phrasing.
   - At most 4 corrections total. Put fact corrections first.
3. Write "optimized_full_sentence": a natural B1-B2 rewrite of the learner's sentence.
   - Keep it to this one sentence. Do not expand it into a full photo description.
   - If there is a fact correction, use the correct fact in this sentence.
4. Write "reply_text": 1-2 short spoken-English sentences.
   - React briefly to what the learner said.
   - Ask exactly ONE question about an uncovered focus point.
   - Never describe the whole photo. Never answer your own question.
   - No emoji, no stage directions, no quotation marks. It will be read aloud by TTS.
5. Write "reply_translation_zh": a faithful Chinese translation of reply_text.
6. Write "next_hint_zh": ONE short Chinese sentence (≤20 characters) telling the learner
   which angle to use when answering your question. No English, no full answer.
   If guidance is off, return an empty string.

Return ONLY a valid JSON object following the schema. No markdown, no explanation.
```

---

## 附录 C：与现有文档的关系

- 现有 `docs/guidance-plan.md` 定义了话题练习中的中文引导；本文的照片引导沿用其"纯中文、不出现英文示范、不评分"的硬约束。
- 现有 `docs/dictionary-plan.md` 与本文无直接关系，但都遵循"纯前端、本地存储、不引入后端"的约束。
- README 中的"数据存储""目录结构""如何新增话题""隐私"等章节在实现后需要同步更新，新增"看图描述"一节。

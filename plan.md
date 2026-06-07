# ChatGPT Sidecar Recorder 自动录音插件方案书

## 1. 项目概述

ChatGPT Sidecar Recorder 是一个运行在 ChatGPT Web 页面旁边的浏览器插件。它的目标不是替代 ChatGPT 的语音识别能力，而是在用户使用 ChatGPT 进行日语口语、面试或 Shadowing 练习时，自动同步录制用户的原始音频，并将录音、ChatGPT 转写文本以及 AI 反馈绑定成一条完整的练习记录。

本项目的核心定位是：

> **ChatGPT 负责语音转写和反馈，插件负责自动录音、自动抓取文本、保存每一轮练习轨迹。**

通过该插件，用户可以在每一次口语练习后，回听自己的真实发音，查看 ChatGPT 的转写文本和反馈，并长期积累自己的练习过程。

---

## 2. 背景与问题

当前用户使用 ChatGPT 进行语音练习时，ChatGPT 可以完成较高质量的语音识别和反馈，但仍然存在几个明显不足：

1. **没有保存原始录音**
   用户说过的内容只会被转写成文字，原始音频不会作为练习资料保存下来。

2. **练习过程缺少结构化记录**
   每一轮回答、转写、反馈都散落在聊天上下文中，不方便回顾和对比。

3. **无法对比多轮进步**
   用户很难清楚地看到 Round 1、Round 2、Round 3 的表达变化、语速变化和问题改善情况。

4. **难以进行长期复盘**
   口语训练真正有价值的是持续积累，但 ChatGPT 原生聊天界面并不是一个面向练习管理的系统。

因此，本项目希望在 ChatGPT 之外，增加一层“练习记录系统”，把用户每一次语音练习沉淀下来。

---

## 3. 产品目标

本插件的目标是构建一个自动化的 ChatGPT 语音练习记录工具，完成以下能力：

1. **自动识别 ChatGPT 语音输入状态**
2. **自动同步录制用户原始音频**
3. **自动停止录音并保存音频文件**
4. **自动抓取 ChatGPT 生成的用户转写文本**
5. **自动抓取 ChatGPT 返回的 AI 反馈**
6. **将音频、转写、反馈绑定为一条练习记录**
7. **支持用户回听、复盘、删除和导出练习记录**

最终形成：

> **一轮练习 = 原始录音 + 转写文本 + AI 反馈 + 时间信息 + 对应会话**

---

## 4. 核心设计原则

### 4.1 不调用 ChatGPT 内部接口

本项目不依赖 ChatGPT 的内部 API，也不尝试获取 ChatGPT 内部的音频 Blob、请求参数或隐藏接口。

不做以下行为：

- 不调用 ChatGPT 内部接口
- 不读取或保存 ChatGPT token
- 不破解 ChatGPT 的内部录音实现
- 不依赖 Network 面板中的私有请求
- 不将 ChatGPT 内部 Blob 作为主录音来源

插件只做两件事：

1. **监听页面上的可见状态**
2. **自己独立录制用户麦克风音频**

### 4.2 自己录音，自己保存

插件通过浏览器原生能力调用麦克风，使用 `getUserMedia` 和 `MediaRecorder` 自己录制音频。

这样做的好处是：

- 录音逻辑完全可控
- 不受 ChatGPT 内部实现变化影响
- 音频数据归插件自己管理
- 更容易保存、播放和导出

### 4.3 自动优先，手动兜底

正式方案采用 **Auto-first, Manual fallback** 设计。

也就是说，默认情况下用户不需要手动点击 Start / Stop。插件会自动识别 ChatGPT 的录音状态，并自动开始、停止录音。

但为了提高稳定性，插件仍然保留手动按钮：

- Force Start
- Force Stop
- Retry Capture Transcript
- Retry Capture Feedback
- Edit Transcript
- Edit Feedback

---

## 5. 核心使用流程

用户的实际使用流程如下：

```text
1. 用户打开 ChatGPT
2. 用户打开插件 Side Panel
3. 用户开启 Auto Mode
4. 用户正常点击 ChatGPT 的语音输入按钮
5. 插件检测到 ChatGPT 进入录音状态
6. 插件自动开始同步录音
7. 用户用日语回答问题
8. ChatGPT 结束录音并开始转写
9. 插件检测到录音状态结束
10. 插件自动停止录音并生成 audioBlob
11. ChatGPT 页面出现用户转写文本
12. 插件自动抓取最新 user message 作为 transcript
13. ChatGPT 生成 AI 反馈
14. 插件检测 assistant message 稳定后抓取 feedback
15. 插件保存完整练习记录
16. 用户可以回听录音、查看转写和反馈
```

整体流程如下：

```mermaid
flowchart TD
  A[用户点击 ChatGPT 语音输入] --> B[插件检测到录音状态]
  B --> C[插件自动开始录音]
  C --> D[用户开始回答]
  D --> E[ChatGPT 停止录音并转写]
  E --> F[插件自动停止录音]
  F --> G[保存 audioBlob]
  E --> H[页面出现用户转写文本]
  H --> I[插件抓取 transcript]
  I --> J[ChatGPT 生成反馈]
  J --> K[插件检测回复完成]
  K --> L[插件抓取 feedback]
  G --> M[生成练习记录]
  L --> M
```

---

## 6. 自动识别方案

自动识别不依赖单一信号，而是采用 **多信号状态判断**。

### 6.1 主要信号

| 信号                              | 用途                      | 稳定性 |
| --------------------------------- | ------------------------- | ------ |
| DOM 录音按钮状态                  | 判断 ChatGPT 是否正在录音 | 高     |
| 页面文本变化                      | 判断录音状态和转写状态    | 中高   |
| user message 新增                 | 判断转写已经完成          | 高     |
| assistant message 新增和稳定      | 判断反馈已经完成          | 高     |
| Network 请求                      | 仅作为辅助参考            | 中低   |
| getUserMedia / MediaRecorder hook | 可作为增强判断            | 中     |

### 6.2 推荐判断逻辑

自动录音状态以 DOM 录音状态为主，消息新增作为确认。

核心逻辑：

```text
检测到 ChatGPT 进入录音状态
→ 插件开始录音

检测到 ChatGPT 退出录音状态
→ 插件停止录音

检测到 user message 数量增加
→ 抓取最新用户消息作为转写

检测到 assistant message 出现并稳定
→ 抓取最新 assistant 消息作为反馈
```

---

## 7. 自动录音状态机

插件内部采用状态机控制完整流程。

```ts
type AutoRecorderState =
  | "idle"
  | "recording"
  | "waiting_transcript"
  | "waiting_feedback"
  | "completed"
  | "error";
```

状态流转如下：

```text
idle
↓ 检测到 ChatGPT 开始录音
recording
↓ 检测到 ChatGPT 停止录音
waiting_transcript
↓ 检测到新的 user message
waiting_feedback
↓ 检测到 assistant message 稳定
completed
↓ 保存完成后回到 idle
idle
```

这样可以避免流程混乱，也方便处理异常情况。

---

## 8. 技术架构

推荐技术栈：

```text
Chrome Extension Manifest V3
React
TypeScript
Vite
IndexedDB
MediaRecorder
Content Script
Side Panel
```

项目结构建议如下：

```text
chatgpt-sidecar-recorder
├── manifest.json
├── background.ts
├── content-script.ts
├── side-panel
│   ├── App.tsx
│   ├── AutoModePanel.tsx
│   ├── RoundList.tsx
│   ├── RoundDetail.tsx
│   └── AudioPlayer.tsx
├── core
│   ├── recorder.ts
│   ├── auto-state-machine.ts
│   ├── chatgpt-detectors.ts
│   ├── chatgpt-dom.ts
│   ├── storage.ts
│   ├── message.ts
│   └── types.ts
└── styles
```

各模块职责如下：

| 模块                    | 职责                                  |
| ----------------------- | ------------------------------------- |
| `side-panel`            | 插件主界面                            |
| `content-script.ts`     | 注入 ChatGPT 页面，监听 DOM，抓取文本 |
| `recorder.ts`           | 管理插件自己的录音逻辑                |
| `auto-state-machine.ts` | 控制自动录音完整流程                  |
| `chatgpt-detectors.ts`  | 判断 ChatGPT 当前是否正在录音         |
| `chatgpt-dom.ts`        | 获取 user / assistant 消息文本        |
| `storage.ts`            | 使用 IndexedDB 保存练习记录           |
| `background.ts`         | 负责扩展内部通信                      |

---

## 9. 核心数据结构

### 9.1 PracticeRound

```ts
export type PracticeRound = {
  id: string;

  conversationUrl: string;
  conversationTitle?: string;

  roundIndex: number;
  question?: string;

  audioBlob: Blob;
  audioMimeType: string;
  audioDurationMs?: number;

  transcript: string;
  feedback?: string;

  source: {
    audioSource: "self_recorder";
    transcriptSource: "chatgpt_dom";
    feedbackSource: "chatgpt_dom";
  };

  status:
    | "recorded"
    | "transcript_captured"
    | "feedback_captured"
    | "completed"
    | "error";

  createdAt: number;
  updatedAt: number;
};
```

### 9.2 PracticeSession

```ts
export type PracticeSession = {
  id: string;
  title: string;
  conversationUrl: string;
  rounds: PracticeRound[];
  createdAt: number;
  updatedAt: number;
};
```

### 9.3 RoundBaseline

在每轮开始前记录当前消息数量，用来判断后续新增消息，避免抓错上一轮内容。

```ts
export type RoundBaseline = {
  userMessageCount: number;
  assistantMessageCount: number;
  startedAt: number;
};
```

---

## 10. 录音实现方案

插件通过浏览器原生录音能力实现同步录音。

核心流程：

```text
1. Auto Mode 开启时，请求麦克风权限
2. 检测到 ChatGPT 开始录音
3. 插件调用 MediaRecorder.start()
4. 检测到 ChatGPT 停止录音
5. 插件调用 MediaRecorder.stop()
6. 收集 Blob chunks
7. 合成为 audioBlob
8. 保存到 IndexedDB
```

核心代码示意：

```ts
export class RoundRecorder {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
    });

    this.chunks = [];
    this.startedAt = Date.now();

    const mimeType = this.getSupportedMimeType();

    this.recorder = new MediaRecorder(this.stream, {
      mimeType,
    });

    this.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.recorder.start();
  }

  stop(): Promise<{
    blob: Blob;
    mimeType: string;
    durationMs: number;
  }> {
    return new Promise((resolve, reject) => {
      if (!this.recorder) {
        reject(new Error("Recorder is not started"));
        return;
      }

      this.recorder.onstop = () => {
        const mimeType = this.recorder?.mimeType || "audio/webm";
        const blob = new Blob(this.chunks, { type: mimeType });

        this.stream?.getTracks().forEach((track) => track.stop());

        resolve({
          blob,
          mimeType,
          durationMs: Date.now() - this.startedAt,
        });

        this.recorder = null;
        this.stream = null;
        this.chunks = [];
      };

      this.recorder.stop();
    });
  }

  private getSupportedMimeType() {
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

    return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
  }
}
```

---

## 11. ChatGPT 文本抓取方案

### 11.1 抓取用户转写文本

插件不抓输入框，而是抓已经生成的最新 user message。

原因：

1. 输入框状态不稳定
2. 语音转写过程中内容可能变化
3. 发送后的 user message 更接近最终文本
4. 更容易和一轮练习绑定

示意代码：

```ts
export function getLatestUserMessageText(): string {
  const messages = Array.from(
    document.querySelectorAll('[data-message-author-role="user"]'),
  );

  const latest = messages.at(-1);
  return normalizeMessageText(latest?.textContent || "");
}
```

### 11.2 抓取 AI 反馈

```ts
export function getLatestAssistantMessageText(): string {
  const messages = Array.from(
    document.querySelectorAll('[data-message-author-role="assistant"]'),
  );

  const latest = messages.at(-1);
  return normalizeMessageText(latest?.textContent || "");
}
```

### 11.3 判断 assistant 回复完成

因为 ChatGPT 回复是流式生成的，不能一出现 assistant message 就立刻抓取。推荐判断逻辑是：

```text
assistant message 出现
↓
持续监听文本变化
↓
连续 2 秒没有变化
↓
认为回复完成
↓
抓取 feedback
```

---

## 12. 存储方案

音频 Blob 体积较大，不适合使用 localStorage。插件使用 IndexedDB 保存练习记录。

### 12.1 数据库设计

```text
DB: chatgpt-sidecar-recorder

Stores:
1. sessions
2. rounds
3. settings
```

### 12.2 rounds store

```ts
type RoundEntity = {
  id: string;
  sessionId?: string;

  conversationUrl: string;
  conversationTitle?: string;

  roundIndex: number;

  audioBlob: Blob;
  audioMimeType: string;
  audioDurationMs?: number;

  transcript: string;
  feedback?: string;

  createdAt: number;
  updatedAt: number;
};
```

### 12.3 基础操作

```ts
export interface PracticeStorage {
  saveRound(round: PracticeRound): Promise<void>;
  updateRound(id: string, patch: Partial<PracticeRound>): Promise<void>;
  getRounds(): Promise<PracticeRound[]>;
  getRound(id: string): Promise<PracticeRound | undefined>;
  deleteRound(id: string): Promise<void>;
  clearAll(): Promise<void>;
}
```

---

## 13. 插件界面设计

插件推荐使用 ChatGPT 右侧 Side Panel。

界面结构如下：

```text
ChatGPT Sidecar Recorder

Auto Mode: ON / OFF

Current Status
- Idle
- Recording
- Waiting transcript
- Waiting feedback
- Completed

Current Round
- Duration
- Transcript
- Feedback
- Audio Player

Controls
- Force Start
- Force Stop
- Retry Transcript
- Retry Feedback
- Save
- Delete

Round History
- Round 1
- Round 2
- Round 3
```

### 13.1 核心 UI 状态

| 状态               | UI 显示               |
| ------------------ | --------------------- |
| idle               | 等待 ChatGPT 语音输入 |
| recording          | 正在同步录音          |
| waiting_transcript | 等待 ChatGPT 转写完成 |
| waiting_feedback   | 等待 ChatGPT 反馈完成 |
| completed          | 本轮已保存            |
| error              | 显示错误并提供重试    |

---

## 14. Manifest 配置示例

```json
{
  "manifest_version": 3,
  "name": "ChatGPT Sidecar Recorder",
  "version": "0.1.0",
  "description": "Automatically record your voice while practicing with ChatGPT, then save audio, transcript and feedback.",
  "permissions": ["storage", "sidePanel", "activeTab", "scripting"],
  "host_permissions": ["https://chatgpt.com/*"],
  "background": {
    "service_worker": "background.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["https://chatgpt.com/*"],
      "js": ["content-script.js"],
      "run_at": "document_idle"
    }
  ],
  "side_panel": {
    "default_path": "side-panel/index.html"
  },
  "action": {
    "default_title": "Open ChatGPT Sidecar Recorder"
  }
}
```

---

## 15. 异常处理

### 15.1 麦克风权限失败

原因：

- 用户拒绝权限
- 浏览器禁止插件访问麦克风
- 麦克风被其他应用占用

处理方式：

```text
无法启动录音。
请确认浏览器已允许插件访问麦克风，然后重新开启 Auto Mode。
```

### 15.2 自动检测失败

原因：

- ChatGPT 页面结构变化
- DOM selector 失效
- 录音状态判断错误

处理方式：

- 保留 Force Start / Force Stop
- 将 selector 集中在 `chatgpt-detectors.ts`
- 支持后续快速修复

### 15.3 转写抓取失败

原因：

- ChatGPT 还没有发送 user message
- 抓取时机过早
- 页面结构变化

处理方式：

```text
没有找到新的用户消息。
请确认 ChatGPT 已完成转写并发送，然后点击 Retry Transcript。
```

### 15.4 反馈抓取失败

原因：

- ChatGPT 仍在生成回复
- 抓到了上一条 assistant message
- assistant message 还未稳定

处理方式：

```text
请等待 ChatGPT 回复完成后，再点击 Retry Feedback。
```

---

## 16. 风险与规避

### 16.1 ChatGPT 页面结构变化

风险：ChatGPT 修改 DOM 结构后，插件可能抓不到消息或状态。

规避：

1. selector 集中管理
2. 提供 fallback selector
3. 保留手动修正入口
4. 允许用户编辑 transcript 和 feedback

### 16.2 自动状态误判

风险：插件可能误以为 ChatGPT 开始或停止录音。

规避：

1. 使用多信号判断
2. 加入 debounce
3. Stop 判断延迟 500–1000ms
4. 保留 Force Start / Force Stop

### 16.3 音频存储占用过大

风险：长期保存大量音频会占用本地空间。

规避：

1. 显示存储占用
2. 支持删除单条记录
3. 支持批量删除
4. 支持导出后清理

### 16.4 隐私风险

风险：录音和面试内容属于敏感数据。

规避：

1. 默认本地保存
2. 不上传服务器
3. 不读取 ChatGPT token
4. 不调用内部接口
5. 提供一键清空数据
6. 导出由用户主动触发

---

## 17. 版本规划

### v0.1 MVP：自动录音闭环

目标：完成一轮自动练习记录。

功能：

1. Auto Mode
2. 自动检测 ChatGPT 录音状态
3. 自动开始 / 停止插件录音
4. 保存 audioBlob
5. 自动抓取用户转写
6. 自动抓取 AI 反馈
7. IndexedDB 保存
8. Round History 展示
9. 音频回放

### v0.2 稳定性增强

目标：减少误判和抓错内容。

功能：

1. baseline message count
2. debounce 优化
3. Retry Transcript
4. Retry Feedback
5. transcript 手动编辑
6. feedback 手动编辑
7. conversation URL 绑定

### v0.3 训练体验增强

目标：让它更像完整的口语训练工具。

功能：

1. Round 对比
2. 面试问题管理
3. 练习主题分类
4. 导出 Markdown
5. 收藏优秀回答
6. 标记常见问题

### v0.4 智能分析增强

目标：从记录工具升级为训练系统。

功能：

1. 语速分析
2. 停顿分析
3. 高频错误统计
4. 复练提醒
5. 发音评分接入
6. 本地或第三方转写作为补充

---

## 18. MVP 成功标准

MVP 只需要验证一个核心闭环：

```text
用户打开 ChatGPT
↓
开启插件 Auto Mode
↓
用户点击 ChatGPT 语音输入并回答
↓
插件自动录音
↓
ChatGPT 完成转写
↓
插件自动保存录音和转写
↓
ChatGPT 给出反馈
↓
插件自动保存反馈
↓
用户可以回听、查看、复盘这一轮练习
```

只要这个流程稳定跑通，项目就成立。

---

## 19. 最终结论

ChatGPT Sidecar Recorder 的核心价值不是重新做语音识别，而是为 ChatGPT 增加一层 **可回听、可复盘、可积累的语音练习记录系统**。

正式方案采用：

> **自动识别 ChatGPT 录音状态 + 插件独立同步录音 + 自动抓取转写文本 + 自动抓取 AI 反馈 + 本地保存练习记录。**

该方案技术实现难度适中，产品价值明确，不依赖 ChatGPT 内部接口，适合作为日语面试练习、英语口语训练、Shadowing 练习等场景的 MVP。

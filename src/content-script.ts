import type { ContentMessage } from "./core/message";
import type { ChatGptSnapshot, RecordingSignals } from "./core/types";

const SNAPSHOT_THROTTLE_MS = 250;
const SNAPSHOT_POLL_MS = 750;

let lastSerializedSnapshot = "";
let snapshotTimer: number | undefined;

function normalizeMessageText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function getMessageTexts(role: "user" | "assistant"): string[] {
  return Array.from(
    document.querySelectorAll(`[data-message-author-role="${role}"]`),
  )
    .map((element) => normalizeMessageText(element.textContent || ""))
    .filter(Boolean);
}

function getComposerText(): string {
  const candidates = [
    "#prompt-textarea",
    '[contenteditable="true"][data-lexical-editor="true"]',
    '[contenteditable="true"].ProseMirror',
    'textarea[data-id="root"]',
    "form textarea",
    'main [contenteditable="true"]',
    'textarea[placeholder*="Message"]',
    'textarea[aria-label*="Message"]',
  ];

  for (const selector of candidates) {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element || !isVisible(element)) {
      continue;
    }

    const text =
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLInputElement
        ? element.value
        : element.textContent || "";
    const normalized = normalizeMessageText(text);

    if (normalized) {
      return normalized;
    }
  }

  return "";
}

function isVisible(element: HTMLElement): boolean {
  if (element.hidden || element.getAttribute("aria-hidden") === "true") {
    return false;
  }

  const style = window.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden") {
    return false;
  }

  return element.getClientRects().length > 0;
}

function hasElementMatching(
  selector: string,
  pattern: RegExp,
  includeText = false,
): boolean {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).some(
    (element) => {
      if (!isVisible(element)) {
        return false;
      }

      const value = [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
        element.getAttribute("data-testid"),
        element.getAttribute("data-state"),
        includeText ? element.textContent : "",
      ]
        .filter(Boolean)
        .join(" ");

      return pattern.test(value);
    },
  );
}

function detectRecordingSignals(): RecordingSignals {
  const activeButton = hasElementMatching(
    "button,[role='button']",
    /(stop|cancel|end|finish|pause).{0,32}(record|recording|voice|dictat|audio|microphone|mic)|(record|recording|voice|dictat|audio|microphone|mic).{0,32}(stop|cancel|end|finish|pause)|listening|recording|speak now|録音中|聞いています|録音.{0,16}停止|停止.{0,16}録音|音声.{0,16}停止/i,
    true,
  );

  const pressedVoiceButton = hasElementMatching(
    'button[aria-pressed="true"],[role="button"][aria-pressed="true"],button[data-state="on"],[role="button"][data-state="on"]',
    /voice|record|recording|dictat|microphone|mic|audio|音声|録音|マイク/i,
    true,
  );

  const recordingAttribute = hasElementMatching(
    '[data-state="recording"],[data-recording="true"],[data-recording-state="recording"]',
    /.*/,
  );

  const mediaBusyIndicator = hasElementMatching(
    "[data-testid],[aria-label],[title]",
    /voice|record|microphone|audio|listening|音声|録音|マイク/i,
  );

  const visibleMainText = normalizeMessageText(
    document.querySelector("main")?.textContent || "",
  );
  const voiceUiText =
    /listening|recording|speak now|音声入力|録音中|聞いています/i.test(
      visibleMainText,
    );

  return {
    activeButton,
    pressedVoiceButton,
    recordingAttribute,
    mediaBusyIndicator,
    voiceUiText,
  };
}

function detectRecordingState(signals: RecordingSignals): {
  isRecording: boolean;
  confidence: number;
} {
  const score =
    Number(Boolean(signals.activeButton)) * 0.7 +
    Number(Boolean(signals.pressedVoiceButton)) * 0.4 +
    Number(Boolean(signals.recordingAttribute)) * 0.5 +
    Number(Boolean(signals.voiceUiText)) * 0.3 +
    Number(Boolean(signals.mediaBusyIndicator)) * 0.1;

  return {
    isRecording:
      Boolean(signals.activeButton) ||
      Boolean(signals.recordingAttribute) ||
      score >= 0.8,
    confidence: Math.min(1, score),
  };
}

function createSnapshot(): ChatGptSnapshot {
  const userMessages = getMessageTexts("user");
  const assistantMessages = getMessageTexts("assistant");
  const signals = detectRecordingSignals();
  const recording = detectRecordingState(signals);

  return {
    url: window.location.href,
    title: document.title,
    isRecording: recording.isRecording,
    confidence: recording.confidence,
    signals,
    userMessageCount: userMessages.length,
    assistantMessageCount: assistantMessages.length,
    latestUserText: userMessages.at(-1) || "",
    latestAssistantText: assistantMessages.at(-1) || "",
    composerText: getComposerText(),
    capturedAt: Date.now(),
  };
}

function publishSnapshot(force = false): void {
  window.clearTimeout(snapshotTimer);

  snapshotTimer = window.setTimeout(() => {
    const snapshot = createSnapshot();
    const serialized = JSON.stringify({
      ...snapshot,
      capturedAt: 0,
    });

    if (!force && serialized === lastSerializedSnapshot) {
      return;
    }

    lastSerializedSnapshot = serialized;
    chrome.runtime.sendMessage({
      type: "content:snapshot",
      snapshot,
    } satisfies ContentMessage);
  }, SNAPSHOT_THROTTLE_MS);
}

const observer = new MutationObserver(() => publishSnapshot());
observer.observe(document.documentElement, {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: ["aria-label", "title", "data-testid", "data-state"],
});

chrome.runtime.onMessage.addListener((message: ContentMessage, _sender, sendResponse) => {
  if (message.type === "content:getSnapshot") {
    const snapshot = createSnapshot();
    publishSnapshot(true);
    sendResponse(snapshot);
  }
});

publishSnapshot(true);
window.setInterval(() => publishSnapshot(), SNAPSHOT_POLL_MS);

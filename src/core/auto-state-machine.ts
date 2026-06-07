import type {
  ChatGptSnapshot,
  DraftRound,
  PracticeRound,
  RoundBaseline,
  RoundStatus,
  RecorderResult,
} from "./types";

export const ASSISTANT_STABLE_MS = 2000;
export const RECORDING_STOP_DEBOUNCE_MS = 750;

export function createBaseline(snapshot?: ChatGptSnapshot): RoundBaseline {
  return {
    userMessageCount: snapshot?.userMessageCount || 0,
    assistantMessageCount: snapshot?.assistantMessageCount || 0,
    composerText: snapshot?.composerText || "",
    startedAt: Date.now(),
  };
}

export function createDraftRound(snapshot?: ChatGptSnapshot): DraftRound {
  const startedAt = Date.now();

  return {
    id: crypto.randomUUID(),
    startedAt,
    baseline: createBaseline(snapshot),
    transcript: "",
    feedback: "",
    status: "recorded",
  };
}

export function hasNewUserMessage(
  baseline: RoundBaseline,
  snapshot?: ChatGptSnapshot,
): boolean {
  return Boolean(
    (snapshot?.latestUserText &&
      snapshot.userMessageCount > baseline.userMessageCount) ||
      (snapshot?.composerText &&
        snapshot.composerText !== baseline.composerText),
  );
}

export function resolveUserTranscript(
  baseline: RoundBaseline,
  snapshot?: ChatGptSnapshot,
  allowFallback = false,
): string {
  const composerText = snapshot?.composerText.trim() || "";
  const latestUserText = snapshot?.latestUserText.trim() || "";

  if (
    latestUserText &&
    (allowFallback ||
      (snapshot?.userMessageCount || 0) > baseline.userMessageCount)
  ) {
    return latestUserText;
  }

  if (
    composerText &&
    (allowFallback || composerText !== baseline.composerText)
  ) {
    return composerText;
  }

  return "";
}

export function hasNewAssistantMessage(
  baseline: RoundBaseline,
  snapshot?: ChatGptSnapshot,
): boolean {
  return Boolean(
    snapshot?.latestAssistantText &&
      snapshot.assistantMessageCount > baseline.assistantMessageCount,
  );
}

export function resolveStatus(
  transcript: string,
  feedback: string,
  fallback: RoundStatus,
): RoundStatus {
  if (transcript.trim() && feedback.trim()) {
    return "completed";
  }

  if (transcript.trim()) {
    return "transcript_captured";
  }

  return fallback;
}

export function buildPracticeRound(args: {
  draft: DraftRound;
  audio: RecorderResult;
  snapshot?: ChatGptSnapshot;
  roundIndex: number;
}): PracticeRound {
  const now = Date.now();
  const transcript = args.draft.transcript.trim();
  const feedback = args.draft.feedback.trim();

  return {
    id: args.draft.id,
    conversationUrl: args.snapshot?.url || "",
    conversationTitle: args.snapshot?.title || undefined,
    roundIndex: args.roundIndex,
    audioBlob: args.audio.blob,
    audioMimeType: args.audio.mimeType,
    audioDurationMs: args.audio.durationMs,
    transcript,
    feedback: feedback || undefined,
    source: {
      audioSource: "self_recorder",
      transcriptSource: "chatgpt_dom",
      feedbackSource: "chatgpt_dom",
    },
    status: resolveStatus(transcript, feedback, args.draft.status),
    createdAt: args.draft.startedAt,
    updatedAt: now,
  };
}

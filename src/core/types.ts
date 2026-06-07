export type AutoRecorderState =
  | "idle"
  | "recording"
  | "waiting_transcript"
  | "waiting_feedback"
  | "completed"
  | "error";

export type RoundStatus =
  | "recorded"
  | "transcript_captured"
  | "feedback_captured"
  | "completed"
  | "error";

export type RoundSource = {
  audioSource: "self_recorder";
  transcriptSource: "chatgpt_dom";
  feedbackSource: "chatgpt_dom";
};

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
  source: RoundSource;
  status: RoundStatus;
  createdAt: number;
  updatedAt: number;
};

export type PracticeSession = {
  id: string;
  title: string;
  conversationUrl: string;
  rounds: PracticeRound[];
  createdAt: number;
  updatedAt: number;
};

export type RoundBaseline = {
  userMessageCount: number;
  assistantMessageCount: number;
  composerText: string;
  startedAt: number;
};

export type RecordingSignals = {
  activeButton?: boolean;
  pressedVoiceButton?: boolean;
  recordingAttribute?: boolean;
  voiceUiText?: boolean;
  mediaBusyIndicator?: boolean;
};

export type ChatGptSnapshot = {
  tabId?: number;
  url: string;
  title: string;
  isRecording: boolean;
  confidence: number;
  signals: RecordingSignals;
  userMessageCount: number;
  assistantMessageCount: number;
  latestUserText: string;
  latestAssistantText: string;
  composerText: string;
  capturedAt: number;
};

export type RecorderResult = {
  blob: Blob;
  mimeType: string;
  durationMs: number;
};

export type DraftRound = {
  id: string;
  startedAt: number;
  baseline: RoundBaseline;
  audio?: RecorderResult;
  transcript: string;
  feedback: string;
  status: RoundStatus;
  error?: string;
};

import {
  Mic,
  MicOff,
  RefreshCw,
  Save,
  Square,
  Trash2,
} from "lucide-react";
import type { AutoRecorderState, ChatGptSnapshot } from "../../core/types";

type AutoModePanelProps = {
  autoMode: boolean;
  state: AutoRecorderState;
  snapshot?: ChatGptSnapshot;
  busy: boolean;
  canStop: boolean;
  canRetry: boolean;
  canSave: boolean;
  onToggleAutoMode: (enabled: boolean) => void;
  onForceStart: () => void;
  onForceStop: () => void;
  onRetryTranscript: () => void;
  onRetryFeedback: () => void;
  onSave: () => void;
  onDiscardDraft: () => void;
};

export function AutoModePanel({
  autoMode,
  state,
  snapshot,
  busy,
  canStop,
  canRetry,
  canSave,
  onToggleAutoMode,
  onForceStart,
  onForceStop,
  onRetryTranscript,
  onRetryFeedback,
  onSave,
  onDiscardDraft,
}: AutoModePanelProps) {
  const isSidecarRecording = state === "recording";

  return (
    <section
      className={`toolbar-band ${isSidecarRecording ? "recording-active" : ""}`}
      aria-label="Recorder controls"
    >
      <div className="top-row">
        <button
          type="button"
          className={`toggle ${autoMode ? "enabled" : ""} ${
            isSidecarRecording ? "recording" : ""
          }`}
          onClick={() => onToggleAutoMode(!autoMode)}
          aria-pressed={autoMode}
        >
          {autoMode ? <Mic size={18} /> : <MicOff size={18} />}
          <span>Auto Mode</span>
        </button>
        <div className="state-stack">
          {isSidecarRecording ? (
            <div className="recording-dot-label" aria-live="polite">
              <span aria-hidden="true" />
              Recording
            </div>
          ) : null}
          <div className={`state-pill state-${state}`}>{state.replace("_", " ")}</div>
        </div>
      </div>

      <div className="signal-grid">
        <div className={snapshot?.isRecording ? "signal-active" : ""}>
          <span>ChatGPT</span>
          <strong>{snapshot?.isRecording ? "Recording" : "Idle"}</strong>
        </div>
        <div className={isSidecarRecording ? "signal-active" : ""}>
          <span>Sidecar</span>
          <strong>{isSidecarRecording ? "Recording" : "Idle"}</strong>
        </div>
        <div>
          <span>Messages</span>
          <strong>
            {snapshot ? `${snapshot.userMessageCount}/${snapshot.assistantMessageCount}` : "-"}
          </strong>
        </div>
      </div>

      <div className="button-grid">
        <button type="button" onClick={onForceStart} disabled={busy || canStop}>
          <Mic size={16} />
          <span>Force Start</span>
        </button>
        <button type="button" onClick={onForceStop} disabled={busy || !canStop}>
          <Square size={16} />
          <span>Force Stop</span>
        </button>
        <button type="button" onClick={onRetryTranscript} disabled={busy || !canRetry}>
          <RefreshCw size={16} />
          <span>Transcript</span>
        </button>
        <button type="button" onClick={onRetryFeedback} disabled={busy || !canRetry}>
          <RefreshCw size={16} />
          <span>Feedback</span>
        </button>
        <button type="button" onClick={onSave} disabled={busy || !canSave}>
          <Save size={16} />
          <span>Save</span>
        </button>
        <button type="button" onClick={onDiscardDraft} disabled={busy || canStop}>
          <Trash2 size={16} />
          <span>Discard</span>
        </button>
      </div>
    </section>
  );
}

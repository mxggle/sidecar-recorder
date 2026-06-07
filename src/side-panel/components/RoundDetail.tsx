import { Download } from "lucide-react";
import { AudioPlayer } from "./AudioPlayer";
import { formatDuration } from "../../core/format";
import { buildRoundMarkdown } from "../../core/local-backup";
import type { DraftRound, PracticeRound, RecorderResult } from "../../core/types";

type RoundDetailProps = {
  title: string;
  draft?: DraftRound | null;
  round?: PracticeRound;
  onTranscriptChange?: (value: string) => void;
  onFeedbackChange?: (value: string) => void;
};

export function RoundDetail({
  title,
  draft,
  round,
  onTranscriptChange,
  onFeedbackChange,
}: RoundDetailProps) {
  const audio = resolveAudio(draft, round);
  const transcript = draft?.transcript ?? round?.transcript ?? "";
  const feedback = draft?.feedback ?? round?.feedback ?? "";
  const editable = Boolean(draft);

  return (
    <section className="detail-section" aria-label={title}>
      <div className="section-title-row">
        <h2>{title}</h2>
        {round ? <ExportButtons round={round} /> : null}
      </div>

      <div className="duration-row">
        <span>Duration</span>
        <strong>{formatDuration(audio?.durationMs)}</strong>
      </div>

      <AudioPlayer blob={audio?.blob} />

      <label className="field">
        <span>Transcript</span>
        <textarea
          value={transcript}
          onChange={(event) => onTranscriptChange?.(event.target.value)}
          readOnly={!editable}
          placeholder="Waiting for the latest user message"
        />
      </label>

      <label className="field">
        <span>Feedback</span>
        <textarea
          value={feedback}
          onChange={(event) => onFeedbackChange?.(event.target.value)}
          readOnly={!editable}
          placeholder="Waiting for the latest assistant message"
        />
      </label>
    </section>
  );
}

function resolveAudio(
  draft?: DraftRound | null,
  round?: PracticeRound,
): RecorderResult | undefined {
  if (draft?.audio) {
    return draft.audio;
  }

  if (!round) {
    return undefined;
  }

  return {
    blob: round.audioBlob,
    mimeType: round.audioMimeType,
    durationMs: round.audioDurationMs || 0,
  };
}

function ExportButtons({ round }: { round: PracticeRound }) {
  const exportMarkdown = () => {
    downloadBlob(
      new Blob([buildRoundMarkdown(round)], { type: "text/markdown;charset=utf-8" }),
      `round-${round.roundIndex}.md`,
    );
  };

  const exportAudio = () => {
    const extension = round.audioMimeType.includes("mp4") ? "m4a" : "webm";
    downloadBlob(round.audioBlob, `round-${round.roundIndex}.${extension}`);
  };

  return (
    <div className="export-actions">
      <button type="button" title="Export markdown" onClick={exportMarkdown}>
        <Download size={15} />
        <span>MD</span>
      </button>
      <button type="button" title="Export audio" onClick={exportAudio}>
        <Download size={15} />
        <span>Audio</span>
      </button>
    </div>
  );
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

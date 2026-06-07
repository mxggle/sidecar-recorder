import { Trash2 } from "lucide-react";
import { formatDateTime, formatDuration } from "../../core/format";
import type { PracticeRound } from "../../core/types";

type RoundListProps = {
  rounds: PracticeRound[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
};

export function RoundList({
  rounds,
  selectedId,
  onSelect,
  onDelete,
}: RoundListProps) {
  return (
    <section className="history-section" aria-label="Round history">
      <div className="section-title-row">
        <h2>Round History</h2>
        <span>{rounds.length}</span>
      </div>

      {rounds.length === 0 ? (
        <div className="empty-list">No saved rounds</div>
      ) : (
        <div className="round-list">
          {rounds.map((round) => (
            <article
              key={round.id}
              className={`round-item ${selectedId === round.id ? "selected" : ""}`}
            >
              <button type="button" onClick={() => onSelect(round.id)}>
                <strong>Round {round.roundIndex}</strong>
                <span>{formatDateTime(round.createdAt)}</span>
                <small>{formatDuration(round.audioDurationMs)}</small>
              </button>
              <button
                type="button"
                className="icon-danger"
                title="Delete round"
                onClick={() => onDelete(round.id)}
              >
                <Trash2 size={15} />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

import { FolderCheck, FolderOpen, Link2Off, RefreshCw } from "lucide-react";
import type { LocalBackupStatus } from "../../core/local-backup";

type LocalBackupPanelProps = {
  status: LocalBackupStatus;
  supported: boolean;
  busy: boolean;
  onBind: () => void;
  onReconnect: () => void;
  onDisable: () => void;
};

export function LocalBackupPanel({
  status,
  supported,
  busy,
  onBind,
  onReconnect,
  onDisable,
}: LocalBackupPanelProps) {
  const label = resolveStatusLabel(status, supported);

  return (
    <section className="backup-band" aria-label="Local backup">
      <div className="backup-status">
        <FolderCheck size={18} />
        <div>
          <strong>{label.title}</strong>
          <span>{label.description}</span>
        </div>
      </div>

      <div className="backup-actions">
        {status.enabled && !status.writable ? (
          <button type="button" onClick={onReconnect} disabled={busy || !supported}>
            <RefreshCw size={15} />
            <span>Reconnect</span>
          </button>
        ) : null}
        <button type="button" onClick={onBind} disabled={busy || !supported}>
          <FolderOpen size={15} />
          <span>{status.enabled ? "Change" : "Bind Folder"}</span>
        </button>
        {status.enabled ? (
          <button type="button" onClick={onDisable} disabled={busy}>
            <Link2Off size={15} />
            <span>Disable</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}

function resolveStatusLabel(
  status: LocalBackupStatus,
  supported: boolean,
): { title: string; description: string } {
  if (!supported) {
    return {
      title: "Local backup unavailable",
      description: "Use a Chromium browser with folder access support.",
    };
  }

  if (!status.enabled) {
    return {
      title: "Local backup is off",
      description: "Bind a folder to auto-save audio, transcript, and metadata.",
    };
  }

  if (!status.writable) {
    return {
      title: "Local backup needs access",
      description: `${status.directoryName || "Selected folder"} is remembered but not writable.`,
    };
  }

  return {
    title: "Local backup is on",
    description: `Saving into ${status.directoryName || "selected folder"}.`,
  };
}

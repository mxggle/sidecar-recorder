import { deleteSetting, getSetting, setSetting } from "./storage";
import { formatDuration } from "./format";
import type { PracticeRound } from "./types";

const BACKUP_SETTING_KEY = "localBackup";

export type LocalBackupSettings = {
  directoryHandle: FileSystemDirectoryHandle;
  directoryName: string;
  updatedAt: number;
};

export type LocalBackupStatus = {
  enabled: boolean;
  directoryName?: string;
  writable: boolean;
};

export function isLocalBackupSupported(): boolean {
  return "showDirectoryPicker" in window;
}

export async function getLocalBackupSettings(): Promise<
  LocalBackupSettings | undefined
> {
  return getSetting<LocalBackupSettings>(BACKUP_SETTING_KEY);
}

export async function getLocalBackupStatus(): Promise<LocalBackupStatus> {
  const settings = await getLocalBackupSettings();

  if (!settings) {
    return { enabled: false, writable: false };
  }

  return {
    enabled: true,
    directoryName: settings.directoryName,
    writable: await hasWritePermission(settings.directoryHandle),
  };
}

export async function bindLocalBackupDirectory(): Promise<LocalBackupSettings> {
  if (!isLocalBackupSupported()) {
    throw new Error("Local folder backup is not available in this browser.");
  }

  const directoryHandle = await window.showDirectoryPicker({
    id: "sidecar-recorder-backup",
    mode: "readwrite",
    startIn: "documents",
  });

  const settings: LocalBackupSettings = {
    directoryHandle,
    directoryName: directoryHandle.name,
    updatedAt: Date.now(),
  };

  await setSetting(BACKUP_SETTING_KEY, settings);
  return settings;
}

export async function clearLocalBackupDirectory(): Promise<void> {
  await deleteSetting(BACKUP_SETTING_KEY);
}

export async function requestLocalBackupPermission(): Promise<boolean> {
  const settings = await getLocalBackupSettings();

  if (!settings) {
    return false;
  }

  return ensureWritePermission(settings.directoryHandle);
}

export async function saveRoundToLocalBackup(
  round: PracticeRound,
): Promise<boolean> {
  const settings = await getLocalBackupSettings();

  if (!settings) {
    return false;
  }

  const canWrite = await hasWritePermission(settings.directoryHandle);

  if (!canWrite) {
    throw new Error("Local backup folder needs permission again.");
  }

  await writeRoundFiles(settings.directoryHandle, round);
  return true;
}

export function buildRoundMarkdown(round: PracticeRound): string {
  return [
    `# Round ${round.roundIndex}`,
    "",
    `- Created: ${new Date(round.createdAt).toISOString()}`,
    `- Conversation: ${round.conversationUrl || "Unknown"}`,
    `- Duration: ${formatDuration(round.audioDurationMs)}`,
    `- Status: ${round.status}`,
    "",
    "## Transcript",
    "",
    round.transcript || "_No transcript captured._",
    "",
    "## Feedback",
    "",
    round.feedback || "_No feedback captured._",
    "",
  ].join("\n");
}

async function writeRoundFiles(
  rootHandle: FileSystemDirectoryHandle,
  round: PracticeRound,
): Promise<void> {
  const backupRoot = await rootHandle.getDirectoryHandle("sidecar-recorder", {
    create: true,
  });
  const roundDirectory = await backupRoot.getDirectoryHandle(
    getRoundDirectoryName(round),
    { create: true },
  );
  const audioExtension = getAudioExtension(round.audioMimeType);

  await writeFile(
    roundDirectory,
    "transcript.md",
    new Blob([buildRoundMarkdown(round)], {
      type: "text/markdown;charset=utf-8",
    }),
  );
  await writeFile(
    roundDirectory,
    `audio.${audioExtension}`,
    new Blob([round.audioBlob], { type: round.audioMimeType }),
  );
  await writeFile(
    roundDirectory,
    "metadata.json",
    new Blob([JSON.stringify(buildRoundMetadata(round), null, 2)], {
      type: "application/json;charset=utf-8",
    }),
  );
}

async function writeFile(
  directoryHandle: FileSystemDirectoryHandle,
  filename: string,
  blob: Blob,
): Promise<void> {
  const fileHandle = await directoryHandle.getFileHandle(filename, {
    create: true,
  });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
}

async function hasWritePermission(
  directoryHandle: FileSystemDirectoryHandle,
): Promise<boolean> {
  const permission = await directoryHandle.queryPermission({
    mode: "readwrite",
  });
  return permission === "granted";
}

async function ensureWritePermission(
  directoryHandle: FileSystemDirectoryHandle,
): Promise<boolean> {
  if (await hasWritePermission(directoryHandle)) {
    return true;
  }

  const permission = await directoryHandle.requestPermission({
    mode: "readwrite",
  });
  return permission === "granted";
}

function getRoundDirectoryName(round: PracticeRound): string {
  const createdAt = new Date(round.createdAt)
    .toISOString()
    .replace(/[:.]/g, "-");
  const idSuffix = round.id.slice(0, 8);
  return sanitizeFileName(
    `${createdAt}_round-${String(round.roundIndex).padStart(3, "0")}_${idSuffix}`,
  );
}

function getAudioExtension(mimeType: string): string {
  if (mimeType.includes("mp4")) {
    return "m4a";
  }

  if (mimeType.includes("ogg")) {
    return "ogg";
  }

  return "webm";
}

function buildRoundMetadata(round: PracticeRound): Record<string, unknown> {
  return {
    id: round.id,
    conversationUrl: round.conversationUrl,
    conversationTitle: round.conversationTitle,
    roundIndex: round.roundIndex,
    audioMimeType: round.audioMimeType,
    audioDurationMs: round.audioDurationMs,
    source: round.source,
    status: round.status,
    createdAt: new Date(round.createdAt).toISOString(),
    updatedAt: new Date(round.updatedAt).toISOString(),
  };
}

function sanitizeFileName(filename: string): string {
  return filename.replace(/[<>:"/\\|?*]/g, "-").replace(/\s+/g, " ").trim();
}

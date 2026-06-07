import type { RecorderResult } from "./types";

export async function getMicrophonePermissionState(): Promise<
  PermissionState | "unsupported"
> {
  if (!navigator.permissions?.query) {
    return "unsupported";
  }

  try {
    const status = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });

    return status.state;
  } catch {
    return "unsupported";
  }
}

export function getMicrophoneErrorMessage(cause: unknown): string {
  const name = cause instanceof Error ? cause.name : "";
  const message = cause instanceof Error ? cause.message : "";
  const details = `${name} ${message}`.trim();

  if (!navigator.mediaDevices?.getUserMedia) {
    return "Microphone recording is not available in this browser context. Open the extension side panel in Chrome and try again.";
  }

  if (/dismiss/i.test(details)) {
    return "Chrome dismissed the microphone permission prompt. Turn Auto Mode on again and choose Allow when Chrome asks for microphone access.";
  }

  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Microphone access is blocked. Allow microphone access for this extension in Chrome, then turn Auto Mode on again.";
  }

  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone was found. Connect or enable a microphone, then try again.";
  }

  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Chrome could not read from the microphone. Close other apps using the mic, then try again.";
  }

  if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") {
    return "The selected microphone does not support the requested recording settings.";
  }

  return message || "Unable to start microphone recording.";
}

export class RoundRecorder {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;

  get isRecording() {
    return this.recorder?.state === "recording";
  }

  async requestPermission(): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
  }

  async start(): Promise<void> {
    if (this.isRecording) {
      return;
    }

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.startedAt = Date.now();

    const mimeType = this.getSupportedMimeType();
    this.recorder = new MediaRecorder(
      this.stream,
      mimeType ? { mimeType } : undefined,
    );

    this.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.recorder.start();
  }

  stop(): Promise<RecorderResult> {
    return new Promise((resolve, reject) => {
      if (!this.recorder || this.recorder.state === "inactive") {
        reject(new Error("Recorder is not started"));
        return;
      }

      const recorder = this.recorder;

      recorder.onerror = () => {
        this.release();
        reject(new Error("Recording failed"));
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(this.chunks, { type: mimeType });
        const durationMs = Date.now() - this.startedAt;

        this.release();
        resolve({ blob, mimeType, durationMs });
      };

      recorder.stop();
    });
  }

  cancel(): void {
    if (this.recorder && this.recorder.state !== "inactive") {
      this.recorder.stop();
    }

    this.release();
  }

  private release(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.recorder = null;
    this.stream = null;
    this.chunks = [];
    this.startedAt = 0;
  }

  private getSupportedMimeType(): string {
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
    return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
  }
}

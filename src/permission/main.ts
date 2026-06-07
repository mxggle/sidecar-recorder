import {
  getMicrophoneErrorMessage,
  getMicrophonePermissionState,
} from "../core/recorder";
import type { PermissionMessage } from "../core/message";

const requestButton = document.getElementById(
  "request",
) as HTMLButtonElement | null;
const statusElement = document.getElementById("status");

function setStatus(message: string): void {
  if (statusElement) {
    statusElement.textContent = message;
  }
}

async function closeWhenGranted(): Promise<boolean> {
  const permissionState = await getMicrophonePermissionState();

  if (permissionState !== "granted") {
    return false;
  }

  setStatus("Microphone access is allowed. Returning to the side panel...");
  chrome.runtime.sendMessage({
    type: "permission:microphoneGranted",
  } satisfies PermissionMessage);
  window.setTimeout(() => window.close(), 700);
  return true;
}

async function requestMicrophone(): Promise<void> {
  requestButton?.setAttribute("disabled", "true");
  setStatus("Waiting for Chrome microphone permission...");

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    await closeWhenGranted();
  } catch (cause) {
    setStatus(getMicrophoneErrorMessage(cause));
  } finally {
    requestButton?.removeAttribute("disabled");
  }
}

requestButton?.addEventListener("click", () => {
  void requestMicrophone();
});

closeWhenGranted().then((granted) => {
  if (!granted) {
    void requestMicrophone();
  }
});

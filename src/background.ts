import {
  SIDE_PANEL_PORT,
  type BackgroundToSidePanelMessage,
  type ContentMessage,
  type RuntimeMessage,
} from "./core/message";
import type { ChatGptSnapshot } from "./core/types";

const latestSnapshotsByTab = new Map<number, ChatGptSnapshot>();
const sidePanelPorts = new Set<chrome.runtime.Port>();

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    ?.setPanelBehavior?.({ openPanelOnActionClick: true })
    .catch(() => undefined);
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== SIDE_PANEL_PORT) {
    return;
  }

  sidePanelPorts.add(port);
  port.onDisconnect.addListener(() => {
    sidePanelPorts.delete(port);
    if (sidePanelPorts.size === 0) {
      setRecordingBadge(false, "idle");
    }
  });
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender, sendResponse) => {
  if (message.type === "content:snapshot") {
    const tabId = sender.tab?.id;
    const snapshot = {
      ...message.snapshot,
      tabId,
    };

    if (typeof tabId === "number") {
      latestSnapshotsByTab.set(tabId, snapshot);
    }

    broadcastSnapshot(snapshot);
    return;
  }

  if (message.type === "sidepanel:getActiveSnapshot") {
    getActiveTabSnapshot()
      .then((snapshot) => sendResponse(snapshot))
      .catch(() => sendResponse(undefined));
    return true;
  }

  if (message.type === "sidepanel:recorderState") {
    setRecordingBadge(message.isRecording, message.state);
    return;
  }
});

function broadcastSnapshot(snapshot: ChatGptSnapshot): void {
  const message: BackgroundToSidePanelMessage = {
    type: "background:snapshot",
    snapshot,
  };

  for (const port of sidePanelPorts) {
    port.postMessage(message);
  }
}

async function getActiveTabSnapshot(): Promise<ChatGptSnapshot | undefined> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs.find((candidate) => candidate.id && candidate.url);

  if (!tab?.id) {
    return undefined;
  }

  const cached = latestSnapshotsByTab.get(tab.id);
  if (cached && Date.now() - cached.capturedAt < 2000) {
    return cached;
  }

  const snapshot = await chrome.tabs.sendMessage(
    tab.id,
    { type: "content:getSnapshot" } satisfies ContentMessage,
  );

  if (snapshot) {
    latestSnapshotsByTab.set(tab.id, { ...snapshot, tabId: tab.id });
  }

  return snapshot;
}

function setRecordingBadge(isRecording: boolean, state: string): void {
  chrome.action.setBadgeText({ text: isRecording ? "REC" : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#b73535" });
  chrome.action.setTitle({
    title: isRecording
      ? "Sidecar Recorder is recording"
      : `Open ChatGPT Sidecar Recorder (${state.replace("_", " ")})`,
  });
}

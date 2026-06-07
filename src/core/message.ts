import type { ChatGptSnapshot } from "./types";

export type ContentMessage =
  | {
      type: "content:snapshot";
      snapshot: ChatGptSnapshot;
    }
  | {
      type: "content:getSnapshot";
    };

export type SidePanelMessage =
  | {
      type: "sidepanel:getActiveSnapshot";
    }
  | {
      type: "sidepanel:open";
    }
  | {
      type: "sidepanel:recorderState";
      isRecording: boolean;
      state: string;
    };

export type PermissionMessage = {
  type: "permission:microphoneGranted";
};

export type BackgroundToSidePanelMessage = {
  type: "background:snapshot";
  snapshot: ChatGptSnapshot;
};

export type RuntimeMessage = ContentMessage | SidePanelMessage | PermissionMessage;

export const SIDE_PANEL_PORT = "side-panel";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ASSISTANT_STABLE_MS,
  RECORDING_STOP_DEBOUNCE_MS,
  buildPracticeRound,
  createDraftRound,
  hasNewAssistantMessage,
  hasNewUserMessage,
  resolveUserTranscript,
} from "../core/auto-state-machine";
import {
  SIDE_PANEL_PORT,
  type BackgroundToSidePanelMessage,
  type RuntimeMessage,
} from "../core/message";
import {
  RoundRecorder,
  getMicrophoneErrorMessage,
  getMicrophonePermissionState,
} from "../core/recorder";
import {
  bindLocalBackupDirectory,
  clearLocalBackupDirectory,
  getLocalBackupStatus,
  isLocalBackupSupported,
  requestLocalBackupPermission,
  saveRoundToLocalBackup,
  type LocalBackupStatus,
} from "../core/local-backup";
import {
  deleteRound,
  getRounds,
  saveRound as persistRound,
} from "../core/storage";
import type {
  AutoRecorderState,
  ChatGptSnapshot,
  DraftRound,
  PracticeRound,
} from "../core/types";
import { AutoModePanel } from "./components/AutoModePanel";
import { LocalBackupPanel } from "./components/LocalBackupPanel";
import { RoundDetail } from "./components/RoundDetail";
import { RoundList } from "./components/RoundList";

const LOCAL_BACKUP_UNBOUND: LocalBackupStatus = {
  enabled: false,
  writable: false,
};

export function App() {
  const recorderRef = useRef(new RoundRecorder());
  const snapshotRef = useRef<ChatGptSnapshot | undefined>(undefined);
  const draftRef = useRef<DraftRound | null>(null);
  const stateRef = useRef<AutoRecorderState>("idle");
  const busyRef = useRef(false);
  const roundsRef = useRef<PracticeRound[]>([]);
  const stopTimerRef = useRef<number | undefined>(undefined);
  const feedbackTimerRef = useRef<number | undefined>(undefined);
  const idleTimerRef = useRef<number | undefined>(undefined);
  const permissionTimerRef = useRef<number | undefined>(undefined);

  const [autoMode, setAutoMode] = useState(false);
  const [machineState, setMachineState] =
    useState<AutoRecorderState>("idle");
  const [snapshot, setSnapshot] = useState<ChatGptSnapshot>();
  const [draft, setDraft] = useState<DraftRound | null>(null);
  const [rounds, setRounds] = useState<PracticeRound[]>([]);
  const [selectedRoundId, setSelectedRoundId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [localBackupStatus, setLocalBackupStatus] =
    useState<LocalBackupStatus>(LOCAL_BACKUP_UNBOUND);
  const [error, setError] = useState("");

  const localBackupSupported = useMemo(() => isLocalBackupSupported(), []);

  const setStateValue = useCallback((next: AutoRecorderState) => {
    stateRef.current = next;
    setMachineState(next);
  }, []);

  const setBusyValue = useCallback((next: boolean) => {
    busyRef.current = next;
    setBusy(next);
  }, []);

  const setDraftValue = useCallback((next: DraftRound | null) => {
    draftRef.current = next;
    setDraft(next);
  }, []);

  const setSnapshotValue = useCallback((next?: ChatGptSnapshot) => {
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  const publishRecorderState = useCallback((isRecording: boolean, state: string) => {
    try {
      chrome.runtime.sendMessage({
        type: "sidepanel:recorderState",
        isRecording,
        state,
      } satisfies RuntimeMessage);
    } catch {
      // The extension context may already be unloading.
    }
  }, []);

  const refreshRounds = useCallback(async () => {
    const nextRounds = await getRounds();
    roundsRef.current = nextRounds;
    setRounds(nextRounds);
  }, []);

  const refreshLocalBackupStatus = useCallback(async () => {
    setLocalBackupStatus(await getLocalBackupStatus());
  }, []);

  const requestActiveSnapshot = useCallback(() => {
    return new Promise<ChatGptSnapshot | undefined>((resolve) => {
      chrome.runtime.sendMessage(
        { type: "sidepanel:getActiveSnapshot" },
        (response?: ChatGptSnapshot) => {
          if (chrome.runtime.lastError) {
            resolve(undefined);
            return;
          }

          if (response) {
            setSnapshotValue(response);
          }

          resolve(response);
        },
      );
    });
  }, [setSnapshotValue]);

  const saveDraft = useCallback(
    async (draftToSave = draftRef.current) => {
      if (!draftToSave?.audio) {
        setError("No audio captured yet.");
        return;
      }

      const existing = roundsRef.current.find(
        (round) => round.id === draftToSave.id,
      );
      const round = buildPracticeRound({
        draft: draftToSave,
        audio: draftToSave.audio,
        snapshot: snapshotRef.current,
        roundIndex: existing?.roundIndex || roundsRef.current.length + 1,
      });

      let localBackupFailed = false;
      await persistRound(round);
      try {
        await saveRoundToLocalBackup(round);
      } catch (cause) {
        localBackupFailed = true;
        setError(
          `Saved in extension, but local backup failed: ${
            cause instanceof Error ? cause.message : "Unable to write files."
          }`,
        );
      }
      await refreshRounds();
      await refreshLocalBackupStatus();
      setSelectedRoundId(round.id);
      if (!localBackupFailed) {
        setError("");
      }
    },
    [refreshLocalBackupStatus, refreshRounds],
  );

  const bindLocalBackup = useCallback(async () => {
    setBackupBusy(true);
    setError("");

    try {
      await bindLocalBackupDirectory();

      for (const round of roundsRef.current) {
        await saveRoundToLocalBackup(round);
      }

      await refreshLocalBackupStatus();
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        return;
      }

      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to bind local backup folder.",
      );
    } finally {
      setBackupBusy(false);
    }
  }, [refreshLocalBackupStatus]);

  const reconnectLocalBackup = useCallback(async () => {
    setBackupBusy(true);
    setError("");

    try {
      const granted = await requestLocalBackupPermission();

      if (!granted) {
        setError("Local backup folder permission was not granted.");
      }

      await refreshLocalBackupStatus();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to reconnect local backup folder.",
      );
    } finally {
      setBackupBusy(false);
    }
  }, [refreshLocalBackupStatus]);

  const disableLocalBackup = useCallback(async () => {
    setBackupBusy(true);
    setError("");

    try {
      await clearLocalBackupDirectory();
      await refreshLocalBackupStatus();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to disable local backup.",
      );
    } finally {
      setBackupBusy(false);
    }
  }, [refreshLocalBackupStatus]);

  const captureTranscript = useCallback((allowFallback = false) => {
    const currentDraft = draftRef.current;
    const currentSnapshot = snapshotRef.current;

    if (!currentDraft) {
      return false;
    }

    const transcript = resolveUserTranscript(
      currentDraft.baseline,
      currentSnapshot,
      allowFallback,
    );

    if (!transcript) {
      if (allowFallback) {
        setError(
          "No transcript found yet. Send the ChatGPT message or wait for voice transcription to appear in the input.",
        );
      }

      return false;
    }

    if (
      !allowFallback &&
      !hasNewUserMessage(currentDraft.baseline, currentSnapshot)
    ) {
      return false;
    }

    const nextDraft: DraftRound = {
      ...currentDraft,
      transcript,
      status: "transcript_captured",
    };

    setDraftValue(nextDraft);
    setStateValue("waiting_feedback");
    setError("");
    return true;
  }, [setDraftValue, setStateValue]);

  const captureFeedback = useCallback(
    async (feedbackText?: string, allowFallback = false) => {
      const currentDraft = draftRef.current;
      const currentSnapshot = snapshotRef.current;
      const resolvedFeedback = (
        feedbackText ||
        currentSnapshot?.latestAssistantText ||
        ""
      ).trim();

      if (!currentDraft || !resolvedFeedback) {
        setError("No assistant feedback found on the current ChatGPT page.");
        return false;
      }

      if (
        !allowFallback &&
        !hasNewAssistantMessage(currentDraft.baseline, currentSnapshot)
      ) {
        return false;
      }

      const nextDraft: DraftRound = {
        ...currentDraft,
        feedback: resolvedFeedback,
        status: "completed",
      };

      setDraftValue(nextDraft);
      setStateValue("completed");
      setError("");
      await saveDraft(nextDraft);

      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = window.setTimeout(() => {
        if (stateRef.current === "completed") {
          setStateValue("idle");
        }
      }, 1200);

      return true;
    },
    [saveDraft, setDraftValue, setStateValue],
  );

  const startRound = useCallback(
    async (seedSnapshot?: ChatGptSnapshot) => {
      if (busyRef.current || stateRef.current === "recording") {
        return;
      }

      setBusyValue(true);
      setError("");

      try {
        const currentSnapshot = seedSnapshot || (await requestActiveSnapshot());
        const nextDraft = createDraftRound(currentSnapshot);

        await recorderRef.current.start();
        setDraftValue(nextDraft);
        setStateValue("recording");
      } catch (cause) {
        setStateValue("error");
        setError(getMicrophoneErrorMessage(cause));
      } finally {
        setBusyValue(false);
      }
    },
    [requestActiveSnapshot, setBusyValue, setDraftValue, setStateValue],
  );

  const stopRound = useCallback(async () => {
    if (busyRef.current || stateRef.current !== "recording") {
      return;
    }

    window.clearTimeout(stopTimerRef.current);
    setBusyValue(true);
    setError("");

    try {
      const audio = await recorderRef.current.stop();
      const currentDraft = draftRef.current || createDraftRound(snapshotRef.current);
      const nextDraft: DraftRound = {
        ...currentDraft,
        audio,
        status: "recorded",
      };

      setDraftValue(nextDraft);
      setStateValue("waiting_transcript");
      captureTranscript(false);
    } catch (cause) {
      setStateValue("error");
      setError(
        cause instanceof Error ? cause.message : "Unable to stop recording.",
      );
    } finally {
      setBusyValue(false);
    }
  }, [captureTranscript, setBusyValue, setDraftValue, setStateValue]);

  const discardDraft = useCallback(() => {
    window.clearTimeout(stopTimerRef.current);
    window.clearTimeout(feedbackTimerRef.current);
    window.clearTimeout(idleTimerRef.current);
    window.clearInterval(permissionTimerRef.current);
    recorderRef.current.cancel();
    setDraftValue(null);
    setStateValue("idle");
    setError("");
  }, [setDraftValue, setStateValue]);

  const openMicrophonePermissionTab = useCallback(() => {
    chrome.tabs.create({
      url: chrome.runtime.getURL("permission/index.html"),
      active: true,
    });
  }, []);

  const waitForMicrophonePermission = useCallback(() => {
    window.clearInterval(permissionTimerRef.current);

    permissionTimerRef.current = window.setInterval(async () => {
      const permissionState = await getMicrophonePermissionState();

      if (permissionState !== "granted") {
        return;
      }

      window.clearInterval(permissionTimerRef.current);
      setAutoMode(true);
      setStateValue("idle");
      setError("");
    }, 500);
  }, [setStateValue]);

  const toggleAutoMode = useCallback(
    async (enabled: boolean) => {
      if (!enabled) {
        window.clearInterval(permissionTimerRef.current);
        setAutoMode(false);
        setError("");
        return;
      }

      setBusyValue(true);
      setError("");

      try {
        const permissionState = await getMicrophonePermissionState();

        if (permissionState !== "granted") {
          openMicrophonePermissionTab();
          waitForMicrophonePermission();
          setStateValue("idle");
          setError(
            "A microphone permission tab opened. Choose Allow there, then return to this side panel.",
          );
          return;
        }

        await recorderRef.current.requestPermission();
        setAutoMode(true);
      } catch (cause) {
        setAutoMode(false);
        setStateValue("idle");
        setError(getMicrophoneErrorMessage(cause));
      } finally {
        setBusyValue(false);
      }
    },
    [
      openMicrophonePermissionTab,
      setBusyValue,
      setStateValue,
      waitForMicrophonePermission,
    ],
  );

  useEffect(() => {
    refreshRounds().catch((cause) => {
      setError(cause instanceof Error ? cause.message : "Unable to load rounds.");
    });
  }, [refreshRounds]);

  useEffect(() => {
    refreshLocalBackupStatus().catch((cause) => {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load local backup settings.",
      );
    });
  }, [refreshLocalBackupStatus]);

  useEffect(() => {
    return () => {
      window.clearInterval(permissionTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const listener = (message: RuntimeMessage) => {
      if (message.type !== "permission:microphoneGranted") {
        return;
      }

      window.clearInterval(permissionTimerRef.current);
      setAutoMode(true);
      setStateValue("idle");
      setError("");
    };

    chrome.runtime.onMessage.addListener(listener);

    return () => {
      chrome.runtime.onMessage.removeListener(listener);
    };
  }, [setStateValue]);

  useEffect(() => {
    publishRecorderState(machineState === "recording", machineState);
  }, [machineState, publishRecorderState]);

  useEffect(() => {
    return () => {
      publishRecorderState(false, "idle");
    };
  }, [publishRecorderState]);

  useEffect(() => {
    const port = chrome.runtime.connect({ name: SIDE_PANEL_PORT });

    port.onMessage.addListener((message: BackgroundToSidePanelMessage) => {
      if (message.type === "background:snapshot") {
        setSnapshotValue(message.snapshot);
      }
    });

    requestActiveSnapshot();

    return () => {
      port.disconnect();
    };
  }, [requestActiveSnapshot, setSnapshotValue]);

  useEffect(() => {
    if (autoMode) {
      requestActiveSnapshot();
    }
  }, [autoMode, requestActiveSnapshot]);

  useEffect(() => {
    if (!autoMode || !snapshot || busy) {
      return;
    }

    if (snapshot.isRecording) {
      window.clearTimeout(stopTimerRef.current);

      if (stateRef.current === "idle") {
        startRound(snapshot);
      }

      return;
    }

    if (stateRef.current === "recording") {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = window.setTimeout(() => {
        stopRound();
      }, RECORDING_STOP_DEBOUNCE_MS);
    }
  }, [autoMode, busy, snapshot, startRound, stopRound]);

  useEffect(() => {
    if (machineState === "waiting_transcript") {
      captureTranscript(false);
    }
  }, [captureTranscript, machineState, snapshot]);

  useEffect(() => {
    if (
      machineState !== "waiting_feedback" ||
      !draft ||
      !snapshot ||
      !hasNewAssistantMessage(draft.baseline, snapshot)
    ) {
      return;
    }

    const feedbackText = snapshot.latestAssistantText;
    window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      captureFeedback(feedbackText, false);
    }, ASSISTANT_STABLE_MS);

    return () => {
      window.clearTimeout(feedbackTimerRef.current);
    };
  }, [captureFeedback, draft, machineState, snapshot]);

  const selectedRound = useMemo(
    () => rounds.find((round) => round.id === selectedRoundId),
    [rounds, selectedRoundId],
  );

  const deleteSavedRound = useCallback(
    async (id: string) => {
      await deleteRound(id);
      if (selectedRoundId === id) {
        setSelectedRoundId(undefined);
      }
      await refreshRounds();
    },
    [refreshRounds, selectedRoundId],
  );

  const canStop = machineState === "recording";
  const canRetry = Boolean(draft) && machineState !== "recording";
  const canSave = Boolean(draft?.audio);

  return (
    <main className="app-shell">
      <header className="app-header">
        <h1>Sidecar Recorder</h1>
        <p>{snapshot?.title || "Open ChatGPT to begin"}</p>
      </header>

      <AutoModePanel
        autoMode={autoMode}
        state={machineState}
        snapshot={snapshot}
        busy={busy}
        canStop={canStop}
        canRetry={canRetry}
        canSave={canSave}
        onToggleAutoMode={toggleAutoMode}
        onForceStart={() => startRound()}
        onForceStop={stopRound}
        onRetryTranscript={() => captureTranscript(true)}
        onRetryFeedback={() => captureFeedback(undefined, true)}
        onSave={() => saveDraft()}
        onDiscardDraft={discardDraft}
      />

      <LocalBackupPanel
        status={localBackupStatus}
        supported={localBackupSupported}
        busy={backupBusy}
        onBind={bindLocalBackup}
        onReconnect={reconnectLocalBackup}
        onDisable={disableLocalBackup}
      />

      {error ? <div className="error-banner">{error}</div> : null}

      {draft ? (
        <RoundDetail
          title="Current Round"
          draft={draft}
          onTranscriptChange={(value) =>
            setDraftValue({ ...draft, transcript: value })
          }
          onFeedbackChange={(value) =>
            setDraftValue({ ...draft, feedback: value })
          }
        />
      ) : (
        <section className="empty-current">
          <h2>Current Round</h2>
          <p>Waiting for ChatGPT voice input.</p>
        </section>
      )}

      <RoundList
        rounds={rounds}
        selectedId={selectedRoundId}
        onSelect={setSelectedRoundId}
        onDelete={deleteSavedRound}
      />

      {selectedRound ? (
        <RoundDetail title="Saved Round" round={selectedRound} />
      ) : null}
    </main>
  );
}

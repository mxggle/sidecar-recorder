import type { PracticeRound } from "./types";

const DB_NAME = "chatgpt-sidecar-recorder";
const DB_VERSION = 2;
const ROUNDS_STORE = "rounds";
const SETTINGS_STORE = "settings";
const SESSIONS_STORE = "sessions";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(ROUNDS_STORE)) {
        const rounds = db.createObjectStore(ROUNDS_STORE, { keyPath: "id" });
        rounds.createIndex("createdAt", "createdAt");
        rounds.createIndex("conversationUrl", "conversationUrl");
      }

      if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
        db.createObjectStore(SESSIONS_STORE, { keyPath: "id" });
      }

      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE, { keyPath: "key" });
      }
    };
  });

  return dbPromise;
}

function promisifyRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

function getStore(
  db: IDBDatabase,
  mode: IDBTransactionMode,
): IDBObjectStore {
  return db.transaction(ROUNDS_STORE, mode).objectStore(ROUNDS_STORE);
}

function getSettingsStore(
  db: IDBDatabase,
  mode: IDBTransactionMode,
): IDBObjectStore {
  return db.transaction(SETTINGS_STORE, mode).objectStore(SETTINGS_STORE);
}

export async function saveRound(round: PracticeRound): Promise<void> {
  const db = await openDatabase();
  await promisifyRequest(getStore(db, "readwrite").put(round));
}

export async function updateRound(
  id: string,
  patch: Partial<PracticeRound>,
): Promise<void> {
  const existing = await getRound(id);
  if (!existing) {
    throw new Error("Round not found");
  }

  await saveRound({
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function getRounds(): Promise<PracticeRound[]> {
  const db = await openDatabase();
  const rounds = await promisifyRequest(getStore(db, "readonly").getAll());
  return rounds.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getRound(
  id: string,
): Promise<PracticeRound | undefined> {
  const db = await openDatabase();
  return promisifyRequest(getStore(db, "readonly").get(id));
}

export async function deleteRound(id: string): Promise<void> {
  const db = await openDatabase();
  await promisifyRequest(getStore(db, "readwrite").delete(id));
}

export async function clearAll(): Promise<void> {
  const db = await openDatabase();
  await promisifyRequest(getStore(db, "readwrite").clear());
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const db = await openDatabase();
  const record = await promisifyRequest(
    getSettingsStore(db, "readonly").get(key),
  );
  return record?.value as T | undefined;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  await promisifyRequest(
    getSettingsStore(db, "readwrite").put({ key, value }),
  );
}

export async function deleteSetting(key: string): Promise<void> {
  const db = await openDatabase();
  await promisifyRequest(getSettingsStore(db, "readwrite").delete(key));
}

import type { Locale, ProgressSnapshot, SyncProfile } from "../domain/types";
import { assertProgressSnapshot, assertSyncProfile } from "../domain/progressSchema";

const DB_NAME = "ham-exam";
const DB_VERSION = 1;
const PROGRESS_STORE = "progress";
const SETTINGS_STORE = "settings";

type StoreName = typeof PROGRESS_STORE | typeof SETTINGS_STORE;

export async function loadProgress(): Promise<ProgressSnapshot | undefined> {
  const value = await getValue<unknown>(PROGRESS_STORE, "current");
  return value ? assertProgressSnapshot(value) : undefined;
}

export async function saveProgress(progress: ProgressSnapshot): Promise<void> {
  await setValue(PROGRESS_STORE, "current", progress);
}

export async function loadSyncProfile(): Promise<SyncProfile | undefined> {
  const value = await getValue<unknown>(SETTINGS_STORE, "syncProfile");
  return value ? assertSyncProfile(value) : undefined;
}

export async function loadLocale(): Promise<Locale | undefined> {
  return getValue<Locale>(SETTINGS_STORE, "locale");
}

export async function saveLocale(locale: Locale): Promise<void> {
  await setValue(SETTINGS_STORE, "locale", locale);
}

export async function saveSyncProfile(profile: SyncProfile): Promise<void> {
  await setValue(SETTINGS_STORE, "syncProfile", profile);
}

export async function clearSyncProfile(): Promise<void> {
  const db = await openDatabase();
  await requestToPromise(db.transaction(SETTINGS_STORE, "readwrite").objectStore(SETTINGS_STORE).delete("syncProfile"));
}

async function getValue<T>(storeName: StoreName, key: string): Promise<T | undefined> {
  const db = await openDatabase();
  return requestToPromise<T | undefined>(db.transaction(storeName).objectStore(storeName).get(key));
}

async function setValue<T>(storeName: StoreName, key: string, value: T): Promise<void> {
  const db = await openDatabase();
  await requestToPromise(db.transaction(storeName, "readwrite").objectStore(storeName).put(value, key));
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
        db.createObjectStore(PROGRESS_STORE);
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE);
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

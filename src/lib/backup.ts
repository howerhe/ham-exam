import type { ProgressSnapshot, SyncProfile } from "../domain/types";
import { assertProgressSnapshot, assertSyncProfile } from "../domain/progressSchema";

export interface BackupPayload {
  format: "ham-exam-backup";
  version: 1;
  exportedAt: string;
  progress: ProgressSnapshot;
  syncProfile?: SyncProfile;
}

export function buildBackup(progress: ProgressSnapshot, syncProfile?: SyncProfile): BackupPayload {
  return {
    format: "ham-exam-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    progress,
    syncProfile
  };
}

export function parseBackup(text: string): BackupPayload {
  const value = JSON.parse(text) as Partial<BackupPayload>;
  if (value.format !== "ham-exam-backup" || value.version !== 1) {
    throw new Error("Unsupported backup file.");
  }
  return {
    format: "ham-exam-backup",
    version: 1,
    exportedAt: typeof value.exportedAt === "string" ? value.exportedAt : new Date().toISOString(),
    progress: assertProgressSnapshot(value.progress),
    syncProfile: value.syncProfile ? assertSyncProfile(value.syncProfile) : undefined
  };
}

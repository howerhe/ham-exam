import type { ProgressSnapshot, SyncProfile } from "../domain/types";
import { assertProgressSnapshot, assertSyncProfile } from "../domain/progressSchema";

const API_BASE = "/api/sync";

export async function createSyncProfile(turnstileToken?: string): Promise<SyncProfile> {
  const response = await postJson<{ profile: SyncProfile }>("/create", { turnstileToken });
  return assertSyncProfile(response.profile);
}

export async function pullSnapshot(profile: SyncProfile): Promise<ProgressSnapshot | undefined> {
  const response = await postJson<{ snapshot?: ProgressSnapshot }>("/pull", {
    profileId: profile.profileId,
    syncSecret: profile.syncSecret
  });
  return response.snapshot ? assertProgressSnapshot(response.snapshot) : undefined;
}

export async function pushSnapshot(profile: SyncProfile, snapshot: ProgressSnapshot): Promise<void> {
  await postJson("/push", {
    profileId: profile.profileId,
    syncSecret: profile.syncSecret,
    snapshot
  });
}

export async function rotateSyncKey(profile: SyncProfile): Promise<SyncProfile> {
  const response = await postJson<{ profile: SyncProfile }>("/rotate", {
    profileId: profile.profileId,
    syncSecret: profile.syncSecret
  });
  return assertSyncProfile(response.profile);
}

export async function deleteSyncProfile(profile: SyncProfile): Promise<void> {
  await postJson("/delete", {
    profileId: profile.profileId,
    syncSecret: profile.syncSecret
  });
}

async function postJson<T = unknown>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Sync request failed with ${response.status}`);
  }

  return (await response.json()) as T;
}

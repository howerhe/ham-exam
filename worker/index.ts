import type { ProgressSnapshot, SyncProfile } from "../src/domain/types";
import { assertProgressSnapshot } from "../src/domain/progressSchema";

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGIN: string;
  TURNSTILE_REQUIRED: string;
  TURNSTILE_SECRET?: string;
}

const MAX_BODY_BYTES = 256 * 1024;
const PROFILE_RETENTION_MONTHS = 18;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return corsResponse(env, null, 204);
    }

    if (request.method !== "POST") {
      return corsResponse(env, { error: "Method not allowed." }, 405);
    }

    const url = new URL(request.url);
    try {
      if (!isAllowedOrigin(request, env)) {
        return corsResponse(env, { error: "Origin is not allowed." }, 403);
      }

      const body = await readJsonBody(request);

      if (url.pathname.endsWith("/api/sync/create")) return createProfile(request, env, body);
      if (url.pathname.endsWith("/api/sync/pull")) return pullSnapshot(env, body);
      if (url.pathname.endsWith("/api/sync/push")) return pushSnapshot(env, body);
      if (url.pathname.endsWith("/api/sync/rotate")) return rotateKey(env, body);
      if (url.pathname.endsWith("/api/sync/delete")) return deleteProfile(env, body);

      return corsResponse(env, { error: "Not found." }, 404);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected error.";
      const status = error instanceof HttpError ? error.status : 400;
      return corsResponse(env, { error: message }, status);
    }
  },

  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - PROFILE_RETENTION_MONTHS);
    await env.DB.prepare("DELETE FROM sync_profiles WHERE last_seen_at < ?")
      .bind(cutoff.toISOString())
      .run();
  }
};

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    throw new HttpError(413, "Request body is too large.");
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    throw new HttpError(413, "Request body is too large.");
  }

  const body = JSON.parse(text) as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error("Request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

async function createProfile(request: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  const clientBucket = await buildClientBucket(request);
  await enforceCreateRateLimit(env, clientBucket);

  if (env.TURNSTILE_REQUIRED === "true") {
    const token = String(body.turnstileToken ?? "");
    const ok = await verifyTurnstile(env, token, request.headers.get("CF-Connecting-IP") ?? undefined);
    if (!ok) return corsResponse(env, { error: "Human verification failed." }, 403);
  }

  const now = new Date().toISOString();
  const profileId = crypto.randomUUID();
  const syncSecret = createSecret();
  const recoveryPhrase = formatRecoveryPhrase(syncSecret);
  const secretHash = await hashSecret(syncSecret);

  await env.DB.prepare(
    "INSERT INTO sync_profiles (id, secret_hash, created_at, last_seen_at, version) VALUES (?, ?, ?, ?, 1)"
  )
    .bind(profileId, secretHash, now, now)
    .run();

  const profile: SyncProfile = { profileId, syncSecret, recoveryPhrase, createdAt: now };
  return corsResponse(env, { profile });
}

async function pullSnapshot(env: Env, body: Record<string, unknown>): Promise<Response> {
  const profileId = requireString(body.profileId, "profileId");
  await authenticate(env, profileId, requireString(body.syncSecret, "syncSecret"));

  const row = await env.DB.prepare("SELECT snapshot_json FROM progress_snapshots WHERE profile_id = ?")
    .bind(profileId)
    .first<{ snapshot_json: string }>();
  await touchProfile(env, profileId);

  return corsResponse(env, { snapshot: row ? assertProgressSnapshot(JSON.parse(row.snapshot_json)) : undefined });
}

async function pushSnapshot(env: Env, body: Record<string, unknown>): Promise<Response> {
  const profileId = requireString(body.profileId, "profileId");
  await authenticate(env, profileId, requireString(body.syncSecret, "syncSecret"));

  const snapshot = assertProgressSnapshot(body.snapshot);
  validateSnapshot(snapshot);

  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO progress_snapshots (profile_id, snapshot_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(profile_id) DO UPDATE SET snapshot_json = excluded.snapshot_json, updated_at = excluded.updated_at`
  )
    .bind(profileId, JSON.stringify({ ...snapshot, profileId, updatedAt: now }), now)
    .run();
  await touchProfile(env, profileId);

  return corsResponse(env, { ok: true });
}

async function rotateKey(env: Env, body: Record<string, unknown>): Promise<Response> {
  const profileId = requireString(body.profileId, "profileId");
  await authenticate(env, profileId, requireString(body.syncSecret, "syncSecret"));

  const syncSecret = createSecret();
  const recoveryPhrase = formatRecoveryPhrase(syncSecret);
  const now = new Date().toISOString();
  await env.DB.prepare("UPDATE sync_profiles SET secret_hash = ?, last_seen_at = ?, version = version + 1 WHERE id = ?")
    .bind(await hashSecret(syncSecret), now, profileId)
    .run();

  const profile: SyncProfile = { profileId, syncSecret, recoveryPhrase, createdAt: now };
  return corsResponse(env, { profile });
}

async function deleteProfile(env: Env, body: Record<string, unknown>): Promise<Response> {
  const profileId = requireString(body.profileId, "profileId");
  await authenticate(env, profileId, requireString(body.syncSecret, "syncSecret"));
  await env.DB.prepare("DELETE FROM sync_profiles WHERE id = ?").bind(profileId).run();
  return corsResponse(env, { ok: true });
}

async function authenticate(env: Env, profileId: string, syncSecret: string): Promise<void> {
  const row = await env.DB.prepare("SELECT secret_hash FROM sync_profiles WHERE id = ?")
    .bind(profileId)
    .first<{ secret_hash: string }>();
  if (!row || row.secret_hash !== (await hashSecret(syncSecret))) {
    throw new Error("Invalid sync profile or secret.");
  }
}

async function touchProfile(env: Env, profileId: string): Promise<void> {
  await env.DB.prepare("UPDATE sync_profiles SET last_seen_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), profileId)
    .run();
}

async function enforceCreateRateLimit(env: Env, bucket: string): Promise<void> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  const row = await env.DB.prepare("SELECT count, reset_at FROM abuse_counters WHERE bucket = ?")
    .bind(bucket)
    .first<{ count: number; reset_at: string }>();

  if (!row || row.reset_at < now.toISOString()) {
    await env.DB.prepare("INSERT OR REPLACE INTO abuse_counters (bucket, count, reset_at) VALUES (?, 1, ?)")
      .bind(bucket, resetAt)
      .run();
    return;
  }

  if (row.count >= 12) {
    throw new Error("Too many sync profiles created from this network. Try again later.");
  }

  await env.DB.prepare("UPDATE abuse_counters SET count = count + 1 WHERE bucket = ?").bind(bucket).run();
}

async function buildClientBucket(request: Request): Promise<string> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  return hashSecret(`create:${ip}`);
}

async function verifyTurnstile(env: Env, token: string, remoteIp?: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET || !token) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  if (remoteIp) form.append("remoteip", remoteIp);

  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form
  });
  const result = (await response.json()) as { success?: boolean };
  return result.success === true;
}

function validateSnapshot(snapshot: ProgressSnapshot): void {
  if (!snapshot || snapshot.schemaVersion !== 1 || typeof snapshot.selectedPoolId !== "string") {
    throw new Error("Malformed progress snapshot.");
  }
  if (JSON.stringify(snapshot).length > MAX_BODY_BYTES) {
    throw new Error("Progress snapshot is too large.");
  }
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing ${field}.`);
  }
  return value;
}

function createSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

function formatRecoveryPhrase(secret: string): string {
  return secret.match(/.{1,4}/g)?.join("-") ?? secret;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function hashSecret(secret: string): Promise<string> {
  const encoded = new TextEncoder().encode(secret);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return base64Url(new Uint8Array(digest));
}

function corsResponse(env: Env, body: unknown, status = 200): Response {
  return new Response(body ? JSON.stringify(body) : null, {
    status,
    headers: {
      "access-control-allow-origin": env.ALLOWED_ORIGIN,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "content-type": "application/json; charset=utf-8"
    }
  });
}

function isAllowedOrigin(request: Request, env: Env): boolean {
  const origin = request.headers.get("origin");
  return !origin || env.ALLOWED_ORIGIN === "*" || origin === env.ALLOWED_ORIGIN;
}

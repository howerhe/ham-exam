import { describe, expect, it } from "vitest";
import type { ProgressSnapshot } from "../src/domain/types";
import { assertProgressSnapshot } from "../src/domain/progressSchema";
import { buildBackup, parseBackup } from "../src/lib/backup";

const progress: ProgressSnapshot = {
  schemaVersion: 1,
  updatedAt: "2026-06-27T00:00:00.000Z",
  selectedPoolId: "technician-2026-sample",
  selectedMode: "sequential",
  questionProgress: {},
  examAttempts: []
};

describe("backup validation", () => {
  it("parses a valid backup payload", () => {
    const backup = buildBackup(progress);

    expect(parseBackup(JSON.stringify(backup)).progress).toEqual(progress);
  });

  it("rejects unsupported backup files", () => {
    expect(() => parseBackup(JSON.stringify({ format: "other", version: 1, progress }))).toThrow(
      "Unsupported backup file."
    );
  });

  it("rejects malformed progress snapshots", () => {
    expect(() => assertProgressSnapshot({ ...progress, selectedMode: "surprise" })).toThrow(
      "Progress selectedMode is invalid."
    );
  });
});

import type { ChoiceKey, ExamAttempt, PracticeMode, ProgressSnapshot, QuestionProgress, SyncProfile } from "./types";

const choiceKeys = new Set<ChoiceKey>(["A", "B", "C", "D"]);
const practiceModes = new Set<PracticeMode>(["sequential", "random", "missed", "favorites", "topic", "exam"]);

export function assertProgressSnapshot(value: unknown): ProgressSnapshot {
  if (!isRecord(value)) {
    throw new Error("Progress snapshot must be an object.");
  }
  if (value.schemaVersion !== 1) {
    throw new Error("Unsupported progress schema version.");
  }
  const updatedAt = assertString(value.updatedAt, "progress.updatedAt");
  const selectedPoolId = assertString(value.selectedPoolId, "progress.selectedPoolId");
  if (!isPracticeMode(value.selectedMode)) {
    throw new Error("Progress selectedMode is invalid.");
  }
  if (!isRecord(value.questionProgress)) {
    throw new Error("Progress questionProgress must be an object.");
  }
  if (!Array.isArray(value.examAttempts)) {
    throw new Error("Progress examAttempts must be an array.");
  }

  const questionProgress: Record<string, QuestionProgress> = {};
  for (const [questionId, item] of Object.entries(value.questionProgress)) {
    questionProgress[questionId] = assertQuestionProgress(item, questionId);
  }

  return {
    schemaVersion: 1,
    profileId: optionalString(value.profileId, "progress.profileId"),
    updatedAt,
    selectedPoolId,
    selectedMode: value.selectedMode,
    questionProgress,
    examAttempts: value.examAttempts.map((item, index) => assertExamAttempt(item, index))
  };
}

export function assertSyncProfile(value: unknown): SyncProfile {
  if (!isRecord(value)) {
    throw new Error("Sync profile must be an object.");
  }
  return {
    profileId: assertString(value.profileId, "syncProfile.profileId"),
    syncSecret: assertString(value.syncSecret, "syncProfile.syncSecret"),
    recoveryPhrase: assertString(value.recoveryPhrase, "syncProfile.recoveryPhrase"),
    createdAt: assertString(value.createdAt, "syncProfile.createdAt")
  };
}

function assertQuestionProgress(value: unknown, fallbackQuestionId: string): QuestionProgress {
  if (!isRecord(value)) {
    throw new Error(`${fallbackQuestionId}: question progress must be an object.`);
  }
  return {
    questionId: assertString(value.questionId, `${fallbackQuestionId}.questionId`),
    attempts: assertNonNegativeInteger(value.attempts, `${fallbackQuestionId}.attempts`),
    correctAttempts: assertNonNegativeInteger(value.correctAttempts, `${fallbackQuestionId}.correctAttempts`),
    wrongAttempts: assertNonNegativeInteger(value.wrongAttempts, `${fallbackQuestionId}.wrongAttempts`),
    lastChoice: optionalChoiceKey(value.lastChoice, `${fallbackQuestionId}.lastChoice`),
    lastAnsweredAt: optionalString(value.lastAnsweredAt, `${fallbackQuestionId}.lastAnsweredAt`),
    lastWrongAt: optionalString(value.lastWrongAt, `${fallbackQuestionId}.lastWrongAt`),
    missedClearedAt: optionalString(value.missedClearedAt, `${fallbackQuestionId}.missedClearedAt`),
    favorite: assertBoolean(value.favorite, `${fallbackQuestionId}.favorite`),
    updatedAt: assertString(value.updatedAt, `${fallbackQuestionId}.updatedAt`)
  };
}

function assertExamAttempt(value: unknown, index: number): ExamAttempt {
  if (!isRecord(value)) {
    throw new Error(`examAttempts[${index}] must be an object.`);
  }
  if (!Array.isArray(value.questionIds)) {
    throw new Error(`examAttempts[${index}].questionIds must be an array.`);
  }
  if (!isRecord(value.answers)) {
    throw new Error(`examAttempts[${index}].answers must be an object.`);
  }

  const answers: ExamAttempt["answers"] = {};
  for (const [questionId, choice] of Object.entries(value.answers)) {
    answers[questionId] = assertChoiceKey(choice, `examAttempts[${index}].answers.${questionId}`);
  }

  return {
    id: assertString(value.id, `examAttempts[${index}].id`),
    poolId: assertString(value.poolId, `examAttempts[${index}].poolId`),
    questionIds: value.questionIds.map((questionId, questionIndex) =>
      assertString(questionId, `examAttempts[${index}].questionIds[${questionIndex}]`)
    ),
    answers,
    startedAt: assertString(value.startedAt, `examAttempts[${index}].startedAt`),
    completedAt: optionalString(value.completedAt, `examAttempts[${index}].completedAt`)
  };
}

function assertString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} must be a non-empty string.`);
  }
  return value;
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  return assertString(value, field);
}

function assertBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${field} must be a boolean.`);
  }
  return value;
}

function assertNonNegativeInteger(value: unknown, field: string): number {
  if (!Number.isInteger(value) || Number(value) < 0) {
    throw new Error(`${field} must be a non-negative integer.`);
  }
  return Number(value);
}

function optionalChoiceKey(value: unknown, field: string): ChoiceKey | undefined {
  if (value === undefined) return undefined;
  return assertChoiceKey(value, field);
}

function assertChoiceKey(value: unknown, field: string): ChoiceKey {
  if (!isChoiceKey(value)) {
    throw new Error(`${field} must be A, B, C, or D.`);
  }
  return value;
}

function isChoiceKey(value: unknown): value is ChoiceKey {
  return typeof value === "string" && choiceKeys.has(value as ChoiceKey);
}

function isPracticeMode(value: unknown): value is PracticeMode {
  return typeof value === "string" && practiceModes.has(value as PracticeMode);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

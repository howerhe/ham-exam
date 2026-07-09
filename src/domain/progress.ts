import type { ChoiceKey, PoolCatalogItem, PracticeMode, ProgressSnapshot, QuestionProgress } from "./types";
import { isCorrectAnswer } from "./questions";
import type { Question } from "./types";

export function createInitialProgress(selectedPoolId: string): ProgressSnapshot {
  const now = new Date().toISOString();

  return {
    schemaVersion: 1,
    updatedAt: now,
    selectedPoolId,
    selectedMode: "sequential",
    questionProgress: {},
    examAttempts: []
  };
}

export function setSelectedPool(progress: ProgressSnapshot, selectedPoolId: string): ProgressSnapshot {
  return {
    ...progress,
    selectedPoolId,
    updatedAt: new Date().toISOString()
  };
}

export function setPracticeMode(progress: ProgressSnapshot, selectedMode: PracticeMode): ProgressSnapshot {
  return {
    ...progress,
    selectedMode,
    updatedAt: new Date().toISOString()
  };
}

export function normalizeProgressForCatalog(
  progress: ProgressSnapshot,
  catalog: PoolCatalogItem[],
  updatedAt = new Date().toISOString()
): ProgressSnapshot {
  const selectedPoolId = resolvePoolId(progress.selectedPoolId, catalog, true);
  const examAttempts = progress.examAttempts.map((attempt) => ({
    ...attempt,
    poolId: resolvePoolId(attempt.poolId, catalog)
  }));
  const changed =
    selectedPoolId !== progress.selectedPoolId ||
    examAttempts.some((attempt, index) => attempt.poolId !== progress.examAttempts[index]?.poolId);

  if (!changed) return progress;

  return {
    ...progress,
    selectedPoolId,
    examAttempts,
    updatedAt
  };
}

export function recordAnswer(
  progress: ProgressSnapshot,
  question: Question,
  choice: ChoiceKey,
  answeredAt = new Date().toISOString()
): ProgressSnapshot {
  const current = progress.questionProgress[question.id] ?? createQuestionProgress(question.id, answeredAt);
  const correct = isCorrectAnswer(question, choice);

  return {
    ...progress,
    updatedAt: answeredAt,
    questionProgress: {
      ...progress.questionProgress,
      [question.id]: {
        ...current,
        attempts: current.attempts + 1,
        correctAttempts: current.correctAttempts + (correct ? 1 : 0),
        wrongAttempts: current.wrongAttempts + (correct ? 0 : 1),
        lastChoice: choice,
        lastAnsweredAt: answeredAt,
        lastWrongAt: correct ? current.lastWrongAt : answeredAt,
        updatedAt: answeredAt
      }
    }
  };
}

export function toggleFavorite(
  progress: ProgressSnapshot,
  questionId: string,
  updatedAt = new Date().toISOString()
): ProgressSnapshot {
  const current = progress.questionProgress[questionId] ?? createQuestionProgress(questionId, updatedAt);

  return {
    ...progress,
    updatedAt,
    questionProgress: {
      ...progress.questionProgress,
      [questionId]: {
        ...current,
        favorite: !current.favorite,
        updatedAt
      }
    }
  };
}

export function clearMissedQuestion(
  progress: ProgressSnapshot,
  questionId: string,
  updatedAt = new Date().toISOString()
): ProgressSnapshot {
  const current = progress.questionProgress[questionId] ?? createQuestionProgress(questionId, updatedAt);

  return {
    ...progress,
    updatedAt,
    questionProgress: {
      ...progress.questionProgress,
      [questionId]: {
        ...current,
        missedClearedAt: updatedAt,
        updatedAt
      }
    }
  };
}

export function isMissedQuestion(progress?: QuestionProgress): boolean {
  if (!progress || progress.wrongAttempts <= 0) return false;
  if (!progress.missedClearedAt) return true;
  if (!progress.lastWrongAt) return false;
  return progress.lastWrongAt > progress.missedClearedAt;
}

export function mergeProgressSnapshots(
  local: ProgressSnapshot,
  remote: ProgressSnapshot
): ProgressSnapshot {
  const mergedQuestionProgress: Record<string, QuestionProgress> = { ...local.questionProgress };

  for (const [questionId, remoteProgress] of Object.entries(remote.questionProgress)) {
    const localProgress = mergedQuestionProgress[questionId];
    if (!localProgress || remoteProgress.updatedAt > localProgress.updatedAt) {
      mergedQuestionProgress[questionId] = remoteProgress;
      continue;
    }

    if (localProgress.updatedAt === remoteProgress.updatedAt) {
      mergedQuestionProgress[questionId] = {
        ...localProgress,
        attempts: Math.max(localProgress.attempts, remoteProgress.attempts),
        correctAttempts: Math.max(localProgress.correctAttempts, remoteProgress.correctAttempts),
        wrongAttempts: Math.max(localProgress.wrongAttempts, remoteProgress.wrongAttempts),
        lastWrongAt: maxTimestamp(localProgress.lastWrongAt, remoteProgress.lastWrongAt),
        missedClearedAt: maxTimestamp(localProgress.missedClearedAt, remoteProgress.missedClearedAt),
        favorite: localProgress.favorite || remoteProgress.favorite
      };
    }
  }

  const examAttempts = [...local.examAttempts];
  const knownExamIds = new Set(examAttempts.map((attempt) => attempt.id));
  for (const attempt of remote.examAttempts) {
    if (!knownExamIds.has(attempt.id)) {
      examAttempts.push(attempt);
    }
  }

  const newerRoot = remote.updatedAt > local.updatedAt ? remote : local;

  return {
    ...newerRoot,
    updatedAt: new Date().toISOString(),
    questionProgress: mergedQuestionProgress,
    examAttempts
  };
}

function maxTimestamp(left?: string, right?: string): string | undefined {
  if (!left) return right;
  if (!right) return left;
  return left > right ? left : right;
}

function resolvePoolId(poolId: string, catalog: PoolCatalogItem[], fallbackToFirst = false): string {
  if (catalog.some((item) => item.id === poolId)) return poolId;

  const withoutSampleSuffix = poolId.replace(/-sample$/, "");
  const exactLegacyMatch = catalog.find((item) => item.id === withoutSampleSuffix);
  if (exactLegacyMatch) return exactLegacyMatch.id;

  const levelMatch = catalog.find((item) => poolId.startsWith(item.level));
  if (levelMatch) return levelMatch.id;

  return fallbackToFirst ? (catalog[0]?.id ?? poolId) : poolId;
}

function createQuestionProgress(questionId: string, updatedAt: string): QuestionProgress {
  return {
    questionId,
    attempts: 0,
    correctAttempts: 0,
    wrongAttempts: 0,
    favorite: false,
    updatedAt
  };
}

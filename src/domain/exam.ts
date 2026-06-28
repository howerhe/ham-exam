import type { ChoiceKey, ExamAttempt, PoolCatalogItem, Question } from "./types";

export function buildExamAttempt(
  pool: PoolCatalogItem,
  questions: Question[],
  now = new Date().toISOString()
): ExamAttempt {
  const activeQuestions = questions.filter((question) => !question.withdrawn);
  const selected = selectExamQuestions(activeQuestions, pool.examQuestionCount);

  return {
    id: crypto.randomUUID(),
    poolId: pool.id,
    questionIds: selected.map((question) => question.id),
    answers: {},
    startedAt: now
  };
}

export function selectExamQuestions(questions: Question[], requestedCount: number): Question[] {
  const byGroup = new Map<string, Question[]>();
  for (const question of questions) {
    const key = `${question.subelement}:${question.group}`;
    byGroup.set(key, [...(byGroup.get(key) ?? []), question]);
  }

  const selected: Question[] = [];
  for (const groupQuestions of byGroup.values()) {
    if (selected.length >= requestedCount) break;
    selected.push(shuffle(groupQuestions)[0]);
  }

  const selectedIds = new Set(selected.map((question) => question.id));
  const remaining = shuffle(questions.filter((question) => !selectedIds.has(question.id)));
  return [...selected, ...remaining].slice(0, Math.min(requestedCount, questions.length));
}

export function scoreExam(
  questions: Question[],
  answers: Partial<Record<string, ChoiceKey>>,
  passingScore: number
): { correct: number; total: number; passed: boolean } {
  const correct = questions.reduce((count, question) => {
    return count + (answers[question.id] === question.correct ? 1 : 0);
  }, 0);

  return {
    correct,
    total: questions.length,
    passed: correct >= Math.min(passingScore, questions.length)
  };
}

function shuffle<T>(values: T[]): T[] {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

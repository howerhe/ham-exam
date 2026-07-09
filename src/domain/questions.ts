import type { ChoiceKey, Explanation, Question, QuestionPool } from "./types";

export function getActiveQuestions(pool: QuestionPool): Question[] {
  return pool.questions.filter((question) => !question.withdrawn);
}

export function isCorrectAnswer(question: Question, choice: ChoiceKey): boolean {
  return question.correct === choice;
}

export function groupQuestionsByTopic(questions: Question[]): Record<string, Question[]> {
  return questions.reduce<Record<string, Question[]>>((groups, question) => {
    const key = `${question.subelement} / ${question.group}`;
    groups[key] = groups[key] ?? [];
    groups[key].push(question);
    return groups;
  }, {});
}

export function getReviewedExplanation(
  explanations: Explanation[],
  questionId: string,
  includeDraft = false
): Explanation | undefined {
  return explanations.find(
    (explanation) =>
      explanation.sourceQuestionId === questionId &&
      (explanation.reviewStatus === "reviewed" || includeDraft)
  );
}

export function validateQuestionPool(pool: QuestionPool): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();

  for (const question of pool.questions) {
    if (ids.has(question.id)) {
      errors.push(`Duplicate question id: ${question.id}`);
    }
    ids.add(question.id);

    if (question.poolId !== pool.metadata.id) {
      errors.push(`${question.id}: poolId does not match metadata.id`);
    }
    if (question.choices.length !== 4) {
      errors.push(`${question.id}: expected exactly four choices`);
    }
    if (!question.choices.some((choice) => choice.key === question.correct)) {
      errors.push(`${question.id}: correct answer is not present in choices`);
    }
    if (!question.withdrawn && !question.text.trim()) {
      errors.push(`${question.id}: active question text is empty`);
    }
  }

  return errors;
}

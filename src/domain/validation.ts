import type { ChoiceKey, ExplanationSet, Locale, PoolCatalogItem, QuestionPool } from "./types";
import { validateQuestionPool } from "./questions";

const supportedLocales: Locale[] = ["zh-CN", "en"];

export function validateCatalog(catalog: PoolCatalogItem[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();

  for (const item of catalog) {
    if (ids.has(item.id)) {
      errors.push(`Duplicate pool id in catalog: ${item.id}`);
    }
    ids.add(item.id);
    if (item.examQuestionCount <= 0) {
      errors.push(`${item.id}: examQuestionCount must be positive`);
    }
    if (item.passingScore <= 0) {
      errors.push(`${item.id}: passingScore must be positive`);
    }
    if (!item.path?.trim()) {
      errors.push(`${item.id}: path is required`);
    }
    for (const locale of supportedLocales) {
      if (!item.explanationPaths?.[locale]?.trim()) {
        errors.push(`${item.id}: explanationPaths.${locale} is required`);
      }
    }
  }

  return errors;
}

export function validateDataPair(pool: QuestionPool, explanations: ExplanationSet): string[] {
  const errors = validateQuestionPool(pool);
  const activeQuestions = pool.questions.filter((question) => !question.withdrawn);
  const activeQuestionIds = new Set(activeQuestions.map((q) => q.id));
  const questionsById = new Map(activeQuestions.map((question) => [question.id, question]));
  const seenExplanationIds = new Set<string>();
  if (pool.metadata.id !== explanations.poolId) {
    errors.push(`${pool.metadata.id}: explanation poolId does not match`);
  }
  if (!supportedLocales.includes(explanations.locale)) {
    errors.push(`${pool.metadata.id}: explanation locale is not supported`);
  }

  for (const explanation of explanations.explanations) {
    const question = questionsById.get(explanation.sourceQuestionId);
    if (seenExplanationIds.has(explanation.sourceQuestionId)) {
      errors.push(`${explanation.sourceQuestionId}: duplicate explanation`);
    }
    seenExplanationIds.add(explanation.sourceQuestionId);
    if (!activeQuestionIds.has(explanation.sourceQuestionId)) {
      errors.push(`${explanation.sourceQuestionId}: explanation does not match an active question`);
    }
    if (!explanation.summary.trim()) {
      errors.push(`${explanation.sourceQuestionId}: summary is empty`);
    }
    if (!explanation.whyCorrect.trim()) {
      errors.push(`${explanation.sourceQuestionId}: whyCorrect is empty`);
    }
    for (const term of explanation.terms) {
      if (!term.term.trim()) {
        errors.push(`${explanation.sourceQuestionId}: term name is empty`);
      }
      if (explanations.locale !== "en" && !term.translation?.trim()) {
        errors.push(`${explanation.sourceQuestionId}: ${term.term} translation is empty`);
      }
      if (!term.note.trim()) {
        errors.push(`${explanation.sourceQuestionId}: ${term.term} note is empty`);
      }
    }
    if (question) {
      const wrongChoiceKeys = new Set(
        question.choices.filter((choice) => choice.key !== question.correct).map((choice) => choice.key)
      );
      for (const [choiceKey, note] of Object.entries(explanation.whyOthersWrong)) {
        if (!wrongChoiceKeys.has(choiceKey as ChoiceKey)) {
          errors.push(`${explanation.sourceQuestionId}: whyOthersWrong.${choiceKey} does not match an incorrect choice`);
        }
        if (!note.trim()) {
          errors.push(`${explanation.sourceQuestionId}: whyOthersWrong.${choiceKey} is empty`);
        }
      }
    }
  }

  return errors;
}

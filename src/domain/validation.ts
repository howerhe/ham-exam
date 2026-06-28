import type { ExplanationSet, PoolCatalogItem, QuestionPool } from "./types";
import { validateQuestionPool } from "./questions";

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
  }

  return errors;
}

export function validateDataPair(pool: QuestionPool, explanations: ExplanationSet): string[] {
  const errors = validateQuestionPool(pool);
  const activeQuestionIds = new Set(pool.questions.filter((question) => !question.withdrawn).map((q) => q.id));

  if (pool.metadata.id !== explanations.poolId) {
    errors.push(`${pool.metadata.id}: explanation poolId does not match`);
  }

  for (const explanation of explanations.explanations) {
    if (!activeQuestionIds.has(explanation.sourceQuestionId)) {
      errors.push(`${explanation.sourceQuestionId}: explanation does not match an active question`);
    }
    if (!explanation.summaryZh.trim()) {
      errors.push(`${explanation.sourceQuestionId}: summaryZh is empty`);
    }
    if (!explanation.whyCorrectZh.trim()) {
      errors.push(`${explanation.sourceQuestionId}: whyCorrectZh is empty`);
    }
    if (!explanation.summaryEn?.trim()) {
      errors.push(`${explanation.sourceQuestionId}: summaryEn is empty`);
    }
    if (!explanation.whyCorrectEn?.trim()) {
      errors.push(`${explanation.sourceQuestionId}: whyCorrectEn is empty`);
    }
    for (const term of explanation.terms) {
      if (!term.translationZh.trim()) {
        errors.push(`${explanation.sourceQuestionId}: ${term.term} translationZh is empty`);
      }
      if (!term.noteZh.trim()) {
        errors.push(`${explanation.sourceQuestionId}: ${term.term} noteZh is empty`);
      }
      if (!term.translationEn?.trim()) {
        errors.push(`${explanation.sourceQuestionId}: ${term.term} translationEn is empty`);
      }
      if (!term.noteEn?.trim()) {
        errors.push(`${explanation.sourceQuestionId}: ${term.term} noteEn is empty`);
      }
    }
  }

  return errors;
}

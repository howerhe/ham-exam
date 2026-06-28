import { resolve } from "node:path";
import type { ExplanationSet, PoolCatalogItem, QuestionPool } from "../src/domain/types";
import { readJsonFile } from "./read-json";

const catalog = await readJsonFile<PoolCatalogItem[]>(resolve(process.cwd(), "public/data/catalog.json"));
const errors: string[] = [];

for (const item of catalog) {
  const pool = await readJsonFile<QuestionPool>(resolve(process.cwd(), `public${item.path}`));
  const explanations = await readJsonFile<ExplanationSet>(resolve(process.cwd(), `public${item.explanationPath}`));
  const explanationIds = new Set(explanations.explanations.map((explanation) => explanation.sourceQuestionId));

  for (const question of pool.questions) {
    if (!question.withdrawn && !explanationIds.has(question.id)) {
      errors.push(`${item.id}: missing explanation for ${question.id}`);
    }
  }

  for (const explanation of explanations.explanations) {
    if (explanation.reviewStatus !== "reviewed") {
      errors.push(`${item.id}: ${explanation.sourceQuestionId} is not reviewed`);
    }
    if (explanation.terms.length === 0) {
      errors.push(`${item.id}: ${explanation.sourceQuestionId} has no terms`);
    }
    if (!explanation.summaryEn?.trim()) {
      errors.push(`${item.id}: ${explanation.sourceQuestionId} has no English summary`);
    }
    if (!explanation.whyCorrectEn?.trim()) {
      errors.push(`${item.id}: ${explanation.sourceQuestionId} has no English correct-answer explanation`);
    }
    for (const term of explanation.terms) {
      if (!term.translationEn?.trim() || !term.noteEn?.trim()) {
        errors.push(`${item.id}: ${explanation.sourceQuestionId} term ${term.term} is missing English text`);
      }
    }
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log("All active questions have reviewed explanations.");

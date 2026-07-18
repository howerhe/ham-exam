import { resolve } from "node:path";
import type { ExplanationSet, Locale, PoolCatalogItem, QuestionPool } from "../src/domain/types";
import { validateDataPair } from "../src/domain/validation";
import { readJsonFile } from "./read-json";

const catalog = await readJsonFile<PoolCatalogItem[]>(resolve(process.cwd(), "public/data/catalog.json"));
const errors: string[] = [];
const optionalDistractorStats: string[] = [];

for (const item of catalog) {
  const pool = await readJsonFile<QuestionPool>(resolve(process.cwd(), `public${item.path}`));
  for (const [locale, explanationPath] of getExplanationEntries(item)) {
    const explanations = await readJsonFile<ExplanationSet>(resolve(process.cwd(), `public${explanationPath}`));
    const explanationIds = new Set(explanations.explanations.map((explanation) => explanation.sourceQuestionId));
    if (explanations.locale !== locale) {
      errors.push(`${item.id}: ${explanationPath} declares locale ${explanations.locale}, expected ${locale}`);
    }
    errors.push(...validateDataPair(pool, explanations).map((error) => `${item.id}: ${explanations.locale} ${error}`));
    optionalDistractorStats.push(formatDistractorStats(item.id, explanations));

    for (const question of pool.questions) {
      if (!question.withdrawn && !explanationIds.has(question.id)) {
        errors.push(`${item.id}: ${explanations.locale} missing explanation for ${question.id}`);
      }
    }

    for (const explanation of explanations.explanations) {
      if (explanation.reviewStatus !== "reviewed") {
        errors.push(`${item.id}: ${explanations.locale} ${explanation.sourceQuestionId} is not reviewed`);
      }
      if (usesOldTemplateSummary(explanation.summary)) {
        errors.push(`${item.id}: ${explanations.locale} ${explanation.sourceQuestionId} still uses a generic template summary`);
      }
      if (hasDraftMarker(explanation.summary) || hasDraftMarker(explanation.whyCorrect)) {
        errors.push(`${item.id}: ${explanations.locale} ${explanation.sourceQuestionId} still contains draft placeholders`);
      }
      if (explanation.terms.length === 0) {
        errors.push(`${item.id}: ${explanations.locale} ${explanation.sourceQuestionId} has no terms`);
      }
    }
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log("All active questions have reviewed explanations.");
console.log(`Optional distractor notes: ${optionalDistractorStats.join("; ")}.`);

function getExplanationEntries(item: PoolCatalogItem): Array<[Locale, string]> {
  return Object.entries(item.explanationPaths) as Array<[Locale, string]>;
}

function formatDistractorStats(poolId: string, explanations: ExplanationSet): string {
  const withNotes = explanations.explanations.filter(
    (explanation) => Object.keys(explanation.whyOthersWrong).length > 0
  ).length;
  return `${poolId}/${explanations.locale} ${withNotes}/${explanations.explanations.length}`;
}

function usesOldTemplateSummary(summary: string): boolean {
  return /^(This question is about|The point here is|For a stem like|这题考 |这题的重点是|看到 “)/.test(summary);
}

function hasDraftMarker(value: string): boolean {
  return value.includes("[DRAFT]");
}

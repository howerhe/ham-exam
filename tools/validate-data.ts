import { resolve } from "node:path";
import type { ExplanationSet, Locale, PoolCatalogItem, QuestionPool } from "../src/domain/types";
import { validateCatalog, validateDataPair } from "../src/domain/validation";
import { readJsonFile } from "./read-json";

const root = process.cwd();
const catalogPath = resolve(root, "public/data/catalog.json");
const catalog = await readJsonFile<PoolCatalogItem[]>(catalogPath);
const errors = validateCatalog(catalog);

for (const item of catalog) {
  const pool = await readJsonFile<QuestionPool>(resolve(root, `public${item.path}`));
  for (const [locale, explanationPath] of getExplanationEntries(item)) {
    const explanations = await readJsonFile<ExplanationSet>(resolve(root, `public${explanationPath}`));
    if (explanations.locale !== locale) {
      errors.push(`${item.id}: ${explanationPath} declares locale ${explanations.locale}, expected ${locale}`);
    }
    errors.push(...validateDataPair(pool, explanations));
  }

  const active = pool.questions.filter((question) => !question.withdrawn);
  if (active.length < item.examQuestionCount) {
    console.warn(
      `${item.id}: only ${active.length} active sample questions are present; full NCVEC import should provide ${item.examQuestionCount}+ questions.`
    );
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log(`Validated ${catalog.length} pool entries.`);

function getExplanationEntries(item: PoolCatalogItem): Array<[Locale, string]> {
  return Object.entries(item.explanationPaths) as Array<[Locale, string]>;
}

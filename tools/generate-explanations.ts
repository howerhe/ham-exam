import { mkdir, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import type { ExplanationSet, PoolCatalogItem, QuestionPool } from "../src/domain/types";
import { readJsonFile } from "./read-json";

const catalog = await readJsonFile<PoolCatalogItem[]>(resolve(process.cwd(), "public/data/catalog.json"));
const outputDir = resolve(process.cwd(), "tmp/explanation-drafts");
await mkdir(outputDir, { recursive: true });

for (const item of catalog) {
  const pool = await readJsonFile<QuestionPool>(resolve(process.cwd(), `public${item.path}`));
  const draft: ExplanationSet = {
    poolId: item.id,
    locale: "bilingual",
    generatedAt: new Date().toISOString(),
    explanations: pool.questions
      .filter((question) => !question.withdrawn)
      .map((question) => ({
        sourceQuestionId: question.id,
        reviewStatus: "draft",
        summaryZh: `Draft placeholder: explain the core concept for ${question.id} in Chinese.`,
        whyCorrectZh: `Draft placeholder: explain why ${question.correct} is correct while preserving key English terms.`,
        whyOthersWrongZh: Object.fromEntries(
          question.choices
            .filter((choice) => choice.key !== question.correct)
            .map((choice) => [choice.key, `Draft placeholder: explain why ${choice.key} is wrong.`])
        ),
        summaryEn: `Draft placeholder: explain the core concept for ${question.id} in English.`,
        whyCorrectEn: `Draft placeholder: explain why ${question.correct} is correct in English.`,
        whyOthersWrongEn: Object.fromEntries(
          question.choices
            .filter((choice) => choice.key !== question.correct)
            .map((choice) => [choice.key, `Draft placeholder: explain why ${choice.key} is wrong in English.`])
        ),
        terms: [],
        memoryHint: "",
        memoryHintEn: ""
      }))
  };

  const name = basename(item.explanationPath);
  await writeFile(resolve(outputDir, name), `${JSON.stringify(draft, null, 2)}\n`);
  console.log(`Wrote draft explanations for ${item.id} to tmp/explanation-drafts/${name}`);
}

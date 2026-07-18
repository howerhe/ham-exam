import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { ExplanationSet, Locale, PoolCatalogItem, QuestionPool } from "../src/domain/types";
import { readJsonFile } from "./read-json";

const catalog = await readJsonFile<PoolCatalogItem[]>(resolve(process.cwd(), "public/data/catalog.json"));
const outputDir = resolve(process.cwd(), "tmp/explanation-drafts");
const locales: Locale[] = ["zh-CN", "en"];
await mkdir(outputDir, { recursive: true });

for (const item of catalog) {
  const pool = await readJsonFile<QuestionPool>(resolve(process.cwd(), `public${item.path}`));
  for (const locale of locales) {
    const draft: ExplanationSet = {
      poolId: item.id,
      locale,
      generatedAt: new Date().toISOString(),
      explanations: pool.questions
        .filter((question) => !question.withdrawn)
        .map((question) => ({
          sourceQuestionId: question.id,
          reviewStatus: "draft",
          summary:
            locale === "zh-CN"
              ? `[DRAFT] 请为 ${question.id} 人工撰写知识点摘要。`
              : `[DRAFT] Write a concise concept summary for ${question.id}.`,
          whyCorrect:
            locale === "zh-CN"
              ? `[DRAFT] 请说明为什么选项 ${question.correct} 正确。`
              : `[DRAFT] Explain why choice ${question.correct} is correct.`,
          whyOthersWrong: {},
          terms: [],
          memoryHint: ""
        }))
    };

    const name = `${item.level}.${locale}.json`;
    await writeFile(resolve(outputDir, name), `${JSON.stringify(draft, null, 2)}\n`);
    console.log(`Wrote ${locale} draft explanations for ${item.id} to tmp/explanation-drafts/${name}`);
  }
}

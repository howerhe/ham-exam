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
              ? `${question.id} 需要按题干条件选择对应答案。`
              : `${question.id} should be answered by matching the stem condition to the correct choice.`,
          whyCorrect:
            locale === "zh-CN"
              ? `正确选项是 ${question.correct}；审核时应补充它和题干条件之间的具体对应关系。`
              : `The correct choice is ${question.correct}; during review, add the specific link between this choice and the stem condition.`,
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

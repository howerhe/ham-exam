import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { ExplanationSet, Locale, PoolCatalogItem, QuestionPool } from "../src/domain/types";
import { validateCatalog, validateDataPair } from "../src/domain/validation";

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(resolve(process.cwd(), path), "utf8")) as T;
}

describe("seed data", () => {
  it("validates catalog and explanation pairs", async () => {
    const catalog = await readJson<PoolCatalogItem[]>("public/data/catalog.json");
    expect(validateCatalog(catalog)).toEqual([]);

    for (const item of catalog) {
      const pool = await readJson<QuestionPool>(`public${item.path}`);
      for (const [locale, path] of getExplanationEntries(item)) {
        const explanations = await readJson<ExplanationSet>(`public${path}`);
        expect(explanations.locale).toBe(locale);
        expect(validateDataPair(pool, explanations)).toEqual([]);
      }
    }
  });

  it("keeps FCC amateur exam rule metadata by license level", async () => {
    const catalog = await readJson<PoolCatalogItem[]>("public/data/catalog.json");
    const rules = Object.fromEntries(catalog.map((item) => [item.level, item]));

    expect(rules.technician).toMatchObject({ examQuestionCount: 35, passingScore: 26 });
    expect(rules.general).toMatchObject({ examQuestionCount: 35, passingScore: 26 });
    expect(rules.extra).toMatchObject({ examQuestionCount: 50, passingScore: 37 });
  });
});

function getExplanationEntries(item: PoolCatalogItem): Array<[Locale, string]> {
  return Object.entries(item.explanationPaths) as Array<[Locale, string]>;
}

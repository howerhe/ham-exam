import type { ExplanationSet, PoolCatalogItem, QuestionPool } from "../domain/types";

export async function loadCatalog(): Promise<PoolCatalogItem[]> {
  return fetchJson<PoolCatalogItem[]>("/data/catalog.json");
}

export async function loadQuestionPool(item: PoolCatalogItem): Promise<QuestionPool> {
  return fetchJson<QuestionPool>(item.path);
}

export async function loadExplanationSet(item: PoolCatalogItem): Promise<ExplanationSet> {
  return fetchJson<ExplanationSet>(item.explanationPath);
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path}: ${response.status}`);
  }
  return (await response.json()) as T;
}

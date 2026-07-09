import type { ExplanationSet, Locale, PoolCatalogItem, QuestionPool } from "../domain/types";

export async function loadCatalog(): Promise<PoolCatalogItem[]> {
  return fetchJson<PoolCatalogItem[]>("/data/catalog.json");
}

export async function loadQuestionPool(item: PoolCatalogItem): Promise<QuestionPool> {
  return fetchJson<QuestionPool>(item.path);
}

export async function loadExplanationSet(item: PoolCatalogItem, locale: Locale): Promise<ExplanationSet> {
  return fetchJson<ExplanationSet>(getExplanationPath(item, locale));
}

function getExplanationPath(item: PoolCatalogItem, locale: Locale): string {
  return item.explanationPaths[locale];
}

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path}: ${response.status}`);
  }
  return (await response.json()) as T;
}

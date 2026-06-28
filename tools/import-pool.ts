import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { PoolMetadata, Question, QuestionPool } from "../src/domain/types";
import { validateQuestionPool } from "../src/domain/questions";
import { readJsonFile } from "./read-json";

interface ImportInput {
  metadata: PoolMetadata;
  questions: Question[];
}

const [, , inputPath, outputPath] = process.argv;

if (!inputPath || !outputPath) {
  console.error("Usage: npm run data:import-pool -- <normalized-input.json> <public/data/pools/output.json>");
  process.exit(1);
}

const input = await readJsonFile<ImportInput>(resolve(process.cwd(), inputPath));
const pool: QuestionPool = {
  metadata: input.metadata,
  questions: input.questions.map((question) => ({
    ...question,
    poolId: input.metadata.id,
    level: input.metadata.level
  }))
};

const errors = validateQuestionPool(pool);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

const destination = resolve(process.cwd(), outputPath);
await mkdir(dirname(destination), { recursive: true });
await writeFile(destination, `${JSON.stringify(pool, null, 2)}\n`);
console.log(`Imported ${pool.questions.length} questions into ${outputPath}`);

import { describe, expect, it } from "vitest";
import type { ExplanationSet, PoolCatalogItem, ProgressSnapshot, Question, QuestionPool } from "../src/domain/types";
import { buildExamAttempt, scoreExam, selectExamQuestions } from "../src/domain/exam";
import { isCorrectAnswer, validateQuestionPool } from "../src/domain/questions";
import {
  clearMissedQuestion,
  createInitialProgress,
  isMissedQuestion,
  mergeProgressSnapshots,
  normalizeProgressForCatalog,
  recordAnswer,
  toggleFavorite
} from "../src/domain/progress";
import { validateCatalog, validateDataPair } from "../src/domain/validation";

const questions: Question[] = [
  {
    id: "T1A01",
    poolId: "technician",
    level: "technician",
    subelement: "T1",
    group: "A",
    text: "Who regulates amateur radio?",
    choices: [
      { key: "A", text: "FEMA" },
      { key: "B", text: "FCC" },
      { key: "C", text: "FAA" },
      { key: "D", text: "NOAA" }
    ],
    correct: "B"
  },
  {
    id: "T5A01",
    poolId: "technician",
    level: "technician",
    subelement: "T5",
    group: "A",
    text: "Current unit?",
    choices: [
      { key: "A", text: "Volt" },
      { key: "B", text: "Watt" },
      { key: "C", text: "Ohm" },
      { key: "D", text: "Ampere" }
    ],
    correct: "D"
  }
];

describe("question helpers", () => {
  it("checks answers", () => {
    expect(isCorrectAnswer(questions[0], "B")).toBe(true);
    expect(isCorrectAnswer(questions[0], "A")).toBe(false);
  });

  it("validates malformed pools", () => {
    const pool: QuestionPool = {
      metadata: {
        id: "technician",
        level: "technician",
        title: "Test",
        effectiveFrom: "2026-07-01",
        effectiveTo: "2030-06-30",
        sourceUrl: "https://example.com",
        errataVersion: "test",
        importedAt: "2026-06-27T00:00:00.000Z",
        license: "test",
        isSample: true
      },
      questions: [{ ...questions[0], choices: questions[0].choices.slice(0, 3) }]
    };

    expect(validateQuestionPool(pool)).toContain("T1A01: expected exactly four choices");
  });
});

describe("progress", () => {
  it("records wrong and correct attempts", () => {
    let progress = createInitialProgress("technician");
    progress = recordAnswer(progress, questions[0], "A", "2026-01-01T00:00:00.000Z");
    progress = recordAnswer(progress, questions[0], "B", "2026-01-02T00:00:00.000Z");

    expect(progress.questionProgress.T1A01.attempts).toBe(2);
    expect(progress.questionProgress.T1A01.wrongAttempts).toBe(1);
    expect(progress.questionProgress.T1A01.correctAttempts).toBe(1);
  });

  it("clears a question from the missed queue without resetting wrong attempt history", () => {
    let progress = createInitialProgress("technician");
    progress = recordAnswer(progress, questions[0], "A", "2026-01-01T00:00:00.000Z");

    expect(isMissedQuestion(progress.questionProgress.T1A01)).toBe(true);

    progress = clearMissedQuestion(progress, "T1A01", "2026-01-02T00:00:00.000Z");

    expect(progress.questionProgress.T1A01.wrongAttempts).toBe(1);
    expect(isMissedQuestion(progress.questionProgress.T1A01)).toBe(false);

    progress = recordAnswer(progress, questions[0], "A", "2026-01-03T00:00:00.000Z");

    expect(progress.questionProgress.T1A01.wrongAttempts).toBe(2);
    expect(isMissedQuestion(progress.questionProgress.T1A01)).toBe(true);
  });

  it("merges newer per-question records and preserves favorites", () => {
    const local = toggleFavorite(createInitialProgress("technician"), "T1A01", "2026-01-02T00:00:00.000Z");
    const remote: ProgressSnapshot = {
      ...createInitialProgress("technician"),
      updatedAt: "2026-01-01T00:00:00.000Z",
      questionProgress: {
        T1A01: {
          questionId: "T1A01",
          attempts: 2,
          correctAttempts: 1,
          wrongAttempts: 1,
          favorite: false,
          updatedAt: "2026-01-02T00:00:00.000Z"
        }
      }
    };

    const merged = mergeProgressSnapshots(local, remote);
    expect(merged.questionProgress.T1A01.favorite).toBe(true);
    expect(merged.questionProgress.T1A01.attempts).toBe(2);
  });

  it("migrates legacy sample pool ids to current catalog ids", () => {
    const progress: ProgressSnapshot = {
      ...createInitialProgress("technician-2026-sample"),
      examAttempts: [
        {
          id: "exam-1",
          poolId: "technician-2026-sample",
          questionIds: ["T1A01"],
          answers: {},
          startedAt: "2026-06-27T00:00:00.000Z"
        }
      ]
    };
    const migrated = normalizeProgressForCatalog(
      progress,
      [catalogItem("technician-2026", "technician")],
      "2026-06-28T00:00:00.000Z"
    );

    expect(migrated.selectedPoolId).toBe("technician-2026");
    expect(migrated.examAttempts[0].poolId).toBe("technician-2026");
    expect(migrated.updatedAt).toBe("2026-06-28T00:00:00.000Z");
  });
});

describe("data validation", () => {
  it("requires explanation paths for every supported locale", () => {
    const item = catalogItem("technician-2026", "technician");
    const incompleteItem = {
      ...item,
      explanationPaths: { "zh-CN": item.explanationPaths["zh-CN"] }
    } as PoolCatalogItem;

    expect(validateCatalog([item])).toEqual([]);
    expect(validateCatalog([incompleteItem])).toContain("technician-2026: explanationPaths.en is required");
  });

  it("allows omitted distractor notes but rejects notes attached to the correct choice", () => {
    const pool: QuestionPool = {
      metadata: {
        id: "technician",
        level: "technician",
        title: "Test",
        effectiveFrom: "2026-07-01",
        effectiveTo: "2030-06-30",
        sourceUrl: "https://example.com",
        errataVersion: "test",
        importedAt: "2026-06-27T00:00:00.000Z",
        license: "test",
        isSample: true
      },
      questions
    };
    const explanations: ExplanationSet = {
      poolId: "technician",
      locale: "en",
      generatedAt: "2026-06-27T00:00:00.000Z",
      explanations: [
        {
          sourceQuestionId: "T1A01",
          reviewStatus: "reviewed",
          summary: "FCC regulates amateur radio.",
          whyCorrect: "FCC is the regulator.",
          whyOthersWrong: { B: "This should not be attached to the correct answer." },
          terms: [{ term: "FCC", note: "Federal Communications Commission." }]
        }
      ]
    };

    expect(
      validateDataPair(pool, {
        ...explanations,
        explanations: [{ ...explanations.explanations[0], whyOthersWrong: {} }]
      })
    ).toEqual([]);
    expect(validateDataPair(pool, explanations)).toContain("T1A01: whyOthersWrong.B does not match an incorrect choice");
  });

  it("rejects duplicate explanations and empty term or distractor text", () => {
    const pool: QuestionPool = {
      metadata: {
        id: "technician",
        level: "technician",
        title: "Test",
        effectiveFrom: "2026-07-01",
        effectiveTo: "2030-06-30",
        sourceUrl: "https://example.com",
        errataVersion: "test",
        importedAt: "2026-06-27T00:00:00.000Z",
        license: "test",
        isSample: true
      },
      questions: [questions[0]]
    };
    const explanation: ExplanationSet["explanations"][number] = {
      sourceQuestionId: "T1A01",
      reviewStatus: "reviewed",
      summary: "FCC regulates amateur radio.",
      whyCorrect: "FCC is the regulator.",
      whyOthersWrong: { A: "" },
      terms: [{ term: "", note: "Federal Communications Commission." }]
    };
    const errors = validateDataPair(pool, {
      poolId: "technician",
      locale: "en",
      generatedAt: "2026-06-27T00:00:00.000Z",
      explanations: [explanation, explanation]
    });

    expect(errors).toContain("T1A01: duplicate explanation");
    expect(errors).toContain("T1A01: term name is empty");
    expect(errors).toContain("T1A01: whyOthersWrong.A is empty");
  });
});

describe("exam", () => {
  it("selects no more questions than available", () => {
    expect(selectExamQuestions(questions, 35)).toHaveLength(2);
  });

  it("prefers one question from each pool group before filling extras", () => {
    const groupedQuestions: Question[] = [
      questions[0],
      { ...questions[0], id: "T1A02" },
      questions[1],
      { ...questions[1], id: "T5A02" }
    ];
    const selected = selectExamQuestions(groupedQuestions, 2);
    const selectedGroups = new Set(selected.map((question) => `${question.subelement}:${question.group}`));

    expect(selected).toHaveLength(2);
    expect(selectedGroups).toEqual(new Set(["T1:A", "T5:A"]));
  });

  it("scores an exam attempt", () => {
    const result = scoreExam(questions, { T1A01: "B", T5A01: "A" }, 1);
    expect(result.correct).toBe(1);
    expect(result.passed).toBe(true);
  });

  it("builds an attempt with available questions", () => {
    const attempt = buildExamAttempt(
      {
        id: "technician",
        level: "technician",
        title: "Test",
        effectiveFrom: "2026-07-01",
        effectiveTo: "2030-06-30",
        sourceUrl: "https://example.com",
        errataVersion: "test",
        importedAt: "2026-06-27T00:00:00.000Z",
        license: "test",
        isSample: true,
        path: "/data/pools/test.json",
        explanationPaths: {
          "zh-CN": "/data/explanations/zh-CN/test.json",
          en: "/data/explanations/en/test.json"
        },
        examQuestionCount: 35,
        passingScore: 26
      },
      questions,
      "2026-06-27T00:00:00.000Z"
    );

    expect(attempt.questionIds).toHaveLength(2);
  });
});

function catalogItem(id: string, level: "technician" | "general" | "extra"): PoolCatalogItem {
  return {
    id,
    level,
    title: "Test",
    effectiveFrom: "2026-07-01",
    effectiveTo: "2030-06-30",
    sourceUrl: "https://example.com",
    errataVersion: "test",
    importedAt: "2026-06-27T00:00:00.000Z",
    license: "test",
    isSample: false,
    path: "/data/pools/test.json",
    explanationPaths: {
      "zh-CN": "/data/explanations/zh-CN/test.json",
      en: "/data/explanations/en/test.json"
    },
    examQuestionCount: 35,
    passingScore: 26
  };
}

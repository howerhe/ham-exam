export type LicenseLevel = "technician" | "general" | "extra";

export type ChoiceKey = "A" | "B" | "C" | "D";

export type PracticeMode = "sequential" | "random" | "missed" | "favorites" | "topic" | "exam";

export type ReviewStatus = "draft" | "reviewed";

export type Locale = "zh-CN" | "en";

export interface PoolMetadata {
  id: string;
  level: LicenseLevel;
  title: string;
  effectiveFrom: string;
  effectiveTo: string;
  sourceUrl: string;
  errataVersion: string;
  importedAt: string;
  license: string;
  isSample: boolean;
}

export interface QuestionChoice {
  key: ChoiceKey;
  text: string;
}

export interface Question {
  id: string;
  poolId: string;
  level: LicenseLevel;
  subelement: string;
  group: string;
  text: string;
  choices: QuestionChoice[];
  correct: ChoiceKey;
  figure?: string;
  withdrawn?: boolean;
}

export interface QuestionPool {
  metadata: PoolMetadata;
  questions: Question[];
}

export interface PoolCatalogItem extends PoolMetadata {
  path: string;
  explanationPaths: Record<Locale, string>;
  examQuestionCount: number;
  passingScore: number;
}

export interface TermExplanation {
  term: string;
  translation?: string;
  note: string;
}

export interface Explanation {
  sourceQuestionId: string;
  reviewStatus: ReviewStatus;
  summary: string;
  whyCorrect: string;
  whyOthersWrong: Partial<Record<ChoiceKey, string>>;
  terms: TermExplanation[];
  memoryHint?: string;
}

export interface ExplanationSet {
  poolId: string;
  locale: Locale;
  generatedAt: string;
  explanations: Explanation[];
}

export interface QuestionProgress {
  questionId: string;
  attempts: number;
  correctAttempts: number;
  wrongAttempts: number;
  lastChoice?: ChoiceKey;
  lastAnsweredAt?: string;
  lastWrongAt?: string;
  missedClearedAt?: string;
  favorite: boolean;
  updatedAt: string;
}

export interface ExamAttempt {
  id: string;
  poolId: string;
  questionIds: string[];
  answers: Partial<Record<string, ChoiceKey>>;
  startedAt: string;
  completedAt?: string;
}

export interface ProgressSnapshot {
  schemaVersion: 1;
  profileId?: string;
  updatedAt: string;
  selectedPoolId: string;
  selectedMode: PracticeMode;
  questionProgress: Record<string, QuestionProgress>;
  examAttempts: ExamAttempt[];
}

export interface SyncProfile {
  profileId: string;
  syncSecret: string;
  recoveryPhrase: string;
  createdAt: string;
}

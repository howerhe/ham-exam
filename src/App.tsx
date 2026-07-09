import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import QRCode from "qrcode";
import {
  BookOpen,
  CheckCircle2,
  Cloud,
  Download,
  GitBranch,
  Heart,
  Languages,
  ListOrdered,
  RotateCcw,
  SlidersHorizontal,
  Shuffle,
  Star,
  Upload
} from "lucide-preact";
import type {
  ChoiceKey,
  Explanation,
  ExplanationSet,
  Locale,
  PoolCatalogItem,
  PracticeMode,
  ProgressSnapshot,
  Question,
  QuestionPool,
  SyncProfile
} from "./domain/types";
import { buildExamAttempt, scoreExam } from "./domain/exam";
import { getActiveQuestions, getReviewedExplanation, groupQuestionsByTopic, isCorrectAnswer } from "./domain/questions";
import {
  clearMissedQuestion,
  createInitialProgress,
  isMissedQuestion,
  mergeProgressSnapshots,
  normalizeProgressForCatalog,
  recordAnswer,
  setPracticeMode,
  setSelectedPool,
  toggleFavorite
} from "./domain/progress";
import { buildBackup, parseBackup } from "./lib/backup";
import { loadCatalog, loadExplanationSet, loadQuestionPool } from "./lib/data";
import { debounce } from "./lib/debounce";
import { defaultLocale, isLocale, locales, t as translate, type MessageKey } from "./lib/i18n";
import {
  clearSyncProfile,
  loadLocale,
  loadProgress,
  loadSyncProfile,
  saveLocale,
  saveProgress,
  saveSyncProfile
} from "./lib/storage";
import {
  createSyncProfile,
  deleteSyncProfile,
  pullSnapshot,
  pushSnapshot,
  rotateSyncKey
} from "./lib/syncClient";

type AppState = "loading" | "ready" | "error";
type SessionAnswerStatus = "correct" | "wrong";
type SupportPanel = "language" | "sync" | "rules";

const projectGithubUrl = "https://github.com/howerhe/ham-exam";
const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback": () => void;
          "error-callback": () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

const modes: Array<{ mode: PracticeMode; labelKey: MessageKey }> = [
  { mode: "sequential", labelKey: "modeSequential" },
  { mode: "random", labelKey: "modeRandom" },
  { mode: "missed", labelKey: "modeMissed" },
  { mode: "favorites", labelKey: "modeFavorites" },
  { mode: "exam", labelKey: "modeExam" }
];

export function App() {
  const [state, setState] = useState<AppState>("loading");
  const [error, setError] = useState<string>();
  const [catalog, setCatalog] = useState<PoolCatalogItem[]>([]);
  const [pool, setPool] = useState<QuestionPool>();
  const [explanationSet, setExplanationSet] = useState<ExplanationSet>();
  const [progress, setProgress] = useState<ProgressSnapshot>();
  const progressRef = useRef<ProgressSnapshot>();
  const [syncProfile, setSyncProfile] = useState<SyncProfile>();
  const [locale, setLocale] = useState<Locale>(defaultLocale);
  const [selectedTopic, setSelectedTopic] = useState<string>("all");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<ChoiceKey>();
  const [answered, setAnswered] = useState(false);
  const [sessionQuestionIds, setSessionQuestionIds] = useState<string[]>([]);
  const [sessionAnswers, setSessionAnswers] = useState<Record<string, SessionAnswerStatus>>({});
  const [sessionComplete, setSessionComplete] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string>();
  const [syncQr, setSyncQr] = useState<string>();
  const [turnstileToken, setTurnstileToken] = useState<string>();
  const [examAttemptId, setExamAttemptId] = useState<string>();
  const [openSupportPanel, setOpenSupportPanel] = useState<SupportPanel>();
  const studyMenuRef = useRef<HTMLDetailsElement>(null);
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string>();
  const localeLoadedRef = useRef(false);
  const tr = (key: MessageKey, params?: Record<string, string | number>) => translate(locale, key, params);

  useEffect(() => {
    void bootstrap();
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale === "zh-CN" ? "zh-Hans" : "en";
    if (!localeLoadedRef.current) return;
    void saveLocale(locale);
  }, [locale]);

  useEffect(() => {
    const selectedPoolId = progress?.selectedPoolId;
    if (state !== "ready" || !selectedPoolId || !catalog.length) return;
    if (explanationSet?.poolId === selectedPoolId && explanationSet.locale === locale) return;
    void loadExplanationsForLocale(catalog, selectedPoolId, locale);
  }, [catalog, explanationSet?.locale, explanationSet?.poolId, locale, progress?.selectedPoolId, state]);

  useEffect(() => {
    if (!progress) return;
    progressRef.current = progress;
    void saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    if (progress?.selectedMode !== "topic") return;
    const nextProgress = normalizeProgressMode(progress);
    progressRef.current = nextProgress;
    setProgress(nextProgress);
  }, [progress]);

  useEffect(() => {
    if (!progress || !syncProfile) return;
    const upload = debounce((snapshot: ProgressSnapshot) => {
      void pushSnapshot(syncProfile, snapshot).catch((reason: unknown) => {
        setSyncMessage(reason instanceof Error ? reason.message : tr("syncUploadFailed"));
      });
    }, 1200);
    upload(progress);
  }, [progress, syncProfile]);

  useEffect(() => {
    if (!turnstileSiteKey || syncProfile || openSupportPanel !== "sync" || turnstileWidgetIdRef.current) return;
    const container = turnstileContainerRef.current;
    if (!container) return;

    void loadTurnstile().then(() => {
      if (!window.turnstile || turnstileWidgetIdRef.current) return;
      turnstileWidgetIdRef.current = window.turnstile.render(container, {
        sitekey: turnstileSiteKey,
        callback: setTurnstileToken,
        "expired-callback": () => setTurnstileToken(undefined),
        "error-callback": () => setSyncMessage(tr("turnstileLoadFailed"))
      });
    }).catch(() => setSyncMessage(tr("turnstileLoadFailed")));
  }, [openSupportPanel, syncProfile]);

  const activeQuestions = useMemo(() => (pool ? getActiveQuestions(pool) : []), [pool]);
  const topicGroups = useMemo(() => groupQuestionsByTopic(activeQuestions), [activeQuestions]);
  const scopedPracticeQuestions = useMemo(() => {
    if (selectedTopic === "all") return activeQuestions;
    return topicGroups[selectedTopic] ?? [];
  }, [activeQuestions, selectedTopic, topicGroups]);
  const visibleQuestions = useMemo(() => {
    if (!progress) return [];
    if (progress.selectedMode === "missed") {
      return activeQuestions.filter((question) => isMissedQuestion(progress.questionProgress[question.id]));
    }
    if (progress.selectedMode === "favorites") {
      return activeQuestions.filter((question) => progress.questionProgress[question.id]?.favorite);
    }
    if (progress.selectedMode === "exam") {
      const attempt = progress.examAttempts.find((item) => item.id === examAttemptId);
      if (attempt) {
        return attempt.questionIds
          .map((id) => activeQuestions.find((question) => question.id === id))
          .filter((question): question is Question => Boolean(question));
      }
    }
    return scopedPracticeQuestions;
  }, [activeQuestions, examAttemptId, progress, scopedPracticeQuestions]);

  const currentQuestion = visibleQuestions[Math.min(questionIndex, Math.max(visibleQuestions.length - 1, 0))];
  useEffect(() => {
    if (!currentQuestion) return;
    setSessionQuestionIds((ids) => (ids.includes(currentQuestion.id) ? ids : [...ids, currentQuestion.id]));
  }, [currentQuestion?.id]);
  const currentExplanation = useMemo<Explanation | undefined>(() => {
    if (!currentQuestion || !explanationSet) return undefined;
    return getReviewedExplanation(explanationSet.explanations, currentQuestion.id, import.meta.env.DEV);
  }, [currentQuestion, explanationSet]);
  const selectedPool = catalog.find((item) => item.id === progress?.selectedPoolId);
  const favoriteQuestionIds = useMemo(() => {
    return new Set(
      Object.values(progress?.questionProgress ?? {})
        .filter((item) => item.favorite)
        .map((item) => item.questionId)
    );
  }, [progress?.questionProgress]);
  const isCurrentQuestionFavorite = currentQuestion ? favoriteQuestionIds.has(currentQuestion.id) : false;
  const isExamMode = progress?.selectedMode === "exam";
  const showsMissedRemoval = progress?.selectedMode === "missed" && Boolean(currentQuestion);
  const examAttempt = progress?.examAttempts.find((attempt) => attempt.id === examAttemptId);
  const examScore =
    isExamMode && selectedPool && examAttempt
      ? scoreExam(visibleQuestions, examAttempt.answers, selectedPool.passingScore)
      : undefined;
  const examCompleted = Boolean(examAttempt?.completedAt);
  const examAnsweredCount = examAttempt ? Object.keys(examAttempt.answers).length : 0;
  const examRemainingCount = Math.max(visibleQuestions.length - examAnsweredCount, 0);
  const effectivePassingScore = selectedPool ? Math.min(selectedPool.passingScore, visibleQuestions.length) : 0;
  const examWrongQuestions =
    isExamMode && examAttempt
      ? visibleQuestions.filter((question) => examAttempt.answers[question.id] !== question.correct)
      : [];
  useEffect(() => {
    if (!isExamMode || !currentQuestion || !examAttempt) return;
    const storedChoice = examAttempt.answers[currentQuestion.id] as ChoiceKey | undefined;
    setSelectedChoice(storedChoice);
    setAnswered(Boolean(storedChoice));
  }, [currentQuestion, examAttempt, isExamMode]);
  const effectiveSessionCount = currentQuestion
    ? new Set([...sessionQuestionIds, currentQuestion.id]).size
    : sessionQuestionIds.length;
  const useVisitedPosition = progress?.selectedMode === "random";
  const currentPosition = currentQuestion
    ? Math.min(visibleQuestions.length, Math.max(1, useVisitedPosition ? effectiveSessionCount : questionIndex + 1))
    : 0;
  const practiceStatus = getPracticeStatus(visibleQuestions, sessionAnswers);
  const progressLabel = tr("progressPosition", {
    current: currentPosition,
    total: visibleQuestions.length
  });
  const progressStatusText =
    isExamMode && selectedPool
      ? tr("examProgressStatus", {
          answered: examAnsweredCount,
          total: visibleQuestions.length,
          remaining: examRemainingCount
        })
      : tr("practiceProgressStatus", {
          correct: practiceStatus.correct,
          wrong: practiceStatus.wrong,
          remaining: practiceStatus.remaining
        });
  const examAnsweredPercent = visibleQuestions.length ? (examAnsweredCount / visibleQuestions.length) * 100 : 0;
  const correctFillWidth = isExamMode && !examCompleted ? examAnsweredPercent : practiceStatus.correctPercent;
  const wrongFillWidth = isExamMode && !examCompleted ? 0 : practiceStatus.wrongPercent;
  const correctFillClass = isExamMode && !examCompleted ? "progress-fill answered-fill" : "progress-fill correct-fill";
  const selectedModeKey = modes.find((item) => item.mode === progress?.selectedMode)?.labelKey;
  const selectedModeLabel = selectedModeKey ? tr(selectedModeKey) : "";
  const showsTopicScope = progress?.selectedMode === "sequential" || progress?.selectedMode === "random";
  const canAdvance = useVisitedPosition ? effectiveSessionCount < visibleQuestions.length : questionIndex < visibleQuestions.length - 1;
  const nextActionLabel = canAdvance ? tr("next") : isExamMode ? tr("finishExam") : tr("finishRound");
  const showAnswerDetails = answered && !isExamMode;
  const showExamResultOnly = isExamMode && sessionComplete && examCompleted;

  async function bootstrap() {
    try {
      const loadedCatalog = await loadCatalog();
      const storedProgress = await loadProgress();
      const storedLocale = await loadLocale();
      const effectiveLocale = storedLocale && isLocale(storedLocale) ? storedLocale : defaultLocale;
      const incomingSyncProfile = getSyncProfileFromHash();
      if (effectiveLocale !== locale) {
        setLocale(effectiveLocale);
      }
      localeLoadedRef.current = true;
      let initialProgress = normalizeProgressForCatalog(
        normalizeProgressMode(storedProgress ?? createInitialProgress(loadedCatalog[0].id)),
        loadedCatalog
      );
      let storedSyncProfile = await loadSyncProfile();
      if (incomingSyncProfile) {
        storedSyncProfile = incomingSyncProfile;
        await saveSyncProfile(incomingSyncProfile);
        clearLocationHash();
        try {
          const remote = await pullSnapshot(incomingSyncProfile);
          if (remote) {
            initialProgress = normalizeProgressForCatalog(
              normalizeProgressMode(mergeProgressSnapshots(initialProgress, remote)),
              loadedCatalog
            );
          }
          setSyncMessage(tr("syncLinkApplied"));
        } catch (reason) {
          setSyncMessage(reason instanceof Error ? reason.message : tr("syncPullFailed"));
        }
      } else if (location.hash.startsWith("#key=")) {
        setSyncMessage(tr("syncLinkInvalid"));
      }

      const initialExamAttemptId = findLatestExamAttemptId(initialProgress);
      if (initialProgress.selectedMode === "exam" && !initialExamAttemptId) {
        initialProgress = setPracticeMode(initialProgress, "sequential");
      }

      setCatalog(loadedCatalog);
      progressRef.current = initialProgress;
      setProgress(initialProgress);
      setSyncProfile(storedSyncProfile);
      await loadPoolBundle(loadedCatalog, initialProgress.selectedPoolId, initialExamAttemptId, effectiveLocale);
      setState("ready");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr("startError"));
      setState("error");
    }
  }

  async function loadPoolBundle(
    items: PoolCatalogItem[],
    poolId: string,
    nextExamAttemptId?: string,
    nextLocale = locale
  ) {
    const item = items.find((candidate) => candidate.id === poolId) ?? items[0];
    const [loadedPool, loadedExplanations] = await Promise.all([
      loadQuestionPool(item),
      loadExplanationSet(item, nextLocale)
    ]);
    setPool(loadedPool);
    setExplanationSet(loadedExplanations);
    setQuestionIndex(0);
    setSelectedChoice(undefined);
    setAnswered(false);
    setExamAttemptId(nextExamAttemptId);
    setSessionQuestionIds([]);
    setSessionAnswers({});
    setSessionComplete(false);
  }

  async function loadExplanationsForLocale(items: PoolCatalogItem[], poolId: string, nextLocale: Locale) {
    const item = items.find((candidate) => candidate.id === poolId) ?? items[0];
    setExplanationSet(await loadExplanationSet(item, nextLocale));
  }

  async function selectPool(poolId: string) {
    const currentProgress = progressRef.current ?? progress;
    if (!currentProgress) return;
    const nextProgress = setSelectedPool(currentProgress, poolId);
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    setSelectedTopic("all");
    closeStudyMenu();
    await loadPoolBundle(catalog, poolId, undefined, locale);
  }

  function selectMode(mode: PracticeMode) {
    const currentProgress = progressRef.current ?? progress;
    if (!currentProgress || !selectedPool) return;
    let nextProgress = setPracticeMode(currentProgress, mode);
    let nextExamAttemptId: string | undefined;

    if (mode === "exam" && pool) {
      const attempt = buildExamAttempt(selectedPool, pool.questions);
      nextProgress = {
        ...nextProgress,
        examAttempts: [...nextProgress.examAttempts, attempt],
        updatedAt: new Date().toISOString()
      };
      nextExamAttemptId = attempt.id;
    }

    progressRef.current = nextProgress;
    setProgress(nextProgress);
    setExamAttemptId(nextExamAttemptId);
    setSessionQuestionIds([]);
    setSessionAnswers({});
    setSessionComplete(false);
    resetQuestionState(0);
    closeStudyMenu();
  }

  function selectTopicScope(topic: string) {
    setSelectedTopic(topic);
    setSessionQuestionIds([]);
    setSessionAnswers({});
    setSessionComplete(false);
    resetQuestionState(0);
  }

  function answerQuestion(choice: ChoiceKey) {
    if (!progress || !currentQuestion) return;
    setSelectedChoice(choice);
    setAnswered(true);
    setSessionAnswers((answers) => ({
      ...answers,
      [currentQuestion.id]: isCorrectAnswer(currentQuestion, choice) ? "correct" : "wrong"
    }));

    if (progress.selectedMode === "exam" && examAttempt) {
      const updatedAttempts = progress.examAttempts.map((attempt) =>
        attempt.id === examAttempt.id
          ? {
              ...attempt,
              answers: {
                ...attempt.answers,
                [currentQuestion.id]: choice
              }
            }
          : attempt
      );
      const updatedProgress = { ...progress, examAttempts: updatedAttempts, updatedAt: new Date().toISOString() };
      const isLastExamQuestion = questionIndex >= visibleQuestions.length - 1;
      const nextProgress = isLastExamQuestion
        ? {
            ...updatedProgress,
            examAttempts: updatedAttempts.map((attempt) =>
              attempt.id === examAttempt.id ? { ...attempt, completedAt: new Date().toISOString() } : attempt
            )
          }
        : updatedProgress;
      progressRef.current = nextProgress;
      setProgress(nextProgress);
      if (isLastExamQuestion) {
        setSessionComplete(true);
        return;
      }
      resetQuestionState(questionIndex + 1);
      return;
    }

    const nextProgress = recordAnswer(progress, currentQuestion, choice);
    progressRef.current = nextProgress;
    setProgress(nextProgress);
  }

  function completeExam() {
    if (!progress || !examAttempt) return;
    const nextProgress = {
      ...progress,
      updatedAt: new Date().toISOString(),
      examAttempts: progress.examAttempts.map((attempt) =>
        attempt.id === examAttempt.id ? { ...attempt, completedAt: new Date().toISOString() } : attempt
      )
    };
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    setAnswered(true);
  }

  function nextQuestion() {
    if (!visibleQuestions.length || !answered) return;
    if (!canAdvance) {
      if (progress?.selectedMode === "exam" && !examAttempt?.completedAt) {
        completeExam();
      }
      setSessionComplete(true);
      return;
    }
    const nextIndex = progress?.selectedMode === "random" ? getRandomNextIndex() : (questionIndex + 1) % visibleQuestions.length;
    resetQuestionState(nextIndex);
  }

  function getRandomNextIndex(): number {
    const unvisited = visibleQuestions
      .map((question, index) => ({ question, index }))
      .filter((item) => !sessionQuestionIds.includes(item.question.id));
    const candidates = unvisited.length ? unvisited : visibleQuestions.map((question, index) => ({ question, index }));
    return candidates[Math.floor(Math.random() * candidates.length)].index;
  }

  function resetQuestionState(nextIndex: number) {
    setQuestionIndex(nextIndex);
    setSelectedChoice(undefined);
    setAnswered(false);
    setSessionComplete(false);
  }

  function closeStudyMenu() {
    if (studyMenuRef.current) {
      studyMenuRef.current.open = false;
    }
  }

  function restartPractice() {
    setSessionQuestionIds([]);
    setSessionAnswers({});
    resetQuestionState(0);
  }

  function updateFavorite() {
    const currentProgress = progressRef.current ?? progress;
    if (!currentProgress || !currentQuestion) return;
    const nextProgress = toggleFavorite(currentProgress, currentQuestion.id);
    progressRef.current = nextProgress;
    setProgress(nextProgress);
  }

  function removeCurrentMissedQuestion() {
    const currentProgress = progressRef.current ?? progress;
    if (!currentProgress || !currentQuestion) return;
    const removedQuestionId = currentQuestion.id;
    const nextProgress = clearMissedQuestion(currentProgress, removedQuestionId);
    const nextVisibleCount = Math.max(visibleQuestions.length - 1, 0);
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    setSessionQuestionIds((ids) => ids.filter((id) => id !== removedQuestionId));
    setSessionAnswers((answers) => {
      const nextAnswers = { ...answers };
      delete nextAnswers[removedQuestionId];
      return nextAnswers;
    });
    resetQuestionState(Math.min(questionIndex, Math.max(nextVisibleCount - 1, 0)));
  }

  async function startCloudSync() {
    try {
      if (turnstileSiteKey && !turnstileToken) {
        setSyncMessage(tr("turnstileRequired"));
        return;
      }
      const profile = await createSyncProfile(turnstileToken);
      setSyncProfile(profile);
      await saveSyncProfile(profile);
      if (progress) await pushSnapshot(profile, progress);
      const syncUrl = `${location.origin}${location.pathname}#sync=${encodeURIComponent(`${profile.profileId}.${profile.syncSecret}`)}`;
      setSyncQr(await QRCode.toDataURL(syncUrl, { margin: 1, width: 192 }));
      setTurnstileToken(undefined);
      turnstileWidgetIdRef.current = undefined;
      setSyncMessage(tr("syncCreated"));
    } catch (reason) {
      resetTurnstile(turnstileWidgetIdRef.current);
      setSyncMessage(reason instanceof Error ? reason.message : tr("syncCreateFailed"));
    }
  }

  async function pullCloudSync() {
    if (!syncProfile || !progress) return;
    try {
      const remote = await pullSnapshot(syncProfile);
      if (remote) {
        const nextProgress = normalizeProgressForCatalog(mergeProgressSnapshots(progress, remote), catalog);
        progressRef.current = nextProgress;
        setProgress(nextProgress);
      }
      setSyncMessage(tr("syncPulled"));
    } catch (reason) {
      setSyncMessage(reason instanceof Error ? reason.message : tr("syncPullFailed"));
    }
  }

  async function rotateCloudKey() {
    if (!syncProfile) return;
    try {
      const nextProfile = await rotateSyncKey(syncProfile);
      setSyncProfile(nextProfile);
      await saveSyncProfile(nextProfile);
      setSyncMessage(tr("syncKeyRotated"));
    } catch (reason) {
      setSyncMessage(reason instanceof Error ? reason.message : tr("syncKeyRotateFailed"));
    }
  }

  async function removeCloudProfile() {
    if (!syncProfile) return;
    try {
      await deleteSyncProfile(syncProfile);
      await clearSyncProfile();
      setSyncProfile(undefined);
      setSyncQr(undefined);
      setTurnstileToken(undefined);
      turnstileWidgetIdRef.current = undefined;
      setSyncMessage(tr("syncDeleted"));
    } catch (reason) {
      setSyncMessage(reason instanceof Error ? reason.message : tr("syncDeleteFailed"));
    }
  }

  function exportBackup() {
    if (!progress) return;
    const blob = new Blob([JSON.stringify(buildBackup(progress, syncProfile), null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ham-exam-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importBackup(file?: File) {
    if (!file) return;
    try {
      const backup = parseBackup(await file.text());
      const normalizedProgress = normalizeProgressForCatalog(normalizeProgressMode(backup.progress), catalog);
      const backupExamAttemptId = findLatestExamAttemptId(normalizedProgress);
      const nextProgress =
        normalizedProgress.selectedMode === "exam" && !backupExamAttemptId
          ? setPracticeMode(normalizedProgress, "sequential")
          : normalizedProgress;
      progressRef.current = nextProgress;
      setProgress(nextProgress);
      setExamAttemptId(backupExamAttemptId);
      setSessionQuestionIds([]);
      setSessionAnswers({});
      setSessionComplete(false);
      resetQuestionState(0);
      await saveProgress(nextProgress);
      if (backup.syncProfile) {
        setSyncProfile(backup.syncProfile);
        await saveSyncProfile(backup.syncProfile);
      }
      setSyncMessage(tr("backupImported"));
    } catch (reason) {
      setSyncMessage(reason instanceof Error ? reason.message : tr("backupImportFailed"));
    }
  }

  function getChoiceLabel(question: Question, choice?: ChoiceKey): string {
    if (!choice) return "-";
    const matchingChoice = question.choices.find((item) => item.key === choice);
    return matchingChoice ? `${choice}. ${matchingChoice.text}` : choice;
  }

  function selectLocale(nextLocale: Locale) {
    setLocale(nextLocale);
  }

  function getExplanationSummary(explanation: Explanation): string {
    return explanation.summary;
  }

  function getExplanationWhyCorrect(explanation: Explanation): string {
    return explanation.whyCorrect;
  }

  function getExplanationDistractors(explanation: Explanation): Partial<Record<ChoiceKey, string>> {
    return explanation.whyOthersWrong;
  }

  function getTermTranslation(term: Explanation["terms"][number]): string {
    return term.translation ?? "";
  }

  function getTermNote(term: Explanation["terms"][number]): string {
    return term.note;
  }

  function getMemoryHint(explanation: Explanation): string | undefined {
    return explanation.memoryHint;
  }

  const languagePanel = (
    <div className="support-panel language-panel">
      <h3>{tr("language")}</h3>
      <div className="language-options">
        {locales.map((item) => (
          <button
            key={item.locale}
            type="button"
            className={locale === item.locale ? "active" : ""}
            onClick={() => selectLocale(item.locale)}
          >
            <span>{item.shortLabel}</span>
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );

  const examRulesContent = selectedPool ? (
    <div className="support-panel support-rules-panel">
      <div className="sync-section-header">
        <h3>{tr("examRulesFor", { level: selectedPool.level.toUpperCase() })}</h3>
      </div>
      <ul>
        <li>{tr("examRuleCount", { count: selectedPool.examQuestionCount })}</li>
        <li>{tr("examRulePassing", { passing: selectedPool.passingScore })}</li>
        <li>{tr("examRuleSampleCap")}</li>
        <li>{tr("examRuleBehavior")}</li>
      </ul>
    </div>
  ) : null;

  const completionPanel = (
    <section className="complete-panel">
      {isExamMode && examScore && selectedPool ? (
        <>
          <h3>{examScore.passed ? tr("examPassed") : tr("examFailed")}</h3>
          <p>
            {tr("examScoreSummary", {
              correct: examScore.correct,
              total: examScore.total,
              passing: effectivePassingScore
            })}
          </p>
          <div className="wrong-review">
            <h4>{tr("wrongReview")}</h4>
            {examWrongQuestions.length ? (
              <ol>
                {examWrongQuestions.map((question) => (
                  <li key={question.id}>
                    <strong>{question.id}</strong>
                    <span>{question.text}</span>
                    <small>
                      {tr("yourAnswer")}: {getChoiceLabel(question, examAttempt?.answers[question.id] as ChoiceKey | undefined)}
                    </small>
                    <small>
                      {tr("correctAnswer")}: {getChoiceLabel(question, question.correct)}
                    </small>
                  </li>
                ))}
              </ol>
            ) : (
              <p>{tr("noWrongAnswers")}</p>
            )}
          </div>
          <button type="button" onClick={() => selectMode("exam")}>
            {tr("newExam")}
          </button>
        </>
      ) : (
        <>
          <h3>{tr("practiceComplete")}</h3>
          <p>{tr("practiceCompleteHint")}</p>
          <button type="button" onClick={restartPractice}>
            {tr("restartPractice")}
          </button>
        </>
      )}
    </section>
  );

  const syncControls = (
    <div className="sync-stack">
      <h2>{tr("sync")}</h2>
      <section className="sync-section">
        <div className="sync-section-header">
          <h3>{tr("backupSection")}</h3>
          <p>{tr("backupSectionHint")}</p>
        </div>
        <div className="sync-actions">
          <button type="button" className="secondary" onClick={exportBackup}>
            <Download size={16} />
            {tr("exportBackup")}
          </button>
          <label className="secondary file-action">
            <Upload size={16} />
            {tr("importBackup")}
            <input
              type="file"
              accept="application/json"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                void importBackup(file);
              }}
            />
          </label>
        </div>
      </section>
      <section className="sync-section">
        <div className="sync-section-header">
          <h3>{tr("cloudSection")}</h3>
          <p>{tr("cloudSectionHint")}</p>
        </div>
        {syncProfile ? (
          <>
            <p className="secret">{syncProfile.recoveryPhrase}</p>
            {syncQr && <img src={syncQr} alt="Sync QR code" />}
            <div className="sync-actions">
              <button type="button" onClick={pullCloudSync}>
                {tr("pullCloud")}
              </button>
              <button type="button" className="secondary" onClick={rotateCloudKey}>
                {tr("rotateKey")}
              </button>
            </div>
            <button type="button" className="danger" onClick={removeCloudProfile}>
              {tr("deleteCloudProfile")}
            </button>
          </>
        ) : (
          <>
            {turnstileSiteKey && <div ref={turnstileContainerRef} className="turnstile-widget" />}
            <button type="button" className="primary-sync" onClick={startCloudSync}>
              <Cloud size={16} />
              {tr("createSyncProfile")}
            </button>
          </>
        )}
      </section>
      {syncMessage && <p className="sync-message">{syncMessage}</p>}
    </div>
  );

  const studyControls = (
    <div className="study-controls">
      <label>
        {tr("pool")}
        <select value={progress?.selectedPoolId} onChange={(event) => void selectPool(event.currentTarget.value)}>
          {catalog.map((item) => (
            <option key={item.id} value={item.id}>
              {item.level.toUpperCase()} {item.isSample ? `(${tr("sample")})` : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="segmented" role="tablist" aria-label={tr("modeLabel")}>
        {modes.map((item) => (
          <button
            key={item.mode}
            type="button"
            className={progress?.selectedMode === item.mode ? "active" : ""}
            onClick={() => selectMode(item.mode)}
          >
            {modeIcon(item.mode)}
            {tr(item.labelKey)}
          </button>
        ))}
      </div>
      {isExamMode ? (
        <p className="exam-scope-note">{tr("examAllTopicsHint")}</p>
      ) : showsTopicScope ? (
        <label>
          {tr("topicScope")}
          <select value={selectedTopic} onChange={(event) => selectTopicScope(event.currentTarget.value)}>
            <option value="all">{tr("allTopics")}</option>
            {Object.keys(topicGroups).map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );

  const supportTools = (
    <div className="support-tools" aria-label={tr("appTools")}>
      <div className="support-tool-row">
        <button
          type="button"
          className={openSupportPanel === "language" ? "support-trigger active" : "support-trigger"}
          aria-expanded={openSupportPanel === "language"}
          onClick={() => setOpenSupportPanel(openSupportPanel === "language" ? undefined : "language")}
        >
          <Languages size={16} />
          <span>{tr("language")}</span>
        </button>
        <button
          type="button"
          className={openSupportPanel === "sync" ? "support-trigger active" : "support-trigger"}
          aria-expanded={openSupportPanel === "sync"}
          onClick={() => setOpenSupportPanel(openSupportPanel === "sync" ? undefined : "sync")}
        >
          <Cloud size={16} />
          <span>{tr("sync")}</span>
        </button>
        <button
          type="button"
          className={openSupportPanel === "rules" ? "support-trigger active" : "support-trigger"}
          aria-expanded={openSupportPanel === "rules"}
          onClick={() => setOpenSupportPanel(openSupportPanel === "rules" ? undefined : "rules")}
        >
          <BookOpen size={16} />
          <span>{tr("examRulesTitle")}</span>
        </button>
        <a className="support-trigger" href={projectGithubUrl} target="_blank" rel="noreferrer" title={tr("githubTitle")}>
          <GitBranch size={16} />
          <span>{tr("github")}</span>
        </a>
      </div>
      {openSupportPanel === "language" && languagePanel}
      {openSupportPanel === "sync" && <div className="support-panel support-sync-panel">{syncControls}</div>}
      {openSupportPanel === "rules" && examRulesContent}
    </div>
  );

  if (state === "loading") {
    return <main className="shell status">{tr("loading")}</main>;
  }

  if (state === "error") {
    return (
      <main className="shell status error">
        {tr("startError")}: {error}
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <img src="/logo.svg" alt="" aria-hidden="true" />
          <div className="brand-copy">
            <p className="eyebrow">{tr("appEyebrow")}</p>
            <h1>{tr("appTitle")}</h1>
          </div>
        </div>
        <div className="topbar-actions">
          <details className="study-menu" ref={studyMenuRef}>
            <summary>
              <SlidersHorizontal size={17} />
              <span className="pool-label">{selectedPool?.level.toUpperCase() ?? tr("pool")}</span>
              <strong className="mode-label">{selectedModeLabel || tr(modes[0].labelKey)}</strong>
            </summary>
            {studyControls}
          </details>
        </div>
      </header>

      <section className="workspace">
        <section className="question-panel">
          {!currentQuestion ? (
            <div className="empty-state">{tr("noQuestions")}</div>
          ) : showExamResultOnly ? (
            <>{completionPanel}</>
          ) : (
            <>
              <div className="progress-strip" aria-label={progressLabel}>
                <div className="progress-copy">
                  <span>{progressLabel}</span>
                  <small>{progressStatusText}</small>
                </div>
                {isExamMode && selectedPool && (
                  <dl className="exam-progress-cards">
                    <div>
                      <dt>{tr("answeredInExam")}</dt>
                      <dd>{examAnsweredCount}</dd>
                    </div>
                    <div>
                      <dt>{tr("remainingInExam")}</dt>
                      <dd>{examRemainingCount}</dd>
                    </div>
                    <div>
                      <dt>{tr("passingLine")}</dt>
                      <dd>{effectivePassingScore}</dd>
                    </div>
                </dl>
                )}
                <div className="progress-track" aria-hidden="true">
                  <div className={correctFillClass} style={{ width: `${correctFillWidth}%` }} />
                  <div className="progress-fill wrong-fill" style={{ width: `${wrongFillWidth}%` }} />
                </div>
              </div>
              <div className="question-heading">
                <span>
                  {currentQuestion.id} · {currentQuestion.subelement}/{currentQuestion.group}
                </span>
                <div className="question-tools">
                  {showsMissedRemoval && (
                    <button
                      type="button"
                      className="missed-clear"
                      onClick={removeCurrentMissedQuestion}
                      title={tr("removeMissed")}
                    >
                      <CheckCircle2 size={16} />
                      <span>{tr("removeMissed")}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-pressed={isCurrentQuestionFavorite}
                    className={isCurrentQuestionFavorite ? "favorite active" : "favorite"}
                    onClick={updateFavorite}
                    title={tr("toggleFavorite")}
                  >
                    <Heart size={18} />
                  </button>
                </div>
              </div>
              <h2>{currentQuestion.text}</h2>
              <div className="choices">
                {currentQuestion.choices.map((choice) => {
                  const isSelected = selectedChoice === choice.key;
                  const isCorrect = showAnswerDetails && choice.key === currentQuestion.correct;
                  const isWrong = showAnswerDetails && isSelected && !isCorrectAnswer(currentQuestion, choice.key);
                  return (
                    <button
                      type="button"
                      key={choice.key}
                      className={[
                        "choice",
                        isSelected ? "selected" : "",
                        isCorrect ? "correct" : "",
                        isWrong ? "wrong" : ""
                      ].join(" ")}
                      onClick={() => answerQuestion(choice.key)}
                    >
                      <strong>{choice.key}</strong>
                      <span>{choice.text}</span>
                    </button>
                  );
                })}
              </div>

              {showAnswerDetails && (
                <section className="explanation">
                  <h3>
                    {selectedChoice === currentQuestion.correct ? (
                      <>
                        <CheckCircle2 size={18} /> {tr("correct")}
                      </>
                    ) : (
                      <>
                        {tr("correctAnswer")}: {currentQuestion.correct}
                      </>
                    )}
                  </h3>
                  {currentExplanation ? (
                    <>
                      <p>{getExplanationSummary(currentExplanation)}</p>
                      <p>{getExplanationWhyCorrect(currentExplanation)}</p>
                      <div className="terms">
                        {currentExplanation.terms.map((term) => (
                          <span key={term.term}>
                            <strong>{term.term}</strong> {getTermTranslation(term)}
                            <small>{getTermNote(term)}</small>
                          </span>
                        ))}
                      </div>
                      {Object.keys(getExplanationDistractors(currentExplanation)).length > 0 && (
                        <div className="distractor-notes">
                          <h4>{tr("whyOthersWrong")}</h4>
                          <ul>
                            {Object.entries(getExplanationDistractors(currentExplanation)).map(([choice, note]) => (
                              <li key={choice}>
                                <strong>{choice}</strong>
                                <span>{note}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {getMemoryHint(currentExplanation) && <p className="hint">{getMemoryHint(currentExplanation)}</p>}
                    </>
                  ) : (
                    <p>{tr("noExplanation")}</p>
                  )}
                </section>
              )}

              <footer className="question-actions">
                {answered ? (
                  <button type="button" onClick={nextQuestion}>
                    {nextActionLabel}
                  </button>
                ) : (
                  <p className="answer-prompt">{tr("chooseAnswerToContinue")}</p>
                )}
              </footer>
              {sessionComplete && completionPanel}
            </>
          )}
          {supportTools}
        </section>
      </section>
    </main>
  );
}

function modeIcon(mode: PracticeMode) {
  if (mode === "sequential") return <ListOrdered size={14} />;
  if (mode === "random") return <Shuffle size={14} />;
  if (mode === "favorites") return <Star size={14} />;
  if (mode === "exam") return <BookOpen size={14} />;
  if (mode === "missed") return <RotateCcw size={14} />;
  return null;
}

function normalizeProgressMode(progress: ProgressSnapshot): ProgressSnapshot {
  if (progress.selectedMode !== "topic") return progress;
  return setPracticeMode(progress, "sequential");
}

function findLatestExamAttemptId(progress: ProgressSnapshot): string | undefined {
  const attempts = progress.examAttempts.filter((attempt) => attempt.poolId === progress.selectedPoolId);
  return [...attempts].reverse().find((attempt) => !attempt.completedAt)?.id;
}

function getSyncProfileFromHash(): SyncProfile | undefined {
  if (!location.hash.startsWith("#sync=")) return undefined;
  const value = decodeURIComponent(location.hash.slice("#sync=".length));
  const separatorIndex = value.indexOf(".");
  if (separatorIndex <= 0 || separatorIndex === value.length - 1) return undefined;
  const profileId = value.slice(0, separatorIndex);
  const syncSecret = value.slice(separatorIndex + 1);
  return {
    profileId,
    syncSecret,
    recoveryPhrase: formatRecoveryPhrase(syncSecret),
    createdAt: new Date().toISOString()
  };
}

function formatRecoveryPhrase(secret: string): string {
  return secret.match(/.{1,4}/g)?.join("-") ?? secret;
}

function clearLocationHash() {
  history.replaceState(null, document.title, `${location.pathname}${location.search}`);
}

function resetTurnstile(widgetId?: string) {
  setTimeout(() => {
    if (widgetId) {
      window.turnstile?.reset(widgetId);
    }
  }, 0);
}

let turnstileScriptPromise: Promise<void> | undefined;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  turnstileScriptPromise ??= new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Failed to load Turnstile.")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.dataset.turnstile = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Turnstile."));
    document.head.appendChild(script);
  });
  return turnstileScriptPromise;
}

function getPracticeStatus(
  questions: Question[],
  sessionAnswers: Record<string, SessionAnswerStatus>
): {
  correct: number;
  wrong: number;
  remaining: number;
  correctPercent: number;
  wrongPercent: number;
} {
  const total = Math.max(questions.length, 1);
  let correct = 0;
  let wrong = 0;

  for (const question of questions) {
    const status = sessionAnswers[question.id];
    if (status === "correct") {
      correct += 1;
      continue;
    }
    if (status === "wrong") {
      wrong += 1;
      continue;
    }
  }
  const remaining = Math.max(questions.length - correct - wrong, 0);

  return {
    correct,
    wrong,
    remaining,
    correctPercent: (correct / total) * 100,
    wrongPercent: (wrong / total) * 100
  };
}

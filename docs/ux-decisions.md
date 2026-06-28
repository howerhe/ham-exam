# UX Decisions

This document is the source of truth for product behavior and UI/UX decisions.
It is organized by topic, not by discussion chronology. Future updates should
revise the relevant section instead of mechanically appending notes to the end.

## Maintenance Rules

- Keep this file organized by topic, not by discussion order.
- Update an existing section when a new decision belongs to that topic.
- Add a new section only when no existing topic fits.
- Rewrite outdated decisions to reflect the current expected behavior.
- Keep rationale short, while preserving important tradeoffs.
- Write expected behavior clearly enough to guide both implementation and tests.

## Product Principles

- Question content is the primary surface. Controls should stay compact and contextual.
- Mobile should feel app-like: compact, direct, and free of sticky or misleading visual states.
- Desktop should use available width for useful context, not decorative emptiness.
- Progress indicators should reflect the current learning flow, not merely source order.
- UI state must match underlying state; it should not imply that an action is active or failed when it is not.
- v1 should avoid traditional accounts. Prefer local progress, backup import/export, and optional anonymous sync.

## Language And Content

Status: accepted

Expected behavior:
- The app UI is Chinese by default.
- Original exam question text and choices remain in English.
- Users can switch the app UI and reviewed explanations between Chinese and English.
- Explanations must include Chinese and English text, with key exam terminology preserved where useful.
- New content that appears in the UI or explanations must be added in both supported languages.
- Runtime AI explanation generation is out of scope for v1. Production should show reviewed explanation data by default.

Rationale:
- The app serves Chinese-speaking learners preparing for an English-language U.S. exam.
- Preserving English terminology helps users recognize real exam wording.
- English UI and explanation text supports learners who want to study without translation or compare meanings.

Implementation notes:
- Keep the language switch in the post-question tool row, not the top bar.
- Keep explanations separate from question pool data for easier review diffs and future locale changes.
- Language preference is a local setting and should not be merged into study progress sync.

## Main Layout

Status: accepted

Expected behavior:
- The main view focuses on one question at a time.
- The current pool and practice mode are accessible from the top-right study menu.
- The top bar shows the app logo and study menu.
- Secondary tools such as language, sync, exam rules, and project link live in a unified row after the question content.
- Infrequent controls should not compete with question content.
- Desktop may show supporting panels beside the question.
- Mobile should keep the question panel visually dominant.
- Desktop and mobile may scroll when content requires it.

Rationale:
- Users spend most of their time answering questions, so surrounding controls should not dominate the interface.

Implementation notes:
- Do not use large mode button grids on mobile.
- Do not show repetitive development or sample-data banners during normal use.
- Avoid excessive card nesting when a plain section or compact drawer is sufficient.

## Study Menu

Status: accepted

Expected behavior:
- The study menu shows the selected pool and selected mode on wider screens.
- On small screens, the pool label may be hidden, but the mode label must remain visible.
- Selecting a pool or mode closes the study menu.
- After mode selection, the menu must not continue covering the question area.
- Mode button labels must stay on one line.

Rationale:
- The study menu is a control surface, not learning content.
- Closing it after selection avoids later clicks being intercepted by an open menu.

Implementation notes:
- Avoid mobile sticky hover states that make text appear invisible.
- Apply hover color inversion only in environments that genuinely support pointer hover.

## Practice Modes

Status: accepted

Expected behavior:
- Sequential mode follows question pool order.
- Random mode picks from the current practice scope and tracks progress by visited questions in the current round.
- Missed mode shows questions whose latest wrong answer has not been manually cleared.
- Favorites mode shows all favorite questions and is not filtered by chapter.
- Mock exam mode draws questions according to exam rules, hides explanations during the exam, and shows results after completion.

Rationale:
- "Chapter" is a practice scope, not a primary mode alongside sequential, random, missed, favorites, or mock exam.
- Favorites are a personal collection. Filtering favorites by chapter would make the collection feel unexpectedly incomplete.
- Missed questions are a review queue. Chapter filtering for missed questions can be reconsidered later, but current behavior stays simple.

Implementation notes:
- Chapter scope applies only to sequential and random mode.
- Mock exam draws from all available chapters according to exam rules.

## Chapter Scope

Status: accepted

Expected behavior:
- Chapter scope appears only when the current mode is affected by it.
- Sequential mode and random mode can use chapter scope.
- Favorites mode ignores chapter scope.
- Mock exam mode ignores chapter scope.
- Missed mode currently ignores chapter scope.

Rationale:
- Scope controls should appear only when they change the result set.
- Mock exam should resemble the real exam by drawing from the full pool according to rules.

## Progress Indicator

Status: accepted

Expected behavior:
- The progress strip is part of the question panel.
- The progress strip shows current position and status summary together.
- Sequential mode position follows ordered question index.
- Random mode position follows visited question count in the current round, not original source order.
- Status text distinguishes correct, wrong, and unanswered counts.
- A separate progress drawer is unnecessary while this information is integrated into the progress strip.

Rationale:
- Progress should answer "where am I in this round?" rather than "where is this question in the original pool?"

Implementation notes:
- Avoid contradictory states such as "Question 1 / 4" while also showing "1 skipped" when nothing has been skipped.
- Restarting a practice round resets round progress.

## Answer Flow

Status: accepted

Expected behavior:
- Normal practice modes require choosing an answer before continuing.
- Normal practice modes do not offer an unanswered "next question" or skip action.
- After answering in normal practice, show correctness, correct answer, and explanation.
- In mock exam mode, selecting an answer advances directly to the next question.
- In mock exam mode, do not show per-question correctness or explanation.

Rationale:
- Normal practice emphasizes learning, so immediate feedback is useful.
- Mock exam emphasizes exam simulation, so feedback should wait until the result screen.

## Favorites

Status: accepted

Expected behavior:
- Favorite state updates immediately.
- Favoriting highlights the favorite button.
- Unfavoriting returns the button to its neutral visual state.
- Favorite state persists across mode switches.
- Favorites mode shows favorite questions without chapter filtering.

Rationale:
- Favorites are a stable personal collection, not a session-only state.
- Visual state must match stored state to avoid misleading the user.

Implementation notes:
- Derive favorite button state from progress by question id.
- Avoid hover styles that make an inactive favorite button look active on touch devices.

## Missed Questions

Status: accepted

Expected behavior:
- A wrong answer adds the question to missed mode.
- "Remove from missed" hides the question from missed mode.
- Removing from missed does not reset historical wrong attempt counts.
- A later wrong answer adds the question back to missed mode.
- After removing the current question from missed mode, move to the next missed question if one exists.

Rationale:
- Missed mode is a review queue.
- Wrong attempt count is learning history and should not be reset just to change queue membership.

Implementation notes:
- Use a clear timestamp or equivalent marker instead of mutating `wrongAttempts`.
- A question is missed when its latest wrong answer is newer than its missed-clear marker.

## Mock Exam

Status: accepted

Expected behavior:
- Mock exam shows exam question count, answered progress, remaining unanswered count, and passing line.
- A compact exam rules panel expands from the post-question tool row and explains official question count, passing score, sample-pool limits, and exam-mode answer flow.
- Technician, General, and Amateur Extra should use real exam question counts and scoring rules when full pools are available.
- With sample pools, effective counts may be capped by available questions, but pass/fail numbers must remain internally consistent.
- During the exam, selecting an answer automatically advances to the next question.
- After the final answer, the app shows the result screen directly.
- The result screen shows score, pass/fail, and wrong-answer review.
- Wrong-answer review includes both choice letters and choice text.
- When results are shown, the final question should not remain as the main question view.

Rationale:
- Mock exam should feel distinct from normal study modes.
- Result review should help users understand mistakes without mixing practice-mode explanations into the exam flow.

## Sync And Backup

Status: accepted

Expected behavior:
- Local backup and cloud sync are related but visually distinct.
- Backup import/export belongs in sync/backup controls, not the primary top bar.
- Sync belongs in the post-question tool row and expands inline when opened.
- Sync controls should use consistent spacing, font size, and button layout.
- Mobile and desktop use the same post-question tool row pattern.

Rationale:
- Backup and sync are important, but they are not part of the core answering loop.

Implementation notes:
- Anonymous sync uses a high-entropy secret.
- Sync links should place the secret in the URL fragment.
- Losing all linked devices plus the recovery key makes cloud recovery impossible.

## Visual States

Status: accepted

Expected behavior:
- Interactive controls should have clear hover states on pointer devices.
- Hover states should not create sticky active-like visuals on touch devices.
- If answer options invert on hover, both text and choice letters must remain readable.
- Active, hover, correct, wrong, and neutral states must remain distinct in light and dark mode.
- Button labels in compact layouts should not wrap awkwardly or split vertically.

Rationale:
- A study tool is used repeatedly, so small misleading visual states quickly become distracting.

Implementation notes:
- Put hover color inversion behind `(hover: hover) and (pointer: fine)`.
- Keep compact mode button labels on one line.

## Data And Question Pools

Status: accepted

Expected behavior:
- Development builds may include sample data.
- Full NCVEC pools should be imported through offline data tools.
- Withdrawn or deleted questions may be retained in source data for traceability, but should be excluded from practice and exams.
- Every active question must have valid choices and a correct answer.

Rationale:
- Static reviewed data keeps v1 simpler, cheaper to deploy, and usable offline after assets load.

Implementation notes:
- Track source metadata for each pool.
- Keep reviewed explanations separate from question data.

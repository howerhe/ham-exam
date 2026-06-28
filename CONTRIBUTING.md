# Contributing

Thanks for helping improve Ham Exam.

## Code

- Use clear English names for domain concepts.
- Keep comments in English.
- Prefer small modules with a single responsibility.
- Add tests for practice logic, exam scoring, data validation, and sync behavior.

## Data

- Verify NCVEC source URLs and errata before importing a full pool.
- Keep source metadata current.
- Do not mark AI-generated explanations as `reviewed` until a maintainer has checked them.
- Preserve English technical terms in Chinese explanations.

## Pull Requests

Before opening a pull request, run:

```bash
npm run test
npm run build
npm run data:validate
npm run data:check-explanations
```

# Ham Exam

轻量、开源、双语的美国业余无线电执照考试刷题学习 App。题目使用英文原文，界面和解析支持中文/英文切换，并保留关键英文术语。

Ham Exam is a lightweight, open-source, bilingual study app for U.S. amateur radio license exams. Questions stay in the original English, while the interface and explanations can switch between Chinese and English.

## 功能 / Features

- 支持 Technician、General、Amateur Extra 题库选择。  
  Select Technician, General, or Amateur Extra question pools.

- 支持顺序、随机、错题、收藏、章节范围和模考模式。  
  Practice with sequential, random, missed, favorites, topic scope, and mock exam modes.

- 界面和解析支持中文/英文切换，题目保持 NCVEC 英文原文。  
  Switch the interface and explanations between Chinese and English while preserving original NCVEC question text.

- 答题后按当前界面语言显示正确答案解析、术语说明、可用的干扰项说明和记忆提示。
  After answering, view localized correct-answer explanations, term notes, available distractor notes, and memory hints.

- 模考规则说明展示题数、及格线和样例题库限制。  
  Mock exam rules show question counts, passing scores, and sample-pool limitations.

- IndexedDB 本地保存进度，无需账号即可使用。  
  Progress is stored locally in IndexedDB and does not require an account.

- 可选匿名同步使用 Cloudflare Worker、D1 和高熵同步码。  
  Optional anonymous sync uses Cloudflare Worker, D1, and a high-entropy sync code.

- 支持导出/导入本地备份。  
  Export and import local backups.

- 提供离线维护工具，用于导入题库、校验数据和生成解析草稿。  
  Offline maintenance tools import pools, validate data, and generate explanation drafts.

## 当前数据状态 / Data Status

仓库内置 Technician、General 和 Amateur Extra 的全部有效题目文本及中英文解析，但尚未包含题面引用的配套图示。正式使用前仍应核对题库有效期、NCVEC 当前版本和最新 errata。

The repository includes all active Technician, General, and Amateur Extra question text with Chinese and English explanations, but not the figures referenced by some questions. Before studying, still verify each pool's effective dates, the current NCVEC release, and the latest errata.

相关 NCVEC 页面：

Relevant NCVEC pages:

- Technician: https://www.ncvec.org/index.php/2026-2030-technician-question-pool
- General: https://www.ncvec.org/index.php/2023-2027-general-question-pool-release
- Amateur Extra: https://www.ncvec.org/index.php/2024-2028-extra-class-question-pool-release

## 获取完整题库 / Getting Full Question Pools

完整题库需要从 NCVEC 下载当前有效的 pool 文件和 errata 文件。

Full pools should be downloaded from NCVEC, then checked against the current errata.

1. 打开对应 NCVEC 页面，下载最新 question pool 文件，优先使用结构更容易处理的 DOCX/文本版本；同时下载最新 errata。  
   Open the relevant NCVEC page, download the latest question pool file, preferably DOCX or text when available, and download the latest errata.

2. 按 errata 修正题库，或确认下载文件已经包含对应修订。  
   Apply the errata corrections, or confirm that the downloaded file already includes them.

3. 将题库整理成 normalized JSON，结构如下。  
   Normalize the pool into JSON with this shape.

```json
{
  "metadata": {
    "id": "technician-2026",
    "level": "technician",
    "title": "Technician Class Question Pool",
    "effectiveFrom": "2026-07-01",
    "effectiveTo": "2030-06-30",
    "sourceUrl": "https://www.ncvec.org/index.php/2026-2030-technician-question-pool",
    "errataVersion": "2026-02-19",
    "importedAt": "2026-06-27T00:00:00.000Z",
    "license": "NCVEC question pools are published for public use; verify current terms at source.",
    "isSample": false
  },
  "questions": []
}
```

4. 导入到 app 数据目录并校验。  
   Import the pool into the app data directory and validate it.

```bash
npm run data:import-pool -- tmp/technician-normalized.json public/data/pools/technician.json
npm run data:validate
```

5. 更新 `public/data/catalog.json` 中的 `id`、有效期、errata、`isSample` 和路径。  
   Update `id`, effective dates, errata metadata, `isSample`, and paths in `public/data/catalog.json`.

6. 生成中英文解析的结构草稿，再逐题人工撰写和审核。解析按 locale 分文件存放，完成审核后才将 `reviewStatus` 改为 `reviewed`。
   Generate structural Chinese and English drafts, then write and review every explanation individually. Explanations are stored in locale-specific files; change `reviewStatus` to `reviewed` only after review.

```bash
npm run data:generate-explanations
npm run data:check-explanations
```

`data:generate-explanations` 只会把带有 `[DRAFT]` 标记的结构草稿写入被 Git 忽略的 `tmp/explanation-drafts`，不会覆盖 `public/data` 中的正式解析。占位文字不是可发布的题解。

`data:generate-explanations` writes `[DRAFT]`-marked structural scaffolds only to the Git-ignored `tmp/explanation-drafts` directory; it never overwrites production explanations under `public/data`. Placeholder text is not publishable content.

解析文件应包含 `summary`、`whyCorrect`、`whyOthersWrong`、`terms` 和可选的 `memoryHint`。中文文件位于 `public/data/explanations/zh-CN`，英文文件位于 `public/data/explanations/en`，并由 `catalog.json` 的 `explanationPaths` 指向。当前 importer 期望输入已经是 normalized JSON；PDF/DOCX 原始抽取应作为单独的人工审核步骤。

Explanation files should include `summary`, `whyCorrect`, `whyOthersWrong`, `terms`, and optional `memoryHint`. Chinese files live under `public/data/explanations/zh-CN`, English files live under `public/data/explanations/en`, and `catalog.json` points to them through `explanationPaths`. The current importer expects already-normalized JSON; raw PDF/DOCX extraction should remain a separate human-reviewed step.

## 开发 / Development

安装依赖并启动开发服务器：

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

运行检查：

Run checks:

```bash
npm run test
npm run build
npm run data:validate
npm run data:check-explanations
```

## 数据工具 / Data Tools

校验 catalog、题库和解析文件。

Validate catalog, pool, and explanation files.

```bash
npm run data:validate
```

生成未审核的解析结构草稿到 `tmp/explanation-drafts`；该命令不会修改正式数据。

Generate unreviewed explanation scaffolds under `tmp/explanation-drafts`; this command does not modify production data.

```bash
npm run data:generate-explanations
```

导入 normalized pool JSON。

Import a normalized pool JSON file.

```bash
npm run data:import-pool -- input.json public/data/pools/technician.json
```

Importer 期望输入是包含 `metadata` 和 `questions` 的 normalized JSON。PDF/DOCX 抽取应先单独处理并审核，再导入。

The importer expects normalized JSON with `metadata` and `questions`. PDF/DOCX extraction should be handled and reviewed separately before import.

## 解析审核 / Explanation Review

AI 可以辅助起草，但每道解析都需要人工核对；生产环境默认只展示 `reviewStatus: "reviewed"` 的解析。

AI can assist with drafts, but every explanation requires human review; production should only show explanations marked `reviewed`.

审核时应检查：

Reviewers should verify:

- 正确答案解释是否准确。  
  The correct-answer explanation is accurate.

- 干扰项解释是否清楚。  
  Distractor explanations are clear.

- 英文关键术语是否保留。  
  Key English technical terms are preserved.

- 中文和英文解释是否一致。  
  Chinese and English explanations are consistent.

- 解析是否没有引入错误法规、错误安全建议或过度简化。  
  Explanations do not introduce incorrect regulations, unsafe advice, or oversimplifications.

## 同步与隐私 / Sync And Privacy

默认进度只存储在浏览器 IndexedDB。创建同步档案后，D1 只保存匿名 profile 和 progress snapshot，不保存邮箱、密码、姓名、题库正文或解析正文。

By default, progress stays in browser IndexedDB. When sync is enabled, D1 stores only an anonymous profile and progress snapshot. It does not store email, password, real name, question text, or explanation text.

重要限制：

Important limitations:

- 同步使用高熵 secret。  
  Sync uses a high-entropy secret.

- QR 同步链接把 secret 放在 URL fragment 中，例如 `#key=...`。  
  QR sync links place the secret in the URL fragment, such as `#key=...`.

- 如果所有已关联设备和恢复短语都丢失，云端恢复将无法完成。  
  If all linked devices and the recovery phrase are lost, cloud recovery is impossible.

- 推荐定期导出本地备份。  
  Backup export/import is recommended.

## Cloudflare 部署 / Cloudflare Deployment

1. 创建连接到本 GitHub 仓库的 Cloudflare Pages 项目。  
   Create a Cloudflare Pages project connected to this GitHub repository.

2. 设置 build command 为 `npm run build`。  
   Set the build command to `npm run build`.

3. 设置 output directory 为 `dist`。  
   Set the output directory to `dist`.

4. 创建 D1 database。  
   Create a D1 database.

5. 替换 `wrangler.toml` 中的 `database_id`。  
   Replace `database_id` in `wrangler.toml`.

6. 应用 schema。  
   Apply the schema.

```bash
npx wrangler d1 execute ham-exam --file worker/schema.sql
```

7. 根据你的 Cloudflare 设置部署 Worker，或通过 Pages Functions 绑定。  
   Deploy the Worker or bind it through Pages Functions according to your Cloudflare setup.

8. 将 `ALLOWED_ORIGIN` 设置为生产站点 origin。  
   Set `ALLOWED_ORIGIN` to your production origin.

9. 公开部署时，启用 Turnstile，并设置 Worker 变量 `TURNSTILE_REQUIRED=true` 和 `TURNSTILE_SECRET`；同时设置前端构建变量 `VITE_TURNSTILE_SITE_KEY`。  
   For public deployments, enable Turnstile, set Worker variables `TURNSTILE_REQUIRED=true` and `TURNSTILE_SECRET`, and set the frontend build variable `VITE_TURNSTILE_SITE_KEY`.

本地开发可保持 `TURNSTILE_REQUIRED=false` 且不设置 `VITE_TURNSTILE_SITE_KEY`。  
Local development can keep `TURNSTILE_REQUIRED=false` and omit `VITE_TURNSTILE_SITE_KEY`.

## 代码规范 / Code Style

- 代码、注释和 docstring 使用英文。  
  Code, comments, and docstrings are written in English.

- README 保持中文/英文双语且内容对应。  
  README stays bilingual with matching Chinese and English content.

- 领域命名应明确，例如 `QuestionPool`、`ExamAttempt`、`ProgressSnapshot`、`SyncProfile`、`Explanation`。  
  Domain names should be explicit, such as `QuestionPool`, `ExamAttempt`, `ProgressSnapshot`, `SyncProfile`, and `Explanation`.

- 注释用于解释领域规则、导入细节或同步假设，不重复显而易见的代码。  
  Comments should explain domain rules, import quirks, or sync assumptions, not restate obvious code.

## 许可证 / License

MIT

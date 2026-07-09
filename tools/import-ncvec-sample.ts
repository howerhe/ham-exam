import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type {
  ChoiceKey,
  Explanation,
  ExplanationSet,
  LicenseLevel,
  Locale,
  PoolCatalogItem,
  PoolMetadata,
  Question,
  QuestionPool,
  TermExplanation
} from "../src/domain/types";
import { validateQuestionPool } from "../src/domain/questions";

interface SourceConfig {
  level: LicenseLevel;
  prefix: "T" | "G" | "E";
  sourceDocx: string;
  outputPool: string;
  outputExplanations: Record<Locale, string>;
  metadata: PoolMetadata;
}

const importedAt = "2026-06-28T00:00:00.000Z";
const license = "NCVEC question pools are published for public use; verify current terms at source.";
const locales: Locale[] = ["zh-CN", "en"];

const sources: SourceConfig[] = [
  {
    level: "technician",
    prefix: "T",
    sourceDocx: "tmp/ncvec-source/technician.docx",
    outputPool: "public/data/pools/technician.json",
    outputExplanations: {
      "zh-CN": "public/data/explanations/zh-CN/technician.json",
      en: "public/data/explanations/en/technician.json"
    },
    metadata: {
      id: "technician-2026",
      level: "technician",
      title: "Technician Class Question Pool",
      effectiveFrom: "2026-07-01",
      effectiveTo: "2030-06-30",
      sourceUrl: "https://www.ncvec.org/index.php/2026-2030-technician-question-pool",
      errataVersion: "2026-02-19",
      importedAt,
      license,
      isSample: false
    }
  },
  {
    level: "general",
    prefix: "G",
    sourceDocx: "tmp/ncvec-source/general.docx",
    outputPool: "public/data/pools/general.json",
    outputExplanations: {
      "zh-CN": "public/data/explanations/zh-CN/general.json",
      en: "public/data/explanations/en/general.json"
    },
    metadata: {
      id: "general-2023",
      level: "general",
      title: "General Class Question Pool",
      effectiveFrom: "2023-07-01",
      effectiveTo: "2027-06-30",
      sourceUrl: "https://www.ncvec.org/index.php/2023-2027-general-question-pool-release",
      errataVersion: "2026-02-04-6th",
      importedAt,
      license,
      isSample: false
    }
  },
  {
    level: "extra",
    prefix: "E",
    sourceDocx: "tmp/ncvec-source/extra.docx",
    outputPool: "public/data/pools/extra.json",
    outputExplanations: {
      "zh-CN": "public/data/explanations/zh-CN/extra.json",
      en: "public/data/explanations/en/extra.json"
    },
    metadata: {
      id: "extra-2024",
      level: "extra",
      title: "Amateur Extra Class Question Pool",
      effectiveFrom: "2024-07-01",
      effectiveTo: "2028-06-30",
      sourceUrl: "https://www.ncvec.org/index.php/2024-2028-extra-class-question-pool-release",
      errataVersion: "2026-02-04-4th",
      importedAt,
      license,
      isSample: false
    }
  }
];

async function main(): Promise<void> {
  for (const source of sources) {
    const questions = parseQuestions(source).filter(isImportableQuestion);
    const pool: QuestionPool = {
      metadata: source.metadata,
      questions
    };
    const errors = validateQuestionPool(pool);
    if (errors.length) {
      throw new Error(errors.join("\n"));
    }

    await writeJson(source.outputPool, pool);

    for (const locale of locales) {
      const explanations: ExplanationSet = {
        poolId: source.metadata.id,
        locale,
        generatedAt: importedAt,
        explanations: questions.map((question) => buildExplanation(question, locale))
      };
      await writeJson(source.outputExplanations[locale], explanations);
    }

    console.log(`Imported ${questions.length} ${source.level} questions`);
  }

  const catalog: PoolCatalogItem[] = sources.map((source) => ({
    ...source.metadata,
    path: `/data/pools/${source.level}.json`,
    explanationPaths: {
      "zh-CN": `/data/explanations/zh-CN/${source.level}.json`,
      en: `/data/explanations/en/${source.level}.json`
    },
    examQuestionCount: source.level === "extra" ? 50 : 35,
    passingScore: source.level === "extra" ? 37 : 26
  }));
  await writeJson("public/data/catalog.json", catalog);
}

function isImportableQuestion(question: Question): boolean {
  return !question.withdrawn && Boolean(question.text.trim()) && question.choices.length === 4;
}

function parseQuestions(source: SourceConfig): Question[] {
  const paragraphs = readDocxParagraphs(resolve(process.cwd(), source.sourceDocx));
  const questions: Question[] = [];
  const header = new RegExp(`^(${source.prefix}\\d[A-Z]\\d{2})\\s+\\(([A-D])\\)`);
  let current: Question | undefined;
  let currentChoice: ChoiceKey | undefined;

  for (const raw of paragraphs) {
    const line = normalizeLine(raw);
    if (!line) continue;
    if (line === "~~" || line.startsWith("~~~~End of question pool text")) {
      current = undefined;
      currentChoice = undefined;
      continue;
    }

    const headerMatch = line.match(header);
    if (headerMatch) {
      const id = headerMatch[1];
      current = {
        id,
        poolId: source.metadata.id,
        level: source.level,
        subelement: id.slice(0, 2),
        group: id.slice(2, 3),
        text: "",
        choices: [],
        correct: headerMatch[2] as ChoiceKey
      };
      questions.push(current);
      currentChoice = undefined;
      continue;
    }

    if (!current) continue;
    if (/^(Question\s+)?(deleted|removed from use|withdrawn)/i.test(line)) {
      current.withdrawn = true;
      continue;
    }

    const choiceMatch = line.match(/^([A-D])\.\s*(.+)$/);
    if (choiceMatch) {
      currentChoice = choiceMatch[1] as ChoiceKey;
      current.choices.push({ key: currentChoice, text: choiceMatch[2].trim() });
      continue;
    }

    if (currentChoice) {
      const choice = current.choices.find((item) => item.key === currentChoice);
      if (choice) choice.text = `${choice.text} ${line}`;
    } else {
      current.text = current.text ? `${current.text} ${line}` : line;
    }
  }

  return questions;
}

function readDocxParagraphs(path: string): string[] {
  const xml = execFileSync("unzip", ["-p", path, "word/document.xml"], {
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024
  });
  const paragraphs = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  return paragraphs.map((paragraph) => {
    const parts: string[] = [];
    const tokens = paragraph.match(/<w:t\b[^>]*>[\s\S]*?<\/w:t>|<w:tab\/>|<w:br\b[^>]*\/>/g) ?? [];
    for (const token of tokens) {
      if (token.startsWith("<w:t")) {
        parts.push(decodeXml(token.replace(/^<w:t\b[^>]*>/, "").replace(/<\/w:t>$/, "")));
      } else if (token.startsWith("<w:tab")) {
        parts.push(" ");
      } else {
        parts.push(" ");
      }
    }
    return parts.join("");
  });
}

function normalizeLine(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'");
}

function buildExplanation(question: Question, locale: Locale): Explanation {
  const correctChoice = question.choices.find((choice) => choice.key === question.correct);
  if (!correctChoice) throw new Error(`${question.id}: missing correct choice`);
  const detail = explanationDetails[question.id];
  const terms = (detail?.terms ?? extractTerms(question, correctChoice.text)).map((term) => localizeTerm(term, locale));
  const base = {
    sourceQuestionId: question.id,
    reviewStatus: "draft",
    terms
  } satisfies Pick<Explanation, "sourceQuestionId" | "reviewStatus" | "terms">;

  if (locale === "zh-CN") {
    return {
      ...base,
      summary: detail?.zhSummary ?? generatedSummary(question, correctChoice, locale),
      whyCorrect: detail?.zhWhyCorrect ?? generatedWhyCorrect(question, correctChoice, locale),
      whyOthersWrong: distractorNotes[question.id]?.zh ?? generatedDistractorNotes(question, correctChoice, locale),
      memoryHint: detail?.zhMemoryHint ?? generatedMemoryHint(question, correctChoice, terms, locale)
    };
  }

  return {
    ...base,
    summary: detail?.enSummary ?? generatedSummary(question, correctChoice, locale),
    whyCorrect: detail?.enWhyCorrect ?? generatedWhyCorrect(question, correctChoice, locale),
    whyOthersWrong: distractorNotes[question.id]?.en ?? generatedDistractorNotes(question, correctChoice, locale),
    memoryHint: detail?.enMemoryHint ?? generatedMemoryHint(question, correctChoice, terms, locale)
  };
}

function generatedSummary(question: Question, correctChoice: { key: ChoiceKey; text: string }, locale: Locale): string {
  const answer = trimSentence(correctChoice.text, 170);
  const stem = trimSentence(question.text, 190);
  const variant = stableVariant(question.id, 3);

  if (locale === "zh-CN") {
    const templates = [
      `题干问的是“${stem}”。正确答案是 ${question.correct}. ${answer}，复习时要把这个问法和该精确表述配对。`,
      `这道题的判断点在题干限定的条件，而不是相近主题。这里应选 ${question.correct}. ${answer}。`,
      `遇到“${stem}”这种问法，先确认题干要的是定义、数值还是规则边界，再对应到 ${question.correct}. ${answer}。`
    ];
    return templates[variant];
  }

  const templates = [
    `The stem asks, "${stem}". The credited answer is ${question.correct}. ${answer}; pair that wording with this exact prompt.`,
    `The deciding detail is the condition named in the stem, not just the surrounding topic. Choose ${question.correct}. ${answer}.`,
    `For "${stem}", identify whether the item asks for a definition, value, or rule boundary, then match it to ${question.correct}. ${answer}.`
  ];
  return templates[variant];
}

function generatedWhyCorrect(question: Question, correctChoice: { key: ChoiceKey; text: string }, locale: Locale): string {
  const answer = trimSentence(correctChoice.text, 180);
  const stem = trimSentence(question.text, 180);
  const anchor = inferTopic(question, locale);
  const variant = stableVariant(`${question.id}-why`, 4);

  if (locale === "zh-CN") {
    const templates = [
      `${question.correct} 直接回答了题干“${stem}”里的限制条件：${answer}。这类题要按原文边界、数值或定义来选。`,
      `选项 ${question.correct} 的表述是“${answer}”，它和题干要求的 ${anchor} 条件一致。`,
      `${answer} 是这道题要记住的落点；其他选项即使有相关词，也没有完整满足题干限定。`,
      `这里要避免把相近概念混在一起。题干锁定的是 ${anchor}，选项 ${question.correct} 正好落在这个范围内。`
    ];
    return templates[variant];
  }

  const templates = [
    `${question.correct} answers the limiting condition in "${stem}": ${answer}. Use the exact boundary, value, or rule wording here.`,
    `Choice ${question.correct} says "${answer}", which matches the ${anchor} condition named by the stem.`,
    `${answer} is the point to retain. The other choices may use related terms, but they do not fully satisfy this stem.`,
    `Keep the nearby concepts separate: the stem narrows the issue to ${anchor}, and choice ${question.correct} stays within that scope.`
  ];
  return templates[variant];
}

function generatedDistractorNotes(
  question: Question,
  correctChoice: { key: ChoiceKey; text: string },
  locale: Locale
): Partial<Record<ChoiceKey, string>> {
  const stem = trimSentence(question.text, 120);
  const correct = trimSentence(correctChoice.text, 120);
  const correctIncludesAll = /\ball (of )?(these|the) choices\b/i.test(correctChoice.text);
  return Object.fromEntries(
    question.choices
      .filter((choice) => choice.key !== question.correct)
      .map((choice) => {
        const wrongText = trimSentence(choice.text, 110);
        if (locale === "zh-CN") {
          const note = correctIncludesAll
            ? `${choice.key}. ${wrongText} 可能本身相关，但只选这一项不完整；题库给出的答案是 ${question.correct}. ${correct}。`
            : `${choice.key}. ${wrongText} 没有完整回答“${stem}”这个限定；本题要选 ${question.correct}. ${correct}。`;
          return [choice.key, note];
        }
        const note = correctIncludesAll
          ? `${choice.key}. ${wrongText} may be relevant, but choosing only that item is incomplete; the pool credits ${question.correct}. ${correct}.`
          : `${choice.key}. ${wrongText} does not fully answer "${stem}"; this item is keyed to ${question.correct}. ${correct}.`;
        return [choice.key, note];
      })
  );
}

function generatedMemoryHint(
  question: Question,
  correctChoice: { key: ChoiceKey; text: string },
  terms: TermExplanation[],
  locale: Locale
): string {
  const anchor = terms[0]?.term ?? inferTopic(question, "en");
  const answer = trimSentence(correctChoice.text, 90);
  const variant = stableVariant(`${question.id}-hint`, 3);

  if (locale === "zh-CN") {
    const templates = [
      `把 ${anchor} 和 “${answer}” 绑在一起记。`,
      `复习时先认出 ${anchor}，再回到这个答案：${answer}。`,
      `这题的记忆钩子是 ${anchor} -> ${answer}。`
    ];
    return templates[variant];
  }

  const templates = [
    `Pair ${anchor} with "${answer}".`,
    `When you see ${anchor}, come back to this answer: ${answer}.`,
    `Memory hook: ${anchor} -> ${answer}.`
  ];
  return templates[variant];
}

function inferTopic(question: Question, locale: Locale): string {
  const text = `${question.text} ${question.choices.map((choice) => choice.text).join(" ")}`.toLowerCase();
  const topic =
    text.match(/\b(fcc|part 97|license|uls|csce|grant|control operator|station licensee)\b/)
      ? ["FCC/Part 97 规则和执照权限", "FCC/Part 97 rules and licensing"]
      : text.match(/\b(mhz|khz|ghz|meter|meters|band|frequency|channel|emission|bandwidth|phone|cw|ssb|usb|lsb|data)\b/)
        ? ["频率、波段和发射权限", "frequency, bands, and emission privileges"]
      : text.match(/\b(volt|ampere|ohm|resistance|current|power|watt|impedance|reactance|capacitance|inductance|swr|db|logic|gate|flip-flop|boolean|binary|op-amp)\b/)
          ? ["电路数值和射频基础", "circuit values and RF fundamentals"]
        : text.match(/\b(antenna|dipole|vertical|yagi|beam|feed line|coax|radiation|polarization|gain)\b/)
          ? ["天线和馈线概念", "antenna and feed-line concepts"]
          : text.match(/\b(safety|exposure|rf exposure|ground|lightning|fuse|shock|hazard|tower)\b/)
            ? ["安全和 RF 暴露要求", "safety and RF exposure"]
              : text.match(/\b(interference|spurious|harmonic|filter|splatter|overmodulation)\b/)
                ? ["干扰控制和信号质量", "interference control and signal quality"]
                : text.match(/\b(digital|packet|ft8|rtty|psk|aprs|protocol|internet|email)\b/)
                  ? ["数字模式和通信程序", "digital modes and operating procedures"]
                  : ["业余无线电考试中的核心概念", "a core amateur-radio exam concept"];

  return locale === "zh-CN" ? topic[0] : topic[1];
}

function trimSentence(value: string, maxLength: number): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength - 1).trim()}...` : normalized;
}

function stableVariant(seed: string, modulo: number): number {
  let hash = 0;
  for (const character of seed) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return hash % modulo;
}

function localizeTerm(term: DraftTerm, locale: Locale): TermExplanation {
  if (locale === "zh-CN") {
    return {
      term: term.term,
      translation: term.zhTranslation,
      note: term.zhNote
    };
  }

  return {
    term: term.term,
    note: term.enNote
  };
}

interface ExplanationDetail {
  zhSummary: string;
  zhWhyCorrect: string;
  enSummary: string;
  enWhyCorrect: string;
  zhMemoryHint: string;
  enMemoryHint: string;
  terms: DraftTerm[];
}

interface DraftTerm {
  term: string;
  zhTranslation: string;
  zhNote: string;
  enNote: string;
}

const explanationDetails: Record<string, ExplanationDetail> = {
  T1A01: detail(
    "Amateur Radio Service 的 Basis and Purpose 包括提升无线电技术和通信能力。",
    "Part 97 的宗旨之一是推进 radio art 的技术和通信能力，因此 C 正确；它不是为了尽可能提供个人通信，也不是专门为了比赛。",
    "The Basis and Purpose of the Amateur Radio Service includes advancing technical and communication skills.",
    "Part 97 explicitly includes advancing skills in the technical and communication phases of the radio art, so C is correct. Personal communications and contesting are not the stated purpose.",
    "宗旨关键词：advance skills。",
    "Purpose keyword: advance skills.",
    [term("Amateur Radio Service", "业余无线电业务"), term("radio art", "无线电技术")]
  ),
  T1A02: detail(
    "美国业余无线电规则由 FCC 监管和执法。",
    "FCC 是 Federal Communications Commission，负责美国无线电频谱管理和 Part 97 执法。",
    "The FCC regulates and enforces U.S. amateur radio rules.",
    "The Federal Communications Commission manages U.S. radio spectrum rules and enforces Part 97, so C is correct.",
    "美国规则和执法：FCC。",
    "U.S. rules and enforcement: FCC.",
    [term("FCC", "美国联邦通信委员会"), term("Part 97", "FCC 业余无线电规则")]
  ),
  T1A03: detail(
    "FCC 鼓励在 phone emission 中用 phonetic alphabet 做电台识别。",
    "规则鼓励语音通信时使用 phonetic alphabet 来让呼号更清楚，但并不把它列为所有应急或国际通联的硬性要求。",
    "FCC rules encourage using a phonetic alphabet for station identification on phone emissions.",
    "The rules encourage phonetics on voice transmissions so call signs are copied clearly, but they do not require it for every emergency or foreign contact.",
    "Phone 下拼呼号：encouraged，不是 required。",
    "On phone, phonetics are encouraged, not universally required.",
    [term("phonetic alphabet", "字母解释法"), term("phone emissions", "语音发射")]
  ),
  T1A04: detail(
    "通过考试后，FCC 通过 email 发送下载 license grant 的链接。",
    "现在正式通知来自 FCC 的电子邮件，里面有下载执照授权文件的链接；不是 VE 或邮寄纸质执照。",
    "After passing, official notice comes by email from the FCC with a link to download the license grant.",
    "The FCC sends the official email and download link for the license grant. The VE team does not issue the grant, and routine paper mail is not the notification method.",
    "新执照通知：FCC email。",
    "New license notice: FCC email.",
    [term("license grant", "执照授权"), term("FCC", "美国联邦通信委员会")]
  ),
  T1A05: detail(
    "执照出现在 FCC ULS database 中，才证明 FCC 已经签发。",
    "CSCE 只证明考试通过；真正的 operator/primary station license grant 以 ULS 数据库记录为准。",
    "The license appearing in the FCC ULS database proves the grant has been issued.",
    "A CSCE only shows exam credit. The actual operator/primary station license grant exists when it appears in the FCC ULS database.",
    "考试通过看 CSCE；执照签发看 ULS。",
    "Exam credit is CSCE; issued license is ULS.",
    [term("ULS", "统一许可系统"), term("CSCE", "考试合格证书")]
  ),
  T1A06: detail(
    "HF 自动控制传播信标位于 10 米 28.200-28.300 MHz。",
    "Technician 题库里问 automatically controlled amateur propagation beacons，要记住 10 meters 的 28.200 到 28.300 MHz。",
    "Automatically controlled amateur propagation beacons are found on 10 meters from 28.200 to 28.300 MHz.",
    "For Technician privileges, the specific HF beacon segment to remember is 28.200-28.300 MHz on the 10-meter band.",
    "Beacon 段：28.200 到 28.300。",
    "Beacon segment: 28.200 to 28.300.",
    [term("beacon", "信标"), term("10 meters", "10 米波段")]
  ),
  T1A07: detail(
    "Part 97 中 space station 是位于地表 50 km 以上的业余电台。",
    "定义看位置高度：more than 50 km above Earth's surface；不等同于任何卫星，也不要求载人。",
    "Under Part 97, a space station is an amateur station more than 50 km above Earth's surface.",
    "The definition is based on location: an amateur station more than 50 km above Earth. It is not simply any satellite, nor must it be crewed.",
    "Space station 定义抓 50 km。",
    "Space station definition: 50 km.",
    [term("space station", "空间电台"), term("Part 97", "FCC 业余无线电规则")]
  ),
  T1A08: detail(
    "中继和辅助电台的收发信道由本地认可的 Volunteer Frequency Coordinator 推荐。",
    "Frequency Coordinator 由本地业余无线电群体认可，负责协调 repeater/auxiliary channel 以减少互扰。",
    "Transmit/receive channels for repeaters and auxiliary stations are recommended by a locally recognized Volunteer Frequency Coordinator.",
    "A Volunteer Frequency Coordinator is recognized by local amateurs and coordinates repeater or auxiliary channels to reduce interference.",
    "Repeater 频道协调：Volunteer Frequency Coordinator。",
    "Repeater channel coordination: Volunteer Frequency Coordinator.",
    [term("Frequency Coordinator", "频率协调员"), term("repeater", "中继台")]
  ),
  T1A09: detail(
    "Frequency Coordinator 由当地或区域内有资格设中继/辅助电台的业余操作员选择。",
    "FCC 不直接任命这个角色；选择权来自本地或区域 amateur operators。",
    "A Frequency Coordinator is selected by eligible amateur operators in a local or regional area.",
    "The FCC does not appoint this role directly. Local or regional amateur operators whose stations are eligible for repeater or auxiliary operation select the coordinator.",
    "谁选协调员：本地/区域业余操作员。",
    "Who selects the coordinator: local or regional amateurs.",
    [term("Frequency Coordinator", "频率协调员"), term("auxiliary station", "辅助电台")]
  ),
  T1A10: detail(
    "担任 RACES 电台控制操作员，除 FCC 执照外还要有民防组织当前登记认证。",
    "RACES 属于民防应急通信体系，所以 control operator 需要 civil defense organization 的 current enrollment certification。",
    "A RACES control operator needs a current enrollment certification from a civil defense organization in addition to an FCC amateur license.",
    "RACES is tied to civil defense emergency communications, so the extra requirement is certification of current enrollment by a civil defense organization.",
    "RACES 多一个条件：civil defense enrollment。",
    "RACES adds one condition: civil defense enrollment.",
    [term("RACES", "无线电业余民防应急服务"), term("control operator", "控制操作员")]
  ),
  G1A01: detail(
    "General 级在 80、40、20、15 米波段并不能使用全部频段。",
    "这些 HF band 里有部分频率保留给 Amateur Extra 等更高级权限，General 不能在那些部分发射。",
    "General class licensees do not have full privileges on 80, 40, 20, and 15 meters.",
    "Parts of those HF bands are reserved for higher class privileges, especially Amateur Extra, so General operators cannot transmit everywhere on them.",
    "General 的不完整 HF 段：80/40/20/15。",
    "General partial HF bands: 80/40/20/15.",
    [term("General class", "General 级"), term("HF bands", "HF 波段")]
  ),
  G1A02: detail(
    "30 米波段禁止 phone operation。",
    "30 meters 主要限于数据和 CW 等窄带发射，phone 不允许。",
    "Phone operation is prohibited on 30 meters.",
    "The 30-meter band is limited to narrower emissions such as CW and data; phone operation is not permitted.",
    "30 米：no phone。",
    "30 meters: no phone.",
    [term("30 meters", "30 米波段"), term("phone operation", "语音操作")]
  ),
  G1A03: detail(
    "30 米波段禁止 image transmission。",
    "30 meters 的发射类型限制排除了 image，考试常把 phone/image 都和 30 meters 关联起来。",
    "Image transmission is prohibited on 30 meters.",
    "The emission restrictions on 30 meters exclude image transmissions. This band is often tested for both no-phone and no-image rules.",
    "30 米：no image。",
    "30 meters: no image.",
    [term("image transmission", "图像传输"), term("30 meters", "30 米波段")]
  ),
  G1A05: detail(
    "General 级不能在 7.125-7.175 MHz 担任 control operator。",
    "这段 40 米频率属于 General 权限之外的部分，因此 General class control operator 不能在这里操作。",
    "General class licensees are prohibited from acting as control operator from 7.125 to 7.175 MHz.",
    "That 40-meter segment is outside General class privileges, so a General class control operator may not operate there.",
    "7.125-7.175 MHz 不是 General。",
    "7.125-7.175 MHz is not General.",
    [term("control operator", "控制操作员"), term("40 meters", "40 米波段")]
  ),
  G1A06: detail(
    "当 amateur service 是 secondary user 时，不能干扰 primary users，且必须接受 primary users 的干扰。",
    "Secondary status 的核心是让位：不造成 harmful interference，也不能要求 primary service 保护自己。",
    "When amateur service is secondary, amateurs must not cause harmful interference to primary users and must accept their interference.",
    "Secondary status means amateurs must yield: they may not interfere with primary users and cannot demand protection from primary-service interference.",
    "Secondary = 不干扰 primary，也接受 primary 干扰。",
    "Secondary = do not interfere with primary, and accept primary interference.",
    [term("secondary user", "次要用户"), term("harmful interference", "有害干扰")]
  ),
  G1A07: detail(
    "General 级控制操作员可在整个 10 米波段发射 CW。",
    "10 meters 对 General 的 CW 权限覆盖整个 band，而不是只限低端某个小段。",
    "A General class control operator may transmit CW over the entire 10-meter band.",
    "For CW on 10 meters, General privileges cover the entire band, not only a narrow lower segment.",
    "10 米 CW：entire band。",
    "10-meter CW: entire band.",
    [term("CW", "连续波/莫尔斯电码"), term("10-meter band", "10 米波段")]
  ),
  G1A08: detail(
    "80、40、20、15 米有只分配给 Amateur Extra 的段。",
    "这些 HF band 中有 Extra-only segments，所以 General 不能使用全部语音/数据部分。",
    "80, 40, 20, and 15 meters have segments allocated exclusively to Amateur Extra licensees.",
    "Those HF bands include Extra-only segments, which is why General licensees do not have full use of every segment.",
    "Extra-only HF 段：80/40/20/15。",
    "Extra-only HF segments: 80/40/20/15.",
    [term("Amateur Extra", "Amateur Extra 级"), term("HF bands", "HF 波段")]
  ),
  G1A09: detail(
    "21.300 MHz 位于 General 级 15 米权限范围内。",
    "15 meters 对应 21 MHz 附近；21300 kHz 就是 21.300 MHz，落在 General 可用段。",
    "21.300 MHz is within the General class portion of the 15-meter band.",
    "The 15-meter band is around 21 MHz. 21300 kHz equals 21.300 MHz and falls within the General segment.",
    "15 米看 21 MHz；21300 kHz = 21.300 MHz。",
    "15 meters is 21 MHz; 21300 kHz = 21.300 MHz.",
    [term("15-meter band", "15 米波段"), term("kHz", "千赫")]
  ),
  G1A10: detail(
    "10 米波段 29.5 MHz 以上可用于 repeater。",
    "10-meter repeater operation 的考试记忆点是 upper end: above 29.5 MHz。",
    "The portion of 10 meters above 29.5 MHz is available for repeater use.",
    "For 10-meter repeater operation, remember the upper end of the band: above 29.5 MHz.",
    "10 米中继：29.5 MHz 以上。",
    "10-meter repeaters: above 29.5 MHz.",
    [term("repeater", "中继台"), term("10-meter band", "10 米波段")]
  ),
  G1A11: detail(
    "当 General 不能使用整个 voice segment 时，可用的是较高频率部分。",
    "在这些受限制的 phone 段里，General 通常在 upper frequency portion；较低部分留给更高等级。",
    "When General licensees cannot use an entire voice segment, they may use the upper-frequency portion.",
    "In the restricted phone segments, General privileges are generally in the upper portion, while the lower portion is reserved for higher class privileges.",
    "General voice 不全时：upper portion。",
    "When General voice is partial: upper portion.",
    [term("voice segment", "语音频段"), term("upper frequency portion", "较高频率部分")]
  ),
  E1A01: detail(
    "14.348 MHz 上发 3 kHz USB 会让上边带越过 20 米波段边界。",
    "USB 的能量向载频上方展开；14.348 MHz 加上约 3 kHz 会超过 14.350 MHz 上边界，因此 upper 1 kHz 在 band 外。",
    "A 3 kHz USB signal at 14.348 MHz extends past the upper edge of the 20-meter band.",
    "USB energy extends above the carrier. 14.348 MHz plus about 3 kHz crosses the 14.350 MHz upper band edge, so the upper 1 kHz is outside the band.",
    "USB 靠上边界时要留带宽。",
    "Near the upper edge with USB, leave bandwidth.",
    [term("USB", "上边带"), term("band edge", "波段边界")]
  ),
  E1A02: detail(
    "LSB 靠近低端 band edge 时，显示载频至少要高出约 3 kHz。",
    "LSB 的边带向载频下方展开；为了让整个 phone emission 留在 band 内，载频不能贴着下边界，要高出信号带宽。",
    "For LSB near a lower band edge, the displayed carrier frequency must be about 3 kHz above the edge.",
    "LSB energy extends below the displayed carrier. To keep the entire phone emission inside the band, the carrier must be above the lower edge by the signal bandwidth.",
    "LSB 靠低端：载频上移一个带宽。",
    "LSB near the lower edge: move the carrier up by one bandwidth.",
    [term("LSB", "下边带"), term("carrier frequency", "载波频率")]
  ),
  E1A03: detail(
    "20 米 USB data 的最高载频要用上边界减去信号带宽。",
    "20 米 data 段上限为 14.150 MHz；USB 2.8 kHz 向上展开，所以最高载频是 14.150 - 0.0028 = 14.1472 MHz。",
    "The highest carrier for a 2.8 kHz USB data signal is the upper segment edge minus the signal bandwidth.",
    "The upper edge of the 20-meter data segment is 14.150 MHz. A 2.8 kHz USB signal extends upward, so 14.150 - 0.0028 = 14.1472 MHz.",
    "USB 最高载频 = 上边界 - 带宽。",
    "Highest USB carrier = upper edge minus bandwidth.",
    [term("USB", "上边带"), term("bandwidth", "带宽")]
  ),
  E1A04: detail(
    "3.601 MHz LSB phone 的边带会低于 phone segment 边界，所以不能回答。",
    "LSB 信号向显示频率下方展开；即使显示频率看起来在段内，sideband components 仍可能越界。",
    "An LSB phone signal on 3.601 MHz would extend below the phone segment edge, so the Extra operator may not answer it.",
    "LSB extends below the displayed frequency. Even if the display appears to be in the segment, the sideband components can cross the edge.",
    "LSB 靠低端也要留边带宽度。",
    "With LSB near the low edge, leave room for the sideband.",
    [term("LSB", "下边带"), term("sideband", "边带")]
  ),
  E1A05: detail(
    "美国登记船舶或航空器上的业余电台，须由 FCC 业余执照持有人或获准外籍互惠操作的人实际控制。",
    "题干问 physical control，不是 marine radio license 或 radiotelephone permit；业余电台仍按 amateur authorization 判断。",
    "An amateur station aboard a U.S.-documented vessel or craft must be physically controlled by an FCC amateur licensee or someone authorized for alien reciprocal operation.",
    "The question asks who may physically control the amateur station. A marine license or radiotelephone permit is not the amateur authorization being tested.",
    "船/航空器上的业余电台：amateur authorization。",
    "Amateur station aboard vessel/aircraft: amateur authorization.",
    [term("alien reciprocal operation", "外籍互惠操作"), term("amateur license", "业余执照")]
  ),
  E1A06: detail(
    "60 米 channelized operation 中，CW 信号发射频率应在频道中心频率。",
    "60 meters 是 channelized band，CW 也按 channel center frequency 对齐，而不是任意放在频道内。",
    "For channelized 60-meter operation, a CW signal must be transmitted on the channel center frequency.",
    "60 meters is channelized. CW operation is aligned to the channel center frequency rather than any arbitrary point inside the channel.",
    "60 米频道化：center frequency。",
    "60 meters channelized: center frequency.",
    [term("60 meter", "60 米波段"), term("CW", "连续波/莫尔斯电码")]
  ),
  E1A07: detail(
    "2200 米波段最大功率是 1 watt EIRP。",
    "低频 2200-meter band 的限制按 EIRP 表示，考试要区分它和 PEP 数值。",
    "The maximum power on the 2200-meter band is 1 watt EIRP.",
    "The 2200-meter limit is stated as EIRP, not PEP. The value to remember is 1 watt EIRP.",
    "2200 米：1 W EIRP。",
    "2200 meters: 1 W EIRP.",
    [term("2200-meter band", "2200 米波段"), term("EIRP", "等效全向辐射功率")]
  ),
  E1A08: detail(
    "消息转发系统误转违规消息时，主要责任在 originating station 的 control operator。",
    "规则把内容来源责任放在始发电台控制操作员，而不是每个中继/公告板节点都承担主要责任。",
    "If a forwarding system inadvertently forwards a rule-violating message, the control operator of the originating station is primarily accountable.",
    "The rule places primary accountability on the control operator at the station where the message originated, not every forwarding node.",
    "违规消息责任：originating station。",
    "Message violation accountability: originating station.",
    [term("control operator", "控制操作员"), term("originating station", "始发电台")]
  ),
  E1A09: detail(
    "除阿拉斯加部分地区外，630 米波段最大功率是 5 watts EIRP。",
    "630-meter band 的常规功率限制是 5 W EIRP；注意题干排除了 Alaska 的特殊情况。",
    "Except in parts of Alaska, the maximum power on the 630-meter band is 5 watts EIRP.",
    "The regular 630-meter power limit is 5 W EIRP. The question explicitly excludes the special Alaska cases.",
    "630 米：5 W EIRP。",
    "630 meters: 5 W EIRP.",
    [term("630-meter band", "630 米波段"), term("EIRP", "等效全向辐射功率")]
  ),
  E1A10: detail(
    "船舶或航空器上的业余电台操作前，必须获得船长或机长批准。",
    "即使电台和操作员有业余授权，在 ship/aircraft 上运行还要得到 master 或 pilot in command 的许可。",
    "Before operating an amateur station aboard a ship or aircraft, operation must be approved by the ship's master or the aircraft pilot in command.",
    "Even with amateur authorization, operation aboard a ship or aircraft requires approval from the person in command of that vessel or aircraft.",
    "上船上飞机：先问 master/pilot in command。",
    "Aboard ship or aircraft: ask the master or pilot in command.",
    [term("master of the ship", "船长"), term("pilot in command", "机长/航空器指挥飞行员")]
  )
};

interface LocalizedDistractors {
  zh: Partial<Record<ChoiceKey, string>>;
  en: Partial<Record<ChoiceKey, string>>;
}

const distractorNotes: Record<string, LocalizedDistractors> = {
  T1A01: distractors(
    {
      A: "业余无线电不是面向大众个人通信的替代电话服务。",
      B: "国际比赛可以是业余无线电活动，但不是 Part 97 写明的 Basis and Purpose。",
      D: "A 和 B 都不是正式宗旨，所以不能选 all choices。"
    },
    {
      A: "Amateur radio is not intended as a general personal communications service for everyone.",
      B: "International contesting can be an amateur activity, but it is not the stated Basis and Purpose.",
      D: "Because A and B are not stated purposes, all choices cannot be correct."
    }
  ),
  T1A02: distractors(
    {
      A: "ARRL 是民间组织，不是监管执法机构。",
      B: "Homeland Security 不负责 Part 97 日常监管。",
      D: "监管执法只有 FCC 这个答案。"
    },
    {
      A: "ARRL is a private organization, not the regulator.",
      B: "Homeland Security does not administer Part 97 amateur rules.",
      D: "Only the FCC regulates and enforces the service."
    }
  ),
  T1A03: distractors(
    {
      A: "应急消息也要清楚识别，但规则没有把 phonetics 设为应急时强制。",
      C: "和外国电台通联时也只是建议清楚识别，不是这个题的 required rule。",
      D: "题目考的是 encouraged，不是全部场景都 required。"
    },
    {
      A: "Clear identification matters in emergencies, but phonetics are not specifically required for that case.",
      C: "Foreign contacts do not make phonetics mandatory under this rule.",
      D: "The tested word is encouraged, not required in every listed situation."
    }
  ),
  T1A04: distractors(
    {
      B: "FCC 现在不靠普通邮寄作为正式通知方式。",
      C: "VE 可以提交考试材料，但不会签发执照授权。",
      D: "lead volunteer examiner 不负责邮寄 FCC license grant。"
    },
    {
      B: "Routine USPS mail from the FCC is not the official notification method here.",
      C: "The VE team submits exam results; it does not issue the license grant.",
      D: "The lead volunteer examiner does not mail the FCC license grant."
    }
  ),
  T1A05: distractors(
    {
      A: "CSCE 说明考试通过，不等于 FCC 已经发执照。",
      B: "NCVEC 不会用 email 授予 FCC license。",
      D: "只有 ULS 数据库记录能证明 grant 已签发。"
    },
    {
      A: "A CSCE shows exam credit, not an issued FCC license.",
      B: "NCVEC does not grant FCC licenses by email.",
      D: "Only the ULS record proves the grant has been issued."
    }
  ),
  T1A06: distractors(
    {
      A: "10 米不是任意 Technician 频率都可放自动信标。",
      B: "向 FCC 注册并不会让 beacon 可以随便选频率。",
      C: "题目问 HF 自动传播信标，Technician 这里要记 10 米的具体小段。"
    },
    {
      A: "Automatically controlled beacons are not allowed anywhere in the Technician 10-meter segment.",
      B: "Registration with the FCC does not create an anywhere-you-like beacon privilege.",
      C: "For this Technician HF beacon question, remember the specific 10-meter segment."
    }
  ),
  T1A07: distractors(
    {
      A: "不是所有绕地卫星都是 Amateur Radio Service 的 space station。",
      B: "定义不要求载人。",
      D: "使用卫星转发的地面电台不是 space station。"
    },
    {
      A: "Not every Earth-orbiting satellite is an amateur space station.",
      B: "The definition does not require a crewed satellite.",
      D: "A ground station using a satellite relay is not itself a space station."
    }
  ),
  T1A08: distractors(
    {
      A: "Frequency Coordinator 不是 FCC 任命的 spectrum manager。",
      C: "FCC field office 不负责给本地中继推荐频道。",
      D: "ITU 做国际频谱协调，不给本地 repeater 分配收发频道。"
    },
    {
      A: "The coordinator is not an FCC-appointed spectrum manager.",
      C: "An FCC field office does not recommend local repeater channels.",
      D: "The ITU coordinates internationally; it does not assign local repeater channel pairs."
    }
  ),
  T1A09: distractors(
    {
      A: "不是由 FCC 办公室选择。",
      B: "这个名称像官方机构，但不是 Part 97 的选择机制。",
      D: "FCC Regional Field Office 不是本地协调员的选举主体。"
    },
    {
      A: "The FCC office does not select the coordinator.",
      B: "This official-sounding group is not the Part 97 selection mechanism.",
      D: "An FCC Regional Field Office is not the selecting body."
    }
  ),
  T1A10: distractors(
    {
      A: "ARRL Emergency Coordinator 的推荐不是 RACES 控制操作员的法规条件。",
      B: "ARES 是 ARRL 项目，和 RACES 的民防登记不是一回事。",
      D: "RACES station 需要额外的 civil defense enrollment。"
    },
    {
      A: "An ARRL Emergency Coordinator recommendation is not the regulatory requirement.",
      B: "ARES is an ARRL program and is separate from RACES civil-defense enrollment.",
      D: "A RACES station requires more than just the amateur license."
    }
  ),
  G1A01: distractors(
    {
      A: "这些 WARC/特殊频段不是 General 被切出主要段落的那组。",
      B: "160 米和 60 米不是这题要记的 Extra-only 组合。",
      D: "10 米不在这组 General 不能全段使用的 HF 答案里。"
    },
    {
      A: "Those WARC or special-purpose bands are not the main partial-privilege set being tested.",
      B: "160 and 60 meters are not part of this Extra-only segment grouping.",
      D: "10 meters is not in the tested set of General partial-access HF bands."
    }
  ),
  G1A02: distractors(
    {
      A: "160 meters 允许 phone。",
      C: "17 meters 允许 phone。",
      D: "12 meters 允许 phone。"
    },
    {
      A: "Phone is permitted on 160 meters.",
      C: "Phone is permitted on 17 meters.",
      D: "Phone is permitted on 12 meters."
    }
  ),
  G1A03: distractors(
    {
      A: "160 meters 不禁止 image transmission。",
      C: "20 meters 可用图像类模式，注意频段和子段限制。",
      D: "12 meters 不是禁止 image 的那一项。"
    },
    {
      A: "Image transmission is not prohibited on 160 meters.",
      C: "Image modes may be used on 20 meters, subject to band and segment rules.",
      D: "12 meters is not the no-image band in this question."
    }
  ),
  G1A05: distractors(
    {
      B: "28.000-28.025 MHz 在 10 米，General 可用 CW。",
      C: "21.275-21.300 MHz 属于 General 15 米可用范围。",
      D: "B 和 C 并非都禁止，所以不能选 all choices。"
    },
    {
      B: "28.000-28.025 MHz is a 10-meter CW segment available to General operators.",
      C: "21.275-21.300 MHz falls within General 15-meter privileges.",
      D: "Because B and C are not prohibited, all choices cannot be correct."
    }
  ),
  G1A06: distractors(
    {
      A: "secondary user 没有先记录 primary call sign 这种要求。",
      B: "secondary 并不表示只能 emergency 使用。",
      D: "规则重点是干扰优先级，不是每天的固定时段。"
    },
    {
      A: "Secondary status does not require logging a primary user's call sign before operating.",
      B: "Secondary use is not limited only to emergencies.",
      D: "The rule is about interference priority, not a time-of-day schedule."
    }
  ),
  G1A07: distractors(
    {
      A: "这个范围太窄。",
      B: "General 的 10 米 CW 不止到 28.300 MHz。",
      C: "排除 28.000-28.025 MHz 没有根据。"
    },
    {
      A: "That range is too narrow.",
      B: "General CW on 10 meters is not limited to 28.300 MHz and below.",
      C: "There is no basis for excluding 28.000-28.025 MHz."
    }
  ),
  G1A08: distractors(
    {
      A: "不是所有 HF band 都有 Extra-only segment。",
      C: "这个说法仍然太宽。",
      D: "60、30、17、12 米不是 Extra-only segment 的那组。"
    },
    {
      A: "Not every HF band has an Extra-only segment.",
      C: "This is still too broad.",
      D: "60, 30, 17, and 12 meters are not the Extra-only segment group being tested."
    }
  ),
  G1A09: distractors(
    {
      A: "14250 kHz 是 20 米，不是 15 米。",
      B: "18155 kHz 是 17 米。",
      D: "24900 kHz 是 12 米附近。"
    },
    {
      A: "14250 kHz is on 20 meters, not 15 meters.",
      B: "18155 kHz is on 17 meters.",
      D: "24900 kHz is near 12 meters."
    }
  ),
  G1A10: distractors(
    {
      A: "10 米不是全段都用于 repeater。",
      B: "28.1-28.2 MHz 不是中继段。",
      C: "28.3-28.5 MHz 是 phone 常见区域，不是 repeater 答案。"
    },
    {
      A: "The entire 10-meter band is not available for repeaters.",
      B: "28.1-28.2 MHz is not the repeater portion.",
      C: "28.3-28.5 MHz is a phone area, not the repeater answer."
    }
  ),
  G1A11: distractors(
    {
      A: "General 不是使用较低频率那部分。",
      C: "这个选项把不同边界规则混在一起，和 General voice segment 记忆点不符。",
      D: "方向说反了。"
    },
    {
      A: "General does not get the lower-frequency portion in these partial voice segments.",
      C: "This mixes boundary rules and misses the General voice-segment rule of thumb.",
      D: "This reverses the direction."
    }
  ),
  E1A01: distractors(
    {
      A: "20-meter phone 可使用 USB。",
      B: "USB 往载频上方展开，不是 lower 1 kHz 越界。",
      C: "14.348 MHz 这个载频本身还在 20 米内，问题是信号带宽越界。"
    },
    {
      A: "USB is used on 20-meter phone.",
      B: "USB extends above the carrier, so the lower 1 kHz is not the problem.",
      C: "14.348 MHz itself is inside 20 meters; the signal bandwidth is what crosses the edge."
    }
  ),
  E1A02: distractors(
    {
      A: "贴着 lower band edge 会让 LSB 的下边带越界。",
      B: "300 Hz 只够留语音滤波边缘，不够整个 LSB 语音带宽。",
      C: "1 kHz 仍不足以容纳典型 phone signal。"
    },
    {
      A: "At the exact lower edge, the LSB energy below the carrier would be out of band.",
      B: "300 Hz is not enough room for the full LSB voice signal.",
      C: "1 kHz is still not enough for a properly adjusted phone signal."
    }
  ),
  E1A03: distractors(
    {
      A: "14.0708 MHz 太低，不是最高合法载频。",
      B: "14.1002 MHz 也低于可用上限。",
      D: "14.3490 MHz 加上 2.8 kHz 会超过 14.350 MHz。"
    },
    {
      A: "14.0708 MHz is far below the highest legal carrier.",
      B: "14.1002 MHz is also below the available upper limit.",
      D: "14.3490 MHz plus 2.8 kHz would extend beyond 14.350 MHz."
    }
  ),
  E1A04: distractors(
    {
      A: "3.601 MHz 的 LSB 会往下伸出 phone segment。",
      B: "显示频率在段内还不够，整个信号都必须在段内。",
      D: "问题不是 3.610 MHz 这个固定门槛，而是 sideband components 越界。"
    },
    {
      A: "The LSB signal on 3.601 MHz extends below the phone segment.",
      B: "The displayed frequency alone is not enough; the entire signal must fit.",
      D: "The issue is not a fixed 3.610 MHz rule; it is sideband components crossing the edge."
    }
  ),
  E1A05: distractors(
    {
      A: "Marine Radio license 不是控制业余电台的要求。",
      B: "只限 station license grant 上的人太窄，互惠外籍操作也可。",
      D: "Radiotelephone Operator Permit 不是业余电台操作授权。"
    },
    {
      A: "A Marine Radio license is not the requirement for controlling an amateur station.",
      B: "This is too narrow because reciprocal alien operation can also qualify.",
      D: "A Radiotelephone Operator Permit is not amateur station authorization."
    }
  ),
  E1A06: distractors(
    {
      A: "60 米频道化操作不是按频道最低频率发 CW。",
      C: "也不是按频道最高频率。",
      D: "60 米不是只要边带在频道内就能任意选频。"
    },
    {
      A: "Channelized 60-meter CW is not placed at the lowest channel frequency.",
      C: "It is not placed at the highest channel frequency either.",
      D: "On 60 meters, you do not choose any frequency merely because sidebands fit."
    }
  ),
  E1A07: distractors(
    {
      A: "50 W PEP 不是 2200 米的限制方式或数值。",
      B: "100 W PEP 同样不是本题规则。",
      D: "5 W EIRP 是 630 米常规限制，不是 2200 米。"
    },
    {
      A: "50 W PEP is neither the unit nor the value for 2200 meters.",
      B: "100 W PEP is not the 2200-meter rule either.",
      D: "5 W EIRP is the regular 630-meter limit, not the 2200-meter limit."
    }
  ),
  E1A08: distractors(
    {
      A: "转发节点不是违规内容的主要责任来源。",
      C: "不是系统内所有控制操作员都承担主要责任。",
      D: "authentication 问题不改变 originating station 的主要责任。"
    },
    {
      A: "The forwarding node is not the primary source of responsibility for the content.",
      C: "Primary accountability does not fall on every control operator in the system.",
      D: "Authentication concerns do not shift primary accountability away from the originating station."
    }
  ),
  E1A09: distractors(
    {
      A: "50 W PEP 不是 630 米的常规限制。",
      B: "100 W PEP 不是这道题的功率单位或数值。",
      C: "1 W EIRP 是 2200 米，不是 630 米。"
    },
    {
      A: "50 W PEP is not the regular 630-meter limit.",
      B: "100 W PEP is not the correct unit or value here.",
      C: "1 W EIRP is the 2200-meter limit, not the 630-meter limit."
    }
  ),
  E1A10: distractors(
    {
      B: "规则要求先获船长或机长批准，不是只避开主无线电使用时间。",
      C: "独立电源不是 Part 97 对船舶/航空器操作的条件。",
      D: "题目问操作前的许可条件，不是限定到某些 HF/VHF 小段。"
    },
    {
      B: "The rule requires approval from the person in command, not merely avoiding the main radio.",
      C: "An independent power supply is not the Part 97 condition being tested.",
      D: "The question asks about permission before operation, not special HF/VHF subsegments."
    }
  )
};

function distractors(
  zh: Partial<Record<ChoiceKey, string>>,
  en: Partial<Record<ChoiceKey, string>>
): LocalizedDistractors {
  return { zh, en };
}

function detail(
  zhSummary: string,
  zhWhyCorrect: string,
  enSummary: string,
  enWhyCorrect: string,
  zhMemoryHint: string,
  enMemoryHint: string,
  terms: DraftTerm[]
): ExplanationDetail {
  return { zhSummary, zhWhyCorrect, enSummary, enWhyCorrect, zhMemoryHint, enMemoryHint, terms };
}

function term(term: string, zhTranslation: string): DraftTerm {
  const notes = getTermNotes(term);
  return {
    term,
    zhTranslation,
    zhNote: notes.zh,
    enNote: notes.en
  };
}

function extractTerms(question: Question, correctText: string): DraftTerm[] {
  const text = `${question.text} ${correctText}`;
  const candidates = [
    "Part 97",
    "FCC",
    "ITU",
    "RACES",
    "CEPT",
    "IARP",
    "ULS",
    "CSCE",
    "VE",
    "VEC",
    "ARRL",
    "QRM",
    "QRN",
    "QRP",
    "QSY",
    "CQ",
    "DX",
    "ITU phonetic alphabet",
    "RF",
    "VHF",
    "UHF",
    "HF",
    "MF",
    "LF",
    "SHF",
    "EHF",
    "SSB",
    "USB",
    "LSB",
    "CW",
    "FM",
    "AM",
    "RTTY",
    "FT8",
    "FT4",
    "PSK31",
    "APRS",
    "packet",
    "spread spectrum",
    "SSTV",
    "ATV",
    "EAS",
    "NOAA",
    "NTS",
    "ARES",
    "PEP",
    "SWR",
    "EIRP",
    "ERP",
    "dB",
    "dBi",
    "dBd",
    "wavelength",
    "bandwidth",
    "frequency",
    "carrier",
    "sideband",
    "band edge",
    "harmonic",
    "spurious emission",
    "intermodulation",
    "deviation",
    "modulation",
    "overmodulation",
    "oscillator",
    "mixer",
    "amplifier",
    "rectifier",
    "filter",
    "low-pass filter",
    "high-pass filter",
    "band-pass filter",
    "notch filter",
    "transformer",
    "capacitor",
    "inductor",
    "resistor",
    "diode",
    "transistor",
    "FET",
    "LED",
    "S-meter",
    "AGC",
    "ALC",
    "DSP",
    "logic gate",
    "AND gate",
    "OR gate",
    "NAND gate",
    "NOR gate",
    "XOR gate",
    "flip-flop",
    "Schmitt trigger",
    "operational amplifier",
    "op-amp",
    "truth table",
    "binary",
    "Boolean",
    "oscilloscope",
    "multimeter",
    "dummy load",
    "feed line",
    "coax",
    "balun",
    "antenna tuner",
    "dipole",
    "Yagi",
    "vertical antenna",
    "ground plane",
    "polarization",
    "takeoff angle",
    "skip",
    "NVIS",
    "sporadic E",
    "gray line",
    "sunspot",
    "MUF",
    "LUF",
    "license",
    "operator",
    "control operator",
    "station licensee",
    "amateur service",
    "third-party communications",
    "reciprocal operating",
    "Volunteer Examiner",
    "Frequency Coordinator",
    "emission",
    "interference",
    "harmful interference",
    "telecommand",
    "telemetry",
    "beacon",
    "repeater",
    "auxiliary station",
    "space station",
    "earth station",
    "remote control",
    "automatic control",
    "RF exposure",
    "MPE",
    "duty cycle",
    "grounding",
    "bonding",
    "GFCI",
    "fuse",
    "circuit breaker"
  ];
  const found = candidates
    .filter((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(text))
    .slice(0, 3);
  const acronymMatches = [...text.matchAll(/\b[A-Z][A-Z0-9]{1,5}\b/g)].map((match) => match[0]);
  const terms = [...new Set([...found, ...acronymMatches])].slice(0, 3);
  if (terms.length === 0) {
    terms.push(inferTopic(question, "en"));
  }
  return terms.map((term) => ({
    term,
    zhTranslation: translateTerm(term),
    zhNote: getTermNotes(term).zh,
    enNote: getTermNotes(term).en
  }));
}

function getTermNotes(term: string): { zh: string; en: string } {
  const notes: Record<string, { zh: string; en: string }> = {
  "10 meters": {
    zh: "Technician 级常见的 HF 权限和 beacon 题会落在 10 meters。",
    en: "Technician HF privilege and beacon questions often point to 10 meters."
  },
  "10-meter band": {
    zh: "10-meter band 是 General 级 CW 和 repeater 规则里常考的波段。",
    en: "The 10-meter band is commonly tested for General CW and repeater privileges."
  },
  "15-meter band": {
    zh: "15-meter band 在频率上对应 21 MHz 附近。",
    en: "The 15-meter band is the amateur band around 21 MHz."
  },
  "2200-meter band": {
    zh: "2200-meter band 是低频段，功率限制用 EIRP 表示。",
    en: "The 2200-meter band is a low-frequency band whose power limit is stated as EIRP."
  },
  "30 meters": {
    zh: "30 meters 的重点是发射类型限制，phone 和 image 都不能用。",
    en: "On 30 meters, remember the emission restrictions: no phone and no image."
  },
  "40 meters": {
    zh: "40 meters 有按执照等级划分的频段边界，数字要看清。",
    en: "40 meters has license-class sub-band edges, so the exact frequencies matter."
  },
  "60 meter": {
    zh: "60 meter 是频道化使用，答案常围绕 center frequency。",
    en: "60-meter operation is channelized, so center frequency matters."
  },
  "630-meter band": {
    zh: "630-meter band 的常规上限是 5 W EIRP，题干可能排除 Alaska 特例。",
    en: "The regular 630-meter limit is 5 W EIRP, with Alaska exceptions sometimes called out."
  },
  "Amateur Extra": {
    zh: "Amateur Extra 是最高等级，拥有一些 Extra-only 频段。",
    en: "Amateur Extra is the highest class and has access to Extra-only segments."
  },
  "Amateur Radio Service": {
    zh: "法规里对业余无线电业务的正式名称。",
    en: "The formal regulatory name for amateur radio."
  },
  "CSCE": {
    zh: "CSCE 证明考试合格，但不是 FCC 已签发执照。",
    en: "A CSCE proves exam credit, not that the FCC has issued the license."
  },
  "CW": {
    zh: "CW 通常指摩尔斯电码类的窄带发射。",
    en: "CW usually means narrowband Morse-code operation."
  },
  "EIRP": {
    zh: "EIRP 是把天线增益也算进去的等效辐射功率。",
    en: "EIRP includes antenna gain in the effective radiated power."
  },
  "FCC": {
    zh: "看到美国业余无线电 regulation、enforcement、license grant，通常想到 FCC。",
    en: "For U.S. amateur regulation, enforcement, and license grants, think FCC."
  },
  "Frequency Coordinator": {
    zh: "Frequency Coordinator 是本地业余无线电群体认可的协调角色，不是 FCC 派驻人员。",
    en: "A Frequency Coordinator is recognized by local amateurs, not appointed as an FCC field official."
  },
  "General class": {
    zh: "General class 比 Technician 权限多，但仍不是所有 HF 频段都能用。",
    en: "General class has broad HF privileges, but not every HF segment."
  },
  "HF bands": {
    zh: "HF bands 是长距离通信常用频段，也是权限边界常考区域。",
    en: "HF bands are common for long-distance work and license-class boundary questions."
  },
  "LSB": {
    zh: "LSB 的信号在显示载频下方展开，靠低频边界时尤其要留余量。",
    en: "LSB extends below the displayed carrier, so leave room near a lower edge."
  },
  "Part 97": {
    zh: "FCC Part 97 是美国业余无线电规则所在章节。",
    en: "FCC Part 97 is the rule part for the Amateur Radio Service."
  },
  "RACES": {
    zh: "RACES 和民防组织登记相关，不等同于普通应急通信志愿活动。",
    en: "RACES is tied to civil defense enrollment, not just ordinary emergency volunteering."
  },
  "ULS": {
    zh: "ULS 是 FCC 的执照数据库，执照是否签发看这里。",
    en: "ULS is the FCC license database; issued grants appear there."
  },
  "USB": {
    zh: "USB 的信号在显示载频上方展开，靠高频边界时要扣掉带宽。",
    en: "USB extends above the displayed carrier, so subtract bandwidth near an upper edge."
  },
  "alien reciprocal operation": {
    zh: "指外籍操作员基于互惠安排获得的业余操作授权。",
    en: "This refers to foreign operators authorized under reciprocal amateur arrangements."
  },
  "amateur license": {
    zh: "题目问业余电台时，关键是业余授权，不是海事或商用无线电证照。",
    en: "For an amateur station, the relevant authorization is an amateur license."
  },
  "auxiliary station": {
    zh: "auxiliary station 和 repeater 一样可能需要本地频率协调。",
    en: "Auxiliary stations, like repeaters, may depend on local frequency coordination."
  },
  "band edge": {
    zh: "band edge 题要把整个发射信号的带宽算进去，不能只看显示频率。",
    en: "For band-edge questions, keep the entire transmitted signal inside the band."
  },
  bandwidth: {
    zh: "bandwidth 是信号占用的宽度；靠边界操作时必须留出这段宽度。",
    en: "Bandwidth is the occupied width of the signal and must fit inside the segment."
  },
  beacon: {
    zh: "beacon 是自动发射的信标，用来观察传播条件。",
    en: "A beacon transmits automatically to indicate propagation conditions."
  },
  "carrier frequency": {
    zh: "题目说 transceiver 显示 carrier frequency 时，要结合边带方向判断。",
    en: "When the display shows carrier frequency, combine it with the sideband direction."
  },
  "control operator": {
    zh: "control operator 是对电台发射负责的操作员。",
    en: "The control operator is the operator responsible for the station's transmissions."
  },
  "harmful interference": {
    zh: "harmful interference 是会妨碍授权业务正常通信的干扰。",
    en: "Harmful interference disrupts authorized communications."
  },
  "image transmission": {
    zh: "image transmission 包括业余电视、传真等图像类发射。",
    en: "Image transmission includes visual modes such as amateur TV or facsimile."
  },
  kHz: {
    zh: "1 MHz = 1000 kHz，做频段题时常要换算。",
    en: "1 MHz equals 1000 kHz; band questions often require conversion."
  },
  "license grant": {
    zh: "license grant 是 FCC 正式授予的执照记录。",
    en: "A license grant is the official FCC authorization record."
  },
  "master of the ship": {
    zh: "船上无线电操作还要服从船长对船舶运行的管理。",
    en: "Radio operation aboard a ship is subject to the master's authority."
  },
  "originating station": {
    zh: "originating station 是消息最初发出的电台，内容责任从这里开始。",
    en: "The originating station is where the message begins, so content accountability starts there."
  },
  "phone emissions": {
    zh: "phone emissions 指语音类发射，不是电话网络。",
    en: "Phone emissions are voice modes, not the telephone network."
  },
  "phone operation": {
    zh: "phone operation 是语音操作，某些波段明确禁止。",
    en: "Phone operation means voice operation and is prohibited on some bands."
  },
  "phonetic alphabet": {
    zh: "phonetic alphabet 用 Alpha、Bravo 这类词拼呼号，减少听错。",
    en: "A phonetic alphabet spells call signs with words such as Alpha and Bravo."
  },
  "pilot in command": {
    zh: "航空器上操作电台前，要尊重机长对飞行安全的最终责任。",
    en: "On an aircraft, the pilot in command has final authority for safe operation."
  },
  "radio art": {
    zh: "radio art 指无线电技术和通信实践，正是业余无线电宗旨之一。",
    en: "Radio art means the technical and communication practice amateur radio advances."
  },
  repeater: {
    zh: "repeater 接收后再转发信号，频道安排通常需要协调。",
    en: "A repeater receives and retransmits signals, so channel coordination matters."
  },
  "secondary user": {
    zh: "secondary user 可以使用频段，但必须让位于 primary users。",
    en: "A secondary user may operate, but must yield to primary users."
  },
  sideband: {
    zh: "sideband 是载频旁边承载信息的部分，越界判断常看它。",
    en: "A sideband carries the information beside the carrier and matters at band edges."
  },
  "space station": {
    zh: "Part 97 的 space station 定义看高度，不是泛指任何卫星。",
    en: "In Part 97, space station is defined by altitude, not merely by being a satellite."
  },
  "upper frequency portion": {
    zh: "General 级 voice 权限不完整时，通常记较高频率那一段。",
    en: "When General voice privileges are partial, remember the upper-frequency portion."
  },
  "voice segment": {
    zh: "voice segment 是允许语音发射的频段，不同等级可用范围不同。",
    en: "A voice segment permits voice emissions, with class-dependent access."
  }
  };
  return notes[term] ?? {
    zh: defaultTermNote(term, "zh-CN"),
    en: defaultTermNote(term, "en")
  };
}

function defaultTermNote(term: string, locale: Locale): string {
  const lower = term.toLowerCase();
  if (locale === "zh-CN") {
    if (lower.includes("frequency") || lower.includes("band") || lower.includes("emission")) {
      return "这类题通常要看清频段、模式或边界数字，不能只凭大概印象选择。";
    }
    if (lower.includes("circuit") || lower.includes("rf")) {
      return "这类题把无线电基础和实际电路联系在一起，复习时注意单位和条件。";
    }
    if (lower.includes("antenna") || lower.includes("feed")) {
      return "天线和馈线题常考方向、匹配、损耗或辐射方式。";
    }
    if (lower.includes("safety") || lower.includes("exposure")) {
      return "安全题要按题干给出的具体风险处理，不要只记一个笼统原则。";
    }
    return `题库原文使用 ${term} 这个表达，复习时按英文原词识别即可。`;
  }

  if (lower.includes("frequency") || lower.includes("band") || lower.includes("emission")) {
    return "For these items, the exact band, mode, or edge condition usually matters.";
  }
  if (lower.includes("circuit") || lower.includes("rf")) {
    return "These questions connect radio fundamentals to circuit behavior, units, and operating conditions.";
  }
  if (lower.includes("antenna") || lower.includes("feed")) {
    return "Antenna and feed-line questions often turn on pattern, matching, loss, or radiation behavior.";
  }
  if (lower.includes("safety") || lower.includes("exposure")) {
    return "Safety items should be answered from the specific hazard in the stem.";
  }
  return `The pool uses the wording ${term}; recognize it as written.`;
}

function translateTerm(term: string): string {
  const translations: Record<string, string> = {
    "FCC/Part 97 rules and licensing": "FCC/Part 97 规则和执照权限",
    "frequency, bands, and emission privileges": "频率、波段和发射权限",
    "circuit values and RF fundamentals": "电路数值和射频基础",
    "antenna and feed-line concepts": "天线和馈线概念",
    "safety and RF exposure": "安全和 RF 暴露要求",
    "digital modes and operating procedures": "数字模式和通信程序",
    "interference control and signal quality": "干扰控制和信号质量",
    "a core amateur-radio exam concept": "业余无线电考试核心概念",
    "Part 97": "FCC 业余无线电规则",
    FCC: "美国联邦通信委员会",
    ITU: "国际电信联盟",
    RACES: "无线电业余民防应急服务",
    CEPT: "欧洲邮电主管部门会议",
    IARP: "国际业余无线电许可证",
    ULS: "统一许可系统",
    CSCE: "考试合格证书",
    VE: "志愿考官",
    VEC: "志愿考官协调机构",
    ARRL: "美国业余无线电联盟",
    QRM: "人为干扰",
    QRN: "自然噪声",
    QRP: "低功率操作",
    QSY: "改变频率",
    CQ: "呼叫任意电台",
    DX: "远距离通信",
    "ITU phonetic alphabet": "ITU 字母解释法",
    RF: "射频",
    VHF: "甚高频",
    UHF: "特高频",
    HF: "高频",
    MF: "中频",
    LF: "低频",
    SHF: "超高频",
    EHF: "极高频",
    SSB: "单边带",
    USB: "上边带",
    LSB: "下边带",
    CW: "连续波/莫尔斯电码",
    FM: "调频",
    AM: "调幅",
    RTTY: "无线电电传",
    FT8: "FT8 数字模式",
    FT4: "FT4 数字模式",
    PSK31: "PSK31 数字模式",
    APRS: "自动位置报告系统",
    packet: "分组无线电",
    "spread spectrum": "扩频",
    SSTV: "慢扫描电视",
    ATV: "业余电视",
    EAS: "紧急警报系统",
    NOAA: "美国国家海洋和大气管理局",
    NTS: "国家电文系统",
    ARES: "业余无线电应急服务",
    PEP: "峰包功率",
    SWR: "驻波比",
    EIRP: "等效全向辐射功率",
    ERP: "有效辐射功率",
    dB: "分贝",
    dBi: "相对于各向同性天线的分贝增益",
    dBd: "相对于偶极天线的分贝增益",
    wavelength: "波长",
    bandwidth: "带宽",
    frequency: "频率",
    carrier: "载波",
    sideband: "边带",
    "band edge": "波段边界",
    harmonic: "谐波",
    "spurious emission": "杂散发射",
    intermodulation: "互调",
    deviation: "频偏",
    modulation: "调制",
    overmodulation: "过调制",
    oscillator: "振荡器",
    mixer: "混频器",
    amplifier: "放大器",
    rectifier: "整流器",
    filter: "滤波器",
    "low-pass filter": "低通滤波器",
    "high-pass filter": "高通滤波器",
    "band-pass filter": "带通滤波器",
    "notch filter": "陷波滤波器",
    transformer: "变压器",
    capacitor: "电容器",
    inductor: "电感器",
    resistor: "电阻器",
    diode: "二极管",
    transistor: "晶体管",
    FET: "场效应晶体管",
    LED: "发光二极管",
    "S-meter": "信号强度表",
    AGC: "自动增益控制",
    ALC: "自动电平控制",
    DSP: "数字信号处理",
    "logic gate": "逻辑门",
    "AND gate": "与门",
    "OR gate": "或门",
    "NAND gate": "与非门",
    "NOR gate": "或非门",
    "XOR gate": "异或门",
    "flip-flop": "触发器",
    "Schmitt trigger": "施密特触发器",
    "operational amplifier": "运算放大器",
    "op-amp": "运算放大器",
    "truth table": "真值表",
    binary: "二进制",
    Boolean: "布尔逻辑",
    oscilloscope: "示波器",
    multimeter: "万用表",
    "dummy load": "假负载",
    "feed line": "馈线",
    coax: "同轴电缆",
    balun: "平衡-不平衡转换器",
    "antenna tuner": "天线调谐器",
    dipole: "偶极天线",
    Yagi: "八木天线",
    "vertical antenna": "垂直天线",
    "ground plane": "地网/接地平面",
    polarization: "极化",
    "takeoff angle": "起飞角",
    skip: "天波跳跃传播",
    NVIS: "近垂直入射天波",
    "sporadic E": "突发 E 层传播",
    "gray line": "灰线传播",
    sunspot: "太阳黑子",
    MUF: "最高可用频率",
    LUF: "最低可用频率",
    license: "执照",
    operator: "操作员",
    "control operator": "控制操作员",
    "station licensee": "电台执照持有人",
    "amateur service": "业余无线电业务",
    "third-party communications": "第三方通信",
    "reciprocal operating": "互惠操作",
    "Volunteer Examiner": "志愿考官",
    "Frequency Coordinator": "频率协调员",
    emission: "发射类型",
    interference: "干扰",
    "harmful interference": "有害干扰",
    telecommand: "遥控指令",
    telemetry: "遥测",
    beacon: "信标",
    repeater: "中继台",
    "auxiliary station": "辅助电台",
    "space station": "空间电台",
    "earth station": "地球站",
    "remote control": "远程控制",
    "automatic control": "自动控制",
    "RF exposure": "射频暴露",
    MPE: "最大允许暴露",
    "duty cycle": "占空比",
    grounding: "接地",
    bonding: "等电位连接",
    GFCI: "接地故障断路器",
    fuse: "熔断器",
    "circuit breaker": "断路器"
  };
  return translations[term] ?? term;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function writeJson(path: string, value: unknown): Promise<void> {
  const destination = resolve(process.cwd(), path);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, `${JSON.stringify(value, null, 2)}\n`);
}

await main();

import { readFile, writeFile } from "node:fs/promises";
import type { ChoiceKey, Explanation, ExplanationSet, Locale, Question, QuestionChoice, QuestionPool } from "../src/domain/types";

interface PoolFiles {
  pool: string;
  explanations: Record<Locale, string>;
}

interface Topic {
  en: string;
  zh: string;
}

interface Calculation {
  summaryEn: string;
  whyEn: string;
  hintEn: string;
  summaryZh: string;
  whyZh: string;
  hintZh: string;
}

type ExplanationKind = "allChoices" | "calculation" | "figure" | "numeric" | "definition" | "rule" | "concept";

const poolFiles: PoolFiles[] = [
  {
    pool: "public/data/pools/technician.json",
    explanations: {
      "zh-CN": "public/data/explanations/zh-CN/technician.json",
      en: "public/data/explanations/en/technician.json"
    }
  },
  {
    pool: "public/data/pools/general.json",
    explanations: {
      "zh-CN": "public/data/explanations/zh-CN/general.json",
      en: "public/data/explanations/en/general.json"
    }
  },
  {
    pool: "public/data/pools/extra.json",
    explanations: {
      "zh-CN": "public/data/explanations/zh-CN/extra.json",
      en: "public/data/explanations/en/extra.json"
    }
  }
];

const topics: Record<string, Topic> = {
  T0: { en: "station safety", zh: "电台安全" },
  T1: { en: "FCC rules and license privileges", zh: "FCC 规则和执照权限" },
  T2: { en: "operating procedures", zh: "通联程序" },
  T3: { en: "radio-wave behavior", zh: "无线电波传播" },
  T4: { en: "station setup", zh: "电台设置" },
  T5: { en: "electrical principles", zh: "电学原理" },
  T6: { en: "components and schematic symbols", zh: "元器件和电路符号" },
  T7: { en: "troubleshooting", zh: "故障排查" },
  T8: { en: "signals and digital modes", zh: "信号和数字模式" },
  T9: { en: "antennas and feed lines", zh: "天线和馈线" },
  G0: { en: "station safety and RF exposure", zh: "电台安全和 RF 暴露" },
  G1: { en: "General-class rules and band privileges", zh: "General 级规则和频段权限" },
  G2: { en: "operating procedures", zh: "通联操作程序" },
  G3: { en: "propagation", zh: "传播" },
  G4: { en: "station practices and interference control", zh: "电台实践和干扰控制" },
  G5: { en: "electrical principles", zh: "电学原理" },
  G6: { en: "circuit components", zh: "电路元器件" },
  G7: { en: "practical circuits", zh: "实用电路" },
  G8: { en: "signals and emissions", zh: "信号和发射类型" },
  G9: { en: "antennas and transmission lines", zh: "天线和传输线" },
  E0: { en: "advanced safety and RF exposure", zh: "高级安全和 RF 暴露" },
  E1: { en: "Amateur Extra rules and limits", zh: "Amateur Extra 规则和限制" },
  E2: { en: "advanced operating procedures", zh: "高级通联程序" },
  E3: { en: "advanced propagation", zh: "高级传播" },
  E4: { en: "test equipment and receiver performance", zh: "测试仪表和接收机性能" },
  E5: { en: "advanced electrical principles", zh: "高级电学原理" },
  E6: { en: "components and semiconductors", zh: "元器件和半导体" },
  E7: { en: "analog, digital, and RF circuits", zh: "模拟、数字和 RF 电路" },
  E8: { en: "modulation and signal quality", zh: "调制和信号质量" },
  E9: { en: "advanced antennas and transmission lines", zh: "高级天线和传输线" }
};

const glossary: Record<string, { zh: string; en: string; zhNote: string }> = {
  FCC: {
    zh: "美国联邦通信委员会",
    en: "The FCC writes and enforces the U.S. amateur-radio rules in Part 97.",
    zhNote: "FCC 是美国业余无线电规则和执照的主管机构。"
  },
  "Part 97": {
    zh: "FCC 第 97 部分规则",
    en: "Part 97 is the FCC rule section for the Amateur Radio Service.",
    zhNote: "Part 97 是美国业余无线电业务的核心规则来源。"
  },
  HF: {
    zh: "高频/短波",
    en: "HF is the shortwave range where band edges, license class, and emission type matter a lot.",
    zhNote: "HF 是短波范围；考试常考频段边界、执照等级和发射类型。"
  },
  VHF: {
    zh: "甚高频",
    en: "VHF includes bands such as 6 meters and 2 meters, common for local and repeater operation.",
    zhNote: "VHF 包括 6 米、2 米等波段，常见于本地通信和中继。"
  },
  UHF: {
    zh: "特高频",
    en: "UHF includes bands such as 70 centimeters, where line-of-sight behavior is common.",
    zhNote: "UHF 包括 70 cm 等波段，传播多表现为视距通信。"
  },
  RF: {
    zh: "射频",
    en: "RF is the radio-frequency energy being transmitted, measured, filtered, or kept within safety limits.",
    zhNote: "RF 是射频能量，可涉及发射、测量、滤波或安全限值。"
  },
  MPE: {
    zh: "最大允许暴露",
    en: "MPE is the FCC maximum permissible exposure limit used for RF-safety evaluations.",
    zhNote: "MPE 是最大允许暴露限值，RF 安全评估要围绕它判断。"
  },
  PEP: {
    zh: "峰包功率",
    en: "PEP is peak envelope power, the power reference used by many amateur transmitter limits.",
    zhNote: "PEP 是峰包功率，很多业余电台发射功率限制按它计算。"
  },
  ERP: {
    zh: "有效辐射功率",
    en: "ERP combines transmitter output with antenna gain relative to a dipole.",
    zhNote: "ERP 是有效辐射功率，把发射功率和相对偶极天线的增益算在一起。"
  },
  EIRP: {
    zh: "等效全向辐射功率",
    en: "EIRP combines transmitter output with antenna gain relative to an isotropic radiator.",
    zhNote: "EIRP 是等效全向辐射功率，把发射功率和相对全向天线的增益算在一起。"
  },
  CW: {
    zh: "连续波/莫尔斯电码",
    en: "CW is a narrow continuous-wave emission, commonly associated with Morse code.",
    zhNote: "CW 是连续波，常用于 Morse code，带宽很窄。"
  },
  SSB: {
    zh: "单边带",
    en: "SSB transmits one sideband and suppresses the other sideband and carrier.",
    zhNote: "SSB 是单边带，只发一个边带并抑制另一个边带和载波。"
  },
  USB: {
    zh: "上边带",
    en: "USB energy occupies frequencies above the displayed carrier frequency.",
    zhNote: "USB 的信号能量位于显示载波频率的上方。"
  },
  LSB: {
    zh: "下边带",
    en: "LSB energy occupies frequencies below the displayed carrier frequency.",
    zhNote: "LSB 的信号能量位于显示载波频率的下方。"
  },
  FT8: {
    zh: "FT8 数字模式",
    en: "FT8 is a structured weak-signal digital mode with tight timing.",
    zhNote: "FT8 是弱信号数字模式，交换格式固定，对时间同步要求高。"
  },
  APRS: {
    zh: "自动分组报告系统",
    en: "APRS is a packet system commonly used for position and short data reports.",
    zhNote: "APRS 是自动分组报告系统，常用于位置和短数据。"
  },
  SWR: {
    zh: "驻波比",
    en: "SWR shows how well the feed line and antenna impedance are matched.",
    zhNote: "SWR 是驻波比，用来判断馈线和天线阻抗是否匹配。"
  },
  impedance: {
    zh: "阻抗",
    en: "Impedance combines resistance and reactance and is measured in ohms.",
    zhNote: "阻抗由电阻和电抗共同组成，单位通常是 ohm。"
  },
  reactance: {
    zh: "电抗",
    en: "Reactance is AC opposition from capacitance or inductance.",
    zhNote: "电抗是电容或电感在交流电中产生的阻碍。"
  },
  resistance: {
    zh: "电阻",
    en: "Resistance opposes current flow and is measured in ohms.",
    zhNote: "电阻表示对电流的阻碍，单位是 ohm。"
  },
  capacitance: {
    zh: "电容",
    en: "Capacitance is the ability to store energy in an electric field.",
    zhNote: "电容表示在电场中储能的能力。"
  },
  inductance: {
    zh: "电感",
    en: "Inductance is the ability to store energy in a magnetic field.",
    zhNote: "电感表示在磁场中储能的能力。"
  },
  capacitor: {
    zh: "电容器",
    en: "A capacitor stores energy in an electric field and opposes changes in voltage.",
    zhNote: "电容器在电场中储能，并阻碍电压突变。"
  },
  inductor: {
    zh: "电感器",
    en: "An inductor stores energy in a magnetic field and opposes changes in current.",
    zhNote: "电感器在磁场中储能，并阻碍电流突变。"
  },
  diode: {
    zh: "二极管",
    en: "A diode conducts more easily in one direction than the other.",
    zhNote: "二极管的核心特点是单向导通。"
  },
  transistor: {
    zh: "晶体管",
    en: "A transistor can amplify or switch signals by controlling current flow.",
    zhNote: "晶体管可通过控制电流来放大或开关信号。"
  },
  MOSFET: {
    zh: "MOSFET 场效应晶体管",
    en: "A MOSFET controls channel current with an insulated gate.",
    zhNote: "MOSFET 用绝缘栅控制沟道电流。"
  },
  "N-channel dual-gate MOSFET": {
    zh: "N 沟道双栅 MOSFET",
    en: "An N-channel dual-gate MOSFET has two insulated gate connections controlling an N-channel device.",
    zhNote: "N 沟道双栅 MOSFET 有两个绝缘栅，控制同一个 N 沟道器件。"
  },
  "Ohm's law": {
    zh: "欧姆定律",
    en: "Ohm's law relates voltage, current, resistance, and power in basic calculations.",
    zhNote: "欧姆定律把电压、电流、电阻和功率联系起来。"
  },
  "low-pass filter": {
    zh: "低通滤波器",
    en: "A low-pass filter passes lower frequencies and attenuates higher-frequency harmonics.",
    zhNote: "低通滤波器通过低频，抑制较高频率的谐波。"
  },
  filter: {
    zh: "滤波器",
    en: "A filter passes desired frequencies and rejects unwanted frequencies.",
    zhNote: "滤波器让需要的频率通过，抑制不需要的频率。"
  },
  antenna: {
    zh: "天线",
    en: "Antenna questions often turn on pattern, polarization, gain, impedance, or physical length.",
    zhNote: "天线题常考方向图、极化、增益、阻抗或物理长度。"
  },
  "feed line": {
    zh: "馈线",
    en: "A feed line carries RF between the transmitter or receiver and the antenna.",
    zhNote: "馈线负责在电台设备和天线之间传送 RF。"
  },
  beacon: {
    zh: "信标",
    en: "A beacon transmits automatically so others can observe propagation or reception.",
    zhNote: "信标自动发射，供他人观察传播或接收情况。"
  },
  repeater: {
    zh: "中继台",
    en: "A repeater receives on one frequency and retransmits on another to extend coverage.",
    zhNote: "中继台通常一个频率接收、另一个频率转发，用来扩大覆盖。"
  },
  "control operator": {
    zh: "控制操作员",
    en: "The control operator is responsible for making sure transmissions follow the rules.",
    zhNote: "control operator 负责确保电台发射符合规则。"
  },
  emission: {
    zh: "发射类型",
    en: "Emission describes the type or content of a transmitted signal.",
    zhNote: "emission 指发射类型或发射内容，规则题常用它限定什么能发、什么不能发。"
  },
  frequency: {
    zh: "频率",
    en: "Frequency is the exact operating point or band location being tested.",
    zhNote: "frequency 是频率；这类题要特别注意边界和单位。"
  },
  "third-party messages": {
    zh: "第三方消息",
    en: "Third-party messages are messages sent on behalf of someone other than the control operator.",
    zhNote: "third-party messages 是替控制操作员以外的人传递的第三方消息。"
  },
  "harmful interference": {
    zh: "有害干扰",
    en: "Harmful interference disrupts authorized communications and must be avoided or corrected.",
    zhNote: "harmful interference 是会妨碍合法通信的有害干扰，规则要求避免或纠正。"
  },
  "lightning protection": {
    zh: "防雷保护",
    en: "Lightning protection gives surge energy a path away from equipment and people.",
    zhNote: "防雷保护的目标是把雷击或浪涌能量引离设备和人员。"
  },
  EME: {
    zh: "月面反射通信",
    en: "EME uses the Moon as a reflector, so Moon distance and position affect path loss.",
    zhNote: "EME 是月面反射通信，月球距离和位置会影响路径损耗。"
  },
  "station licensee": {
    zh: "电台执照持有人",
    en: "The station licensee is responsible for the licensed amateur station.",
    zhNote: "station licensee 是电台执照持有人，对该电台承担责任。"
  },
  dB: {
    zh: "分贝",
    en: "dB is a logarithmic ratio; positive values are gain and negative values are loss or attenuation.",
    zhNote: "dB 是对数比值；正值表示增益，负值表示损耗或衰减。"
  },
  dBm: {
    zh: "dBm",
    en: "dBm is power in decibels relative to 1 milliwatt.",
    zhNote: "dBm 是相对于 1 milliwatt 的功率分贝值。"
  },
  RLC: {
    zh: "RLC 电路",
    en: "An RLC circuit contains resistance, inductance, and capacitance; resonance is set by L and C.",
    zhNote: "RLC 电路包含电阻、电感和电容；谐振频率由 L 和 C 决定。"
  },
  "operating rule": {
    zh: "操作规则",
    en: "This item is about the rule that limits when or how an amateur station may operate.",
    zhNote: "操作规则题要看清允许、禁止、例外和适用条件。"
  },
  "license privilege": {
    zh: "执照权限",
    en: "License privileges define which bands, modes, and actions an operator may use.",
    zhNote: "执照权限决定操作员可用的频段、模式和操作范围。"
  },
  "measurement": {
    zh: "测量量",
    en: "This item is about the measured quantity and the instrument or unit attached to it.",
    zhNote: "测量题要看清测量对象、仪表和单位。"
  }
};

let updated = 0;

for (const files of poolFiles) {
  const pool = await readJson<QuestionPool>(files.pool);
  const questionsById = new Map(pool.questions.map((question) => [question.id, question]));

  for (const locale of ["en", "zh-CN"] as const) {
    const set = await readJson<ExplanationSet>(files.explanations[locale]);
    let updatedInFile = 0;

    for (const explanation of set.explanations) {
      const question = questionsById.get(explanation.sourceQuestionId);
      if (!question || !needsRewrite(explanation, locale)) continue;

      Object.assign(explanation, rewriteExplanation(question, explanation, locale));
      updated += 1;
      updatedInFile += 1;
    }

    await writeFile(files.explanations[locale], `${JSON.stringify(set, null, 2)}\n`);
    console.log(`${files.explanations[locale]}: rewrote ${updatedInFile}`);
  }
}

console.log(`Rewrote ${updated} explanations.`);

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

function needsRewrite(explanation: Explanation, locale: Locale): boolean {
  const text = [
    explanation.summary,
    explanation.whyCorrect,
    explanation.memoryHint ?? "",
    ...Object.values(explanation.whyOthersWrong),
    ...explanation.terms.flatMap((term) => [term.term, term.translation ?? "", term.note])
  ].join("\n");

  if (!explanation.terms.length) return true;

  if (/\.\.\.|keyword that connects the stem|pool wording|credited choice|wording that belongs with this stem|borrows vocabulary from the right subject|matches the wording of the stem|The answer is [A-D]\.|this the |condition named|keep the answer tied|When you see|Transistor = Transistor|valid parts of allowed operating case|valid parts of interference rule or cure|uses .* for this item/.test(text)) {
    return true;
  }

  if (/^(E|G|T)\d$/.test(explanation.terms[0]?.term ?? "")) return true;

  if (explanation.terms.some((term) => isBadTerm(term.term))) return true;

  if (locale === "zh-CN") {
    if (/\b(When|Where|Under|If|Only if|operating|using a band|station is transmitting|Where the|Moon is)\b/.test(text)) return true;
    return /正确答案是|这个选项完整回答了题干|题干里的限定词会把答案锁到|这句原文要和本题题干绑定记|不要背选项字母|可以把它当成一道|做这题要先停一下|它不是泛泛考|这题的入口是|看起来像相邻数值|建议按英文原词识别|把题干压缩成一句话|把题干和|题干问的是|题目给出的具体条件| 的具体规则|把它当成 | 题要抓住 |看到 .*先想|component \d+ in Figure|图形特征，再对应到图中的编号 [A-Za-z]|= 编号 [A-Za-z]|^这题考 /m.test(text);
  }

  return /The credited choice|If you reduce the question|is the wording that belongs|Do not memorize the letter|Memory hook: when the stem|Read the stem as|This sits in .* but the stem|The exam is not asking|This is a targeted .* item/.test(text);
}

function rewriteExplanation(question: Question, previous: Explanation, locale: Locale): Partial<Explanation> {
  const correct = question.choices.find((choice) => choice.key === question.correct);
  if (!correct) return previous;

  const kind = getKind(question, correct);
  const calculation = buildCalculation(question, correct);
  const terms = buildTerms(question, correct, previous, locale);

  if (locale === "en") {
    return {
      terms,
      summary: buildEnglishSummary(question, correct, kind, calculation),
      whyCorrect: buildEnglishWhyCorrect(question, correct, kind, calculation),
      whyOthersWrong: buildEnglishDistractors(question, correct, kind),
      memoryHint: buildEnglishHint(question, correct, kind, calculation)
    };
  }

  return {
    terms,
    summary: buildChineseSummary(question, correct, kind, calculation),
    whyCorrect: buildChineseWhyCorrect(question, correct, kind, calculation),
    whyOthersWrong: buildChineseDistractors(question, correct, kind),
    memoryHint: buildChineseHint(question, correct, kind, calculation)
  };
}

function getKind(question: Question, correct: QuestionChoice): ExplanationKind {
  if (isAllChoices(correct.text)) return "allChoices";
  if (buildCalculation(question, correct)) return "calculation";
  if (/figure/i.test(question.text) || question.figure) return "figure";
  if (hasNumber(correct.text) && /maximum|minimum|power|frequency|voltage|current|resistance|impedance|wavelength|bandwidth|dB|dBm|MHz|kHz|GHz|Hz|watts|ohms|feet|meters|degrees/i.test(question.text + " " + correct.text)) {
    return "numeric";
  }
  if (/what is meant|what does .* mean|what does .* stand for|what is the definition|which .* is .* definition|what is .* called|what type of|what term/i.test(question.text)) {
    return "definition";
  }
  if (/FCC|Part 97|license|permitted|prohibited|required|must|may|authorized|limit|privilege|station|control operator|third party|interference|safety|exposure/i.test(question.text)) {
    return "rule";
  }
  return "concept";
}

function buildEnglishSummary(
  question: Question,
  correct: QuestionChoice,
  kind: ExplanationKind,
  calculation?: Calculation
): string {
  const answer = clean(correct.text);
  const focus = englishFocus(question);
  const target = englishTarget(question, correct);

  if (calculation) return calculation.summaryEn;
  if (kind === "allChoices") {
    return "All listed choices are valid here; the item is testing the whole set rather than one example.";
  }
  if (kind === "figure") {
    if (hasNumber(answer)) return `This is a visual-identification item: in the referenced figure, label ${answer} matches ${target}.`;
    return `This is a visual-identification item: ${figureReference(question)} is ${answer}.`;
  }
  if (kind === "numeric") {
    const place = focus === "this item" ? "" : ` for ${focus}`;
    return `Use ${answer}${place}; the nearby numbers in the choices are distractors.`;
  }
  if (kind === "definition") {
    return `${answer} is the definition or named concept that fits ${target}.`;
  }
  if (kind === "rule") {
    return `The rule or accepted practice for ${focus} is ${answer}.`;
  }
  if (/^When\b/i.test(answer)) return `The right circumstance is ${answer}.`;
  if (/^Where\b/i.test(answer)) return `The right location is ${answer}.`;
  return `For ${withoutLeadingThe(focus)}, use ${answer}.`;
}

function buildEnglishWhyCorrect(
  question: Question,
  correct: QuestionChoice,
  kind: ExplanationKind,
  calculation?: Calculation
): string {
  const answer = clean(correct.text);
  const target = englishTarget(question, correct);
  const choices = wrongChoices(question).map((choice) => clean(choice.text));

  if (calculation) return calculation.whyEn;
  if (kind === "allChoices") {
    return `Each listed item is true here: ${choices.join(", ")}. Because none of them should be excluded, the only complete response is ${answer}.`;
  }
  if (kind === "figure") {
    if (hasNumber(answer)) return `Figure questions depend on the visual feature being named. Here the feature is ${target}, and the pool labels that feature as ${answer}.`;
    return `The referenced label in the figure is the symbol or component for ${answer}. The other choices name different schematic parts.`;
  }
  if (kind === "numeric") {
    return `The value matters exactly: ${answer} is the tested boundary or computed value. The other choices move the number, unit, or limit away from the one used for this question.`;
  }
  if (kind === "definition") {
    return `${answer} names the concept described by ${target}. The other choices may be real radio terms, but they describe a different function, measurement, or condition.`;
  }
  if (kind === "rule") {
    return `${answer} preserves the limiting condition in the question. The other choices either permit too much, forbid too much, or apply a nearby rule to the wrong situation.`;
  }
  if (/^When\b/i.test(answer)) return `${answer} gives the timing or circumstance being asked for. The distractors describe other situations where the same rule or concept would not apply.`;
  if (/^Where\b/i.test(answer)) return `${answer} gives the location being asked for. The other choices place the item somewhere that does not match the rule or practice.`;
  return `${answer} fits the requested condition or concept. The distractors are plausible radio ideas, but they answer a different version of the question.`;
}

function buildEnglishDistractors(
  question: Question,
  correct: QuestionChoice,
  kind: ExplanationKind
): Partial<Record<ChoiceKey, string>> {
  const correctNumber = firstNumber(correct.text);
  return Object.fromEntries(
    wrongChoices(question).map((choice) => {
      const note = englishDistractorNote(choice, correct, kind, correctNumber);
      return [choice.key, note];
    })
  );
}

function englishDistractorNote(
  choice: QuestionChoice,
  correct: QuestionChoice,
  kind: ExplanationKind,
  correctNumber?: number
): string {
  const wrong = clean(choice.text);
  const right = clean(correct.text);
  const wrongNumber = firstNumber(choice.text);

  if (isAllChoices(correct.text)) {
    return `${wrong} is true as far as it goes, but it is only one member of the set. The full answer has to include the other valid choices too.`;
  }
  if (isAllChoices(choice.text)) {
    return `This is too broad. At least one listed choice does not satisfy the rule or concept, so the answer has to stay with ${right}.`;
  }
  if (correctNumber !== undefined && wrongNumber !== undefined && sameUnit(choice.text, correct.text)) {
    const direction = wrongNumber < correctNumber ? "lower" : wrongNumber > correctNumber ? "higher" : "a different boundary";
    return `${wrong} is ${direction} than the value used here. For this item, keep the exact value ${right}.`;
  }
  if (kind === "figure") {
    return `${wrong} labels a different feature in the figure. Use the visual symbol or curve named in the question, which points to ${right}.`;
  }
  if (kind === "definition") {
    return `${wrong} describes a different term or function. It does not match the definition being asked for here.`;
  }
  if (/^no\b|^none\b|^never\b/i.test(choice.text) && !/^no\b|^none\b|^never\b/i.test(correct.text)) {
    return `${wrong} denies the case too strongly. The rule allows the narrower case described by ${right}.`;
  }
  if (/^any\b|^all\b/i.test(choice.text) && !/^any\b|^all\b/i.test(correct.text)) {
    return `${wrong} is broader than the rule allows. The question is limited to ${right}.`;
  }
  if (sharesImportantWord(choice.text, correct.text)) {
    return `${wrong} uses related vocabulary, but it changes the condition. The answer needs the specific wording ${right}.`;
  }
  return `${wrong} belongs to a nearby topic, but not to this question's condition. Use ${right} instead.`;
}

function buildEnglishHint(
  question: Question,
  correct: QuestionChoice,
  kind: ExplanationKind,
  calculation?: Calculation
): string {
  if (calculation) return calculation.hintEn;
  const answer = clean(correct.text);
  const term = primaryTerm(question, correct);
  if (kind === "allChoices") return `Study this as a set: ${wrongChoices(question).map((choice) => clean(choice.text)).join(" + ")} all point to ${answer}.`;
  if (kind === "figure") {
    if (hasNumber(answer)) return `Pair the figure label with the feature: ${englishTarget(question, correct)} = ${answer}.`;
    return `Pair the figure reference with the component name: ${figureReference(question)} = ${answer}.`;
  }
  if (kind === "numeric") {
    const focus = englishFocus(question);
    return focus === "this item" ? `Remember the exact value: ${answer}.` : `Attach the exact value ${answer} to ${focus}.`;
  }
  if (kind === "definition") return `${term}: ${answer}.`;
  if (/^(When|Where)\b/i.test(answer)) return `Keep the condition short: ${answer}.`;
  return `Anchor ${term} to ${answer}.`;
}

function buildChineseSummary(
  question: Question,
  correct: QuestionChoice,
  kind: ExplanationKind,
  calculation?: Calculation
): string {
  const topic = getTopic(question);
  const answer = renderAnswerZh(correct.text);
  const focus = chineseFocus(question);

  if (calculation) return calculation.summaryZh;
  if (kind === "allChoices") {
    return `这题不是让你从几个真命题里挑一个，而是确认这些条件都成立；应把它当成${focus}的“全选”题。`;
  }
  if (kind === "figure") {
    if (hasNumber(clean(correct.text))) return `这是看图辨认题：要先找出 ${chineseTarget(question, correct)} 的图形特征，再对应到图中的编号 ${clean(correct.text)}。`;
    return `这是看图辨认题：${figureReferenceZh(question)} 对应的是 ${answer}。`;
  }
  if (kind === "numeric") {
    return `${topic.zh} 里这里要记的是 ${answer} 这个精确数值；其他选项多半是相邻边界或单位干扰。`;
  }
  if (kind === "definition") {
    return `本题关注 ${chineseTarget(question, correct)} 的定义或名称，对应概念是 ${answer}。`;
  }
  if (kind === "rule") {
    return `本题关注${focus}，关键意思是：${answer}。`;
  }
  return `这道${topic.zh}题要抓住${focus}，答案的关键意思是 ${answer}。`;
}

function buildChineseWhyCorrect(
  question: Question,
  correct: QuestionChoice,
  kind: ExplanationKind,
  calculation?: Calculation
): string {
  const answer = renderAnswerZh(correct.text);
  const exact = clean(correct.text);

  if (calculation) return calculation.whyZh;
  if (kind === "allChoices") {
    return `A、B、C 这些列出的说法在本题条件下都成立，所以不能只选其中一个。英文选项 “${exact}” 的意思就是把这些有效项合并起来。`;
  }
  if (kind === "figure") {
    if (hasNumber(exact)) return `图题要看图形结构，不是猜编号。题目要找的是 ${chineseTarget(question, correct)}；在该图里，这个目标对应编号 ${exact}。`;
    return `图题要把编号位置和元件符号对应起来。这里图中的指定位置是 ${answer}，不是其他元件。`;
  }
  if (kind === "numeric") {
    return `${answer} 是这条规则或计算使用的数值。其他数字即使单位相同，也会把功率、频率、距离或限值带到错误边界。`;
  }
  if (kind === "definition") {
    return `${answer} 正好描述了题目中的术语或功能；其他选项可能也是无线电概念，但定义、用途或测量对象不同。`;
  }
  if (kind === "rule") {
    return `规则只在这个范围内允许或要求操作：${answer}。其他选项常见的问题是放得太宽、限得太死，或把另一条相近规则套到这里。`;
  }
  return `${answer} 和本题的适用范围一致；其他选项看起来相关，但回答的是另一个概念或另一个使用场景。`;
}

function buildChineseDistractors(
  question: Question,
  correct: QuestionChoice,
  kind: ExplanationKind
): Partial<Record<ChoiceKey, string>> {
  const correctNumber = firstNumber(correct.text);
  return Object.fromEntries(
    wrongChoices(question).map((choice) => {
      const note = chineseDistractorNote(choice, correct, kind, correctNumber);
      return [choice.key, note];
    })
  );
}

function chineseDistractorNote(
  choice: QuestionChoice,
  correct: QuestionChoice,
  kind: ExplanationKind,
  correctNumber?: number
): string {
  const wrong = renderAnswerZh(choice.text);
  const right = renderAnswerZh(correct.text);
  const wrongNumber = firstNumber(choice.text);

  if (isAllChoices(correct.text)) {
    return `${wrong} 本身成立，但它只是完整集合中的一项。此题需要把其他同样成立的选项也包括进去。`;
  }
  if (isAllChoices(choice.text)) {
    return `“所有选项都正确”在这里范围太大；至少有一个列出的说法不符合本题条件，所以要回到 ${right}。`;
  }
  if (correctNumber !== undefined && wrongNumber !== undefined && sameUnit(choice.text, correct.text)) {
    const direction = wrongNumber < correctNumber ? "偏低" : wrongNumber > correctNumber ? "偏高" : "落在另一条边界";
    return `${wrong} 与正确值单位相近，但数值${direction}；本题要用 ${right}。`;
  }
  if (kind === "figure") {
    return `${wrong} 是图里的另一个编号或位置，不是题目要求辨认的那个符号/曲线。`;
  }
  if (kind === "definition") {
    return `${wrong} 对应的是另一个术语或功能，和本题要辨认的定义不一致。`;
  }
  if (/^no\b|^none\b|^never\b/i.test(choice.text) && !/^no\b|^none\b|^never\b/i.test(correct.text)) {
    return `${wrong} 把规则说得过于绝对；本题允许的是 ${right} 这个较窄场景。`;
  }
  if (/^any\b|^all\b/i.test(choice.text) && !/^any\b|^all\b/i.test(correct.text)) {
    return `${wrong} 放得太宽；本题条件只支持 ${right}。`;
  }
  if (sharesImportantWord(choice.text, correct.text)) {
    return `${wrong} 有相关词，但改变了限制条件；本题要抓的是 ${right}。`;
  }
  return `${wrong} 属于相近主题，但不是本题这个条件下的答案；这里应选 ${right}。`;
}

function buildChineseHint(
  question: Question,
  correct: QuestionChoice,
  kind: ExplanationKind,
  calculation?: Calculation
): string {
  if (calculation) return calculation.hintZh;
  const answer = renderAnswerZh(correct.text);
  const term = renderTermZh(primaryTerm(question, correct));
  if (kind === "allChoices") return `记成一组：${wrongChoices(question).map((choice) => renderAnswerZh(choice.text)).join("、")} 都成立。`;
  if (kind === "figure") {
    if (hasNumber(clean(correct.text))) return `图题一起记：${chineseTarget(question, correct)} = 编号 ${clean(correct.text)}。`;
    return `图题一起记：${figureReferenceZh(question)} = ${answer}。`;
  }
  if (kind === "numeric") return `把 ${answer} 和 ${chineseFocus(question)} 绑定记。`;
  if (kind === "definition") return `${term}：${answer}。`;
  return `记住这个限制条件：${answer}。`;
}

function buildCalculation(question: Question, correct: QuestionChoice): Calculation | undefined {
  const text = question.text;
  const lower = text.toLowerCase();
  const answer = clean(correct.text);

  const volts = unitValue(text, ["volts", "volt", "vdc", "v"]);
  const amps = unitValue(text, ["amperes", "ampere", "amps", "amp"]);
  const ohms = unitValue(text, ["ohms", "ohm"]);
  const mhz = unitValue(text, ["mhz"]);
  const khz = unitValue(text, ["khz"]);
  const pf = unitValue(text, ["picofarads", "picofarad", "pf"]);
  const nf = unitValue(text, ["nanofarads", "nanofarad", "nf"]);
  const uf = unitValue(text, ["microfarads", "microfarad", "uf", "µf"]);
  const uh = unitValue(text, ["microhenries", "microhenry", "uh", "µh"]);
  const mh = unitValue(text, ["millihenries", "millihenry", "mh"]);

  if (/resonant frequency/i.test(text) && (uh || mh) && (pf || nf || uf)) {
    const l = uh ? uh * 1e-6 : (mh ?? 0) * 1e-3;
    const c = pf ? pf * 1e-12 : nf ? nf * 1e-9 : (uf ?? 0) * 1e-6;
    const resultMhz = 1 / (2 * Math.PI * Math.sqrt(l * c)) / 1e6;
    return {
      summaryEn: "This is an RLC resonance calculation; resistance is not part of the resonant-frequency formula.",
      whyEn: `Use f = 1 / (2π√LC). With L = ${formatGiven(uh ?? mh)} ${uh ? "microhenries" : "millihenries"} and C = ${formatGiven(pf ?? nf ?? uf)} ${pf ? "picofarads" : nf ? "nanofarads" : "microfarads"}, the result is about ${round(resultMhz)} MHz, which matches ${answer}.`,
      hintEn: "For resonance, use L and C: f = 1 / (2π√LC).",
      summaryZh: "这是 RLC 谐振频率计算；电阻 R 不进入谐振频率公式。",
      whyZh: `公式是 f = 1 / (2π√LC)。L = ${formatGiven(uh ?? mh)} ${uh ? "microhenries" : "millihenries"}，C = ${formatGiven(pf ?? nf ?? uf)} ${pf ? "picofarads" : nf ? "nanofarads" : "microfarads"}，算得约 ${round(resultMhz)} MHz，对应 ${answer}。`,
      hintZh: "谐振频率看 L 和 C：f = 1 / (2π√LC)。"
    };
  }

  if (/capacitive reactance/i.test(lower) && (mhz || khz) && (pf || nf || uf)) {
    const frequency = mhz ? mhz * 1e6 : (khz ?? 0) * 1e3;
    const capacitance = pf ? pf * 1e-12 : nf ? nf * 1e-9 : (uf ?? 0) * 1e-6;
    const result = 1 / (2 * Math.PI * frequency * capacitance);
    return {
      summaryEn: "This asks for capacitive reactance, so frequency and capacitance set the value.",
      whyEn: `Use Xc = 1 / (2πfC). Substituting the given frequency and capacitance gives about ${round(result)} ohms, so ${answer} is the closest answer.`,
      hintEn: "Capacitive reactance goes down as frequency or capacitance goes up.",
      summaryZh: "这是电容电抗计算，频率和电容决定结果。",
      whyZh: `用 Xc = 1 / (2πfC)。代入题目给出的频率和电容，结果约 ${round(result)} ohms，因此对应 ${answer}。`,
      hintZh: "电容电抗：频率或电容越大，Xc 越小。"
    };
  }

  if (/inductive reactance/i.test(lower) && (mhz || khz) && (uh || mh)) {
    const frequency = mhz ? mhz * 1e6 : (khz ?? 0) * 1e3;
    const inductance = uh ? uh * 1e-6 : (mh ?? 0) * 1e-3;
    const result = 2 * Math.PI * frequency * inductance;
    return {
      summaryEn: "This asks for inductive reactance, so frequency and inductance set the value.",
      whyEn: `Use XL = 2πfL. Substituting the given frequency and inductance gives about ${round(result)} ohms, so ${answer} is the closest answer.`,
      hintEn: "Inductive reactance rises as frequency or inductance rises.",
      summaryZh: "这是电感电抗计算，频率和电感决定结果。",
      whyZh: `用 XL = 2πfL。代入题目给出的频率和电感，结果约 ${round(result)} ohms，因此对应 ${answer}。`,
      hintZh: "电感电抗：频率或电感越大，XL 越大。"
    };
  }

  if (/wavelength/i.test(lower) && (mhz || khz)) {
    const frequencyMhz = mhz ?? (khz ?? 0) / 1000;
    const wavelength = 300 / frequencyMhz;
    return {
      summaryEn: "This is a frequency-to-wavelength conversion.",
      whyEn: `Use wavelength in meters ≈ 300 / frequency in MHz. With ${round(frequencyMhz)} MHz, the wavelength is about ${round(wavelength)} meters, matching ${answer}.`,
      hintEn: "Meters ≈ 300 / MHz.",
      summaryZh: "这是频率和波长的换算题。",
      whyZh: `用波长（meters）≈ 300 / 频率（MHz）。${round(frequencyMhz)} MHz 算得约 ${round(wavelength)} meters，对应 ${answer}。`,
      hintZh: "波长米数约等于 300 除以 MHz。"
    };
  }

  if (/power|watts/i.test(text) && volts && amps) {
    const result = volts * amps;
    return {
      summaryEn: "This is a direct power calculation from voltage and current.",
      whyEn: `Use P = E × I. The given values are ${formatGiven(volts)} volts and ${formatGiven(amps)} amperes, so P = ${formatGiven(volts)} × ${formatGiven(amps)} = ${round(result)} watts, matching ${answer}.`,
      hintEn: "Power from voltage and current: P = E × I.",
      summaryZh: "这是由电压和电流求功率的直接计算。",
      whyZh: `用 P = E × I。题目给出 ${formatGiven(volts)} volts 和 ${formatGiven(amps)} amperes，所以功率是 ${formatGiven(volts)} × ${formatGiven(amps)} = ${round(result)} watts，对应 ${answer}。`,
      hintZh: "由电压、电流求功率：P = E × I。"
    };
  }

  if (/resistance|ohms/i.test(text) && volts && amps) {
    const result = volts / amps;
    return {
      summaryEn: "This is Ohm's law solved for resistance.",
      whyEn: `Use R = E / I. ${formatGiven(volts)} volts divided by ${formatGiven(amps)} amperes gives ${round(result)} ohms, matching ${answer}.`,
      hintEn: "Resistance from voltage and current: R = E / I.",
      summaryZh: "这是用欧姆定律求电阻。",
      whyZh: `用 R = E / I。${formatGiven(volts)} volts 除以 ${formatGiven(amps)} amperes，得到 ${round(result)} ohms，对应 ${answer}。`,
      hintZh: "由电压、电流求电阻：R = E / I。"
    };
  }

  if (/current|amperes|amps/i.test(text) && volts && ohms) {
    const result = volts / ohms;
    return {
      summaryEn: "This is Ohm's law solved for current.",
      whyEn: `Use I = E / R. ${formatGiven(volts)} volts divided by ${formatGiven(ohms)} ohms gives ${round(result)} amperes, matching ${answer}.`,
      hintEn: "Current from voltage and resistance: I = E / R.",
      summaryZh: "这是用欧姆定律求电流。",
      whyZh: `用 I = E / R。${formatGiven(volts)} volts 除以 ${formatGiven(ohms)} ohms，得到 ${round(result)} amperes，对应 ${answer}。`,
      hintZh: "由电压、电阻求电流：I = E / R。"
    };
  }

  if (/voltage|volts/i.test(text) && amps && ohms) {
    const result = amps * ohms;
    return {
      summaryEn: "This is Ohm's law solved for voltage.",
      whyEn: `Use E = I × R. ${formatGiven(amps)} amperes times ${formatGiven(ohms)} ohms gives ${round(result)} volts, matching ${answer}.`,
      hintEn: "Voltage from current and resistance: E = I × R.",
      summaryZh: "这是用欧姆定律求电压。",
      whyZh: `用 E = I × R。${formatGiven(amps)} amperes 乘以 ${formatGiven(ohms)} ohms，得到 ${round(result)} volts，对应 ${answer}。`,
      hintZh: "由电流、电阻求电压：E = I × R。"
    };
  }

  if (/power|watts/i.test(text) && volts && ohms) {
    const result = (volts * volts) / ohms;
    return {
      summaryEn: "This is a power calculation using voltage and resistance.",
      whyEn: `Use P = E² / R. ${formatGiven(volts)}² divided by ${formatGiven(ohms)} ohms gives ${round(result)} watts, matching ${answer}.`,
      hintEn: "Power from voltage and resistance: P = E² / R.",
      summaryZh: "这是由电压和电阻求功率。",
      whyZh: `用 P = E² / R。${formatGiven(volts)}² 除以 ${formatGiven(ohms)} ohms，得到 ${round(result)} watts，对应 ${answer}。`,
      hintZh: "由电压、电阻求功率：P = E² / R。"
    };
  }

  if (/dBm/i.test(text) && /minimum discernible|-100/i.test(text)) {
    return {
      summaryEn: "This converts dBm, a logarithmic power unit, into watts.",
      whyEn: `dBm is referenced to 1 milliwatt: watts = 0.001 × 10^(dBm/10). At -100 dBm the power is 10^-13 watts, or 0.1 picowatts, matching ${answer}.`,
      hintEn: "-100 dBm = 0.1 pW.",
      summaryZh: "这是把 dBm 对数功率单位换成 watts。",
      whyZh: `dBm 以 1 milliwatt 为参考：watts = 0.001 × 10^(dBm/10)。-100 dBm 等于 10^-13 watts，也就是 0.1 picowatts，对应 ${answer}。`,
      hintZh: "-100 dBm = 0.1 pW。"
    };
  }

  if (/link margin/i.test(lower)) {
    return {
      summaryEn: "This is a link-budget item: add gains, subtract losses, then compare with the required receive level.",
      whyEn: `Start with transmit power, add antenna gains, subtract cable and path losses, then subtract the receiver requirement. That arithmetic leaves the margin represented by ${answer}.`,
      hintEn: "Link margin = received level minus required level.",
      summaryZh: "这是链路预算题：加增益、减损耗，再和接收端所需电平比较。",
      whyZh: `先从发射功率出发，加上天线增益，减去电缆和路径损耗，再扣掉接收端所需电平；剩下的裕量对应 ${answer}。`,
      hintZh: "链路裕量 = 实际接收电平 - 所需接收电平。"
    };
  }

  if (/received signal level/i.test(lower)) {
    return {
      summaryEn: "This is a receive-level link-budget calculation.",
      whyEn: `Add transmit power and antenna gains, then subtract path loss. The resulting received level is ${answer}.`,
      hintEn: "Received level = transmit level + gains - losses.",
      summaryZh: "这是接收电平的链路预算计算。",
      whyZh: `把发射功率和天线增益相加，再减去路径损耗，得到的接收电平对应 ${answer}。`,
      hintZh: "接收电平 = 发射电平 + 增益 - 损耗。"
    };
  }

  if (/decibel|dB/i.test(text) && /factor of two|twice|double/i.test(text)) {
    return {
      summaryEn: "This is the standard dB shortcut for a two-to-one power change.",
      whyEn: `A factor of two in power is approximately 3 dB, so the matching answer is ${answer}.`,
      hintEn: "Power doubled or halved: about 3 dB.",
      summaryZh: "这是二倍功率变化对应的 dB 快速换算。",
      whyZh: `功率变为 2 倍或 1/2 倍，对应约 3 dB，因此答案是 ${answer}。`,
      hintZh: "功率二倍/一半：约 3 dB。"
    };
  }

  return undefined;
}

function buildTerms(
  question: Question,
  correct: QuestionChoice,
  previous: Explanation,
  locale: Locale
): Explanation["terms"] {
  const terms = inferTerms(question, correct, previous);
  return terms.slice(0, 3).map((term) => {
    const known = glossary[term] ?? glossary[term.toLowerCase()];
    if (locale === "en") {
      return { term, note: known?.en ?? genericEnglishTermNote(term, question) };
    }
    return {
      term,
      translation: known?.zh ?? renderTermZh(term),
      note: known?.zhNote ?? genericChineseTermNote(term, question)
    };
  });
}

function inferTerms(question: Question, correct: QuestionChoice, previous: Explanation): string[] {
  const haystack = `${question.text} ${correct.text}`;
  const found = Object.keys(glossary)
    .sort((left, right) => right.length - left.length)
    .filter((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(haystack));
  const previousUseful = previous.terms
    .map((term) => term.term)
    .filter((term) => !isBadTerm(term) && !found.some((existing) => existing.toLowerCase() === term.toLowerCase()));

  const target = primaryTerm(question, correct);
  const combined = [...found, ...previousUseful, target].filter((term) => term && !isBadTerm(term));
  const uniqueTerms = unique(combined).slice(0, 3);
  return uniqueTerms.length ? uniqueTerms : [fallbackTerm(question)];
}

function fallbackTerm(question: Question): string {
  const text = question.text;
  if (/license|privilege|authorized|permitted|prohibited|FCC|Part 97|must|may|required/i.test(text)) return "operating rule";
  if (/measure|meter|voltmeter|ammeter|oscilloscope|analyzer|SWR/i.test(text)) return "measurement";
  if (/antenna|feed line|coax|transmission line/i.test(text)) return "antenna";
  if (/signal|modulation|emission|sideband|digital|packet/i.test(text)) return "emission";
  if (/safety|exposure|ground|lightning/i.test(text)) return "station safety";
  return "operating rule";
}

function genericEnglishTermNote(term: string, question: Question): string {
  if (hasNumber(question.text)) return `${term} is the quantity or concept whose exact value matters in this item.`;
  if (/figure/i.test(question.text)) return `${term} is the visual feature to identify in the referenced figure.`;
  return `${term} is the concept to distinguish from the nearby choices in this item.`;
}

function genericChineseTermNote(term: string, question: Question): string {
  if (hasNumber(question.text)) return `${renderTermZh(term)} 是本题要精确处理的数值或概念。`;
  if (/figure/i.test(question.text)) return `${renderTermZh(term)} 是这道图题要辨认的图形特征。`;
  return `${renderTermZh(term)} 是本题要和相近选项区分开的概念。`;
}

function primaryTerm(question: Question, correct: QuestionChoice): string {
  const quoted = question.text.match(/[“"]([^”"]{2,50})[”"]/);
  if (quoted) return clean(quoted[1]);

  const termFor = question.text.match(/term for an? ([^?]+)/i);
  if (termFor) return cleanTitle(termFor[1]);

  const whatDoes = question.text.match(/What does ([A-Z][A-Z0-9/-]{1,12})\b/);
  if (whatDoes) return whatDoes[1];

  const whatIs = question.text.match(/What is (?:meant by |the purpose of |the function of |the meaning of |the )?(.+?)(?:\\?| in | when | for | of )/i);
  if (whatIs && whatIs[1].length <= 40) return cleanTitle(whatIs[1]);

  const target = englishTarget(question, correct);
  if (target.length <= 48 && !/^the /.test(target)) return cleanTitle(target);

  const answer = clean(correct.text);
  if (/^[A-Za-z][A-Za-z0-9 +./-]{1,32}$/.test(answer)) return answer;

  if (/figure/i.test(question.text)) return cleanTitle(figureTarget(question) ?? correct.text);
  if (/third[- ]party/i.test(question.text + " " + correct.text)) return "third-party messages";
  if (/harmful interference/i.test(question.text + " " + correct.text)) return "harmful interference";
  if (/lightning/i.test(question.text + " " + correct.text)) return "lightning protection";
  if (/\bEME\b|Moon/i.test(question.text + " " + correct.text)) return "EME";
  if (/model craft/i.test(question.text + " " + correct.text)) return "model craft control";
  if (/frequency|MHz|kHz|GHz|band/i.test(question.text + " " + correct.text)) return "frequency";
  if (/volt|ampere|ohm|watt|resistance|current|power/i.test(question.text + " " + correct.text)) return "Ohm's law";
  if (/antenna|feed line|coax|transmission line/i.test(question.text + " " + correct.text)) return "antenna";
  if (/modulation|emission|signal|sideband/i.test(question.text + " " + correct.text)) return "emission";
  if (/license|privilege|authorized|permitted|prohibited|FCC|Part 97/i.test(question.text)) return "operating rule";
  if (/measure|meter|voltmeter|ammeter|oscilloscope|analyzer/i.test(question.text)) return "measurement";
  return "operating rule";
}

function englishFocus(question: Question): string {
  const lower = question.text.toLowerCase();
  if (lower.includes("prohibited")) return "the prohibited action";
  if (lower.includes("permitted") || lower.includes("authorized") || lower.includes("allowed")) return "the allowed operating case";
  if (lower.includes("maximum")) return "the maximum allowed value";
  if (lower.includes("minimum")) return "the minimum required value";
  if (lower.includes("frequency range") || lower.includes("which frequency") || lower.includes(" band")) return "the band or band segment";
  if (lower.includes("bandwidth")) return "the occupied bandwidth";
  if (lower.includes("interference")) return "the interference rule or cure";
  if (lower.includes("safety") || lower.includes("exposure")) return "the safety limit";
  if (lower.includes("purpose")) return "the purpose being assigned";
  if (lower.includes("figure")) return "the figure label";
  if (lower.startsWith("when") || lower.startsWith("under what conditions") || lower.startsWith("in which")) return "the timing or circumstance";
  if (lower.startsWith("where")) return "the location";
  if (lower.startsWith("who")) return "the responsible party";
  if (lower.startsWith("what is") || lower.startsWith("which of the following is")) return "the definition";
  if (lower.startsWith("how")) return "the procedure or calculation";
  return "this item";
}

function chineseFocus(question: Question): string {
  const lower = question.text.toLowerCase();
  if (lower.includes("prohibited")) return "禁止事项";
  if (lower.includes("permitted") || lower.includes("authorized") || lower.includes("allowed")) return "允许的操作场景";
  if (lower.includes("maximum")) return "最大允许值";
  if (lower.includes("minimum")) return "最小要求值";
  if (lower.includes("frequency range") || lower.includes("which frequency")) return "频率或频段边界";
  if (lower.includes("bandwidth")) return "占用带宽";
  if (lower.includes("interference")) return "干扰规则或处理办法";
  if (lower.includes("safety") || lower.includes("exposure")) return "安全限值";
  if (lower.includes("purpose")) return "用途";
  if (lower.includes("figure")) return "图中编号";
  if (lower.startsWith("when") || lower.startsWith("under what conditions") || lower.startsWith("in which")) return "适用条件";
  if (lower.startsWith("where")) return "位置要求";
  if (lower.startsWith("who")) return "责任主体";
  if (lower.startsWith("what is") || lower.startsWith("which of the following is")) return "定义";
  if (lower.startsWith("how")) return "步骤或计算";
  return "适用条件";
}

function englishTarget(question: Question, correct: QuestionChoice): string {
  const visualTarget = figureTarget(question);
  if (visualTarget) return visualTarget;

  const figureMatch = question.text.match(/(?:symbol for|curve.*?represent|name for|point.*?represent|what is )(.*?)(?:\\?| in Figure| on the figure)/i);
  if (/figure/i.test(question.text) && figureMatch?.[1]) return clean(figureMatch[1]);

  const quoted = question.text.match(/[“"]([^”"]+)[”"]/);
  if (quoted) return clean(quoted[1]);

  const definition = question.text.match(/(?:What is|What does|Which of the following is|What type of) (.*?)(?:\\?| when | in | of )/i);
  if (definition?.[1] && definition[1].length < 90) return clean(definition[1]);

  return clean(correct.text);
}

function chineseTarget(question: Question, correct: QuestionChoice): string {
  const visualTarget = figureTarget(question);
  if (visualTarget) return renderTermZh(cleanTitle(visualTarget));

  const term = primaryTerm(question, correct);
  if (/figure/i.test(question.text)) return renderTermZh(term);
  if (/what does/i.test(question.text) || /what is meant/i.test(question.text)) return renderTermZh(term);
  return chineseFocus(question);
}

function figureTarget(question: Question): string | undefined {
  const patterns = [
    /schematic symbol for an? ([^?]+)/i,
    /symbol for an? ([^?]+)/i,
    /what is the name for ([^?]+)/i,
    /what does (?:point|curve|line) .* represent/i,
    /which point .* represents ([^?]+)/i,
    /what is the only straight line shown/i
  ];
  for (const pattern of patterns) {
    const match = question.text.match(pattern);
    if (!match) continue;
    if (match[1]) return clean(match[1]);
    if (/straight line/i.test(match[0])) return "the resistance axis";
    return clean(match[0]);
  }
  return undefined;
}

function figureReference(question: Question): string {
  const component = question.text.match(/component\s+(\d+)\s+in\s+figure\s+([A-Z]-?\d+)/i);
  if (component) return `component ${component[1]} in Figure ${component[2]}`;
  const figure = question.text.match(/figure\s+([A-Z]\d*-\d+|[A-Z]-\d+)/i);
  if (figure) return `the referenced item in Figure ${figure[1]}`;
  return "the referenced figure item";
}

function figureReferenceZh(question: Question): string {
  const component = question.text.match(/component\s+(\d+)\s+in\s+figure\s+([A-Z]-?\d+)/i);
  if (component) return `Figure ${component[2]} 中的 ${component[1]} 号元件`;
  const figure = question.text.match(/figure\s+([A-Z]\d*-\d+|[A-Z]-\d+)/i);
  if (figure) return `Figure ${figure[1]} 中的指定项目`;
  return "图中的指定项目";
}

function getTopic(question: Question): Topic {
  return topics[question.id.slice(0, 2)] ?? { en: "amateur-radio knowledge", zh: "业余无线电知识" };
}

function wrongChoices(question: Question): QuestionChoice[] {
  return question.choices.filter((choice) => choice.key !== question.correct);
}

function unitValue(text: string, units: string[]): number | undefined {
  for (const unit of units) {
    const escaped = escapeRegExp(unit);
    const match = text.match(new RegExp(`(-?\\d+(?:\\.\\d+)?)\\s*(?:${escaped})\\b`, "i"));
    if (match) return Number(match[1]);
  }
  return undefined;
}

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim().replace(/[.!?。]+$/, "");
}

function cleanTitle(value: string): string {
  return clean(value).replace(/^(a|an|the)\s+/i, "");
}

function renderAnswerZh(value: string): string {
  const cleanValue = clean(value);
  const exactTranslations: Record<string, string> = {
    "When incidental to an authorized retransmission of manned spacecraft communications":
      "附带在获准转播的载人航天器通信中",
    "When selling amateur radio equipment and not on a regular basis":
      "出售或交换业余无线电设备，且不是定期经营时",
    "When the communication is a part of classroom instruction at an educational institution":
      "通信属于教育机构课堂教学的一部分时",
    "When such communications are directly related to the immediate safety of human life or protection of property":
      "通信直接关系到人的即时生命安全或财产保护时",
    "When transmitting signals to control model craft": "发射用于控制模型设备的信号时",
    "When the contact is with amateurs in any country except those whose administrations have notified the ITU that they object to such communications":
      "对方国家主管机关没有通知 ITU 反对此类业余通信时",
    "Under any circumstances in which third party messages are permitted by FCC rules":
      "只要 FCC 规则允许第三方消息，就可以通过远程控制传送",
    "When adjusting circuits for maximum or minimum values": "调整电路寻找最大值或最小值时",
    "Where the feed lines enter the building": "馈线进入建筑物的位置",
    "When neither the amateur nor their employer has a pecuniary interest in the communications":
      "业余操作员和其雇主都不会从该通信中获得经济利益时",
    "When the Moon is at perigee": "月球在近地点时"
    ,
    "When operating within one mile of an FCC Monitoring Station": "在 FCC Monitoring Station 一英里内操作时",
    "When using a band where the Amateur Service is secondary": "在 Amateur Service 为 secondary 的频段操作时",
    "When a station is transmitting spread spectrum emissions": "电台发射 spread spectrum emissions 时"
  };
  if (exactTranslations[cleanValue]) return exactTranslations[cleanValue];

  const replacements: Array<[RegExp, string]> = [
    [/^All these choices are correct$/i, "所有列出的选项都正确"],
    [/^All these choices$/i, "所有列出的选项"],
    [/^None$/i, "没有"],
    [/^No$/i, "不可以"],
    [/^Never$/i, "绝不"],
    [/^Yes$/i, "可以"],
    [/^Upper sideband$/i, "Upper sideband（上边带）"],
    [/^Lower sideband$/i, "Lower sideband（下边带）"],
    [/^Single sideband$/i, "Single sideband（单边带）"],
    [/^Peak envelope power$/i, "Peak envelope power（峰包功率）"],
    [/^The FCC$/i, "FCC"],
    [/^Volunteer Examiner Coordinator$/i, "Volunteer Examiner Coordinator（志愿考官协调机构）"],
    [/^Volunteer Frequency Coordinator$/i, "Volunteer Frequency Coordinator（频率协调员）"]
  ];
  const replacement = replacements.find(([pattern]) => pattern.test(cleanValue));
  if (replacement) return cleanValue.replace(replacement[0], replacement[1]);
  if (/^(When|Where|Under|If|Only if|At least|No more than)\b/i.test(cleanValue)) {
    return translateEnglishCondition(cleanValue);
  }
  if (cleanValue.length > 86) return `该英文选项给出的完整限制条件`;
  return cleanValue;
}

function translateEnglishCondition(value: string): string {
  let text = clean(value);
  const startsWhen = /^When\b/i.test(text);
  const startsWhere = /^Where\b/i.test(text);
  const startsUnder = /^Under\b/i.test(text);
  const startsIf = /^If\b/i.test(text);
  text = text
    .replace(/^When\s+/i, "")
    .replace(/^Where\s+/i, "")
    .replace(/^Under\s+/i, "")
    .replace(/^If\s+/i, "")
    .replace(/^Only if\s+/i, "只有当 ")
    .replace(/^At least\s+/i, "至少 ")
    .replace(/^No more than\s+/i, "不超过 ");

  const replacements: Array<[RegExp, string]> = [
    [/amateur radio equipment/gi, "业余无线电设备"],
    [/amateur station/gi, "业余电台"],
    [/amateur operators?/gi, "业余操作员"],
    [/amateurs?/gi, "业余无线电爱好者"],
    [/communications?/gi, "通信"],
    [/messages?/gi, "消息"],
    [/transmitting/gi, "发射"],
    [/transmit/gi, "发射"],
    [/signals?/gi, "信号"],
    [/control model craft/gi, "控制模型设备"],
    [/manned spacecraft/gi, "载人航天器"],
    [/authorized retransmission/gi, "获准转播"],
    [/incidental to/gi, "附带于"],
    [/not on a regular basis/gi, "不是定期进行"],
    [/classroom instruction/gi, "课堂教学"],
    [/educational institution/gi, "教育机构"],
    [/directly related to/gi, "直接关系到"],
    [/immediate safety of human life/gi, "人的即时生命安全"],
    [/protection of property/gi, "财产保护"],
    [/third party/gi, "第三方"],
    [/permitted by FCC rules/gi, "FCC 规则允许"],
    [/feed lines?/gi, "馈线"],
    [/enter the building/gi, "进入建筑物"],
    [/Moon/gi, "月球"],
    [/perigee/gi, "近地点"],
    [/maximum or minimum values/gi, "最大值或最小值"],
    [/business/gi, "商业机构"],
    [/employer/gi, "雇主"],
    [/pecuniary interest/gi, "经济利益"]
  ];
  for (const [pattern, replacement] of replacements) text = text.replace(pattern, replacement);

  if (startsWhen || startsIf) return `${text}时`;
  if (startsWhere) return `${text}的位置`;
  if (startsUnder) return `在${text}的条件下`;
  return text;
}

function renderTermZh(term: string): string {
  const known = glossary[term] ?? glossary[term.toLowerCase()];
  return known?.zh ?? term;
}

function firstNumber(value: string): number | undefined {
  const match = value.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

function hasNumber(value: string): boolean {
  return /-?\d+(?:\.\d+)?/.test(value);
}

function sameUnit(left: string, right: string): boolean {
  const unitPattern = /\b(MHz|kHz|GHz|Hz|feet|foot|meters|meter|miles|mile|watts|watt|W|dB|dBm|ohms|ohm|volts|volt|amps|ampere|amperes|degrees|percent|%)\b/i;
  const leftUnit = left.match(unitPattern)?.[0].toLowerCase();
  const rightUnit = right.match(unitPattern)?.[0].toLowerCase();
  return Boolean(leftUnit && rightUnit && leftUnit === rightUnit);
}

function isAllChoices(value: string): boolean {
  return /\ball (of )?(these|the) choices\b/i.test(value);
}

function sharesImportantWord(left: string, right: string): boolean {
  const ignored = new Set(["the", "and", "or", "of", "to", "that", "with", "from", "this", "these", "will", "may", "are", "for"]);
  const leftWords = new Set(left.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g)?.filter((word) => !ignored.has(word)) ?? []);
  return (right.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? []).some((word) => leftWords.has(word) && !ignored.has(word));
}

function isBadTerm(term: string): boolean {
  return !term || term.length < 2 || /^-?\d/.test(term) || /^All these choices/i.test(term) || /^(E|T)\d$/.test(term) || /^(When|Where|Under|If|Only|At least|No more than|On|Any|Between)\b/i.test(term) || /^The entire band$/i.test(term) || term.length > 54 || Object.values(topics).some((topic) => topic.en === term) || [
    "key concept",
    "a core amateur-radio exam concept",
    "frequency, bands, and emission privileges",
    "circuit values and RF fundamentals",
    "digital modes and operating procedures",
    "antenna and feed-line concepts",
    "safety and RF exposure",
    "FCC/Part 97 rules and licensing"
  ].includes(term);
}

function withoutLeadingThe(value: string): string {
  return value.replace(/^the\s+/i, "");
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

function formatGiven(value: number | undefined): string {
  return value === undefined ? "the given value" : String(Number(value.toFixed(6)));
}

function round(value: number): string {
  if (!Number.isFinite(value)) return "the calculated value";
  if (Math.abs(value) >= 100) return String(Number(value.toFixed(0)));
  if (Math.abs(value) >= 10) return String(Number(value.toFixed(1)));
  if (Math.abs(value) >= 1) return String(Number(value.toFixed(2)));
  return String(Number(value.toPrecision(2)));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

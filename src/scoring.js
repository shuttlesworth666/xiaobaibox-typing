import { sanitizeMaterialText } from './text.js';

const CN_DIGIT_MAP = {
  "零": 0, "〇": 0, "洞": 0,
  "一": 1, "壹": 1, "幺": 1,
  "二": 2, "贰": 2, "两": 2, "俩": 2,
  "三": 3, "叁": 3,
  "四": 4, "肆": 4,
  "五": 5, "伍": 5,
  "六": 6, "陆": 6,
  "七": 7, "柒": 7, "拐": 7,
  "八": 8, "捌": 8,
  "九": 9, "玖": 9
};

const CN_UNIT_MAP = {
  "十": 10, "拾": 10,
  "百": 100, "佰": 100,
  "千": 1000, "仟": 1000,
  "万": 10000,
  "亿": 100000000
};

export function isScoringChar(ch) {
  return /[\u4e00-\u9fa5\u3007a-zA-Z0-9%]/.test(ch);
}

function normalizeNumberSpanToDigits(rawSpan) {
  let s = rawSpan;
  let isPercent = false;
  if (s.startsWith("百分之")) {
    isPercent = true;
    s = s.slice(3);
  } else if (s.endsWith("%")) {
    isPercent = true;
    s = s.slice(0, -1);
  }

  const parts = s.split(/[点\.]/);
  const intPartStr = convertChineseIntSegment(parts[0]);
  let decPartStr = "";
  if (parts.length > 1 && parts[1]) {
    decPartStr = "." + Array.from(parts[1]).map(c => (c in CN_DIGIT_MAP ? String(CN_DIGIT_MAP[c]) : c)).join("");
  }
  return intPartStr + decPartStr + (isPercent ? "%" : "");
}

function convertChineseIntSegment(seg) {
  if (!seg) return "";
  if (/^\d+$/.test(seg)) return String(Number(seg));

  const hasUnit = /[十拾百佰千仟万亿]/.test(seg);
  if (!hasUnit) {
    return Array.from(seg).map(c => (c in CN_DIGIT_MAP ? String(CN_DIGIT_MAP[c]) : c)).join("");
  }

  let total = 0;
  let section = 0;
  let currentNum = 0;
  let hasExplicitDigit = false;

  for (let i = 0; i < seg.length; i++) {
    const ch = seg[i];
    if (/\d/.test(ch)) {
      currentNum = currentNum * 10 + Number(ch);
      hasExplicitDigit = true;
    } else if (ch in CN_DIGIT_MAP) {
      currentNum = CN_DIGIT_MAP[ch];
      hasExplicitDigit = true;
    } else if (ch in CN_UNIT_MAP) {
      const unit = CN_UNIT_MAP[ch];
      if (unit === 10000 || unit === 100000000) {
        section = (section + (hasExplicitDigit ? currentNum : 1)) * unit;
        total += section;
        section = 0;
        currentNum = 0;
        hasExplicitDigit = false;
      } else {
        const mult = hasExplicitDigit ? currentNum : 1;
        section += mult * unit;
        currentNum = 0;
        hasExplicitDigit = false;
      }
    }
  }
  total += section + currentNum;
  return String(total);
}

function buildNormalizedTokens(charsArray) {
  const tokens = [];
  const len = charsArray.length;
  let i = 0;

  const isNumTokenChar = ch => /[0-9零〇洞一壹幺二贰两俩三叁四肆五伍六陆七柒拐八捌九玖十拾百佰千仟万亿点\.]/.test(ch);

  while (i < len) {
    const ch = charsArray[i];
    if (!isScoringChar(ch)) {
      i++;
      continue;
    }

    if (
      ch === "百" &&
      charsArray[i + 1] === "分" &&
      charsArray[i + 2] === "之" &&
      i + 3 < len &&
      isNumTokenChar(charsArray[i + 3])
    ) {
      let j = i + 3;
      while (j < len && isNumTokenChar(charsArray[j])) j++;
      const origIndices = [];
      let rawSpan = "";
      for (let k = i; k < j; k++) {
        origIndices.push(k);
        rawSpan += charsArray[k];
      }
      const normStr = normalizeNumberSpanToDigits(rawSpan);
      for (const nc of normStr) {
        tokens.push({ normChar: nc, origIndices });
      }
      i = j;
      continue;
    }

    if (isNumTokenChar(ch) && ch !== "点" && ch !== ".") {
      let j = i;
      while (j < len && isNumTokenChar(charsArray[j])) j++;
      if (j < len && charsArray[j] === "%") j++;

      const origIndices = [];
      let rawSpan = "";
      for (let k = i; k < j; k++) {
        origIndices.push(k);
        rawSpan += charsArray[k];
      }
      const normStr = normalizeNumberSpanToDigits(rawSpan);
      for (const nc of normStr) {
        tokens.push({ normChar: nc, origIndices });
      }
      i = j;
      continue;
    }

    tokens.push({
      normChar: ch.toLowerCase(),
      origIndices: [i]
    });
    i++;
  }

  return tokens;
}

export function countTextMetrics(text) {
  const cleanFull = sanitizeMaterialText(text);
  let validCount = 0;
  for (let i = 0; i < cleanFull.length; i++) {
    if (isScoringChar(cleanFull[i])) validCount++;
  }
  return {
    totalWithPunct: cleanFull.length,
    validCount,
    cleanFull
  };
}

export function computeLCSAlignment(targetText, typedText) {
  const targetChars = Array.from((targetText || "").replace(/\s+/g, ""));
  const typedChars = Array.from((typedText || "").replace(/\s+/g, ""));

  let totalValidTargetChars = 0;
  targetChars.forEach(ch => {
    if (isScoringChar(ch)) totalValidTargetChars++;
  });

  let totalValidTypedChars = 0;
  typedChars.forEach(ch => {
    if (isScoringChar(ch)) totalValidTypedChars++;
  });

  const targetTokens = buildNormalizedTokens(targetChars);
  const typedTokens = buildNormalizedTokens(typedChars);

  const n = targetTokens.length;
  const m = typedTokens.length;
  const cols = m + 1;
  const dp = new Uint16Array((n + 1) * cols);

  for (let i = 1; i <= n; i++) {
    const aChar = targetTokens[i - 1].normChar;
    const rowOffset = i * cols;
    const prevRowOffset = (i - 1) * cols;
    for (let j = 1; j <= m; j++) {
      if (aChar === typedTokens[j - 1].normChar) {
        dp[rowOffset + j] = dp[prevRowOffset + (j - 1)] + 1;
      } else {
        const up = dp[prevRowOffset + j];
        const left = dp[rowOffset + (j - 1)];
        dp[rowOffset + j] = up >= left ? up : left;
      }
    }
  }

  const matchedTargetOrigSet = new Set();
  const matchedTypedOrigSet = new Set();
  const targetToTypedMap = new Map();

  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const aTok = targetTokens[i - 1];
    const bTok = typedTokens[j - 1];
    if (aTok.normChar === bTok.normChar) {
      aTok.origIndices.forEach(tIdx => matchedTargetOrigSet.add(tIdx));
      bTok.origIndices.forEach(uIdx => matchedTypedOrigSet.add(uIdx));
      const anchorTarget = aTok.origIndices[0];
      if (!targetToTypedMap.has(anchorTarget)) {
        targetToTypedMap.set(anchorTarget, {
          minTypedIdx: bTok.origIndices[0],
          maxTypedIdx: bTok.origIndices[bTok.origIndices.length - 1]
        });
      }
      i--;
      j--;
    } else if (dp[(i - 1) * cols + j] >= dp[i * cols + (j - 1)]) {
      i--;
    } else {
      j--;
    }
  }

  const matchedCount = matchedTargetOrigSet.size;
  const missedCount = Math.max(0, totalValidTargetChars - matchedCount);
  const extraCount = Math.max(0, totalValidTypedChars - matchedTypedOrigSet.size);
  const accuracy = totalValidTargetChars > 0 ? (matchedCount / totalValidTargetChars) * 100 : 0;

  return {
    targetChars,
    typedChars,
    targetValidCount: totalValidTargetChars,
    typedValidCount: totalValidTypedChars,
    matchedCount,
    missedCount,
    extraCount,
    accuracy,
    matchedTargetOrigSet,
    matchedTypedOrigSet,
    targetToTypedMap
  };
}

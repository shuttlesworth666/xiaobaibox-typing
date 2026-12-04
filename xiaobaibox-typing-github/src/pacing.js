import { state } from './state.js';
import { sanitizeMaterialText } from './text.js';
import { isScoringChar } from './scoring.js';
import { renderMaterialStatsAndClauses } from './ui.js';

export function splitIntoNaturalClauses(text) {
  const clean = sanitizeMaterialText(text);
  if (!clean) return [];

  // 严格只看逗号（，,）和句号（。.?？!！）断句，绝不在句中連词、顿号或冒号处切断！
  const regex = /[^，,。.？\?！!]+[，,。.？\?！!）》]*/g;
  const rawClauses = clean.match(regex) || [clean];

  const clauses = [];
  let globalCharStart = 0;

  rawClauses.forEach((seg, idx) => {
    const lastChar = seg[seg.length - 1] || "，";
    let pauseWeight = 0.22;
    if (/[。.？\?！!]/.test(lastChar)) pauseWeight = 0.38;

    // 保留句内合法标点（：、，。）供 TTS 產生自然语调，仅去掉括号与书名号避免读出符号名
    const prosodyText = seg.replace(/[（）()《》]/g, "");
    let validCount = 0;
    for (let i = 0; i < seg.length; i++) {
      if (isScoringChar(seg[i])) validCount++;
    }

    clauses.push({
      index: idx,
      fullText: seg,
      spokenText: prosodyText || seg,
      totalChars: seg.length,
      validCharsCount: validCount,
      pauseWeight,
      globalCharStart,
      assignedSpeed: state.baseSpeed,
      isVariableClause: false,
      speedTagType: "const",
      allocatedSeconds: (seg.length / state.baseSpeed) * 60
    });
    globalCharStart += seg.length;
  });

  return clauses;
}

export function assignClauseSpeeds(clauses, V0, level) {
  if (!clauses || clauses.length === 0) return;

  const vMin = Math.max(20, Math.min(V0, Number(state.varMinSpeed) || Math.max(40, V0 - 60)));
  const vMax = Math.min(300, Math.max(V0, Number(state.varMaxSpeed) || Math.min(200, V0 + 50)));

  if (level <= 0 || state.speedMode === "const") {
    clauses.forEach(c => {
      c.assignedSpeed = V0;
      c.isVariableClause = false;
      c.speedTagType = "const";
      c.allocatedSeconds = (c.totalChars / V0) * 60;
    });
    return;
  }

  const M = clauses.length;
  let K = Math.round((M * level) / 10);
  if (level > 0 && M >= 2 && K < 2) K = 2;
  if (level === 10) K = M;
  K = Math.min(M, K);

  const indices = clauses.map((_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  const varSet = new Set(indices.slice(0, K));

  clauses.forEach((c, idx) => {
    if (!varSet.has(idx)) {
      c.assignedSpeed = V0;
      c.isVariableClause = false;
      c.speedTagType = "const";
      c.allocatedSeconds = (c.totalChars / V0) * 60;
    } else {
      c.isVariableClause = true;
    }
  });

  const varClauses = clauses.filter((_, idx) => varSet.has(idx));
  if (varClauses.length === 0) return;

  const targetMinutes = varClauses.reduce((acc, c) => acc + c.totalChars / V0, 0);
  const sMin = 1 / vMax;
  const sMax = 1 / vMin;

  const bands = [
    [vMax - 12, vMax],
    [V0 + 12, Math.max(V0 + 15, vMax - 13)],
    [V0 - 10, V0 + 10],
    [Math.min(V0 - 12, vMin + 15), V0 - 12],
    [vMin, vMin + 14]
  ];

  const rawSpeeds = [];
  let prevBandIdx = -1;
  let highSpeedStreak = 0;

  while (rawSpeeds.length < varClauses.length) {
    const runLen = 1 + Math.floor(Math.random() * 4); // 连续段数 1~4 段，严格不超过 5 段
    let bandIdx = Math.floor(Math.random() * bands.length);
    if (bandIdx === prevBandIdx || (bandIdx === 0 && highSpeedStreak >= 3)) {
      bandIdx = (bandIdx + 1 + Math.floor(Math.random() * (bands.length - 1))) % bands.length;
    }
    prevBandIdx = bandIdx;

    const [bLow, bHigh] = bands[bandIdx];
    const low = Math.max(vMin, Math.min(bLow, bHigh));
    const high = Math.min(vMax, Math.max(bLow, bHigh));

    for (let r = 0; r < runLen && rawSpeeds.length < varClauses.length; r++) {
      const jitterSpeed = low + Math.random() * Math.max(4, high - low);
      const clamped = Math.max(vMin, Math.min(vMax, jitterSpeed));
      if (clamped >= vMax - 15) {
        highSpeedStreak++;
        if (highSpeedStreak >= 5) {
          const coolSpeed = vMin + Math.random() * (V0 - vMin);
          rawSpeeds.push(coolSpeed);
          highSpeedStreak = 0;
          continue;
        }
      } else {
        highSpeedStreak = 0;
      }
      rawSpeeds.push(clamped);
    }
  }

  const slownesses = rawSpeeds.map(v => 1 / v);
  const freeMask = new Array(varClauses.length).fill(true);

  for (let iter = 0; iter < 20; iter++) {
    let currentMinutes = 0;
    let freeWeight = 0;
    for (let i = 0; i < varClauses.length; i++) {
      currentMinutes += varClauses[i].totalChars * slownesses[i];
      if (freeMask[i]) freeWeight += varClauses[i].totalChars;
    }
    const diff = targetMinutes - currentMinutes;
    if (Math.abs(diff) < 1e-7 || freeWeight <= 0) break;

    const deltaS = diff / freeWeight;
    let clampedAny = false;
    for (let i = 0; i < varClauses.length; i++) {
      if (!freeMask[i]) continue;
      slownesses[i] += deltaS;
      if (slownesses[i] < sMin) {
        slownesses[i] = sMin;
        freeMask[i] = false;
        clampedAny = true;
      } else if (slownesses[i] > sMax) {
        slownesses[i] = sMax;
        freeMask[i] = false;
        clampedAny = true;
      }
    }
    if (!clampedAny) break;
  }

  let streak = 0;
  for (let i = 0; i < varClauses.length; i++) {
    const spd = 1 / slownesses[i];
    if (spd >= vMax - 8) {
      streak++;
      if (streak >= 5) {
        const swapIdx = varClauses.findIndex((c, idx) => idx !== i && (1 / slownesses[idx]) < V0);
        if (swapIdx >= 0) {
          const ratio = varClauses[swapIdx].totalChars / varClauses[i].totalChars;
          if (Math.abs(1 - ratio) < 0.35) {
            const tmp = slownesses[i];
            slownesses[i] = slownesses[swapIdx];
            slownesses[swapIdx] = tmp;
          }
        }
        streak = 0;
      }
    } else {
      streak = 0;
    }
  }

  varClauses.forEach((c, i) => {
    const exactSpeed = 1 / slownesses[i];
    c.assignedSpeed = Math.round(exactSpeed);
    c.allocatedSeconds = c.totalChars * slownesses[i] * 60;
    if (c.assignedSpeed > V0 + 3) c.speedTagType = "fast";
    else if (c.assignedSpeed < V0 - 3) c.speedTagType = "slow";
    else c.speedTagType = "const";
  });
}

export function buildActiveClausesQueue() {
  const mat = state.materials.find(m => m.id === state.currentMaterialId) || state.materials[0];
  if (!mat) return;

  state.clauses = splitIntoNaturalClauses(mat.content);
  assignClauseSpeeds(state.clauses, state.baseSpeed, state.varLevel);

  let rawTotalSeconds = state.clauses.reduce((acc, c) => acc + c.allocatedSeconds, 0);
  if (state.useUploadedAudio && state.customAudioUrl && state.customAudioDurationSec > 0) {
    rawTotalSeconds = state.customAudioDurationSec;
  }

  if (state.mode === "exam" && rawTotalSeconds > 600) {
    state.totalTargetSeconds = 600;
  } else {
    state.totalTargetSeconds = Math.max(1, Math.round(rawTotalSeconds));
  }

  state.examListenSecondsLeft = state.totalTargetSeconds;
  state.examReviewSecondsLeft = state.examCheckDurationSec;
  state.activeClauseIdx = 0;
  state.activeCharInClause = 0;
  renderMaterialStatsAndClauses();
}

import { state } from './state.js';
import { isScoringChar, countTextMetrics, computeLCSAlignment } from './scoring.js';
import { splitIntoNaturalClauses, assignClauseSpeeds } from './pacing.js';
import { speakClauseAt } from './speech.js';

export function switchViewState(targetView) {
  state.viewState = targetView;
  const leftSidebar = document.getElementById("leftSidebar");
  const rightMain = document.getElementById("rightMainSection");
  const topDashboard = document.getElementById("topDashboardCard");
  const progressBarContainer = document.getElementById("overallProgressBarContainer");
  const practicePanel = document.getElementById("practiceSourcePanel");
  const examPanel = document.getElementById("examBlindPanel");
  const typingCard = document.getElementById("typingAreaCard");
  const gradingSection = document.getElementById("gradingReportSection");
  const typingTextarea = document.getElementById("typingTextarea");

  const btnModePractice = document.getElementById("btnModePractice");
  const btnModeExam = document.getElementById("btnModeExam");

  if (targetView === "practice") {
    state.mode = "practice";
    btnModePractice.className = "px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-all bg-blue-600 text-white shadow";
    btnModeExam.className = "px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-all text-slate-300 hover:text-white";

    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }

    leftSidebar.classList.remove("hidden");
    rightMain.className = "lg:col-span-8 space-y-5 flex flex-col";
    topDashboard.classList.remove("hidden");
    progressBarContainer.classList.remove("hidden");
    practicePanel.classList.remove("hidden");
    examPanel.classList.add("hidden");
    typingCard.classList.remove("hidden");
    gradingSection.classList.add("hidden");
    typingTextarea.rows = 7;
    typingTextarea.disabled = false;
  } else if (targetView === "exam") {
    state.mode = "exam";
    btnModeExam.className = "px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-all bg-rose-600 text-white shadow";
    btnModePractice.className = "px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-all text-slate-300 hover:text-white";

    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }

    leftSidebar.classList.add("hidden");
    rightMain.className = "lg:col-span-12 space-y-4 flex flex-col min-h-[82vh]";
    topDashboard.classList.add("hidden");
    progressBarContainer.classList.add("hidden");
    practicePanel.classList.add("hidden");
    examPanel.classList.remove("hidden");
    typingCard.classList.remove("hidden");
    gradingSection.classList.add("hidden");
    typingTextarea.rows = 16;
    typingTextarea.disabled = false;
  } else if (targetView === "report") {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    leftSidebar.classList.remove("hidden");
    rightMain.className = "lg:col-span-8 space-y-5 flex flex-col";
    topDashboard.classList.add("hidden");
    progressBarContainer.classList.add("hidden");
    practicePanel.classList.add("hidden");
    examPanel.classList.add("hidden");
    typingCard.classList.add("hidden");
    gradingSection.classList.remove("hidden");
  }
}

// =========================================================================
// 8. 界面数据渲染与单页双行流式对照复盘视图
// =========================================================================
export function formatMMSS(totalSec) {
  const s = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function showToast(msg) {
  const toast = document.getElementById("toastNotice");
  const text = document.getElementById("toastNoticeText");
  if (!toast || !text) return;
  text.textContent = msg;
  toast.classList.remove("hidden");
  setTimeout(() => {
    toast.classList.add("hidden");
  }, 3200);
}

export function populateMaterialSelect() {
  const selectEl = document.getElementById("materialSelect");
  const filtered = state.selectedCategory === "all"
    ? state.materials
    : state.materials.filter(m => m.category === state.selectedCategory);

  document.getElementById("materialCountBadge").textContent = String(state.materials.length);
  selectEl.innerHTML = "";
  filtered.forEach(mat => {
    const opt = document.createElement("option");
    opt.value = mat.id;
    opt.textContent = `[${mat.category}] ${mat.title}`;
    selectEl.appendChild(opt);
  });

  if (!filtered.some(m => m.id === state.currentMaterialId) && filtered[0]) {
    state.currentMaterialId = filtered[0].id;
  }
  selectEl.value = state.currentMaterialId;
}

function escapeDisplayChar(ch) { return String(ch).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]); }
export function renderMaterialStatsAndClauses() {
  const mat = state.materials.find(m => m.id === state.currentMaterialId) || state.materials[0];
  if (!mat) return;

  const metrics = countTextMetrics(mat.content);
  document.getElementById("currentCategoryBadge").textContent = mat.category;
  document.getElementById("currentMaterialTitle").textContent = mat.title;
  document.getElementById("statTotalWithPunct").textContent = String(metrics.totalWithPunct);
  document.getElementById("statValidChars").textContent = String(metrics.validCount);
  document.getElementById("statClauseCount").textContent = String(state.clauses.length);

  const estSec = state.totalTargetSeconds;
  document.getElementById("statEstDuration").textContent = formatMMSS(estSec);
  document.getElementById("timerTotal").textContent = formatMMSS(estSec);
  document.getElementById("examListenCountdown").textContent = formatMMSS(estSec);
  document.getElementById("examReviewCountdown").textContent = formatMMSS(state.examCheckDurationSec);

  const srcLink = document.getElementById("materialSourceLink");
  srcLink.href = mat.sourceUrl || "https://www.court.gov.cn/";
  srcLink.title = mat.sourceTitle || "查看参考资料";
  srcLink.querySelector("span").textContent = mat.id.startsWith("law-") ? "参考文书样式" : "查看参考资料";

  const vMin = Math.max(40, state.baseSpeed - 60);
  const vMax = Math.min(200, state.baseSpeed + 50);
  const isVar = state.speedMode === "var" && state.varLevel > 0;
  document.getElementById("statSpeedRange").textContent = isVar
    ? `${vMin} ~ ${vMax}`
    : `${state.baseSpeed} (恒定)`;

  const varCount = state.clauses.filter(c => c.isVariableClause).length;
  const totalCharsAll = state.clauses.reduce((acc, c) => acc + c.totalChars, 0);
  const totalMinutesAll = state.clauses.reduce((acc, c) => acc + c.allocatedSeconds / 60, 0);
  const verifiedAvgSpeed = totalMinutesAll > 0 ? (totalCharsAll / totalMinutesAll).toFixed(1) : state.baseSpeed;
  const ratioPct = state.clauses.length > 0 ? Math.round((varCount / state.clauses.length) * 100) : 0;

  document.getElementById("statVarClauseRatio").textContent =
    `${ratioPct}% (${varCount}/${state.clauses.length}句) · 均速 ${verifiedAvgSpeed}`;

  const badge = document.getElementById("varLevelBadge");
  if (!isVar) {
    badge.textContent = "0档 · 全篇匀速";
    badge.className = "text-xs font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700";
  } else if (state.varLevel === 10) {
    badge.textContent = `10档 · 全句随机变速 (${vMin}-${vMax})`;
    badge.className = "text-xs font-bold px-2 py-0.5 rounded bg-indigo-600 text-white";
  } else {
    badge.textContent = `${state.varLevel}档 · ${ratioPct}%语句变速`;
    badge.className = "text-xs font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800";
  }

  const barsContainer = document.getElementById("clauseSpeedBars");
  barsContainer.innerHTML = "";
  state.clauses.forEach((c, idx) => {
    const bar = document.createElement("button");
    bar.type = "button";
    const heightPct = Math.max(18, Math.min(100, ((c.assignedSpeed - 30) / 170) * 100));
    let colorCls = "bg-blue-500 hover:bg-blue-600";
    if (c.speedTagType === "fast") colorCls = "bg-amber-500 hover:bg-amber-600";
    else if (c.speedTagType === "slow") colorCls = "bg-teal-500 hover:bg-teal-600";

    bar.className = `flex-1 min-w-[10px] rounded-t transition-all ${colorCls}`;
    bar.style.height = `${heightPct}%`;
    bar.title = `${c.assignedSpeed}字/分 (${c.totalChars}字)`;
    bar.addEventListener("click", () => {
      state.activeClauseIdx = idx;
      state.activeCharInClause = 0;
      updateLiveDashboard(c, idx);
      highlightActiveClauseInDOM(idx);
      if (state.isPlaying && !state.isPaused && state.mode === "practice") {
        speakClauseAt(idx);
      }
    });
    barsContainer.appendChild(bar);
  });

  const clausesEl = document.getElementById("clausesContainer");
  clausesEl.innerHTML = "";
  state.clauses.forEach((c, idx) => {
    const row = document.createElement("div");
    row.id = `clause-row-${idx}`;
    row.className = `clause-item p-2.5 rounded-lg border border-slate-100 cursor-pointer flex items-start justify-between gap-2 ${
      idx === state.activeClauseIdx ? "clause-active" : "hover:bg-slate-50"
    }`;

    const left = document.createElement("div");
    left.className = "flex-1 text-slate-800";
    const charsSpan = Array.from(c.fullText)
      .map((ch, chIdx) => `<span id="clause-${idx}-char-${chIdx}">${escapeDisplayChar(ch)}</span>`)
      .join("");
    left.innerHTML = charsSpan;

    const right = document.createElement("div");
    right.className = `flex-shrink-0 text-[11px] font-medium px-2 py-0.5 rounded ${
      state.showSpeedTags ? "" : "hidden"
    } ${
      c.speedTagType === "fast"
        ? "bg-amber-50 text-amber-700 border border-amber-200"
        : c.speedTagType === "slow"
        ? "bg-teal-50 text-teal-700 border border-teal-200"
        : "bg-slate-100 text-slate-600"
    }`;
    right.textContent = `${c.assignedSpeed}字/分`;

    row.appendChild(left);
    row.appendChild(right);

    row.addEventListener("click", () => {
      if (state.mode === "exam") return;
      state.activeClauseIdx = idx;
      state.activeCharInClause = 0;
      updateLiveDashboard(c, idx);
      highlightActiveClauseInDOM(idx);
      if (state.isPlaying && !state.isPaused) {
        speakClauseAt(idx);
      }
    });

    clausesEl.appendChild(row);
  });

  if (state.clauses[state.activeClauseIdx]) {
    updateLiveDashboard(state.clauses[state.activeClauseIdx], state.activeClauseIdx);
  }
}

export function updateLiveDashboard(clause, idx) {
  if (!clause) return;
  document.getElementById("liveInstantSpeed").textContent = String(clause.assignedSpeed);
  document.getElementById("livePresetSpeed").textContent = String(state.baseSpeed);
  document.getElementById("liveClauseIndex").textContent = `${idx + 1}/${state.clauses.length}`;

  const tagEl = document.getElementById("liveClauseTypeTag");
  if (!clause.isVariableClause) {
    tagEl.textContent = "匀速句";
    tagEl.className = "text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30";
  } else if (clause.speedTagType === "fast") {
    tagEl.textContent = "随机加速";
    tagEl.className = "text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30";
  } else {
    tagEl.textContent = "随机减速";
    tagEl.className = "text-[10px] px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-400/30";
  }

  const clampedSpeed = Math.max(40, Math.min(200, clause.assignedSpeed));
  const deg = ((clampedSpeed - 120) / 80) * 80;
  const needle = document.getElementById("gaugeNeedle");
  if (needle) {
    needle.setAttribute("transform", `rotate(${deg.toFixed(1)}, 60, 60)`);
  }
}

export function highlightActiveClauseInDOM(activeIdx) {
  state.clauses.forEach((_, idx) => {
    const row = document.getElementById(`clause-row-${idx}`);
    if (!row) return;
    row.classList.remove("clause-active", "clause-done");
    if (idx === activeIdx) {
      row.classList.add("clause-active");
      row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } else if (idx < activeIdx) {
      row.classList.add("clause-done");
    }
  });
}

export function updateActiveClauseCharCursor(clauseIdx, charIdx) {
  const clause = state.clauses[clauseIdx];
  if (!clause) return;
  for (let i = 0; i < clause.fullText.length; i++) {
    const span = document.getElementById(`clause-${clauseIdx}-char-${i}`);
    if (!span) continue;
    if (i === charIdx) span.className = "char-active";
    else if (i < charIdx) span.className = "text-blue-700 font-medium";
    else span.className = "";
  }
}

export function updatePlaybackControlsUI() {
  const btnStartStop = document.getElementById("btnStartStop");
  const btnStartStopText = document.getElementById("btnStartStopText");
  const btnPauseResume = document.getElementById("btnPauseResume");
  const btnPauseResumeText = document.getElementById("btnPauseResumeText");
  const btnExamStartStop = document.getElementById("btnExamStartStop");

  if (state.isPlaying || state.isCountingDown5s) {
    btnStartStop.className = "px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm shadow-sm transition flex items-center gap-1.5";
    btnStartStopText.textContent = "停止并重置";
    btnPauseResume.disabled = state.mode === "exam";
    btnPauseResumeText.textContent = state.isPaused ? "继续播报" : "暂停";
    if (btnExamStartStop) {
      btnExamStartStop.textContent = "停止考试";
      btnExamStartStop.className = "px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold transition shadow-md";
    }
  } else {
    btnStartStop.className = "px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-sm transition flex items-center gap-1.5";
    btnStartStopText.textContent = "开始听打播报";
    btnPauseResume.disabled = true;
    btnPauseResumeText.textContent = "暂停";
    if (btnExamStartStop) {
      btnExamStartStop.textContent = "开始考试";
      btnExamStartStop.className = "px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold transition shadow-md";
    }
  }
}

export function updateTypingMetricsUI() {
  const typed = document.getElementById("typingTextarea").value || "";
  const metrics = countTextMetrics(typed);
  document.getElementById("typedTotalCount").textContent = String(metrics.totalWithPunct);
  document.getElementById("typedValidCount").textContent = String(metrics.validCount);
  document.getElementById("liveCommitCount").textContent = String(state.commitCount);
  document.getElementById("liveBackspaceCount").textContent = String(state.backspaceCount);

  let wpm = 0;
  if (state.typingStartTime && metrics.totalWithPunct > 0) {
    const mins = Math.max(0.05, (Date.now() - state.typingStartTime) / 60000);
    wpm = Math.round(metrics.totalWithPunct / mins);
  }
  document.getElementById("typedSpeedWpm").textContent = String(wpm);
}

export function runGradingAndRenderReport(customTargetOverride = null, customTypedOverride = null, switchToReportView = false) {
  const scopeRadio = document.querySelector('input[name="gradeScope"]:checked');
  const scope = scopeRadio ? scopeRadio.value : "full";

  let targetText = "";
  let activeClausesForReport = state.clauses;

  if (customTargetOverride !== null) {
    targetText = customTargetOverride;
    activeClausesForReport = splitIntoNaturalClauses(targetText);
    assignClauseSpeeds(activeClausesForReport, state.baseSpeed, state.varLevel);
  } else if (scope === "spoken" && state.activeClauseIdx > 0) {
    activeClausesForReport = state.clauses.slice(0, state.activeClauseIdx + 1);
    targetText = activeClausesForReport.map(c => c.fullText).join("");
  } else {
    targetText = state.clauses.map(c => c.fullText).join("");
  }

  const typedText = customTypedOverride !== null
    ? customTypedOverride
    : document.getElementById("typingTextarea").value || "";

  const res = computeLCSAlignment(targetText, typedText);

  document.getElementById("scoreAccuracy").textContent = `${res.accuracy.toFixed(2)}%`;
  document.getElementById("scoreTargetTotal").textContent = String(res.targetValidCount);
  document.getElementById("scoreMatchedCount").textContent = String(res.matchedCount);
  document.getElementById("scoreMissedCount").textContent = String(res.missedCount);
  document.getElementById("scoreExtraCount").textContent = String(res.extraCount);
  document.getElementById("scoreCommitCount").textContent = String(state.commitCount);
  document.getElementById("scoreBackspaceCount").textContent = String(state.backspaceCount);

  // 综合本段瞬时语速、整段播报速度、准确率、回退次数与多打字数的 10 种情况智能总结诊断
  const acc = res.accuracy;
  const hit = res.matchedCount;
  const backspaces = state.backspaceCount;
  const backspaceRatio = hit > 0 ? backspaces / hit : (backspaces > 0 ? 1 : 0);
  const backspacePctStr = (backspaceRatio * 100).toFixed(1) + "%";
  const extraRatio = hit > 0 ? res.extraCount / hit : 0;

  const speeds = activeClausesForReport.map(c => c.assignedSpeed);
  const minClauseSpd = speeds.length > 0 ? Math.min(...speeds) : state.baseSpeed;
  const maxClauseSpd = speeds.length > 0 ? Math.max(...speeds) : state.baseSpeed;
  const isVarActive = state.speedMode === "var" && state.varLevel > 0;
  const speedDesc = isVarActive
    ? `整段均速 ${state.baseSpeed} 字/分（${state.varLevel}档变速，分段语速 ${minClauseSpd}~${maxClauseSpd} 字/分）`
    : `整段匀速 ${state.baseSpeed} 字/分`;

  let evalTitle = "";
  let evalDetail = "";
  let boxStyle = "rounded-xl border p-4 space-y-1.5 ";
  let tagStyle = "px-2.5 py-0.5 rounded-md text-xs font-bold ";
  let tagText = "综合评估";

  if (res.typedValidCount === 0 || acc < 30) {
    // 情况 10：几乎未作答或准确率极低 (<30%)
    tagText = "情况10 · 急需基础训练";
    evalTitle = "当前水平较差（未达合格线），有效录入内容过少";
    evalDetail = `在${speedDesc}下，当前准确率仅为 ${acc.toFixed(2)}%，回退 ${backspaces} 次。建议先将基础语速调至 70–80 字/分的匀速模式，对照原文进行跟打练习，熟悉政法与书记员高频词汇后再尝试盲打。`;
    boxStyle += "border-rose-200 bg-rose-50/70";
    tagStyle += "bg-rose-600 text-white";
  } else if (acc >= 95 && state.baseSpeed >= 120 && backspaceRatio <= 0.05) {
    // 情况 1：高语速 + 高准确率(>=95%) + 低回退(<=5%)
    tagText = "情况1 · 顶尖考场水准";
    evalTitle = "优秀，达到高院书记员标准";
    evalDetail = `综合表现极佳！在${speedDesc}的高强度播报下，准确率高达 ${acc.toFixed(2)}%，且回退仅 ${backspaces} 次（占正确字数的 ${backspacePctStr}，控制在 5% 以内），听打抗干扰能力、指法精准度与心理素质均已达到法院书记员实战高分水准。`;
    boxStyle += "border-emerald-300 bg-emerald-50/80";
    tagStyle += "bg-emerald-600 text-white";
  } else if (acc >= 95 && backspaceRatio > 0.05) {
    // 情况 2：高准确率(>=95%) 但 回退次数过多(>正确字数的5%)
    tagText = "情况2 · 准确但回退偏多";
    evalTitle = "还不错，但是要注意减少回退次数避免失误";
    evalDetail = `在${speedDesc}下，您的准确率达到了 ${acc.toFixed(2)}%，听音辨词能力很强；但本篇回退修改达 ${backspaces} 次（占正确字数的 ${backspacePctStr}，已超过 5% 的警戒线）。在更高语速或考场盲打中，频繁按退格键极易打乱后续听音节奏，建议遇到偶发同音错字无需回头删改，直接继续打出正确字词即可。`;
    boxStyle += "border-amber-300 bg-amber-50/80";
    tagStyle += "bg-amber-600 text-white";
  } else if (acc >= 95 && state.baseSpeed < 120 && backspaceRatio <= 0.05) {
    // 情况 3：中低语速(<120) + 高准确率(>=95%) + 低回退(<=5%)
    tagText = "情况3 · 基础扎实待提速";
    evalTitle = "准确率优秀、击键干净利落，建议逐步提升预设语速与变速档位";
    evalDetail = `在${speedDesc}下，您的准确率达到 ${acc.toFixed(2)}%，回退仅 ${backspaces} 次（${backspacePctStr}），基本功非常扎实。目前中低语速已无法对您构成挑战，建议将预设基础语速上调至 120–140 字/分，或开启 5–8 档随机变速冲击高院书记员标准。`;
    boxStyle += "border-emerald-200 bg-emerald-50/60";
    tagStyle += "bg-emerald-600 text-white";
  } else if (acc >= 85 && acc < 95 && backspaceRatio <= 0.05 && extraRatio > 0.12) {
    // 情况 4：准确率良好(85%~95%) + 回退少 + 但多打冗余字偏多(>12%)
    tagText = "情况4 · 冗余上屏偏多";
    evalTitle = "成绩良好（已达合格线），但多打冗余字偏多，需提升输入法选词精准度";
    evalDetail = `在${speedDesc}下，准确率为 ${acc.toFixed(2)}%（已超过 85% 合格线），回退 ${backspaces} 次控制良好；但本篇多打冗余字达 ${res.extraCount} 字。虽然多打不扣分，但过多的补打会消耗手指击键体力，建议加强常用法律文书词组的整句连打练习。`;
    boxStyle += "border-blue-200 bg-blue-50/70";
    tagStyle += "bg-blue-600 text-white";
  } else if (acc >= 85 && acc < 95 && state.baseSpeed >= 115 && backspaceRatio <= 0.05) {
    // 情况 5：中高语速(>=115) + 准确率良好(85%~95%) + 回退可控(<=5%)
    tagText = "情况5 · 合格实战水平";
    evalTitle = "良好，已达到书记员考试合格标准，高速跟打节奏稳定";
    evalDetail = `在${speedDesc}下，准确率达到 ${acc.toFixed(2)}%，回退仅 ${backspaces} 次（${backspacePctStr}）。您在较高语速下保持了冷静的跟打心态，未因个别漏字而慌乱回退，只需针对下方红色标出的少量漏打句段加强熟度即可突破 95% 优秀线。`;
    boxStyle += "border-blue-200 bg-blue-50/70";
    tagStyle += "bg-blue-600 text-white";
  } else if (acc >= 85 && acc < 95 && backspaceRatio > 0.05) {
    // 情况 6：准确率良好(85%~95%) 但 回退次数过多(>5%)
    tagText = "情况6 · 合格但涂改频繁";
    evalTitle = "已达合格标准，但回退修改次数过多，拖累了整体连贯性";
    evalDetail = `在${speedDesc}下，您的准确率为 ${acc.toFixed(2)}%（合格），但回退次数高达 ${backspaces} 次（占正确字数的 ${backspacePctStr}）。部分漏打正是因为在修改前文错字时分心所致，减少回退即可轻松将准确率提升至 95% 以上。`;
    boxStyle += "border-amber-200 bg-amber-50/70";
    tagStyle += "bg-amber-600 text-white";
  } else if (acc >= 85 && acc < 95 && state.baseSpeed < 115 && backspaceRatio <= 0.05) {
    // 情况 7：中低语速(<115) + 准确率良好(85%~95%) + 低回退
    tagText = "情况7 · 稳步进阶阶段";
    evalTitle = "表现良好（合格），指法习惯规范，需重点减少长句尾段漏字";
    evalDetail = `在${speedDesc}下，准确率为 ${acc.toFixed(2)}%，回退 ${backspaces} 次（${backspacePctStr}）。您的击键节奏比较从容，但在较长分句的后半段偶有记忆断层导致漏字，建议在听打时尝试“滞后半句默记法”提升长句完整率。`;
    boxStyle += "border-blue-200 bg-blue-50/70";
    tagStyle += "bg-blue-600 text-white";
  } else if (acc >= 75 && acc < 85 && isVarActive && maxClauseSpd >= state.baseSpeed + 20) {
    // 情况 8：变速模式下基本及格(75%~85%)，受高速段冲击明显
    tagText = "情况8 · 变速抗干扰待加强";
    evalTitle = "基本及格，匀速与慢速句表现尚可，但面对突发加速句容易掉队漏打";
    evalDetail = `在${speedDesc}下，准确率为 ${acc.toFixed(2)}%，回退 ${backspaces} 次。当分句瞬时语速冲高至 ${maxClauseSpd} 字/分附近时出现明显漏字，建议先将变速档位调低 2 档过渡，适应快慢切换节奏后再拉满变速。`;
    boxStyle += "border-amber-200 bg-amber-50/70";
    tagStyle += "bg-amber-600 text-white";
  } else if (acc >= 70 && acc < 85 && backspaceRatio > 0.06) {
    // 情况 9：及格线附近(70%~85%) 且 回退过多(>6%)
    tagText = "情况9 · 回退打乱节奏";
    evalTitle = "勉强及格，回退删改过于频繁导致听打节奏脱节、漏字偏多";
    evalDetail = `在${speedDesc}下，准确率为 ${acc.toFixed(2)}%（低于 85% 良好线），且回退达 ${backspaces} 次（占正确字数的 ${backspacePctStr}）。边听边按退格键消耗了大量宝贵时间，导致后文大段漏听，请务必克制回退冲动、优先保证字流不断档。`;
    boxStyle += "border-amber-300 bg-amber-50/80";
    tagStyle += "bg-amber-600 text-white";
  } else {
    // 情况 10（补充分支）：30%~75% 之间或低回退跟不上语速
    const isPass = acc >= 70;
    tagText = isPass ? "情况9 · 语速略超负荷" : "情况10 · 未达合格标准";
    evalTitle = isPass
      ? "勉强及格，当前播报语速略超您的熟练击键上限，存在较多漏打"
      : "未达合格标准（比较差），当前语速下跟打吃力、漏字较多";
    evalDetail = `在${speedDesc}下，准确率为 ${acc.toFixed(2)}%（${isPass ? "70%为及格线，85%为合格录用线" : "未达70%及格线"}），漏打 ${res.missedCount} 字，回退 ${backspaces} 次（${backspacePctStr}）。当前设定语速超出了您的瞬时听记与击键速度，建议将预设语速下调 15–20 字/分稳扎稳打。`;
    boxStyle += isPass ? "border-amber-200 bg-amber-50/70" : "border-rose-200 bg-rose-50/70";
    tagStyle += isPass ? "bg-amber-600 text-white" : "bg-rose-600 text-white";
  }

  const evalBoxEl = document.getElementById("comprehensiveEvalBox");
  if (evalBoxEl) {
    evalBoxEl.className = boxStyle;
    document.getElementById("evalLevelTag").className = tagStyle;
    document.getElementById("evalLevelTag").textContent = tagText;
    document.getElementById("evalHeadline").textContent = evalTitle;
    document.getElementById("evalParamsMeta").textContent = `${speedDesc} | 回退率 ${backspacePctStr}`;
    document.getElementById("evalDetailText").textContent = evalDetail;
  }

  const clauseMeta = [];
  let cursor = 0;
  activeClausesForReport.forEach((c, cIdx) => {
    const len = c.fullText.length;
    const startOrig = cursor;
    const endOrig = cursor + len;
    cursor += len;

    let minTyped = Infinity;
    let maxTyped = -1;
    let hasMatch = false;

    for (let g = startOrig; g < endOrig; g++) {
      if (res.targetToTypedMap.has(g)) {
        const mInfo = res.targetToTypedMap.get(g);
        if (mInfo.minTypedIdx < minTyped) minTyped = mInfo.minTypedIdx;
        if (mInfo.maxTypedIdx > maxTyped) maxTyped = mInfo.maxTypedIdx;
        hasMatch = true;
      }
    }

    clauseMeta.push({
      clause: c,
      cIdx,
      startOrig,
      endOrig,
      hasMatch,
      minTyped: hasMatch ? minTyped : -1,
      maxTyped: hasMatch ? maxTyped : -1,
      typedSliceStart: -1,
      typedSliceEnd: -1
    });
  });

  const matchedClausesIndices = clauseMeta
    .map((m, idx) => (m.hasMatch ? idx : -1))
    .filter(idx => idx !== -1);

  if (matchedClausesIndices.length === 0) {
    if (res.typedChars.length > 0 && clauseMeta[0]) {
      clauseMeta[0].typedSliceStart = 0;
      clauseMeta[0].typedSliceEnd = res.typedChars.length;
    }
  } else {
    for (let k = 0; k < matchedClausesIndices.length; k++) {
      const currClauseIdx = matchedClausesIndices[k];
      const currMeta = clauseMeta[currClauseIdx];

      if (k === 0) {
        currMeta.typedSliceStart = currClauseIdx === 0 ? 0 : currMeta.minTyped;
      } else {
        const prevMatchedIdx = matchedClausesIndices[k - 1];
        const prevMeta = clauseMeta[prevMatchedIdx];
        currMeta.typedSliceStart = prevMeta.typedSliceEnd;
      }

      if (k === matchedClausesIndices.length - 1) {
        currMeta.typedSliceEnd = res.typedChars.length;
      } else {
        const nextMatchedIdx = matchedClausesIndices[k + 1];
        const nextMeta = clauseMeta[nextMatchedIdx];
        currMeta.typedSliceEnd = Math.max(currMeta.maxTyped + 1, nextMeta.minTyped);
      }
    }
  }

  const containerEl = document.getElementById("reviewTabTarget");
  const blocksHtml = [];

  if (matchedClausesIndices.length > 0 && matchedClausesIndices[0] > 0) {
    const firstHitMeta = clauseMeta[matchedClausesIndices[0]];
    if (firstHitMeta.minTyped > 0 && clauseMeta[0]) {
      clauseMeta[0].typedSliceStart = 0;
      clauseMeta[0].typedSliceEnd = firstHitMeta.minTyped;
    }
  }

  clauseMeta.forEach(meta => {
    const c = meta.clause;

    const topRowChars = [];
    for (let g = meta.startOrig; g < meta.endOrig; g++) {
      const ch = res.targetChars[g] || "";
      if (!isScoringChar(ch)) {
        if (state.showPunctInDiff) {
          topRowChars.push(`<span class="text-slate-400 select-none">${escapeDisplayChar(ch)}</span>`);
        }
      } else if (res.matchedTargetOrigSet.has(g)) {
        topRowChars.push(`<span class="bg-emerald-100 text-emerald-900 font-medium px-0.5 rounded">${escapeDisplayChar(ch)}</span>`);
      } else {
        topRowChars.push(`<span class="bg-rose-100 text-rose-800 font-bold px-0.5 rounded underline decoration-rose-500">${escapeDisplayChar(ch)}</span>`);
      }
    }

    const bottomRowChars = [];
    if (meta.typedSliceStart >= 0 && meta.typedSliceEnd > meta.typedSliceStart) {
      for (let u = meta.typedSliceStart; u < meta.typedSliceEnd; u++) {
        const uch = res.typedChars[u] || "";
        if (!isScoringChar(uch)) {
          if (state.showPunctInDiff) {
            bottomRowChars.push(`<span class="text-slate-400">${escapeDisplayChar(uch)}</span>`);
          }
        } else if (res.matchedTypedOrigSet.has(u)) {
          bottomRowChars.push(`<span class="bg-emerald-50 text-emerald-800 font-medium px-0.5 rounded border-b border-emerald-400">${escapeDisplayChar(uch)}</span>`);
        } else {
          bottomRowChars.push(`<span class="bg-slate-200 text-slate-500 line-through px-0.5 rounded" title="多打不扣分">${escapeDisplayChar(uch)}</span>`);
        }
      }
    }

    const speedColor = c.speedTagType === "fast"
      ? "text-amber-600"
      : c.speedTagType === "slow"
      ? "text-teal-600"
      : "text-slate-400";

    const bottomContent = bottomRowChars.length > 0
      ? bottomRowChars.join("")
      : `<span class="text-transparent select-none">&nbsp;</span>`;

    blocksHtml.push(`
      <div class="inline-flex flex-col items-start align-top mr-8 mb-5 pb-1.5 border-b border-dashed border-slate-200">
        <span class="text-[10px] leading-none font-mono ${speedColor} mb-1 select-none">${c.assignedSpeed}字/分</span>
        <div class="text-sm leading-7 tracking-wide whitespace-nowrap">${topRowChars.join("")}</div>
        <div class="text-sm leading-7 tracking-wide whitespace-nowrap min-h-[1.75rem] mt-0.5">${bottomContent}</div>
      </div>
    `);
  });

  containerEl.innerHTML = `<div class="flex flex-wrap items-start">${blocksHtml.join("")}</div>`;

  if (switchToReportView) {
    switchViewState("report");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

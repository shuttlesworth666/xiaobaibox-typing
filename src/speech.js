import { state } from './state.js';
import { buildActiveClausesQueue } from './pacing.js';
import { switchViewState, formatMMSS, showToast, updateLiveDashboard, highlightActiveClauseInDOM, updateActiveClauseCharCursor, updatePlaybackControlsUI, updateTypingMetricsUI, runGradingAndRenderReport } from './ui.js';

let mainTickInterval = null;
let clauseTimeout = null;
let charHighlightInterval = null;
let countdown5sTimer = null;
export const customAudioEl = new Audio();
let audioCtx = null;

export function initSpeechVoices() {
  if (!("speechSynthesis" in window)) return;
  const loadVoices = () => {
    const allVoices = window.speechSynthesis.getVoices() || [];

    // 只保留大陆标准普通话 (zh-CN)，彻底排除粤语 (HK/Cantonese/Sin-ji/Hiu) 和台湾腔 (TW/Meijia/Hsiao)
    const mandarinVoices = allVoices.filter(v => {
      const desc = (v.lang + " " + v.name).toLowerCase();
      if (/hk|cantonese|粤|广东|香港|sin-ji|hiugaai|hiumaan|wanlung|tw|taiwan|台湾|meijia|hsiaochen|hsiaoyu|yunjhe/.test(desc)) {
        return false;
      }
      return /zh|cmn|chinese|中文|普通话/.test(desc);
    });

    // 1. 选定唯一最佳男声 (bestMaleVoice)
    // Edge 保持使用 Microsoft Yunyang Online (Natural)
    const edgeYunyang = mandarinVoices.find(v => /Yunyang|云扬/i.test(v.name));
    // 非 Edge 浏览器优先选用沉稳低音男声（Yunjian / Yunxi / Yunze / Yushu / Binbin），其次本地可调音高语音，最后 Kangkang
    const steadyGeneralMale = mandarinVoices.find(
      v => !/Microsoft.*Online/i.test(v.name) && /Yunjian|云健|Yunxi|云希|Yunze|云泽|Yushu|Binbin|Male|男/i.test(v.name)
    );
    const kangkangVoice = mandarinVoices.find(
      v => !/Microsoft.*Online/i.test(v.name) && /Kangkang|康康/i.test(v.name)
    );
    const localPitchableVoice = mandarinVoices.find(v => v.localService === true && !/Google/i.test(v.name));

    state.bestMaleVoice = edgeYunyang || steadyGeneralMale || kangkangVoice || localPitchableVoice || mandarinVoices[0] || null;

    // 2. 选定唯一最佳女声 (bestFemaleVoice)
    // Edge 优先使用 Microsoft Xiaoxiao Online (Natural)
    const edgeXiaoxiao = mandarinVoices.find(v => /Xiaoxiao|晓晓/i.test(v.name));
    // 通用浏览器优先使用清晰自然女声 (Google 普通话 / Tingting / Huihui / Yaoyao)
    const generalFemale = mandarinVoices.find(
      v => !/Microsoft.*Online/i.test(v.name) && /Xiaoxiao|晓晓|Tingting|婷婷|Huihui|慧慧|Yaoyao|瑶瑶|Google.*普通话|Female|女/i.test(v.name)
    );

    state.bestFemaleVoice = edgeXiaoxiao || generalFemale || mandarinVoices[0] || null;

    updateVoiceDropdownLabels();
  };

  loadVoices();
  if (window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
}

function updateVoiceDropdownLabels() {
  const selectEl = document.getElementById("voiceSelect");
  if (!selectEl) return;

  const maleLabel = state.bestMaleVoice && /Yunyang|云扬/i.test(state.bestMaleVoice.name)
    ? "👨 沉稳播音男声（微软云阳 Yunyang）"
    : "👨 沉稳播音男声（通用沉稳男声）";

  const femaleLabel = state.bestFemaleVoice && /Xiaoxiao|晓晓/i.test(state.bestFemaleVoice.name)
    ? "👩 生动拟人女声（微软晓晓 Xiaoxiao）"
    : "👩 生动拟人女声（通用自然女声）";

  selectEl.innerHTML = `
    <option value="male">${maleLabel}</option>
    <option value="female">${femaleLabel}</option>
  `;
  selectEl.value = state.voiceGender;
}

export function getActiveVoiceAndPitch(clauseIdx = 0) {
  const prosodyMicroShift = ((clauseIdx % 3) - 1) * 0.02;
  if (state.voiceGender === "male") {
    const v = state.bestMaleVoice;
    const isYunyangOrDeepMale = v && /Yunyang|云扬|Yunjian|云健|Yunxi|云希|Yunze|云泽|Yushu|Binbin/i.test(v.name);
    const isKangkang = v && /Kangkang|康康/i.test(v.name);
    // Edge 云阳保持 0.94 不变；Chrome 下的 Kangkang 压低音高至 0.66 消除单薄偏女声感；其余本地回退语音压低至 0.58
    const basePitch = isYunyangOrDeepMale ? 0.94 : isKangkang ? 0.66 : 0.58;
    return { voice: v, pitch: Math.max(0.5, basePitch + prosodyMicroShift) };
  } else {
    const v = state.bestFemaleVoice;
    const isNativeFemale = v && /Xiaoxiao|晓晓|Tingting|婷婷|Huihui|慧慧|Yaoyao|瑶瑶|Female|女/i.test(v.name);
    const basePitch = isNativeFemale ? 1.03 : 1.15;
    return { voice: v, pitch: Math.min(1.3, basePitch + prosodyMicroShift) };
  }
}

function playSubtleCueBeep(freq = 520, durationMs = 45) {
  if (!state.enableCueBeep) return;
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.03, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + durationMs / 1000);
  } catch (e) {}
}

function announceAudioEnded() {
  if (!("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const endUtter = new SpeechSynthesisUtterance("录音结束");
    endUtter.lang = "zh-CN";
    const { voice, pitch } = getActiveVoiceAndPitch(0);
    if (voice) endUtter.voice = voice;
    endUtter.rate = 1.0;
    endUtter.pitch = pitch;
    window.speechSynthesis.speak(endUtter);
  } catch (e) {}
}

export function speakClauseAt(idx) {
  clearTimeout(clauseTimeout);
  clearInterval(charHighlightInterval);

  if (!state.isPlaying || state.isPaused) return;

  if (idx >= state.clauses.length) {
    onAllClausesFinished();
    return;
  }

  state.activeClauseIdx = idx;
  state.activeCharInClause = 0;
  const clause = state.clauses[idx];

  updateLiveDashboard(clause, idx);
  highlightActiveClauseInDOM(idx);
  playSubtleCueBeep(560, 30);

  const totalClauseMs = Math.max(450, clause.allocatedSeconds * 1000);
  const scaledPauseSec = clause.pauseWeight * (100 / Math.max(45, clause.assignedSpeed));
  const pauseMs = Math.min(totalClauseMs * 0.22, scaledPauseSec * 1000);
  const activeSpeechMs = Math.max(300, totalClauseMs - pauseMs);

  const totalCharsInClause = Math.max(1, clause.fullText.length);
  const charStepMs = Math.max(30, activeSpeechMs / totalCharsInClause);
  charHighlightInterval = setInterval(() => {
    if (!state.isPlaying || state.isPaused) return;
    if (state.activeCharInClause < totalCharsInClause - 1) {
      state.activeCharInClause++;
      updateActiveClauseCharCursor(idx, state.activeCharInClause);
    }
  }, charStepMs);

  if (!(state.useUploadedAudio && state.customAudioUrl) && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clause.spokenText);
      utter.lang = "zh-CN";
      const { voice, pitch } = getActiveVoiceAndPitch(idx);
      if (voice) utter.voice = voice;

      const rawRatio = clause.assignedSpeed / 138;
      utter.rate = Math.max(0.55, Math.min(2.15, Number(rawRatio.toFixed(2))));
      utter.pitch = pitch;

      window.speechSynthesis.speak(utter);
    } catch (e) {}
  }

  clauseTimeout = setTimeout(() => {
    clearInterval(charHighlightInterval);
    if (!state.isPlaying || state.isPaused) return;
    speakClauseAt(idx + 1);
  }, totalClauseMs);
}

export function onAllClausesFinished() {
  clearTimeout(clauseTimeout);
  clearInterval(charHighlightInterval);
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }
  try {
    customAudioEl.pause();
  } catch (e) {}

  announceAudioEnded();

  if (state.mode === "exam") {
    enterExamReviewPhase();
  } else {
    stopPlayback(false);
    document.getElementById("statusBannerText").textContent = "录音播报已结束：请检查修改录入内容，完成后点击「交卷判分」或下方「点击交卷」按钮查看成绩";
    showToast("录音播报已结束！请检查后点击「点击交卷」按钮进行判卷。");
  }
}

function enterExamReviewPhase() {
  clearTimeout(clauseTimeout);
  clearInterval(charHighlightInterval);
  try {
    customAudioEl.pause();
  } catch (e) {}

  announceAudioEnded();

  if (state.examCheckDurationSec <= 0) {
    stopPlayback(true);
    showToast("录音结束！检查时间设为0秒，已直接自动交卷。");
    runGradingAndRenderReport(null, null, true);
    return;
  }

  state.examPhase = "review";
  state.examListenSecondsLeft = 0;
  state.examReviewSecondsLeft = state.examCheckDurationSec;

  document.getElementById("examListenCountdown").textContent = "00:00";
  document.getElementById("examReviewCountdown").textContent = formatMMSS(state.examReviewSecondsLeft);
  document.getElementById("examStageBadge").textContent = `录音结束 · 正在进行 ${formatMMSS(state.examCheckDurationSec)} 提交前检查（可随时跳过直接交卷）`;
  document.getElementById("examStageBadge").className = "text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 font-semibold";
  document.querySelectorAll("#examAudioWaves span").forEach(bar => bar.classList.remove("wave-bar"));
  showToast(`录音结束！已进入 ${formatMMSS(state.examCheckDurationSec)} 提交前检查修改阶段。`);
}

export function startExamWith5sCountdown() {
  if (state.isPlaying || state.isCountingDown5s) {
    stopPlayback(true);
    return;
  }

  if (state.clauses.length === 0) buildActiveClausesQueue();
  state.isCountingDown5s = true;
  state.examPhase = "countdown5s";
  document.getElementById("typingTextarea").disabled = false;
  document.getElementById("typingTextarea").focus();

  const overlay = document.getElementById("exam5sCountdownOverlay");
  const numEl = document.getElementById("exam5sCountdownNumber");
  overlay.classList.remove("hidden");

  let countLeft = 5;
  numEl.textContent = String(countLeft);
  document.getElementById("examStageBadge").textContent = `准备开始播报：倒计时 ${countLeft} 秒...`;
  updatePlaybackControlsUI();

  clearInterval(countdown5sTimer);
  countdown5sTimer = setInterval(() => {
    countLeft--;
    if (countLeft > 0) {
      numEl.textContent = String(countLeft);
      document.getElementById("examStageBadge").textContent = `准备开始播报：倒计时 ${countLeft} 秒...`;
      playSubtleCueBeep(440, 40);
    } else {
      clearInterval(countdown5sTimer);
      state.isCountingDown5s = false;
      overlay.classList.add("hidden");
      startPlaybackImmediate();
    }
  }, 1000);
}

export function startPlaybackImmediate() {
  if (state.clauses.length === 0) buildActiveClausesQueue();

  if (state.viewState === "report") {
    switchViewState(state.mode);
  }

  state.isPlaying = true;
  state.isPaused = false;
  if (!state.typingStartTime) state.typingStartTime = Date.now();
  document.getElementById("typingTextarea").disabled = false;
  document.getElementById("typingTextarea").focus();

  if (state.mode === "exam") {
    state.examPhase = "listening";
    state.examListenSecondsLeft = state.totalTargetSeconds;
    state.examReviewSecondsLeft = state.examCheckDurationSec;
    state.elapsedSeconds = 0;
    document.getElementById("examListenCountdown").textContent = formatMMSS(state.examListenSecondsLeft);
    document.getElementById("examReviewCountdown").textContent = formatMMSS(state.examReviewSecondsLeft);
    document.getElementById("examStageBadge").textContent = "考场盲打播报进行中（播完自动提示“录音结束”并进入检查）";
    document.getElementById("examStageBadge").className = "text-xs px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/40 font-semibold";
    document.querySelectorAll("#examAudioWaves span").forEach((bar, i) => {
      bar.classList.add("wave-bar");
      bar.style.animationDelay = `${i * 0.12}s`;
    });
  }

  if (state.useUploadedAudio && state.customAudioUrl) {
    try {
      customAudioEl.currentTime = 0;
      customAudioEl.play().catch(() => {});
    } catch (e) {}
  }

  updatePlaybackControlsUI();
  speakClauseAt(state.activeClauseIdx);

  clearInterval(mainTickInterval);
  mainTickInterval = setInterval(() => {
    if (!state.isPlaying || state.isPaused) return;

    if (state.mode === "exam") {
      if (state.examPhase === "listening") {
        state.elapsedSeconds++;
        state.examListenSecondsLeft = Math.max(0, state.totalTargetSeconds - state.elapsedSeconds);
        document.getElementById("examListenCountdown").textContent = formatMMSS(state.examListenSecondsLeft);

        const spokenChars = state.clauses
          .slice(0, state.activeClauseIdx + 1)
          .reduce((acc, c) => acc + c.totalChars, 0);
        document.getElementById("examSpokenCharsCount").textContent = String(spokenChars);

        if (state.examListenSecondsLeft <= 0) {
          enterExamReviewPhase();
        }
      } else if (state.examPhase === "review") {
        state.examReviewSecondsLeft = Math.max(0, state.examReviewSecondsLeft - 1);
        const revStr = formatMMSS(state.examReviewSecondsLeft);
        document.getElementById("examReviewCountdown").textContent = revStr;
        if (state.examReviewSecondsLeft <= 0) {
          stopPlayback(true);
          showToast("提交前检查时间结束，系统已自动交卷判分！");
          runGradingAndRenderReport(null, null, true);
        }
      }
    } else {
      state.elapsedSeconds++;
      document.getElementById("timerElapsed").textContent = formatMMSS(state.elapsedSeconds);
      const pct = state.totalTargetSeconds > 0
        ? Math.min(100, (state.elapsedSeconds / state.totalTargetSeconds) * 100)
        : 0;
      document.getElementById("overallProgressBar").style.width = `${pct}%`;
    }

    updateTypingMetricsUI();
  }, 1000);
}

export function togglePauseResume() {
  if (!state.isPlaying || state.mode === "exam") return;
  state.isPaused = !state.isPaused;
  if (state.isPaused) {
    clearTimeout(clauseTimeout);
    clearInterval(charHighlightInterval);
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    try { customAudioEl.pause(); } catch (e) {}
    document.getElementById("statusBannerText").textContent = "已暂停播报：点击「继续播报」恢复朗读";
  } else {
    document.getElementById("statusBannerText").textContent = "正在播报中：自然分句跟随高亮";
    if (state.useUploadedAudio && state.customAudioUrl) {
      try { customAudioEl.play().catch(() => {}); } catch (e) {}
    }
    speakClauseAt(state.activeClauseIdx);
  }
  updatePlaybackControlsUI();
}

export function stopPlayback(resetPosition = true) {
  state.isPlaying = false;
  state.isPaused = false;
  state.isCountingDown5s = false;
  state.examPhase = "idle";
  clearInterval(mainTickInterval);
  clearInterval(countdown5sTimer);
  clearTimeout(clauseTimeout);
  clearInterval(charHighlightInterval);
  document.getElementById("exam5sCountdownOverlay").classList.add("hidden");

  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }
  try {
    customAudioEl.pause();
    if (resetPosition) customAudioEl.currentTime = 0;
  } catch (e) {}

  document.querySelectorAll("#examAudioWaves span").forEach(bar => {
    bar.classList.remove("wave-bar");
  });
  if (resetPosition) {
    state.activeClauseIdx = 0;
    state.activeCharInClause = 0;
    state.elapsedSeconds = 0;
    state.examListenSecondsLeft = state.totalTargetSeconds;
    state.examReviewSecondsLeft = state.examCheckDurationSec;
    document.getElementById("timerElapsed").textContent = "00:00";
    document.getElementById("examListenCountdown").textContent = formatMMSS(state.totalTargetSeconds);
    document.getElementById("examReviewCountdown").textContent = formatMMSS(state.examCheckDurationSec);
    document.getElementById("overallProgressBar").style.width = "0%";
    document.getElementById("examStageBadge").textContent = "待命：请点击右侧「开始考试」启动";
    document.getElementById("examStageBadge").className = "text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 font-semibold";
    if (state.clauses[0]) updateLiveDashboard(state.clauses[0], 0);
    highlightActiveClauseInDOM(0);
  }
  updatePlaybackControlsUI();
}

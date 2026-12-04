import { state } from './state.js';
import { sanitizeMaterialText } from './text.js';
import { saveDeletedPresetId, saveCustomMaterialsToStorage } from './materials.js';
import { countTextMetrics } from './scoring.js';
import { buildActiveClausesQueue } from './pacing.js';
import { customAudioEl, getActiveVoiceAndPitch, speakClauseAt, onAllClausesFinished, startExamWith5sCountdown, startPlaybackImmediate, togglePauseResume, stopPlayback } from './speech.js';
import { switchViewState, formatMMSS, showToast, populateMaterialSelect, renderMaterialStatsAndClauses, updateLiveDashboard, highlightActiveClauseInDOM, updateTypingMetricsUI, runGradingAndRenderReport } from './ui.js';

export function bindAllEvents() {
  const typingAreaEl = document.getElementById("typingTextarea");
  const enterPracticeMode = () => {
    stopPlayback(true);
    // 恢复日常练习草稿与统计数据
    typingAreaEl.value = state.practiceDraft.text || "";
    state.commitCount = state.practiceDraft.commitCount || 0;
    state.backspaceCount = state.practiceDraft.backspaceCount || 0;
    state.typingStartTime = state.practiceDraft.startTime || null;
    lastRecordedLen = typingAreaEl.value.length;
    updateTypingMetricsUI();
    switchViewState("practice");
    buildActiveClausesQueue();
  };

  const enterExamMode = () => {
    stopPlayback(true);
    // 若从日常练习切入模拟考试，先保存日常练习中的草稿
    if (state.mode === "practice") {
      state.practiceDraft = {
        text: typingAreaEl.value || "",
        commitCount: state.commitCount,
        backspaceCount: state.backspaceCount,
        startTime: state.typingStartTime
      };
    }
    // 自动清空模拟考试输入框与统计
    state.examDraft = { text: "", commitCount: 0, backspaceCount: 0, startTime: null };
    typingAreaEl.value = "";
    state.commitCount = 0;
    state.backspaceCount = 0;
    state.typingStartTime = null;
    lastRecordedLen = 0;
    updateTypingMetricsUI();
    switchViewState("exam");
    buildActiveClausesQueue();
    showToast("已进入模拟考试全屏模式（日常练习草稿已自动保留）");
  };

  document.getElementById("btnModePractice").addEventListener("click", enterPracticeMode);
  document.getElementById("btnRestorePractice").addEventListener("click", enterPracticeMode);
  document.getElementById("btnModeExam").addEventListener("click", enterExamMode);
  document.getElementById("btnRestoreExam").addEventListener("click", enterExamMode);

  // 日间模式 / 夜间模式切换按钮
  document.getElementById("btnToggleTheme").addEventListener("click", () => {
    state.darkMode = !state.darkMode;
    document.body.classList.toggle("dark-theme", state.darkMode);
    document.getElementById("themeIconSpan").textContent = state.darkMode ? "☀️" : "🌙";
    document.getElementById("themeTextSpan").textContent = state.darkMode ? "日间模式" : "夜间模式";
    showToast(state.darkMode ? "已切换至夜间护眼模式" : "已切换至日间明亮模式");
  });

  const examCheckSelectLeft = document.getElementById("examCheckTimeSelect");
  const examCheckSelectTop = document.getElementById("examTopCheckTimeSelect");
  const syncExamCheckTime = val => {
    const sec = Number(val);
    state.examCheckDurationSec = isNaN(sec) ? 120 : sec;
    state.examReviewSecondsLeft = state.examCheckDurationSec;
    examCheckSelectLeft.value = String(state.examCheckDurationSec);
    examCheckSelectTop.value = String(state.examCheckDurationSec);
    document.getElementById("examReviewCountdown").textContent = formatMMSS(state.examCheckDurationSec);
  };
  examCheckSelectLeft.addEventListener("change", e => syncExamCheckTime(e.target.value));
  examCheckSelectTop.addEventListener("change", e => syncExamCheckTime(e.target.value));

  // 男女声切换 (仅保留一男一女，按钮与下拉框双向同步)
  const btnVoiceFemale = document.getElementById("btnVoiceFemale");
  const btnVoiceMale = document.getElementById("btnVoiceMale");
  const voiceSelect = document.getElementById("voiceSelect");

  const applyGenderSelection = gender => {
    state.voiceGender = gender === "female" ? "female" : "male";
    voiceSelect.value = state.voiceGender;
    if (state.voiceGender === "male") {
      btnVoiceMale.className = "py-2 px-3 rounded-lg border-2 border-blue-600 bg-blue-50/70 text-blue-800 text-xs font-bold flex items-center justify-center gap-1.5 transition";
      btnVoiceFemale.className = "py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition";
      showToast("已切换为沉稳播音男声（Edge下默认云阳 Yunyang，通用浏览器为沉稳男声）");
    } else {
      btnVoiceFemale.className = "py-2 px-3 rounded-lg border-2 border-blue-600 bg-blue-50/70 text-blue-800 text-xs font-bold flex items-center justify-center gap-1.5 transition";
      btnVoiceMale.className = "py-2 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition";
      showToast("已切换为生动拟人女声（Edge下默认晓晓 Xiaoxiao，通用浏览器为自然女声）");
    }
  };

  btnVoiceMale.addEventListener("click", () => applyGenderSelection("male"));
  btnVoiceFemale.addEventListener("click", () => applyGenderSelection("female"));
  voiceSelect.addEventListener("change", e => applyGenderSelection(e.target.value));

  // 自定义导入外部录音文件
  const audioInput = document.getElementById("customAudioInput");
  const statusBox = document.getElementById("customAudioStatusBox");
  const btnClearAudio = document.getElementById("btnClearCustomAudio");
  const chkUseUploaded = document.getElementById("chkUseUploadedAudio");

  audioInput.addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (state.customAudioUrl) {
      try { URL.revokeObjectURL(state.customAudioUrl); } catch (err) {}
    }
    const url = URL.createObjectURL(file);
    state.customAudioUrl = url;
    state.useUploadedAudio = true;
    chkUseUploaded.checked = true;
    customAudioEl.src = url;
    document.getElementById("customAudioName").textContent = file.name;
    statusBox.classList.remove("hidden");
    btnClearAudio.classList.remove("hidden");

    customAudioEl.onloadedmetadata = () => {
      const dur = Math.round(customAudioEl.duration || 0);
      state.customAudioDurationSec = dur > 0 ? dur : 0;
      document.getElementById("customAudioDuration").textContent = formatMMSS(state.customAudioDurationSec);
      buildActiveClausesQueue();
      showToast(`已成功导入录音《${file.name}》，时长 ${formatMMSS(state.customAudioDurationSec)}`);
    };

    customAudioEl.onended = () => {
      if (state.isPlaying) {
        onAllClausesFinished();
      }
    };
  });

  chkUseUploaded.addEventListener("change", e => {
    state.useUploadedAudio = e.target.checked;
    buildActiveClausesQueue();
  });

  btnClearAudio.addEventListener("click", () => {
    stopPlayback(true);
    if (state.customAudioUrl) {
      try { URL.revokeObjectURL(state.customAudioUrl); } catch (err) {}
    }
    state.customAudioUrl = null;
    state.customAudioDurationSec = 0;
    state.useUploadedAudio = false;
    audioInput.value = "";
    statusBox.classList.add("hidden");
    btnClearAudio.classList.add("hidden");
    buildActiveClausesQueue();
    showToast("已移除导入录音，恢复智能语音合成播报");
  });

  document.querySelectorAll(".cat-tab").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".cat-tab").forEach(b => {
        b.className = "cat-tab py-1.5 rounded-md text-slate-600 hover:text-slate-900 transition";
      });
      btn.className = "cat-tab py-1.5 rounded-md bg-white text-slate-900 shadow-sm transition";
      state.selectedCategory = btn.getAttribute("data-cat") || "all";
      populateMaterialSelect();
      stopPlayback(true);
      if (state.viewState === "report") switchViewState("practice");
      buildActiveClausesQueue();
    });
  });

  document.getElementById("materialSelect").addEventListener("change", e => {
    state.currentMaterialId = e.target.value;
    stopPlayback(true);
    if (state.viewState === "report") switchViewState("practice");
    buildActiveClausesQueue();
  });

  const deleteMatModal = document.getElementById("confirmDeleteMaterialModal");
  document.getElementById("btnDeleteMaterial").addEventListener("click", () => {
    if (state.materials.length <= 1) {
      showToast("至少需保留 1 篇练习材料，无法继续删除！");
      return;
    }
    const mat = state.materials.find(m => m.id === state.currentMaterialId);
    if (!mat) return;
    document.getElementById("deleteMaterialTargetTitle").textContent = `《${mat.title}》`;
    deleteMatModal.classList.remove("hidden");
  });

  document.getElementById("btnCancelDeleteMaterial").addEventListener("click", () => {
    deleteMatModal.classList.add("hidden");
  });

  document.getElementById("btnConfirmDeleteMaterial").addEventListener("click", () => {
    deleteMatModal.classList.add("hidden");
    if (state.materials.length <= 1) return;
    const targetId = state.currentMaterialId;
    const deletedMat = state.materials.find(m => m.id === targetId);
    state.materials = state.materials.filter(m => m.id !== targetId);
    if (String(targetId).startsWith("custom-")) {
      saveCustomMaterialsToStorage();
    } else {
      saveDeletedPresetId(targetId);
    }
    state.currentMaterialId = state.materials[0].id;
    stopPlayback(true);
    populateMaterialSelect();
    buildActiveClausesQueue();
    showToast(`已删除材料《${deletedMat ? deletedMat.title : ""}》`);
  });

  const baseSpeedSlider = document.getElementById("baseSpeedSlider");
  const baseSpeedInput = document.getElementById("baseSpeedInput");
  const varMinSpeedInput = document.getElementById("varMinSpeedInput");
  const varMaxSpeedInput = document.getElementById("varMaxSpeedInput");

  const applyBaseSpeed = val => {
    const clamped = Math.max(70, Math.min(160, Number(val) || 100));
    state.baseSpeed = clamped;
    baseSpeedSlider.value = String(clamped);
    baseSpeedInput.value = String(clamped);
    // 若用户未手动固定上下限，则随预设语速自动同步为默认上下限 (最低减60限40，最高加50限200)
    if (!state.customBoundsModified) {
      state.varMinSpeed = Math.max(40, clamped - 60);
      state.varMaxSpeed = Math.min(200, clamped + 50);
      varMinSpeedInput.value = String(state.varMinSpeed);
      varMaxSpeedInput.value = String(state.varMaxSpeed);
    } else {
      if (state.varMinSpeed > clamped) {
        state.varMinSpeed = clamped;
        varMinSpeedInput.value = String(clamped);
      }
      if (state.varMaxSpeed < clamped) {
        state.varMaxSpeed = clamped;
        varMaxSpeedInput.value = String(clamped);
      }
    }
    buildActiveClausesQueue();
  };

  varMinSpeedInput.addEventListener("change", e => {
    state.customBoundsModified = true;
    const v = Math.max(20, Math.min(state.baseSpeed, Number(e.target.value) || 40));
    state.varMinSpeed = v;
    varMinSpeedInput.value = String(v);
    buildActiveClausesQueue();
  });

  varMaxSpeedInput.addEventListener("change", e => {
    state.customBoundsModified = true;
    const v = Math.min(300, Math.max(state.baseSpeed, Number(e.target.value) || 150));
    state.varMaxSpeed = v;
    varMaxSpeedInput.value = String(v);
    buildActiveClausesQueue();
  });

  baseSpeedSlider.addEventListener("input", e => applyBaseSpeed(e.target.value));
  baseSpeedInput.addEventListener("change", e => applyBaseSpeed(e.target.value));

  document.querySelectorAll(".quick-speed-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      applyBaseSpeed(btn.getAttribute("data-speed"));
    });
  });

  const btnSpeedConst = document.getElementById("btnSpeedConst");
  const btnSpeedVar = document.getElementById("btnSpeedVar");
  const varLevelSlider = document.getElementById("varLevelSlider");

  const updateSpeedModeButtons = () => {
    if (state.speedMode === "const" || state.varLevel === 0) {
      btnSpeedConst.className = "px-2.5 py-1 text-xs font-medium rounded-md bg-white text-slate-900 shadow-sm transition";
      btnSpeedVar.className = "px-2.5 py-1 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 transition";
    } else {
      btnSpeedVar.className = "px-2.5 py-1 text-xs font-medium rounded-md bg-indigo-600 text-white shadow-sm transition";
      btnSpeedConst.className = "px-2.5 py-1 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 transition";
    }
  };

  btnSpeedConst.addEventListener("click", () => {
    state.speedMode = "const";
    state.varLevel = 0;
    varLevelSlider.value = "0";
    updateSpeedModeButtons();
    buildActiveClausesQueue();
  });

  btnSpeedVar.addEventListener("click", () => {
    state.speedMode = "var";
    if (state.varLevel === 0) {
      state.varLevel = 6;
      varLevelSlider.value = "6";
    }
    updateSpeedModeButtons();
    buildActiveClausesQueue();
  });

  varLevelSlider.addEventListener("input", e => {
    const lvl = Number(e.target.value) || 0;
    state.varLevel = lvl;
    state.speedMode = lvl > 0 ? "var" : "const";
    updateSpeedModeButtons();
    buildActiveClausesQueue();
  });

  document.getElementById("btnReshuffleSpeeds").addEventListener("click", () => {
    if (state.varLevel === 0) {
      state.varLevel = 6;
      state.speedMode = "var";
      varLevelSlider.value = "6";
      updateSpeedModeButtons();
    }
    buildActiveClausesQueue();
    showToast("已重新生成随机变速方案");
  });

  document.getElementById("btnTestVoice").addEventListener("click", () => {
    if (!("speechSynthesis" in window)) {
      showToast("当前浏览器环境不支持 Web Speech 语音合成");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const sample = "现在宣布开庭，本院今天依法公开审理民间借贷纠纷一案，请书记员做好庭审记录。";
      const u = new SpeechSynthesisUtterance(sample);
      u.lang = "zh-CN";
      const { voice, pitch } = getActiveVoiceAndPitch(0);
      if (voice) u.voice = voice;
      u.rate = Math.max(0.6, Math.min(2.0, state.baseSpeed / 138));
      u.pitch = pitch;
      window.speechSynthesis.speak(u);
      showToast(`正在试听${state.voiceGender === "male" ? "沉稳男声" : "生动女声"}（设定语速：${state.baseSpeed}字/分）`);
    } catch (e) {}
  });

  document.getElementById("chkKeyClickSound").addEventListener("change", e => {
    state.enableCueBeep = e.target.checked;
  });

  document.getElementById("chkShowSpeedTags").addEventListener("change", e => {
    state.showSpeedTags = e.target.checked;
    renderMaterialStatsAndClauses();
  });

  document.getElementById("btnStartStop").addEventListener("click", () => {
    if (state.isPlaying || state.isCountingDown5s) {
      stopPlayback(true);
    } else {
      startPlaybackImmediate();
    }
  });

  document.getElementById("btnExamStartStop").addEventListener("click", () => {
    startExamWith5sCountdown();
  });

  document.getElementById("btnPauseResume").addEventListener("click", togglePauseResume);

  document.getElementById("btnPrevClause").addEventListener("click", () => {
    if (state.mode === "exam") return;
    const prev = Math.max(0, state.activeClauseIdx - 1);
    state.activeClauseIdx = prev;
    updateLiveDashboard(state.clauses[prev], prev);
    highlightActiveClauseInDOM(prev);
    if (state.isPlaying && !state.isPaused) speakClauseAt(prev);
  });

  document.getElementById("btnReplayClause").addEventListener("click", () => {
    if (state.mode === "exam") return;
    const curr = state.activeClauseIdx;
    updateLiveDashboard(state.clauses[curr], curr);
    highlightActiveClauseInDOM(curr);
    if (state.isPlaying && !state.isPaused) speakClauseAt(curr);
  });

  document.getElementById("btnNextClause").addEventListener("click", () => {
    if (state.mode === "exam") return;
    const next = Math.min(state.clauses.length - 1, state.activeClauseIdx + 1);
    state.activeClauseIdx = next;
    updateLiveDashboard(state.clauses[next], next);
    highlightActiveClauseInDOM(next);
    if (state.isPlaying && !state.isPaused) speakClauseAt(next);
  });

  const confirmModal = document.getElementById("confirmSubmitModal");
  document.getElementById("btnSkipExamReviewSubmit").addEventListener("click", () => {
    confirmModal.classList.remove("hidden");
  });
  document.getElementById("btnCancelEarlySubmit").addEventListener("click", () => {
    confirmModal.classList.add("hidden");
  });
  document.getElementById("btnConfirmEarlySubmit").addEventListener("click", () => {
    confirmModal.classList.add("hidden");
    stopPlayback(false);
    runGradingAndRenderReport(null, null, true);
    showToast("已确认提前交卷并完成判分！");
  });

  const typingArea = document.getElementById("typingTextarea");
  let isIMEComposing = false;
  let justCommittedByIME = false;
  let lastRecordedLen = 0;

  const syncActiveDraft = () => {
    if (state.mode === "practice") {
      state.practiceDraft = {
        text: typingArea.value || "",
        commitCount: state.commitCount,
        backspaceCount: state.backspaceCount,
        startTime: state.typingStartTime
      };
    } else {
      state.examDraft = {
        text: typingArea.value || "",
        commitCount: state.commitCount,
        backspaceCount: state.backspaceCount,
        startTime: state.typingStartTime
      };
    }
  };

  typingArea.addEventListener("compositionstart", () => {
    isIMEComposing = true;
  });

  typingArea.addEventListener("compositionend", e => {
    isIMEComposing = false;
    if (e.data && e.data.length > 0) {
      state.commitCount++;
      justCommittedByIME = true;
      lastRecordedLen = (typingArea.value || "").length;
      syncActiveDraft();
      updateTypingMetricsUI();
    }
  });

  typingArea.addEventListener("input", () => {
    if (!state.typingStartTime) state.typingStartTime = Date.now();
    const currLen = (typingArea.value || "").length;
    if (!isIMEComposing) {
      if (justCommittedByIME) {
        justCommittedByIME = false;
      } else if (currLen > lastRecordedLen) {
        state.commitCount++;
      }
      lastRecordedLen = currLen;
    }
    syncActiveDraft();
    updateTypingMetricsUI();
  });

  typingArea.addEventListener("keydown", e => {
    if (e.key === "Backspace" || e.key === "Delete") {
      state.backspaceCount++;
      syncActiveDraft();
      updateTypingMetricsUI();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      stopPlayback(false);
      runGradingAndRenderReport(null, null, true);
    }
  });

  document.getElementById("btnClearTyped").addEventListener("click", () => {
    typingArea.disabled = false;
    typingArea.value = "";
    state.commitCount = 0;
    state.backspaceCount = 0;
    state.typingStartTime = null;
    lastRecordedLen = 0;
    syncActiveDraft();
    updateTypingMetricsUI();
    runGradingAndRenderReport(null, null, false);
  });

  document.getElementById("btnSubmitGrade").addEventListener("click", () => {
    stopPlayback(false);
    runGradingAndRenderReport(null, null, true);
    showToast("判卷完成！已置顶展示单页双行流式对照复盘。");
  });

  document.querySelectorAll('input[name="gradeScope"]').forEach(r => {
    r.addEventListener("change", () => runGradingAndRenderReport(null, null, false));
  });

  document.getElementById("chkShowPunctInDiff").addEventListener("change", e => {
    state.showPunctInDiff = e.target.checked;
    runGradingAndRenderReport(null, null, false);
  });

  document.getElementById("btnExportReport").addEventListener("click", () => {
    const mat = state.materials.find(m => m.id === state.currentMaterialId) || state.materials[0];
    const acc = document.getElementById("scoreAccuracy").textContent;
    const targetCnt = document.getElementById("scoreTargetTotal").textContent;
    const hitCnt = document.getElementById("scoreMatchedCount").textContent;
    const missCnt = document.getElementById("scoreMissedCount").textContent;
    const extraCnt = document.getElementById("scoreExtraCount").textContent;
    const summary = `【小白书记员听打训练系统·成绩单】\n练习篇目：${mat.title}\n设定语速：${state.baseSpeed}字/分 (${state.varLevel}档变速)\n准确率：${acc}\n原文有效字数：${targetCnt}字 | 正确：${hitCnt}字 | 漏打：${missCnt}字 | 多打：${extraCnt}字 | 上屏次数：${state.commitCount}次 | 回退次数：${state.backspaceCount}次`;
    try {
      const temp = document.createElement("textarea");
      temp.value = summary;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
      showToast("成绩单已复制到剪贴板！");
    } catch (e) {
      showToast("复制完成");
    }
  });

  // 自定义材料弹窗（粘贴或输入时实时清洗杂乱符号，只保留 ：、，。（）《》.?！ 与正常中英文及数字）
  const customModal = document.getElementById("customMaterialModal");
  const customContentInput = document.getElementById("customContentInput");
  const openCustom = () => customModal.classList.remove("hidden");
  const closeCustom = () => customModal.classList.add("hidden");

  document.getElementById("btnOpenCustomModal").addEventListener("click", openCustom);
  document.getElementById("btnCloseCustomModal").addEventListener("click", closeCustom);
  document.getElementById("btnCancelCustom").addEventListener("click", closeCustom);

  customContentInput.addEventListener("paste", () => {
    setTimeout(() => {
      customContentInput.value = sanitizeMaterialText(customContentInput.value);
      const m = countTextMetrics(customContentInput.value);
      document.getElementById("customPreviewTotal").textContent = String(m.totalWithPunct);
      document.getElementById("customPreviewValid").textContent = String(m.validCount);
    }, 10);
  });

  customContentInput.addEventListener("input", e => {
    const m = countTextMetrics(e.target.value);
    document.getElementById("customPreviewTotal").textContent = String(m.totalWithPunct);
    document.getElementById("customPreviewValid").textContent = String(m.validCount);
  });

  document.getElementById("btnSaveCustom").addEventListener("click", () => {
    const title = (document.getElementById("customTitleInput").value || "").trim() || `自定义练习材料 #${state.materials.length + 1}`;
    const category = document.getElementById("customCatInput").value || "法院文书";
    const cleanedContent = sanitizeMaterialText(customContentInput.value || "");
    if (!cleanedContent) {
      showToast("请输入或粘贴有效的材料正文内容！");
      return;
    }
    customContentInput.value = cleanedContent;
    const newId = `custom-${Date.now()}`;
    state.materials.unshift({
      id: newId,
      category,
      title,
      sourceTitle: "用户自定义导入材料",
      sourceUrl: "https://www.court.gov.cn/",
      content: cleanedContent
    });
    saveCustomMaterialsToStorage();
    state.selectedCategory = "all";
    state.currentMaterialId = newId;
    populateMaterialSelect();
    switchViewState("practice");
    buildActiveClausesQueue();
    closeCustom();
    showToast(`已清洗符号并保存载入《${title}》！`);
  });

  document.getElementById("btnBottomSubmitGrade").addEventListener("click", () => {
    stopPlayback(false);
    runGradingAndRenderReport(null, null, true);
    showToast("判卷完成！已生成综合评估与双行对照复盘。");
  });
}

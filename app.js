(function () {
  "use strict";

  const ALL_QUESTIONS = Array.isArray(window.QUESTIONS) ? window.QUESTIONS : [];
  const STORAGE_KEY = "palCauseQuizState_v1";

  const TYPE_LABELS = {
    tf: "صح أو خطأ",
    mcq: "اختيار من متعدد",
    fill: "أكمل الفراغ"
  };

  const SECTION_LABELS = {
    midterm: "Midterm",
    final: "Final"
  };

  let state = loadState();
  let filteredList = [];
  let pendingMultiSelections = new Set();

  // DOM Elements
  const el = {
    typeFilters: document.getElementById("type-filters"),
    sectionFilters: document.getElementById("section-filters"),
    btnFilterFlagged: document.getElementById("btn-filter-flagged"),
    btnShuffle: document.getElementById("btn-shuffle"),
    btnReset: document.getElementById("btn-reset"),
    btnToggleMap: document.getElementById("btn-toggle-map"),
    btnCloseMap: document.getElementById("btn-close-map"),
    mapPanel: document.getElementById("question-map-panel"),
    mapBadge: document.getElementById("map-badge"),
    mapGrid: document.getElementById("question-map-grid"),
    btnFinishSummary: document.getElementById("btn-finish-summary"),

    statAnswered: document.getElementById("stat-answered"),
    statCorrect: document.getElementById("stat-correct"),
    statWrong: document.getElementById("stat-wrong"),
    statFlagged: document.getElementById("stat-flagged"),
    progressFill: document.getElementById("progress-fill"),

    cntTypeAll: document.getElementById("cnt-type-all"),
    cntTypeTf: document.getElementById("cnt-type-tf"),
    cntTypeMcq: document.getElementById("cnt-type-mcq"),
    cntTypeFill: document.getElementById("cnt-type-fill"),

    quizView: document.getElementById("quiz-view"),
    summaryView: document.getElementById("summary-view"),

    qSectionBadge: document.getElementById("q-section-badge"),
    qTypeBadge: document.getElementById("q-type-badge"),
    qSourceBadge: document.getElementById("q-source-badge"),
    qAutoFlagPill: document.getElementById("q-auto-flag-pill"),
    btnFlag: document.getElementById("btn-flag"),
    flagText: document.getElementById("flag-text"),
    qDisplayNum: document.getElementById("q-display-num"),
    qTotalNum: document.getElementById("q-total-num"),
    qOrigNum: document.getElementById("q-orig-num"),
    qText: document.getElementById("q-text"),
    qMultiHint: document.getElementById("q-multi-hint"),

    optionsContainer: document.getElementById("options-container"),
    multiSubmitWrap: document.getElementById("multi-submit-wrap"),
    btnSubmitMulti: document.getElementById("btn-submit-multi"),

    fillContainer: document.getElementById("fill-container"),
    fillInput: document.getElementById("fill-input"),
    btnCheckFill: document.getElementById("btn-check-fill"),
    btnRevealFill: document.getElementById("btn-reveal-fill"),

    feedbackBox: document.getElementById("feedback-box"),
    feedbackIcon: document.getElementById("feedback-icon"),
    feedbackTitle: document.getElementById("feedback-title"),
    feedbackCorrect: document.getElementById("feedback-correct-answer"),
    feedbackNote: document.getElementById("feedback-note"),
    feedbackOverrideWrap: document.getElementById("feedback-override-wrap"),
    btnOverrideCorrect: document.getElementById("btn-override-correct"),

    btnPrev: document.getElementById("btn-prev"),
    btnNext: document.getElementById("btn-next"),
    navPosition: document.getElementById("nav-position"),

    sumTotal: document.getElementById("sum-total"),
    sumCorrect: document.getElementById("sum-correct"),
    sumWrong: document.getElementById("sum-wrong"),
    sumFlagged: document.getElementById("sum-flagged"),
    sumReviewCount: document.getElementById("sum-review-count"),
    btnReviewFlagged: document.getElementById("btn-review-flagged"),
    btnBackToQuiz: document.getElementById("btn-back-to-quiz"),
    flaggedListContainer: document.getElementById("flagged-list-container")
  };

  function defaultState() {
    return {
      responses: {},
      manualFlags: {},
      filterType: "all",
      filterSection: "all",
      onlyFlagged: false,
      shuffled: false,
      shuffleOrder: [],
      currentIndex: 0
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return { ...defaultState(), ...parsed };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function normalizeArabic(str) {
    if (!str) return "";
    return String(str)
      .trim()
      .replace(/[\u064B-\u065F\u0670]/g, "") // remove tashkeel
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[«»""''،؛.:؟!()\[\]]/g, " ")
      .replace(/\s+/g, " ")
      .toLowerCase()
      .trim();
  }

  function isFlagged(qId) {
    const resp = state.responses[qId];
    return Boolean((resp && resp.autoFlagged) || state.manualFlags[qId]);
  }

  function buildFilteredList() {
    let base = ALL_QUESTIONS.slice();
    if (state.shuffled && state.shuffleOrder.length === ALL_QUESTIONS.length) {
      const byId = new Map(ALL_QUESTIONS.map((q) => [q.id, q]));
      base = state.shuffleOrder.map((id) => byId.get(id)).filter(Boolean);
    }

    filteredList = base.filter((q) => {
      if (state.filterSection !== "all" && q.section !== state.filterSection) return false;
      if (state.filterType !== "all" && q.type !== state.filterType) return false;
      if (state.onlyFlagged && !isFlagged(q.id)) return false;
      return true;
    });

    if (state.currentIndex >= filteredList.length) {
      state.currentIndex = Math.max(0, filteredList.length - 1);
    }
  }

  function updateTypeCounts() {
    const inSection = ALL_QUESTIONS.filter(
      (q) => state.filterSection === "all" || q.section === state.filterSection
    );
    el.cntTypeAll.textContent = inSection.length;
    el.cntTypeTf.textContent = inSection.filter((q) => q.type === "tf").length;
    el.cntTypeMcq.textContent = inSection.filter((q) => q.type === "mcq").length;
    el.cntTypeFill.textContent = inSection.filter((q) => q.type === "fill").length;
  }

  function updateStats() {
    const allIds = ALL_QUESTIONS.map((q) => q.id);
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    let flagged = 0;

    for (const id of allIds) {
      const r = state.responses[id];
      if (r) {
        answered++;
        if (r.isCorrect) correct++;
        else wrong++;
      }
      if (isFlagged(id)) flagged++;
    }

    el.statAnswered.textContent = answered;
    el.statCorrect.textContent = correct;
    el.statWrong.textContent = wrong;
    el.statFlagged.textContent = flagged;

    const pct = ALL_QUESTIONS.length ? Math.round((answered / ALL_QUESTIONS.length) * 100) : 0;
    el.progressFill.style.width = `${pct}%`;

    el.btnFilterFlagged.classList.toggle("active", state.onlyFlagged);
  }

  function getCorrectAnswerText(q) {
    if (q.type === "fill") {
      return q.answer[0];
    }
    return q.answer
      .map((key) => {
        const opt = q.options.find((o) => o.key === key);
        return opt ? `${key}) ${opt.text}` : key;
      })
      .join(" ، ");
  }

  function renderQuestion() {
    updateTypeCounts();
    updateStats();
    renderMap();

    if (filteredList.length === 0) {
      el.qSectionBadge.textContent = "—";
      el.qTypeBadge.textContent = "—";
      el.qSourceBadge.textContent = "";
      el.qDisplayNum.textContent = "0";
      el.qTotalNum.textContent = "0";
      el.qOrigNum.textContent = "";
      el.mapBadge.textContent = "0 / 0";
      el.navPosition.textContent = "0 / 0";
      el.qText.textContent = state.onlyFlagged
        ? "لا توجد أسئلة مؤشّر عليها للمراجعة حالياً! أحسنت."
        : "لا توجد أسئلة مطابقة للتصفية الحالية.";
      el.optionsContainer.innerHTML = "";
      el.fillContainer.classList.add("hidden");
      el.multiSubmitWrap.classList.add("hidden");
      el.qMultiHint.classList.add("hidden");
      el.feedbackBox.classList.add("hidden");
      el.qAutoFlagPill.classList.add("hidden");
      el.btnPrev.disabled = true;
      el.btnNext.disabled = true;
      return;
    }

    const q = filteredList[state.currentIndex];
    const resp = state.responses[q.id];
    pendingMultiSelections = new Set(resp && Array.isArray(resp.userAnswer) ? resp.userAnswer : []);

    el.qSectionBadge.textContent = SECTION_LABELS[q.section] || q.section;
    el.qTypeBadge.textContent = TYPE_LABELS[q.type] || q.type;
    el.qSourceBadge.textContent = q.source || "";
    el.qDisplayNum.textContent = state.currentIndex + 1;
    el.qTotalNum.textContent = filteredList.length;
    el.qOrigNum.textContent = `(${SECTION_LABELS[q.section]} #${q.num})`;
    el.mapBadge.textContent = `${state.currentIndex + 1} / ${filteredList.length}`;
    el.navPosition.textContent = `${state.currentIndex + 1} / ${filteredList.length}`;
    el.qText.textContent = q.question;

    // Flag state
    const flagged = isFlagged(q.id);
    const autoFlagged = Boolean(resp && resp.autoFlagged);
    el.qAutoFlagPill.classList.toggle("hidden", !autoFlagged);
    el.btnFlag.classList.toggle("flagged", flagged);
    el.btnFlag.setAttribute("aria-pressed", String(flagged));
    el.flagText.textContent = flagged ? "مؤشّر للمراجعة" : "تأشير للمراجعة";

    // Render Question Body
    const isMulti = q.type === "mcq" && q.answer.length > 1;
    el.qMultiHint.classList.toggle("hidden", !isMulti);

    if (q.type === "tf" || q.type === "mcq") {
      el.fillContainer.classList.add("hidden");
      el.optionsContainer.classList.remove("hidden");
      el.optionsContainer.innerHTML = "";

      q.options.forEach((opt) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option-btn";
        btn.dataset.key = opt.key;

        const keySpan = document.createElement("span");
        keySpan.className = "option-key";
        keySpan.textContent = opt.key;

        const textSpan = document.createElement("span");
        textSpan.textContent = opt.text;

        btn.appendChild(keySpan);
        btn.appendChild(textSpan);

        if (resp) {
          btn.disabled = true;
          const userAnsArr = Array.isArray(resp.userAnswer) ? resp.userAnswer : [resp.userAnswer];
          const isCorrectOpt = q.answer.includes(opt.key);
          const isUserChosen = userAnsArr.includes(opt.key);

          if (isCorrectOpt) {
            btn.classList.add("correct");
          } else if (isUserChosen && !isCorrectOpt) {
            btn.classList.add("wrong");
          }
        } else {
          btn.addEventListener("click", () => handleOptionClick(q, opt.key, isMulti, btn));
        }

        el.optionsContainer.appendChild(btn);
      });

      el.multiSubmitWrap.classList.toggle("hidden", !isMulti || Boolean(resp));
    } else {
      // Fill in the blank
      el.optionsContainer.classList.add("hidden");
      el.multiSubmitWrap.classList.add("hidden");
      el.fillContainer.classList.remove("hidden");
      el.fillInput.value = resp ? resp.userAnswer : "";
      el.fillInput.disabled = Boolean(resp);
      el.btnCheckFill.disabled = Boolean(resp);
      el.btnRevealFill.disabled = Boolean(resp);
    }

    // Feedback box
    renderFeedback(q, resp);

    // Prev / Next buttons
    el.btnPrev.disabled = state.currentIndex === 0;
    if (state.currentIndex === filteredList.length - 1) {
      el.btnNext.textContent = "إنهاء وعرض النتيجة ←";
    } else {
      el.btnNext.textContent = "السؤال التالي ←";
    }
    el.btnNext.disabled = false;
  }

  function renderFeedback(q, resp) {
    if (!resp) {
      el.feedbackBox.classList.add("hidden");
      return;
    }

    el.feedbackBox.classList.remove("hidden", "is-correct", "is-wrong");
    el.feedbackBox.classList.add(resp.isCorrect ? "is-correct" : "is-wrong");

    if (resp.isCorrect) {
      el.feedbackIcon.textContent = "✅";
      el.feedbackTitle.textContent = "إجابة صحيحة! أحسنت.";
      el.feedbackCorrect.classList.add("hidden");
      el.feedbackOverrideWrap.classList.add("hidden");
    } else {
      el.feedbackIcon.textContent = "❌";
      el.feedbackTitle.textContent = "إجابة خاطئة — تم تأشير السؤال تلقائياً للمراجعة.";
      el.feedbackCorrect.classList.remove("hidden");
      el.feedbackCorrect.textContent = `الإجابة الصحيحة: ${getCorrectAnswerText(q)}`;
      el.feedbackOverrideWrap.classList.toggle("hidden", q.type !== "fill");
    }

    if (q.note) {
      el.feedbackNote.classList.remove("hidden");
      el.feedbackNote.textContent = `📝 ملاحظة: ${q.note}`;
    } else {
      el.feedbackNote.classList.add("hidden");
    }
  }

  function handleOptionClick(q, key, isMulti, btnEl) {
    if (isMulti) {
      if (pendingMultiSelections.has(key)) {
        pendingMultiSelections.delete(key);
        btnEl.classList.remove("selected");
      } else {
        pendingMultiSelections.add(key);
        btnEl.classList.add("selected");
      }
      return;
    }

    const isCorrect = q.answer.includes(key);
    recordAnswer(q, [key], isCorrect);
  }

  function handleSubmitMulti() {
    const q = filteredList[state.currentIndex];
    if (!q || pendingMultiSelections.size === 0) return;

    const chosen = Array.from(pendingMultiSelections).sort();
    const expected = q.answer.slice().sort();
    const isCorrect =
      chosen.length === expected.length && chosen.every((v, i) => v === expected[i]);

    recordAnswer(q, chosen, isCorrect);
  }

  function handleCheckFill(revealOnly) {
    const q = filteredList[state.currentIndex];
    if (!q) return;

    const rawVal = el.fillInput.value.trim();
    if (!revealOnly && !rawVal) {
      el.fillInput.focus();
      return;
    }

    if (revealOnly) {
      recordAnswer(q, rawVal || "(تم إظهار الإجابة)", false);
      return;
    }

    const normUser = normalizeArabic(rawVal);
    const isCorrect = q.answer.some((ans) => {
      const normAns = normalizeArabic(ans);
      return normUser === normAns || (normUser.length >= 3 && normAns === normUser);
    });

    recordAnswer(q, rawVal, isCorrect);
  }

  function recordAnswer(q, userAnswer, isCorrect) {
    state.responses[q.id] = {
      userAnswer,
      isCorrect,
      autoFlagged: !isCorrect
    };
    saveState();
    renderQuestion();
  }

  function renderMap() {
    el.mapGrid.innerHTML = "";
    filteredList.forEach((q, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "map-item";
      btn.textContent = idx + 1;

      const resp = state.responses[q.id];
      if (resp) {
        btn.classList.add(resp.isCorrect ? "correct" : "wrong");
      }
      if (isFlagged(q.id)) {
        btn.classList.add("flagged");
      }
      if (idx === state.currentIndex) {
        btn.classList.add("current");
      }

      btn.addEventListener("click", () => {
        state.currentIndex = idx;
        saveState();
        renderQuestion();
        el.mapPanel.classList.remove("open");
      });

      el.mapGrid.appendChild(btn);
    });
  }

  function showSummary() {
    el.quizView.classList.add("hidden");
    el.summaryView.classList.remove("hidden");

    let correct = 0;
    let wrong = 0;
    const flaggedQuestions = [];

    for (const q of ALL_QUESTIONS) {
      const r = state.responses[q.id];
      if (r) {
        if (r.isCorrect) correct++;
        else wrong++;
      }
      if (isFlagged(q.id)) {
        flaggedQuestions.push(q);
      }
    }

    el.sumTotal.textContent = ALL_QUESTIONS.length;
    el.sumCorrect.textContent = correct;
    el.sumWrong.textContent = wrong;
    el.sumFlagged.textContent = flaggedQuestions.length;
    el.sumReviewCount.textContent = flaggedQuestions.length;
    el.btnReviewFlagged.disabled = flaggedQuestions.length === 0;

    el.flaggedListContainer.innerHTML = "";
    if (flaggedQuestions.length === 0) {
      el.flaggedListContainer.innerHTML =
        '<p style="text-align:center;color:var(--text-muted);padding:16px;">لا توجد أسئلة خاطئة أو مؤشّر عليها للمراجعة حالياً.</p>';
      return;
    }

    flaggedQuestions.forEach((q, i) => {
      const r = state.responses[q.id];
      const item = document.createElement("div");
      item.className = "flagged-item";

      const head = document.createElement("div");
      head.className = "flagged-item-head";
      head.innerHTML = `<span class="badge badge-section">${SECTION_LABELS[q.section]} #${q.num} • ${TYPE_LABELS[q.type]}</span>`;

      const jumpBtn = document.createElement("button");
      jumpBtn.type = "button";
      jumpBtn.className = "btn btn-sm btn-outline";
      jumpBtn.textContent = "الانتقال للسؤال";
      jumpBtn.addEventListener("click", () => {
        state.filterType = "all";
        state.filterSection = "all";
        state.onlyFlagged = false;
        syncFilterChips();
        buildFilteredList();
        const foundIdx = filteredList.findIndex((x) => x.id === q.id);
        state.currentIndex = foundIdx >= 0 ? foundIdx : 0;
        saveState();
        hideSummary();
        renderQuestion();
      });
      head.appendChild(jumpBtn);

      const qEl = document.createElement("div");
      qEl.className = "flagged-item-q";
      qEl.textContent = `${i + 1}. ${q.question}`;

      const ansEl = document.createElement("div");
      ansEl.className = "flagged-item-ans";
      ansEl.textContent = `✓ الإجابة الصحيحة: ${getCorrectAnswerText(q)}`;

      item.appendChild(head);
      item.appendChild(qEl);
      if (r && !r.isCorrect) {
        const userEl = document.createElement("div");
        userEl.className = "flagged-item-user";
        const ua = Array.isArray(r.userAnswer) ? r.userAnswer.join("، ") : r.userAnswer;
        userEl.textContent = `✗ إجابتك: ${ua}`;
        item.appendChild(userEl);
      }
      item.appendChild(ansEl);

      if (q.note) {
        const noteEl = document.createElement("div");
        noteEl.className = "feedback-note";
        noteEl.textContent = `📝 ${q.note}`;
        item.appendChild(noteEl);
      }

      el.flaggedListContainer.appendChild(item);
    });
  }

  function hideSummary() {
    el.summaryView.classList.add("hidden");
    el.quizView.classList.remove("hidden");
  }

  function syncFilterChips() {
    el.typeFilters.querySelectorAll(".chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.type === state.filterType);
    });
    el.sectionFilters.querySelectorAll(".chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.section === state.filterSection);
    });
    el.btnShuffle.classList.toggle("active", state.shuffled);
  }

  // Event Listeners
  el.typeFilters.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    state.filterType = chip.dataset.type;
    state.currentIndex = 0;
    syncFilterChips();
    buildFilteredList();
    saveState();
    hideSummary();
    renderQuestion();
  });

  el.sectionFilters.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    state.filterSection = chip.dataset.section;
    state.currentIndex = 0;
    syncFilterChips();
    buildFilteredList();
    saveState();
    hideSummary();
    renderQuestion();
  });

  el.btnFilterFlagged.addEventListener("click", () => {
    state.onlyFlagged = !state.onlyFlagged;
    state.currentIndex = 0;
    buildFilteredList();
    saveState();
    hideSummary();
    renderQuestion();
  });

  el.btnShuffle.addEventListener("click", () => {
    state.shuffled = !state.shuffled;
    if (state.shuffled) {
      const ids = ALL_QUESTIONS.map((q) => q.id);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      state.shuffleOrder = ids;
    } else {
      state.shuffleOrder = [];
    }
    state.currentIndex = 0;
    syncFilterChips();
    buildFilteredList();
    saveState();
    hideSummary();
    renderQuestion();
  });

  el.btnReset.addEventListener("click", () => {
    if (!confirm("هل أنت متأكد من مسح جميع إجاباتك وإعادة البدء من الصفر؟")) return;
    state = defaultState();
    saveState();
    syncFilterChips();
    buildFilteredList();
    hideSummary();
    renderQuestion();
  });

  el.btnFlag.addEventListener("click", () => {
    const q = filteredList[state.currentIndex];
    if (!q) return;
    if (isFlagged(q.id)) {
      delete state.manualFlags[q.id];
      if (state.responses[q.id]) state.responses[q.id].autoFlagged = false;
    } else {
      state.manualFlags[q.id] = true;
    }
    saveState();
    renderQuestion();
  });

  el.btnSubmitMulti.addEventListener("click", handleSubmitMulti);
  el.btnCheckFill.addEventListener("click", () => handleCheckFill(false));
  el.btnRevealFill.addEventListener("click", () => handleCheckFill(true));
  el.fillInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !el.btnCheckFill.disabled) {
      handleCheckFill(false);
    }
  });

  el.btnOverrideCorrect.addEventListener("click", () => {
    const q = filteredList[state.currentIndex];
    if (!q || !state.responses[q.id]) return;
    state.responses[q.id].isCorrect = true;
    state.responses[q.id].autoFlagged = false;
    saveState();
    renderQuestion();
  });

  el.btnPrev.addEventListener("click", () => {
    if (state.currentIndex > 0) {
      state.currentIndex--;
      saveState();
      renderQuestion();
    }
  });

  el.btnNext.addEventListener("click", () => {
    if (state.currentIndex < filteredList.length - 1) {
      state.currentIndex++;
      saveState();
      renderQuestion();
    } else {
      showSummary();
    }
  });

  el.btnToggleMap.addEventListener("click", () => {
    el.mapPanel.classList.toggle("open");
  });

  el.btnCloseMap.addEventListener("click", () => {
    el.mapPanel.classList.remove("open");
  });

  el.btnFinishSummary.addEventListener("click", showSummary);
  el.btnBackToQuiz.addEventListener("click", () => {
    hideSummary();
    renderQuestion();
  });

  el.btnReviewFlagged.addEventListener("click", () => {
    state.filterType = "all";
    state.filterSection = "all";
    state.onlyFlagged = true;
    state.currentIndex = 0;
    // Allow re-answering flagged questions by clearing their wrong response?
    // Keep previous feedback visible or let user see them; let's keep responses or allow re-try!
    // Actually, clearing wrong responses so they can re-answer in review mode is super helpful,
    // OR keeping them flagged. Let's keep them flagged and show the questions directly!
    syncFilterChips();
    buildFilteredList();
    saveState();
    hideSummary();
    renderQuestion();
  });

  // Keyboard navigation (skip when typing in input)
  document.addEventListener("keydown", (e) => {
    if (document.activeElement === el.fillInput) return;
    if (!el.summaryView.classList.contains("hidden")) return;
    if (e.key === "ArrowLeft") {
      el.btnNext.click();
    } else if (e.key === "ArrowRight") {
      el.btnPrev.click();
    }
  });

  // Init
  syncFilterChips();
  buildFilteredList();
  renderQuestion();
})();

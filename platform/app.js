/* Platform beta UI. Does not call the existing AI APIs or charge users. */
(function () {
  "use strict";
  const engine = window.CPAPlatform;
  if (!engine) throw new Error("CPAPlatform engine failed to load");
  const $ = function (id) { return document.getElementById(id); };
  const state = {
    progress: engine.loadProgress(window.localStorage),
    bank: [],
    subject: "phan-tich",
    answer: null,
    submitted: false
  };

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function findSubject(slug) {
    return engine.SUBJECTS.find(function (s) { return s.slug === slug; });
  }
  function currentQuestion() {
    return engine.filterQuestions(state.bank, { subject: state.subject, includeDemo: true })[0] || null;
  }
  function updateSummary() {
    const data = engine.summary(state.progress);
    $("attemptCount").textContent = String(data.attempts);
    $("correctCount").textContent = String(data.correct);
    $("subjectCount").textContent = String(data.subjectsTouched) + "/7";
    const next = engine.nextSubject(state.progress);
    $("nextTitle").textContent = next.name;
    $("nextText").textContent = "Môn có ít lượt luyện tập nhất trong bản thử nghiệm.";
  }
  function renderSubjects() {
    const grid = $("subjectGrid");
    grid.replaceChildren();
    const data = engine.summary(state.progress).bySubject;
    engine.SUBJECTS.forEach(function (subject) {
      const total = data[subject.slug].attempts;
      const correct = data[subject.slug].correct;
      const card = element("article", undefined, "card subject-card");
      const row = element("div", undefined, "row");
      row.append(element("h3", subject.name));
      row.append(element("span", String(total) + " lượt demo", "small muted"));
      card.append(row);
      card.append(element("p", total ? (correct + "/" + total + " đáp án đúng") : "Chưa luyện tập", "small muted"));
      const track = element("div", undefined, "mini-progress");
      const fill = element("div");
      fill.style.width = total ? (correct / total * 100) + "%" : "0%";
      track.append(fill);
      card.append(track);
      const actions = element("div", undefined, "row");
      const choose = element("button", "Luyện demo", "button secondary");
      choose.type = "button";
      choose.addEventListener("click", function () { chooseSubject(subject.slug); });
      const link = element("a", "Xem source / trang môn ↗", "link");
      link.href = subject.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      actions.append(choose, link);
      card.append(actions);
      grid.append(card);
    });
  }
  function renderQuestion() {
    const q = currentQuestion();
    const subject = findSubject(state.subject);
    $("learnTitle").textContent = "Môn " + subject.name;
    $("studyLink").href = subject.url;
    const options = $("choices");
    options.replaceChildren();
    $("answerFeedback").classList.add("hidden");
    $("questionEmpty").classList.toggle("hidden", Boolean(q));
    $("submitAnswer").disabled = !q || state.answer === null || state.submitted;
    if (!q) {
      $("questionPrompt").textContent = "Chưa có dữ liệu thử nghiệm.";
      $("questionMeta").textContent = "Chưa có câu hỏi";
      return;
    }
    $("questionMeta").textContent = "DEMO · " + q.topic + " · chưa kiểm định";
    $("questionPrompt").textContent = q.prompt;
    q.choices.forEach(function (choice, i) {
      const button = element("button", String.fromCharCode(65 + i) + ". " + choice, "choice");
      button.type = "button";
      button.setAttribute("aria-pressed", String(state.answer === i));
      button.disabled = state.submitted;
      button.addEventListener("click", function () {
        if (state.submitted) return;
        state.answer = i;
        renderQuestion();
      });
      options.append(button);
    });
    if (state.submitted) {
      const result = engine.grade(q, state.answer);
      const feedback = $("answerFeedback");
      feedback.replaceChildren();
      feedback.append(element("strong", result.correct ? "Đúng trong bài demo" : "Cần xem lại bài demo"));
      feedback.append(element("p", result.explanation));
      feedback.append(element("small", "Không phải kết quả chấm thi CPA chính thức.", "muted"));
      feedback.classList.remove("hidden");
    }
  }
  function chooseSubject(slug) {
    state.subject = findSubject(slug) ? slug : "phan-tich";
    state.answer = null;
    state.submitted = false;
    $("subjectPicker").value = state.subject;
    renderQuestion();
    $("practiceHeading").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function initControls() {
    const picker = $("subjectPicker");
    engine.SUBJECTS.forEach(function (subject) {
      const option = element("option", subject.name);
      option.value = subject.slug;
      picker.append(option);
    });
    picker.value = state.subject;
    picker.addEventListener("change", function () { chooseSubject(picker.value); });
    $("nextButton").addEventListener("click", function () {
      chooseSubject(engine.nextSubject(state.progress).slug);
    });
    $("resetAnswer").addEventListener("click", function () {
      state.answer = null;
      state.submitted = false;
      renderQuestion();
    });
    $("submitAnswer").addEventListener("click", function () {
      if (state.submitted || state.answer === null) return;
      const q = currentQuestion();
      if (!q) return;
      const outcome = engine.recordAttempt(state.progress, q, state.answer);
      state.progress = outcome.progress;
      if (!engine.saveProgress(window.localStorage, state.progress)) {
        window.alert("Không lưu được tiến độ trên trình duyệt này (bộ nhớ riêng tư hoặc đã đầy).");
      }
      state.submitted = true;
      if (window.CPAPlatformAccount && window.CPAPlatformAccount.isSignedIn) {
        window.CPAPlatformAccount.saveProgress(state.progress);
      }
      updateSummary();
      renderSubjects();
      renderQuestion();
    });
  }
  async function loadBank() {
    try {
      const res = await fetch("./data/questions.json", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const all = await res.json();
      if (!Array.isArray(all)) throw new Error("Data format invalid");
      state.bank = all;
    } catch (error) {
      console.error("Could not load demo question bank", error);
      state.bank = [];
    }
    renderQuestion();
  }
  window.addEventListener("cpa-remote-progress", function (event) {
    const data = event.detail && event.detail.progress;
    state.progress = engine.normaliseProgress(data);
    engine.saveProgress(window.localStorage, state.progress);
    updateSummary();
    renderSubjects();
    renderQuestion();
  });
  window.addEventListener("cpa-auth-state", function (event) {
    if (event.detail && event.detail.type === "signed-out") {
      state.progress = engine.newProgress();
      updateSummary();
      renderSubjects();
      renderQuestion();
    }
  });
  initControls();
  updateSummary();
  renderSubjects();
  loadBank();
})();

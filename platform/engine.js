/* CPA Platform V0.1 - shared, dependency-free learning domain.
   This module runs in browsers and in Node test runners. No credentials or data sync.
*/
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CPAPlatform = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "cpa.platform.learning.v1";
  const SUBJECTS = Object.freeze([
    { slug: "kiem-toan", name: "Kiểm toán", repo: "kiemtoan-cpa", url: "https://github.com/phamtuananhdevops/kiemtoan-cpa" },
    { slug: "phan-tich", name: "Phân tích tài chính", repo: "phan-tich-cpa", url: "https://phan-tich-cpa.vercel.app/" },
    { slug: "thue", name: "Thuế", repo: "thue-cpa", url: "https://github.com/phamtuananhdevops/thue-cpa" },
    { slug: "tai-chinh", name: "Tài chính", repo: "tai-chinh-cpa", url: "https://tai-chinh-cpa.vercel.app/" },
    { slug: "ke-toan", name: "Kế toán", repo: "ke-toan-cpa", url: "https://github.com/phamtuananhdevops/ke-toan-cpa" },
    { slug: "phap-luat", name: "Pháp luật", repo: "phap-luat-cpa", url: "https://phap-luat-cpa.vercel.app/" },
    { slug: "tieng-anh", name: "Tiếng Anh", repo: "tieng-anh-cpa", url: "https://tieng-anh-cpa.vercel.app/" }
  ]);
  const STATUSES = ["draft", "demo", "verified", "rejected"];
  const DIFFICULTIES = ["easy", "medium", "hard"];

  function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function subjectExists(slug) {
    return SUBJECTS.some(function (s) { return s.slug === slug; });
  }
  function validateQuestion(q) {
    const errors = [];
    if (!isRecord(q)) return ["Question must be an object"];
    if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(q.id || "")) errors.push("Invalid id");
    if (!subjectExists(q.subject)) errors.push("Unknown subject");
    if (typeof q.topic !== "string" || !q.topic.trim()) errors.push("Missing topic");
    if (!DIFFICULTIES.includes(q.difficulty)) errors.push("Invalid difficulty");
    if (!STATUSES.includes(q.status)) errors.push("Invalid review status");
    if (q.format !== "single_choice") errors.push("Only single_choice supported in V0.1");
    if (typeof q.prompt !== "string" || q.prompt.trim().length < 10) errors.push("Prompt too short");
    if (!Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > 6 ||
        q.choices.some(function (c) { return typeof c !== "string" || !c.trim(); })) errors.push("Invalid choices");
    if (!Number.isInteger(q.correctIndex) || !Array.isArray(q.choices) ||
        q.correctIndex < 0 || q.correctIndex >= q.choices.length) errors.push("Invalid correctIndex");
    if (typeof q.explanation !== "string" || !q.explanation.trim()) errors.push("Missing explanation");
    if (!isRecord(q.source) || !["original", "licensed", "official-link"].includes(q.source.type) ||
        typeof q.source.attribution !== "string" || !q.source.attribution.trim()) errors.push("Invalid source provenance");
    if (q.status === "verified" &&
        (!isRecord(q.review) || !q.review.reviewer || !/^\d{4}-\d{2}-\d{2}$/.test(q.review.reviewedAt || ""))) {
      errors.push("Verified content requires named reviewer and review date");
    }
    return errors;
  }
  function filterQuestions(items, opts) {
    opts = opts || {};
    return (Array.isArray(items) ? items : []).filter(function (q) {
      if (validateQuestion(q).length) return false;
      if (q.status !== "verified" && !(opts.includeDemo === true && q.status === "demo")) return false;
      if (opts.subject && q.subject !== opts.subject) return false;
      if (opts.topic && q.topic !== opts.topic) return false;
      return true;
    }).map(function (q) {
      return Object.assign({}, q, { choices: q.choices.slice() });
    });
  }
  function newProgress() {
    return { schemaVersion: 1, updatedAt: null, attempts: [], completedLessons: [] };
  }
  function normaliseProgress(input) {
    const state = isRecord(input) ? input : {};
    const attempts = Array.isArray(state.attempts) ? state.attempts : [];
    const lessons = Array.isArray(state.completedLessons) ? state.completedLessons : [];
    return {
      schemaVersion: 1,
      updatedAt: typeof state.updatedAt === "string" ? state.updatedAt : null,
      attempts: attempts.filter(function (a) {
        return isRecord(a) && typeof a.questionId === "string" &&
          subjectExists(a.subject) && typeof a.isCorrect === "boolean" &&
          Number.isInteger(a.answerIndex) && typeof a.at === "string";
      }).slice(-200),
      completedLessons: [...new Set(lessons.filter(function (v) {
        return typeof v === "string" && v.length <= 120;
      }))].slice(-300)
    };
  }
  function loadProgress(store) {
    try { return normaliseProgress(JSON.parse(store.getItem(STORAGE_KEY) || "null")); }
    catch (_) { return newProgress(); }
  }
  function saveProgress(store, value) {
    const state = normaliseProgress(value);
    try { store.setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
    catch (_) { return false; }
  }
  function grade(q, selectedIndex) {
    if (validateQuestion(q).length || !["demo", "verified"].includes(q.status))
      throw new Error("Question is not eligible for practice grading");
    if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= q.choices.length)
      throw new Error("Invalid answer index");
    return {
      correct: selectedIndex === q.correctIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      unofficial: q.status !== "verified"
    };
  }
  function recordAttempt(progress, q, selectedIndex, at) {
    const result = grade(q, selectedIndex);
    const state = normaliseProgress(progress);
    state.attempts.push({
      questionId: q.id,
      subject: q.subject,
      answerIndex: selectedIndex,
      isCorrect: result.correct,
      isDemo: q.status !== "verified",
      at: at || new Date().toISOString()
    });
    state.attempts = state.attempts.slice(-200);
    state.updatedAt = at || new Date().toISOString();
    return { progress: state, result: result };
  }
  function summary(progress) {
    const state = normaliseProgress(progress);
    const bySubject = {};
    SUBJECTS.forEach(function (s) { bySubject[s.slug] = { attempts: 0, correct: 0 }; });
    state.attempts.forEach(function (a) {
      bySubject[a.subject].attempts++;
      if (a.isCorrect) bySubject[a.subject].correct++;
    });
    return {
      attempts: state.attempts.length,
      correct: state.attempts.filter(function (a) { return a.isCorrect; }).length,
      subjectsTouched: Object.values(bySubject).filter(function (s) { return s.attempts > 0; }).length,
      bySubject: bySubject
    };
  }
  function nextSubject(progress) {
    const counts = summary(progress).bySubject;
    return SUBJECTS.slice().sort(function (a, b) {
      return counts[a.slug].attempts - counts[b.slug].attempts;
    })[0];
  }
  return {
    STORAGE_KEY: STORAGE_KEY, SUBJECTS: SUBJECTS, validateQuestion: validateQuestion,
    filterQuestions: filterQuestions, newProgress: newProgress, normaliseProgress: normaliseProgress,
    loadProgress: loadProgress, saveProgress: saveProgress, grade: grade,
    recordAttempt: recordAttempt, summary: summary, nextSubject: nextSubject
  };
});

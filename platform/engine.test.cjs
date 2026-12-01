const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("./engine.js");
const samples = require("./data/questions.json");
const api = require("../api/platform-questions.js");

function memoryStore() {
  const data = new Map();
  return { getItem: (k) => data.get(k) || null, setItem: (k, v) => data.set(k, v) };
}
function fakeRes() {
  return {
    statusCode: 200, headers: {}, body: null,
    status(n) { this.statusCode = n; return this; },
    setHeader(name, value) { this.headers[name] = value; return this; },
    json(value) { this.body = value; return this; }
  };
}

test("seven unique subject slugs and real repository links", () => {
  assert.equal(engine.SUBJECTS.length, 7);
  assert.equal(new Set(engine.SUBJECTS.map((s) => s.slug)).size, 7);
  assert.ok(engine.SUBJECTS.every((s) => s.url.startsWith("https://")));
});

test("all authored demo questions obey schema", () => {
  assert.equal(samples.length, 7);
  assert.ok(samples.every((q) => q.status === "demo"));
  for (const q of samples) assert.deepEqual(engine.validateQuestion(q), [], q.id);
});

test("unreviewed questions never enter the standard public bank", () => {
  assert.deepEqual(engine.filterQuestions(samples), []);
  assert.equal(engine.filterQuestions(samples, { includeDemo: true }).length, 7);
  assert.equal(engine.filterQuestions(samples, { includeDemo: true, subject: "thue" }).length, 1);
});

test("verified questions require reviewer and date", () => {
  const q = { ...samples[0], status: "verified" };
  assert.match(engine.validateQuestion(q).join(" "), /reviewer/);
  q.review = { reviewer: "CPA-reviewer-01", reviewedAt: "2027-01-02" };
  assert.deepEqual(engine.validateQuestion(q), []);
  assert.equal(engine.filterQuestions([q]).length, 1);
});

test("grade and record demo answer, then restore from browser storage", () => {
  const q = samples.find((s) => s.subject === "phan-tich");
  const outcome = engine.recordAttempt(engine.newProgress(), q, q.correctIndex, "2027-01-02T10:00:00.000Z");
  assert.equal(outcome.result.correct, true);
  assert.equal(outcome.result.unofficial, true);
  const storage = memoryStore();
  assert.equal(engine.saveProgress(storage, outcome.progress), true);
  const saved = engine.loadProgress(storage);
  assert.equal(saved.attempts.length, 1);
  assert.equal(engine.summary(saved).correct, 1);
  assert.equal(engine.summary(saved).subjectsTouched, 1);
  assert.throws(() => engine.grade(q, 99), /Invalid answer/);
});

test("corrupt browser storage is handled gracefully", () => {
  const storage = { getItem: () => "{unparseable" };
  assert.deepEqual(engine.loadProgress(storage), engine.newProgress());
  assert.equal(engine.saveProgress({ setItem: () => { throw new Error("Blocked"); } }, engine.newProgress()), false);
});

test("question API: GET only, no unreviewed content unless demo=1", () => {
  const res = fakeRes();
  api({ method: "GET", query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.count, 0);

  const demoRes = fakeRes();
  api({ method: "GET", query: { subject: "phan-tich", demo: "1" } }, demoRes);
  assert.equal(demoRes.body.count, 1);
  assert.match(demoRes.body.warning, /Demo/);

  const bad = fakeRes();
  api({ method: "POST", query: {} }, bad);
  assert.equal(bad.statusCode, 405);

  const badSubject = fakeRes();
  api({ method: "GET", query: { subject: "not-a-subject" } }, badSubject);
  assert.equal(badSubject.statusCode, 400);
});

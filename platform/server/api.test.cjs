const test = require("node:test");
const assert = require("node:assert/strict");
const supa = require("./supabase.js");
const progress = require("../../api/platform-progress.js");
const ai = require("../../api/platform-ai.js");
const cfgApi = require("../../api/platform-config.js");

const uid = "11111111-1111-4111-8111-111111111111";
const token = "abcdef1234567890abcdef1234567890";
function makeRes() {
  return {
    statusCode: 200, body: null, headers: {},
    setHeader(k, v) { this.headers[k] = v; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}
function response(obj, status) {
  return { ok: (status || 200) < 400, status: status || 200, json: async () => obj };
}
function setEnv() {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_testkey";
  process.env.OPENAI_API_KEY = "sk-test-not-real";
}
function restore(oldFetch, oldEnv) {
  global.fetch = oldFetch;
  for (const k of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "OPENAI_API_KEY"]) {
    if (oldEnv[k] === undefined) delete process.env[k]; else process.env[k] = oldEnv[k];
  }
}
function harness(fn) {
  return async () => {
    const oldFetch = global.fetch;
    const oldEnv = {};
    for (const k of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "OPENAI_API_KEY"]) oldEnv[k] = process.env[k];
    setEnv();
    try { await fn(); } finally { restore(oldFetch, oldEnv); }
  };
}

test("public configuration never emits private provider key", harness(async () => {
  const r = makeRes();
  cfgApi({ method: "GET" }, r);
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.configured, true);
  assert.equal(r.body.supabaseUrl, "https://example.supabase.co");
  assert.equal(JSON.stringify(r.body).includes("sk-test"), false);
}));

test("all endpoints reject forbidden methods and missing session", harness(async () => {
  let r = makeRes();
  await progress({ method: "DELETE", headers: {} }, r);
  assert.equal(r.statusCode, 405);
  r = makeRes();
  await progress({ method: "GET", headers: {} }, r);
  assert.equal(r.statusCode, 401);
  r = makeRes();
  await ai({ method: "POST", headers: {}, body: { subject: "phan-tich", question: "What is ROS?" } }, r);
  assert.equal(r.statusCode, 401);
}));

test("progress GET reads only identity from verified Supabase user", harness(async () => {
  const called = [];
  global.fetch = async (url, opts) => {
    called.push({ url, opts });
    if (url.endsWith("/auth/v1/user")) return response({ id: uid });
    return response([{ payload: { schemaVersion: 1, attempts: [], completedLessons: ["lesson:one"] }, updated_at: "2027-01-01T00:00:00Z" }]);
  };
  const r = makeRes();
  await progress({ method: "GET", headers: { authorization: "Bearer " + token } }, r);
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.exists, true);
  assert.equal(r.body.progress.completedLessons[0], "lesson:one");
  assert.match(called[1].url, /user_id=eq\.11111111/);
  assert.equal(called[1].opts.headers.Authorization, "Bearer " + token);
}));

test("progress POST ignores forged user id and normalizes payload", harness(async () => {
  const called = [];
  global.fetch = async (url, opts) => {
    called.push({ url, opts });
    if (url.endsWith("/auth/v1/user")) return response({ id: uid });
    return response(null, 201);
  };
  const r = makeRes();
  await progress({
    method: "POST", headers: { authorization: "Bearer " + token },
    body: { user_id: "different-user", progress: { attempts: [{ nonsense: "invalid" }], completedLessons: ["topic1", "topic1"], role: "admin" } }
  }, r);
  assert.equal(r.statusCode, 200);
  const posted = JSON.parse(called[1].opts.body);
  assert.equal(posted.user_id, uid);
  assert.equal(posted.payload.role, undefined);
  assert.deepEqual(posted.payload.attempts, []);
  assert.deepEqual(posted.payload.completedLessons, ["topic1"]);
}));

test("AI rate-limit is checked before provider is called", harness(async () => {
  let calledProvider = false;
  global.fetch = async (url) => {
    if (url.endsWith("/auth/v1/user")) return response({ id: uid });
    if (url.includes("consume_cpa_ai_credit")) return response({ allowed: false, remaining: 0 });
    calledProvider = true;
    return response({});
  };
  const r = makeRes();
  await ai({
    method: "POST", headers: { authorization: "Bearer " + token },
    body: { subject: "phan-tich", question: "How do I calculate ROS?" }
  }, r);
  assert.equal(r.statusCode, 429);
  assert.equal(calledProvider, false);
}));

test("AI returns advisory response only when authenticated and quota allows", harness(async () => {
  const called = [];
  global.fetch = async (url, opts) => {
    called.push({ url, opts });
    if (url.endsWith("/auth/v1/user")) return response({ id: uid });
    if (url.includes("consume_cpa_ai_credit")) return response({ allowed: true, remaining: 4, limit: 5 });
    if (url.includes("api.openai.com")) return response({ choices: [{ message: { content: "ROS = LNST / Doanh thu" } }] });
    throw new Error("Unexpected " + url);
  };
  const r = makeRes();
  await ai({
    method: "POST", headers: { authorization: "Bearer " + token },
    body: { subject: "phan-tich", question: "Tính ROS như thế nào?" }
  }, r);
  assert.equal(r.statusCode, 200);
  assert.match(r.body.text, /ROS/);
  assert.equal(r.body.remaining, 4);
  assert.match(r.body.disclaimer, /tham khảo/);
  const request = JSON.parse(called[2].opts.body);
  assert.match(request.messages[0].content, /Phân tích/);
  assert.equal(called[2].opts.headers.Authorization, "Bearer sk-test-not-real");
}));

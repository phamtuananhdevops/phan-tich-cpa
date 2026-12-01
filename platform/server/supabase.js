/* Shared Supabase helpers for CPA Platform APIs. Publishable/anon key only.
 * Never put service_role or secret key in SUPABASE_PUBLISHABLE_KEY.
 */
"use strict";
function config() {
  const base = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  if (!base || !key) return null;
  let url;
  try { url = new URL(base); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/") return null;
  return { base: url.origin, key };
}
function authToken(req) {
  const h = (req.headers || {}).authorization || "";
  const match = /^Bearer ([A-Za-z0-9._~-]{20,10000})$/.exec(h);
  return match ? match[1] : null;
}
async function sbRequest(path, opts) {
  opts = opts || {};
  const cfg = config();
  if (!cfg) throw Object.assign(new Error("Supabase not configured"), { status: 503 });
  const token = opts.token;
  const headers = { apikey: cfg.key, Accept: "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  else throw Object.assign(new Error("Authentication required"), { status: 401 });
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.prefer) headers.Prefer = opts.prefer;
  const url = cfg.base + path;
  const response = await fetch(url, {
    method: opts.method || "GET", headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: AbortSignal.timeout(12000)
  });
  let data;
  try { data = await response.json(); } catch { data = null; }
  if (!response.ok) throw Object.assign(new Error("Supabase request failed"), { status: response.status });
  return data;
}
async function requireUser(req) {
  const token = authToken(req);
  if (!token) throw Object.assign(new Error("Login required"), { status: 401 });
  const user = await sbRequest("/auth/v1/user", { token });
  if (!user || typeof user.id !== "string" || !/^[0-9a-f-]{36}$/i.test(user.id)) {
    throw Object.assign(new Error("Invalid session"), { status: 401 });
  }
  return { id: user.id, token };
}
function methodGuard(req, res, allowed) {
  if (req.method === allowed) return false;
  res.setHeader("Allow", allowed);
  res.status(405).json({ error: "Method not allowed" });
  return true;
}
function sendError(res, err) {
  const code = [400, 401, 403, 404, 409, 413, 429, 503].includes(err.status) ? err.status : 502;
  const message = code === 401 ? "Hãy đăng nhập để tiếp tục." :
    code === 503 ? "Dịch vụ chưa được cấu hình." :
    code === 429 ? "Đã hết hạn mức AI trong ngày." :
    code === 400 ? "Yêu cầu không hợp lệ." :
    "Không thể hoàn tất yêu cầu lúc này.";
  return res.status(code).json({ error: message });
}
module.exports = { config, authToken, sbRequest, requireUser, methodGuard, sendError };

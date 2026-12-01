const engine = require("../platform/engine.js");
const { requireUser, sbRequest, sendError } = require("../platform/server/supabase.js");

module.exports = async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  res.setHeader("Cache-Control", "no-store");
  try {
    const user = await requireUser(req);
    if (req.method === "GET") {
      const result = await sbRequest(
        "/rest/v1/cpa_user_progress?user_id=eq." + encodeURIComponent(user.id) + "&select=payload,updated_at",
        { token: user.token }
      );
      const data = Array.isArray(result) && result[0] ? result[0] : null;
      return res.status(200).json({
        exists: Boolean(data),
        progress: engine.normaliseProgress(data && data.payload),
        updatedAt: data && data.updated_at || null
      });
    }
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    if (!body.progress || typeof body.progress !== "object" || Array.isArray(body.progress)) {
      return res.status(400).json({ error: "Missing progress" });
    }
    const rawBytes = Buffer.byteLength(JSON.stringify(body.progress), "utf8");
    if (rawBytes > 180000) return res.status(413).json({ error: "Progress too large" });
    const progress = engine.normaliseProgress(body.progress);
    const date = new Date().toISOString();
    progress.updatedAt = date;
    await sbRequest("/rest/v1/cpa_user_progress?on_conflict=user_id", {
      method: "POST", token: user.token, prefer: "resolution=merge-duplicates,return=minimal",
      body: { user_id: user.id, payload: progress, updated_at: date }
    });
    return res.status(200).json({ saved: true, updatedAt: date });
  } catch (error) {
    return sendError(res, error);
  }
};

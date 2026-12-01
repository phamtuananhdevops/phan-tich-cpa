const { config, methodGuard } = require("../platform/server/supabase.js");
module.exports = function (req, res) {
  if (methodGuard(req, res, "GET")) return;
  const c = config();
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json(c
    ? { configured: true, supabaseUrl: c.base, supabasePublishableKey: c.key }
    : { configured: false });
};

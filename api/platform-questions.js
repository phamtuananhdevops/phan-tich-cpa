/* Public practice bank (Vercel Serverless). No paid exams or protected answers here.
   GET /api/platform-questions?subject=phan-tich
   GET /api/platform-questions?subject=phan-tich&demo=1
*/
const engine = require("../platform/engine.js");
const questionBank = require("../platform/data/questions.json");

module.exports = function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const query = req.query || {};
  const subject = typeof query.subject === "string" ? query.subject : "";
  const demo = query.demo === "1";
  if (subject && !engine.SUBJECTS.some(function (s) { return s.slug === subject; })) {
    return res.status(400).json({ error: "Unknown subject" });
  }
  const questions = engine.filterQuestions(questionBank, {
    subject: subject || undefined,
    includeDemo: demo
  });
  // Public practice examples only. Real exam grading must take place server-side.
  res.setHeader("Cache-Control", "public, max-age=60");
  return res.status(200).json({
    schemaVersion: 1,
    mode: demo ? "demo" : "reviewed-only",
    warning: demo ? "Demo tự biên soạn, chưa kiểm duyệt chuyên môn, không phải đề thi chính thức." : null,
    count: questions.length,
    questions: questions
  });
};

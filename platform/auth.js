/* CPA Platform account & sync beta. Browser-only Supabase client:
   - the URL and publishable key are intentionally public (RLS secures rows)
   - all authenticated writes go through /api/platform-progress
   - no account data is shared with the anonymous localStorage state automatically.
 */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  let supa = null;
  let session = null;
  let writeQueue = Promise.resolve();
  let active = false;
  let signedOutOnce = false;
  function status(message) { $("accountStatus").textContent = message; }
  function token() { return session && session.access_token || null; }
  function emit(type) { window.dispatchEvent(new CustomEvent("cpa-auth-state", { detail: { type } })); }
  async function request(url, method, body) {
    const t = token();
    if (!t) throw new Error("Hãy đăng nhập trước.");
    const res = await fetch(url, {
      method: method || "GET",
      headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
    return data;
  }
  async function loadRemote() { return request("/api/platform-progress", "GET"); }
  function saveRemote(progress) {
    if (!active) return Promise.resolve(false);
    writeQueue = writeQueue.catch(() => undefined).then(async function () {
      const result = await request("/api/platform-progress", "POST", { progress });
      status("Đã đồng bộ tiến độ vào tài khoản.");
      return result.saved;
    }).catch(function (err) {
      status("Không đồng bộ được: " + err.message + ". Tiến độ vẫn còn trên trình duyệt này.");
      return false;
    });
    return writeQueue;
  }
  async function askTutor(subject, question) {
    return request("/api/platform-ai", "POST", { subject, question });
  }
  function renderAuth() {
    $("loginButton").hidden = active;
    $("logoutButton").hidden = !active;
    $("userDisplay").textContent = active && session && session.user
      ? (session.user.email || "Đã đăng nhập") : "Chưa đăng nhập";
    $("tutorSend").disabled = !active;
    if (!active) status("Học miễn phí không cần đăng nhập; đăng nhập để lưu tiến độ đa thiết bị và sử dụng AI.");
  }
  async function handleSession(nextSession) {
    const wasActive = active;
    session = nextSession;
    active = Boolean(session && session.access_token && session.user);
    renderAuth();
    if (active && (!wasActive || !signedOutOnce)) {
      try {
        const remote = await loadRemote();
        window.dispatchEvent(new CustomEvent("cpa-remote-progress", {
          detail: { progress: remote.exists ? remote.progress : window.CPAPlatform.newProgress() }
        }));
        status(remote.exists ? "Đã tải tiến độ từ tài khoản." : "Tài khoản mới: chưa có dữ liệu đồng bộ.");
      } catch (error) { status("Đăng nhập thành công, nhưng chưa tải được tiến độ: " + error.message); }
    } else if (!active && wasActive) {
      // Remove data of signed-out users from a shared browser.
      window.localStorage.removeItem(window.CPAPlatform.STORAGE_KEY);
      emit("signed-out");
    }
    signedOutOnce = active;
  }
  async function init() {
    window.CPAPlatformAccount = { 
      get isSignedIn() { return active; },
      saveProgress: saveRemote, askTutor
    };
    renderAuth();
    let config;
    try {
      const r = await fetch("/api/platform-config", { cache: "no-store" });
      if (!r.ok) throw new Error("No config endpoint");
      config = await r.json();
    } catch (_) { status("Chế độ offline: chưa cấu hình tài khoản (tiến độ chỉ lưu trên thiết bị)."); return; }
    if (!config.configured || !window.supabase) {
      status("Chế độ offline: cần cấu hình Supabase trên staging để bật tài khoản.");
      return;
    }
    supa = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    $("loginButton").addEventListener("click", async function () {
      const result = await supa.auth.signInWithOAuth({
        provider: "google", options: { redirectTo: window.location.origin + window.location.pathname }
      });
      if (result.error) status("Không đăng nhập được: " + result.error.message);
    });
    $("logoutButton").addEventListener("click", async function () {
      try { await supa.auth.signOut(); } catch (e) { status("Không đăng xuất được: " + e.message); }
    });
    supa.auth.onAuthStateChange((_event, nextSession) => {
      // Avoid awaiting Supabase API calls synchronously in the auth callback.
      queueMicrotask(() => handleSession(nextSession));
    });
    const { data } = await supa.auth.getSession();
    await handleSession(data.session || null);
  }
  $("tutorSend").addEventListener("click", async function () {
    const question = $("tutorQuestion").value.trim();
    const subject = $("subjectPicker").value;
    if (!active) return status("Cần đăng nhập để hỏi AI.");
    if (question.length < 5 || question.length > 2000) {
      $("tutorAnswer").textContent = "Câu hỏi cần từ 5 đến 2000 ký tự.";
      return;
    }
    $("tutorSend").disabled = true;
    $("tutorAnswer").textContent = "AI đang xử lý câu hỏi...";
    try {
      const data = await askTutor(subject, question);
      $("tutorAnswer").textContent = data.text + "\n\n" + data.disclaimer + "\nLượt còn lại: " + data.remaining;
    } catch (e) {
      $("tutorAnswer").textContent = "Không thể trả lời: " + e.message;
    } finally { $("tutorSend").disabled = !active; }
  });
  init().catch(function (e) { status("Tài khoản chưa sẵn sàng: " + e.message); });
})();

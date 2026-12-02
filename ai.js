// Shared Claude helper for every Tawuniya VR scene. Add to a page with:
//   <script src="../ai.js"></script>        (or "ai.js" from the home page)
// then:
//   if (await TawuniyaAI.available()) {
//     const reply = await TawuniyaAI.ask("سؤال", { system: "أنت موظف استقبال في كيرهب..." });
//   }
// The key never reaches the browser: calls go to the local server (server.mjs), which holds it in .env.
// On GitHub Pages there is no server, so available() returns false and the scene should skip its AI part.
(() => {
  let status = null;

  async function getStatus(force) {
    if (status && !force) return status;
    try {
      const r = await fetch("/api/status", { cache: "no-store" });
      status = r.ok ? await r.json() : { server: false, hasKey: false };
    } catch (e) { status = { server: false, hasKey: false }; }
    return status;
  }

  // messages: [{ role: "user" | "assistant", content: "..." }, ...]
  // opts: { system, max_tokens, effort: "low" | "medium" | "high" }
  async function chat(messages, opts = {}) {
    const r = await fetch("/api/claude", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages, system: opts.system, max_tokens: opts.max_tokens, effort: opts.effort }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    return data; // { text, stop_reason, model, usage }
  }

  window.TawuniyaAI = {
    status: getStatus,
    available: async () => (await getStatus()).hasKey === true,
    chat,
    ask: async (prompt, opts) => (await chat([{ role: "user", content: prompt }], opts)).text,
  };
})();

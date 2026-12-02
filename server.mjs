// Local server for Tawuniya VR: serves the scenes and keeps the Anthropic API key on this Mac.
// The key lives in .env (never sent to the browser, never committed). Every scene talks to Claude
// through /api/claude using ai.js, so one key works for all of them.
//
//   node server.mjs          → http://localhost:8090/
//   settings page            → http://localhost:8090/settings/
//
// GitHub Pages can't run this file, so on the public site the AI features simply report "not available".
import http from "node:http";
import { readFileSync, writeFileSync, existsSync, statSync, createReadStream } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ENV_FILE = path.join(ROOT, ".env");
const PORT = Number(process.env.PORT) || 8090;
const HOST = "127.0.0.1";

// ---------- .env ----------
function readEnv() {
  const env = {};
  if (!existsSync(ENV_FILE)) return env;
  for (const line of readFileSync(ENV_FILE, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}
function writeEnvKey(name, value) {
  let text = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  const line = `${name}=${value}`;
  const re = new RegExp(`^${name}=.*$`, "m");
  text = re.test(text) ? text.replace(re, line) : (text && !text.endsWith("\n") ? text + "\n" : text) + line + "\n";
  writeFileSync(ENV_FILE, text, { mode: 0o600 });
}

let env = readEnv();
const model = () => env.CLAUDE_MODEL || "claude-opus-5-5";
const effort = () => env.CLAUDE_EFFORT || "medium";
let client = null;
function makeClient() {
  env = readEnv();
  client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null;
}
makeClient();

// ---------- helpers ----------
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".gif": "image/gif", ".ico": "image/x-icon",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp4": "video/mp4",
  ".webm": "video/webm", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".hdr": "application/octet-stream",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf", ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json",
};
// Files that must never be served: the key, server code, packages.
const BLOCKED = new Set(["server.mjs", "package.json", "package-lock.json", "node_modules", "serve.command"]);

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}
// Only pages served by this server may call the API (stops other websites from using the key through your browser).
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true; // same-origin GET/fetch from older browsers, curl
  return o === `http://localhost:${PORT}` || o === `http://127.0.0.1:${PORT}`;
}
async function readJSON(req, limit = 5_000_000) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new Error("body too large"); chunks.push(c); }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
}
function apiError(res, err) {
  if (err instanceof Anthropic.AuthenticationError) return send(res, 401, { error: "مفتاح الـ API غلط أو اتلغى" });
  if (err instanceof Anthropic.RateLimitError) return send(res, 429, { error: "ضغط كبير على الـ API، جرّب بعد شوية" });
  if (err instanceof Anthropic.BadRequestError) return send(res, 400, { error: err.message });
  if (err instanceof Anthropic.APIError) return send(res, 502, { error: `API error ${err.status}: ${err.message}` });
  return send(res, 500, { error: String(err.message || err) });
}

// One call to Claude. Refusals fall back to another model automatically (server-side fallbacks).
async function askClaude({ system, messages, max_tokens, effort: eff }) {
  const response = await client.beta.messages.create({
    model: model(),
    max_tokens: Math.min(Number(max_tokens) || 4000, 16000),
    output_config: { effort: eff || effort() },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    ...(system ? { system } : {}),
    messages,
  });
  const text = response.content.filter(b => b.type === "text").map(b => b.text).join("");
  return { text, stop_reason: response.stop_reason, model: response.model, usage: response.usage };
}

// ---------- API ----------
async function handleApi(req, res, url) {
  if (!sameOrigin(req)) return send(res, 403, { error: "forbidden" });
  const route = `${req.method} ${url.pathname}`;

  if (route === "GET /api/status") {
    const k = env.ANTHROPIC_API_KEY || "";
    return send(res, 200, { server: true, hasKey: !!k, keyHint: k ? `…${k.slice(-4)}` : null, model: model(), effort: effort() });
  }
  if (route === "POST /api/key") {
    const { key } = await readJSON(req);
    if (typeof key !== "string" || !/^sk-ant-[A-Za-z0-9_\-]{20,}$/.test(key.trim()))
      return send(res, 400, { error: "ده مش شكل مفتاح Anthropic (المفروض يبدأ بـ sk-ant-)" });
    writeEnvKey("ANTHROPIC_API_KEY", key.trim());
    makeClient();
    return send(res, 200, { ok: true });
  }
  if (route === "DELETE /api/key") {
    writeEnvKey("ANTHROPIC_API_KEY", "");
    makeClient();
    return send(res, 200, { ok: true });
  }
  if (route === "POST /api/claude" || route === "POST /api/test") {
    if (!client) return send(res, 503, { error: "مفيش مفتاح API. حطّه من صفحة الإعدادات /settings/" });
    try {
      if (route === "POST /api/test") {
        const r = await askClaude({ messages: [{ role: "user", content: "قل: أهلاً من التعاونية، في جملة واحدة قصيرة." }], max_tokens: 200, effort: "low" });
        return send(res, 200, r);
      }
      const body = await readJSON(req);
      if (!Array.isArray(body.messages) || !body.messages.length) return send(res, 400, { error: "messages مطلوبة" });
      return send(res, 200, await askClaude(body));
    } catch (err) { return apiError(res, err); }
  }
  return send(res, 404, { error: "not found" });
}

// ---------- static files ----------
function serveStatic(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return send(res, 400, "bad path", "text/plain"); }
  const parts = rel.split("/").filter(Boolean);
  if (parts.some(p => p.startsWith(".") || BLOCKED.has(p))) return send(res, 404, "Not found", "text/plain");
  let file = path.join(ROOT, ...parts);
  if (!file.startsWith(ROOT)) return send(res, 404, "Not found", "text/plain");
  if (existsSync(file) && statSync(file).isDirectory()) {
    if (!url.pathname.endsWith("/")) { res.writeHead(301, { Location: url.pathname + "/" + url.search }); return res.end(); }
    file = path.join(file, "index.html");
  }
  if (!existsSync(file)) return send(res, 404, "Not found", "text/plain");
  const { size } = statSync(file);
  const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);   // audio/video seeking
  if (range) {
    const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes" });
  if (req.method === "HEAD") return res.end();
  createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  try {
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed", "text/plain");
    serveStatic(req, res, url);
  } catch (err) {
    if (!res.headersSent) send(res, 500, { error: String(err.message || err) });
  }
}).listen(PORT, HOST, () => {
  console.log(`Tawuniya VR is running at http://localhost:${PORT}/`);
  console.log(`API settings:              http://localhost:${PORT}/settings/`);
  console.log(client ? `Claude: ready (${model()})` : "Claude: no API key yet. Add it from the settings page.");
});

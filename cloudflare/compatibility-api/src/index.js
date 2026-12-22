const PROJECT_NUMBER = "967785633631";
const JWKS_URL = "https://firebaseappcheck.googleapis.com/v1/jwks";
const MAX_BYTES = 4096;
const MAX_PER_MINUTE = 120;
const LABEL_RE = /^[\p{L}\p{N} ._:+()'™®&/–-]+$/u;

let jwksCache;
let jwksExpiresAt = 0;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const allowedOrigin = new Set(["https://finewineproject.app", "https://finewine.web.app"]).has(origin)
      ? origin
      : "https://finewineproject.app";
    const headers = {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Firebase-AppCheck",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "X-Content-Type-Options": "nosniff",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    try {
      if (url.pathname === "/approvedReports" && request.method === "GET") {
        return withHeaders(await approvedReports(env), headers);
      }
      if (url.pathname === "/submitReport" && request.method === "POST") {
        return withHeaders(await submitReport(request, env), headers);
      }
      if (url.pathname === "/moderateReport" && request.method === "POST") {
        return withHeaders(await moderateReport(request, env), headers);
      }
      return json({ error: "Not found" }, 404, headers);
    } catch {
      return json({ error: "Service unavailable" }, 503, headers);
    }
  },
};

async function approvedReports(env) {
  const result = await env.DB.prepare(
    "SELECT id, payload, approved_at FROM reports WHERE status = 'approved' ORDER BY approved_at DESC LIMIT 1001",
  ).all();
  const rows = result.results ?? [];
  const reports = rows.slice(0, 1000).map((row) => publicReport(row)).filter(Boolean);
  return json({ reports, hasMore: rows.length > 1000 }, 200, { "Cache-Control": "public, max-age=60" });
}

async function submitReport(request, env) {
  const appId = await verifyAppCheck(request.headers.get("X-Firebase-AppCheck"), env);
  if (!appId) return json({ error: "App verification required" }, 401);
  if (!env.FINEWINE_APP_ID || appId !== env.FINEWINE_APP_ID) return json({ error: "FineWine app required" }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return json({ error: "application/json required" }, 415);
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BYTES) return json({ error: "Report too large" }, 413);
  let payload;
  try {
    payload = JSON.parse(raw);
    validateReport(payload);
  } catch {
    return json({ error: "Invalid report fields" }, 400);
  }

  const minute = Math.floor(Date.now() / 60000);
  const current = await env.DB.prepare("SELECT minute, count FROM intake_rate WHERE id = 1").first();
  const count = current?.minute === minute ? current.count : 0;
  if (count >= MAX_PER_MINUTE) return json({ error: "Submission limit reached" }, 429, { "Retry-After": "60" });
  const id = crypto.randomUUID().replaceAll("-", "").slice(0, 20);
  const now = new Date().toISOString();
  const rate = env.DB.prepare(
    "INSERT INTO intake_rate (id, minute, count) VALUES (1, ?, 1) ON CONFLICT(id) DO UPDATE SET minute = excluded.minute, count = excluded.count",
  ).bind(minute);
  const insert = env.DB.prepare(
    "INSERT INTO reports (id, payload, status, created_at, approved_at) VALUES (?, ?, 'approved', ?, ?)",
  ).bind(id, JSON.stringify(payload), now, now);
  await env.DB.batch([rate, insert]);
  return json({ status: "approved" }, 201);
}

async function moderateReport(request, env) {
  const expected = `Bearer ${env.MODERATION_TOKEN ?? ""}`;
  if (!env.MODERATION_TOKEN || request.headers.get("Authorization") !== expected) {
    return json({ error: "Administrator required" }, 403);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  if (typeof body.id !== "string" || !/^[A-Za-z0-9]{20}$/.test(body.id) || !["approved", "rejected"].includes(body.status) || Object.keys(body).some((key) => !["id", "status"].includes(key))) {
    return json({ error: "Invalid moderation fields" }, 400);
  }
  const approvedAt = body.status === "approved" ? new Date().toISOString() : null;
  const result = await env.DB.prepare(
    "UPDATE reports SET status = ?, approved_at = ? WHERE id = ? AND status = 'pending'",
  ).bind(body.status, approvedAt, body.id).run();
  if (!result.meta?.changes) return json({ error: "missing or already reviewed" }, 409);
  return json({ status: body.status }, 200, { "Cache-Control": "no-store" });
}

function validateReport(report) {
  const keys = ["schemaVersion", "fineWineVersion", "game", "macModel", "cpu", "gpu", "ramGB", "avgFps", "graphicsDriver", "d3dLevel", "durationSeconds"];
  if (!report || typeof report !== "object" || Object.keys(report).some((key) => !keys.includes(key)) || Object.keys(report).length !== keys.length) throw new Error("shape");
  if (report.schemaVersion !== 1 || !version(report.fineWineVersion) || !label(report.game) || !label(report.macModel) || !label(report.cpu) || !label(report.gpu) || !Number.isInteger(report.ramGB) || report.ramGB < 1 || report.ramGB > 1024 || !(report.avgFps === null || (typeof report.avgFps === "number" && Number.isFinite(report.avgFps) && report.avgFps >= 0 && report.avgFps <= 2000)) || !label(report.graphicsDriver) || !["9", "10", "10.0", "10.1", "11", "11.0", "11.1", "12", "12.0", "12.1", "12.2"].includes(report.d3dLevel) || !Number.isInteger(report.durationSeconds) || report.durationSeconds < 1 || report.durationSeconds > 86400) throw new Error("fields");
}

function label(value) { return typeof value === "string" && value.trim().length >= 1 && value.length <= 120 && LABEL_RE.test(value.trim()); }
function version(value) { return typeof value === "string" && value.length >= 1 && value.length <= 64 && /^[A-Za-z0-9._+-]+$/.test(value); }
function publicReport(row) {
  try {
    const payload = JSON.parse(row.payload);
    validateReport(payload);
    return { id: row.id, game: { id: base64urlText(payload.game.toLowerCase()), name: payload.game }, fineWineVersion: payload.fineWineVersion, macModel: payload.macModel, cpu: payload.cpu, gpu: payload.gpu, ramGB: payload.ramGB, averageFPS: payload.avgFps, graphicsDriver: payload.graphicsDriver, direct3DLevel: payload.d3dLevel, captureDurationSeconds: payload.durationSeconds, approvedAt: row.approved_at };
  } catch { return null; }
}

async function verifyAppCheck(token, env) {
  if (!token) return null;
  const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature) return null;
  try {
    const header = decode(encodedHeader);
    const payload = decode(encodedPayload);
    if (header.alg !== "RS256" || header.typ !== "JWT" || payload.iss !== `https://firebaseappcheck.googleapis.com/${PROJECT_NUMBER}` || !Array.isArray(payload.aud) || !payload.aud.includes(`projects/${PROJECT_NUMBER}`) || typeof payload.sub !== "string" || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    const jwks = await getJwks();
    const key = jwks.keys.find((candidate) => candidate.kid === header.kid);
    if (!key) return null;
    const cryptoKey = await crypto.subtle.importKey("jwk", key, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, cryptoKey, base64url(encodedSignature), new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`));
    return valid ? payload.sub : null;
  } catch { return null; }
}

async function getJwks() {
  if (!jwksCache || jwksExpiresAt <= Date.now()) {
    jwksCache = await fetch(JWKS_URL).then((response) => response.json());
    jwksExpiresAt = Date.now() + 6 * 60 * 60 * 1000;
  }
  return jwksCache;
}
function decode(value) { return JSON.parse(new TextDecoder().decode(base64url(value))); }
function base64urlText(value) { return btoa(String.fromCharCode(...new TextEncoder().encode(value))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", ""); }
function base64url(value) { const normalized = value.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((value.length + 3) % 4); const binary = atob(normalized); return Uint8Array.from(binary, (character) => character.charCodeAt(0)); }
function json(body, status = 200, extra = {}) { return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...extra } }); }
function withHeaders(response, headers) { const merged = new Headers(response.headers); for (const [key, value] of Object.entries(headers)) merged.set(key, value); return new Response(response.body, { status: response.status, headers: merged }); }

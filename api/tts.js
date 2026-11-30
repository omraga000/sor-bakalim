// Serverless ElevenLabs Turkish TTS Proxy (Vercel / Node.js)
// Reads ELEVENLABS_API_KEY strictly from server environment variables.
// Requires a valid Supabase user JWT, enforces Origin checks, locks voiceId
// to server config, and applies per-user + per-IP rate limiting.

const ALLOWED_MODELS = new Set([
  "eleven_multilingual_v2",
  "eleven_turbo_v2_5",
  "eleven_v4"
]);

const SUPABASE_URL = process.env.SUPABASE_URL || "https://fzxrqvobatablbtssggo.supabase.co";
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "sb_publishable_orCsNwYborsnhOhixAez_Q_H_Aw73tM";

// Sliding-window in-memory rate limits (per serverless instance)
const RATE_WINDOW_MS = 60 * 1000;
const USER_MAX_REQUESTS = 12;
const IP_MAX_REQUESTS = 20;
const rateBuckets = new Map();

function checkRateLimit(bucketKey, maxRequests) {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  let timestamps = rateBuckets.get(bucketKey);
  if (!timestamps) {
    timestamps = [];
  } else {
    timestamps = timestamps.filter(ts => ts > cutoff);
  }
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(bucketKey, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(bucketKey, timestamps);

  // Opportunistic cleanup so map never grows unbounded
  if (rateBuckets.size > 1000) {
    for (const [k, arr] of rateBuckets.entries()) {
      const fresh = arr.filter(ts => ts > cutoff);
      if (fresh.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, fresh);
    }
  }
  return true;
}

function getClientIp(req) {
  const fwd = req.headers && (req.headers["x-forwarded-for"] || req.headers["x-real-ip"]);
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return (req.socket && req.socket.remoteAddress) || "unknown";
}

function getAllowedOrigin(req) {
  const origin = req.headers && typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (!origin) return null;

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch (_) {
    return null;
  }

  // 1. Explicit allowlist from ALLOWED_ORIGINS env var (comma-separated)
  const envOrigins = String(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
  if (envOrigins.includes(origin)) {
    return origin;
  }

  // 2. Allow same-origin requests matching the deployment Host header
  const host = req.headers && typeof req.headers.host === "string" ? req.headers.host.trim().toLowerCase() : "";
  if (host && parsedOrigin.host.toLowerCase() === host) {
    return origin;
  }

  // 3. Allow local development origins
  if (
    parsedOrigin.hostname === "localhost" ||
    parsedOrigin.hostname === "127.0.0.1"
  ) {
    return origin;
  }

  return null;
}

async function verifySupabaseJwt(token) {
  if (!token || typeof token !== "string" || token.length < 20) return null;
  try {
    const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: "GET",
      headers: {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${token}`
      }
    });
    if (!resp.ok) return null;
    const user = await resp.json();
    if (!user || !user.id) return null;
    return user;
  } catch (_) {
    return null;
  }
}

module.exports = async function handler(req, res) {
  const rawOrigin = req.headers && typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  const allowedOrigin = getAllowedOrigin(req);

  // Reject cross-origin requests from untrusted origins
  if (rawOrigin && !allowedOrigin) {
    return res.status(403).json({ error: "FORBIDDEN_ORIGIN", fallback: true });
  }

  if (allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Vary", "Origin");
  }

  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // 1. Per-IP rate limit before auth/upstream work
  const clientIp = getClientIp(req);
  if (!checkRateLimit(`ip:${clientIp}`, IP_MAX_REQUESTS)) {
    return res.status(429).json({ error: "RATE_LIMITED", fallback: true });
  }

  // 2. Require and verify Supabase Bearer JWT
  const authHeader = req.headers && typeof req.headers.authorization === "string"
    ? req.headers.authorization.trim()
    : "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match || !match[1]) {
    return res.status(401).json({ error: "UNAUTHORIZED", fallback: true });
  }

  const user = await verifySupabaseJwt(match[1].trim());
  if (!user) {
    return res.status(401).json({ error: "INVALID_TOKEN", fallback: true });
  }

  // 3. Per-user rate limit
  if (!checkRateLimit(`user:${user.id}`, USER_MAX_REQUESTS)) {
    return res.status(429).json({ error: "RATE_LIMITED", fallback: true });
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "ELEVENLABS_API_KEY_NOT_CONFIGURED",
      fallback: true
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (_) {
      return res.status(400).json({ error: "Invalid JSON body" });
    }
  }

  const rawText = String((body && body.text) || "").trim();
  if (!rawText) {
    return res.status(400).json({ error: "Missing text" });
  }

  // Keep payload compact for fast response within the 15-second AI Dostum window
  const text = rawText.slice(0, 420);

  // Strictly lock voiceId to server configuration (ignore client-supplied voiceId)
  const voiceId = process.env.ELEVENLABS_VOICE_ID || "pNInz6obpgDQGcFmaJgB";

  const envModelId = process.env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2";
  const requestedModel = body && typeof body.modelId === "string" ? body.modelId.trim() : "";
  const modelId = ALLOWED_MODELS.has(requestedModel)
    ? requestedModel
    : (ALLOWED_MODELS.has(envModelId) ? envModelId : "eleven_multilingual_v2");

  const languageCode = "tr";

  try {
    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          "Accept": "audio/mpeg"
        },
        body: JSON.stringify({
          text: text,
          model_id: modelId,
          language_code: languageCode,
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.78,
            style: 0.2,
            use_speaker_boost: true
          }
        })
      }
    );

    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : 502;
      return res.status(status).json({
        error: "ELEVENLABS_UPSTREAM_ERROR",
        upstreamStatus: upstream.status,
        fallback: true
      });
    }

    const audioBuffer = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(audioBuffer);
  } catch (_) {
    return res.status(502).json({
      error: "ELEVENLABS_FETCH_FAILED",
      fallback: true
    });
  }
};

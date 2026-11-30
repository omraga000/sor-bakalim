// Serverless ElevenLabs Turkish TTS Proxy (Vercel / Node.js)
// Reads ELEVENLABS_API_KEY strictly from server environment variables.
// Never expose ELEVENLABS_API_KEY in public frontend HTML/JS files.

const ALLOWED_MODELS = new Set([
  "eleven_multilingual_v2",
  "eleven_turbo_v2_5",
  "eleven_v4"
]);

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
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

  const envVoiceId = process.env.ELEVENLABS_VOICE_ID || "pNInz6obpgDQGcFmaJgB";
  const requestedVoice = body && typeof body.voiceId === "string" ? body.voiceId.trim() : "";
  const voiceId = /^[a-zA-Z0-9_-]{8,64}$/.test(requestedVoice) ? requestedVoice : envVoiceId;

  const envModelId = process.env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2";
  const requestedModel = body && typeof body.modelId === "string" ? body.modelId.trim() : "";
  const modelId = ALLOWED_MODELS.has(requestedModel)
    ? requestedModel
    : (ALLOWED_MODELS.has(envModelId) ? envModelId : "eleven_multilingual_v2");

  const languageCode = (body && body.languageCode === "tr") ? "tr" : "tr";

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
  } catch (err) {
    return res.status(502).json({
      error: "ELEVENLABS_FETCH_FAILED",
      fallback: true
    });
  }
};

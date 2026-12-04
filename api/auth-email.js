// Serverless Instant Registration & Email Validation Endpoint for Sor Bakalım (Vercel / Node.js)
// Validates email syntax, blocks disposable/fake domains, verifies DNS MX records,
// and creates the user via Supabase Admin API (/auth/v1/admin/users) with email_confirm: true
// so registration works immediately without sending any verification emails.
// Never expose SUPABASE_SERVICE_ROLE_KEY in client code.

const dns = require("dns").promises;

const DEFAULT_APP_URL = "https://sor-bakalim-weld.vercel.app";
const FETCH_TIMEOUT_MS = 10000;
const DNS_TIMEOUT_MS = 4000;

// Sliding-window in-memory rate limits (per serverless instance)
const RATE_WINDOW_MS = 60 * 1000;
const IP_MAX_REQUESTS = 10;
const EMAIL_MAX_REQUESTS = 4;
const rateBuckets = new Map();

// Common disposable, temporary, and placeholder email domains to reject
const BLOCKED_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "test.org",
  "test.net",
  "invalid.com",
  "localhost",
  "localhost.localdomain",
  "mailinator.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamail.biz",
  "sharklasers.com",
  "grr.la",
  "10minutemail.com",
  "10minutemail.net",
  "tempmail.com",
  "temp-mail.org",
  "temp-mail.io",
  "tempail.com",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "throwawaymail.com",
  "fakeinbox.com",
  "trashmail.com",
  "trashmail.net",
  "getnada.com",
  "nada.email",
  "dispostable.com",
  "maildrop.cc",
  "mohmal.com",
  "mintemail.com",
  "mytemp.email",
  "emailondeck.com",
  "burnermail.io",
  "mailnesia.com",
  "mailcatch.com",
  "getairmail.com",
  "harakirimail.com",
  "jetable.org",
  "spamgourmet.com"
]);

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

  const envOrigins = String(process.env.ALLOWED_ORIGINS || DEFAULT_APP_URL)
    .split(",")
    .map(s => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (envOrigins.includes(origin.replace(/\/+$/, ""))) {
    return origin;
  }

  const host = req.headers && typeof req.headers.host === "string" ? req.headers.host.trim().toLowerCase() : "";
  if (host && parsedOrigin.host.toLowerCase() === host) {
    return origin;
  }

  if (parsedOrigin.hostname === "localhost" || parsedOrigin.hostname === "127.0.0.1") {
    return origin;
  }

  return null;
}

// Strict user@domain.tld validation
function validateEmailFormat(email, { checkDisposable = true } = {}) {
  if (!email || typeof email !== "string") {
    return { ok: false, code: "INVALID_EMAIL", message: "Lütfen geçerli bir e-posta adresi girin." };
  }
  if (email.length > 254) {
    return { ok: false, code: "INVALID_EMAIL", message: "E-posta adresi çok uzun." };
  }

  const parts = email.split("@");
  if (parts.length !== 2) {
    return { ok: false, code: "INVALID_EMAIL", message: "Lütfen geçerli bir e-posta adresi girin (örnek: ad@alanadi.com)." };
  }

  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return { ok: false, code: "INVALID_EMAIL", message: "Lütfen geçerli bir e-posta adresi girin (örnek: ad@alanadi.com)." };
  }

  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) {
    return { ok: false, code: "INVALID_EMAIL", message: "E-posta adresinde geçersiz karakterler bulunuyor." };
  }

  if (!domain || domain.length > 253 || domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) {
    return { ok: false, code: "INVALID_EMAIL", message: "Lütfen geçerli bir e-posta alan adı girin." };
  }

  const labels = domain.split(".");
  if (labels.length < 2) {
    return { ok: false, code: "INVALID_EMAIL", message: "Lütfen geçerli bir e-posta adresi girin (örnek: ad@alanadi.com)." };
  }

  const tld = labels[labels.length - 1];
  if (!/^[a-zA-Z]{2,24}$/.test(tld)) {
    return { ok: false, code: "INVALID_EMAIL", message: "E-posta alan adı uzantısı geçersiz." };
  }

  for (const label of labels) {
    if (!label || label.length > 63 || !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label)) {
      return { ok: false, code: "INVALID_EMAIL", message: "E-posta alan adı geçersiz." };
    }
  }

  // Block disposable or placeholder domains (including subdomains of blocked domains)
  const lowerDomain = domain.toLowerCase();
  if (
    checkDisposable &&
    (BLOCKED_DOMAINS.has(lowerDomain) ||
      labels.slice(1).some((_, idx) => BLOCKED_DOMAINS.has(labels.slice(idx + 1).join(".").toLowerCase())))
  ) {
    return {
      ok: false,
      code: "DISPOSABLE_EMAIL",
      message: "Geçici veya geçersiz e-posta alan adları kabul edilmiyor. Lütfen gerçek bir e-posta adresi girin."
    };
  }

  return { ok: true, domain: lowerDomain };
}

// Verify that the email domain has valid DNS MX records
async function verifyDomainMx(domain) {
  let timeoutId;
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          const err = new Error("DNS lookup timeout");
          err.code = "ETIMEOUT";
          reject(err);
        }, DNS_TIMEOUT_MS);
      })
    ]);

    if (!Array.isArray(records) || records.length === 0) {
      return {
        ok: false,
        code: "INVALID_EMAIL_DOMAIN",
        message: "Bu e-posta alan adı e-posta kabul etmiyor. Lütfen gerçek ve geçerli bir e-posta adresi girin."
      };
    }

    // Reject null MX records (RFC 7505: exchange === "" or ".")
    const hasValidExchange = records.some(r => r && typeof r.exchange === "string" && r.exchange.trim() && r.exchange.trim() !== ".");
    if (!hasValidExchange) {
      return {
        ok: false,
        code: "INVALID_EMAIL_DOMAIN",
        message: "Bu e-posta alan adı e-posta kabul etmiyor. Lütfen gerçek ve geçerli bir e-posta adresi girin."
      };
    }

    return { ok: true };
  } catch (err) {
    const code = err && err.code;
    if (code === "ENOTFOUND" || code === "ENODATA" || code === "NXDOMAIN") {
      return {
        ok: false,
        code: "INVALID_EMAIL_DOMAIN",
        message: "Bu e-posta alan adı bulunamadı veya geçersiz. Lütfen gerçek bir e-posta adresi girin."
      };
    }
    // On transient DNS timeout / resolver failure, allow signup so legitimate users are not blocked
    return { ok: true, skipped: true };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function fetchWithTimeout(url, options, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function createConfirmedSupabaseUser(supabaseUrl, serviceRoleKey, { email, password, fullName }) {
  const resp = await fetchWithTimeout(
    `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/admin/users`,
    {
      method: "POST",
      headers: {
        "apikey": serviceRoleKey,
        "Authorization": `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: fullName ? { full_name: fullName } : {}
      })
    }
  );

  let data = null;
  try {
    data = await resp.json();
  } catch (_) {}

  if (!resp.ok) {
    const errMsg = (data && (data.msg || data.message || data.error_description || data.error)) || "Supabase user creation error";
    const errCode = (data && (data.error_code || data.code)) || "";
    return { ok: false, status: resp.status, error: String(errMsg), code: String(errCode) };
  }

  return { ok: true, user: data };
}

async function findSupabaseUserByEmail(supabaseUrl, serviceRoleKey, email) {
  const baseUrl = supabaseUrl.replace(/\/+$/, "");
  const target = email.toLowerCase();
  const headers = {
    "apikey": serviceRoleKey,
    "Authorization": `Bearer ${serviceRoleKey}`
  };

  // First try filtered query (supported on newer GoTrue)
  const filteredResp = await fetchWithTimeout(
    `${baseUrl}/auth/v1/admin/users?page=1&per_page=100&filter=${encodeURIComponent(target)}`,
    { method: "GET", headers }
  );
  if (filteredResp.ok) {
    const data = await filteredResp.json().catch(() => null);
    const users = Array.isArray(data && data.users) ? data.users : (Array.isArray(data) ? data : []);
    const match = users.find(u => u && typeof u.email === "string" && u.email.toLowerCase() === target);
    if (match) return match;
    if (users.length < 100) return null;
  }

  // Fallback pagination scan if there are >100 users
  for (let page = 2; page <= 10; page++) {
    const resp = await fetchWithTimeout(
      `${baseUrl}/auth/v1/admin/users?page=${page}&per_page=100`,
      { method: "GET", headers }
    );
    if (!resp.ok) break;
    const data = await resp.json().catch(() => null);
    const users = Array.isArray(data && data.users) ? data.users : (Array.isArray(data) ? data : []);
    const match = users.find(u => u && typeof u.email === "string" && u.email.toLowerCase() === target);
    if (match) return match;
    if (users.length < 100) break;
  }

  return null;
}

async function updateSupabaseUserPassword(supabaseUrl, serviceRoleKey, userId, newPassword) {
  const resp = await fetchWithTimeout(
    `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
    {
      method: "PUT",
      headers: {
        "apikey": serviceRoleKey,
        "Authorization": `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        password: newPassword,
        email_confirm: true
      })
    }
  );

  let data = null;
  try {
    data = await resp.json();
  } catch (_) {}

  if (!resp.ok) {
    const errMsg = (data && (data.msg || data.message || data.error_description || data.error)) || "Supabase password update error";
    const errCode = (data && (data.error_code || data.code)) || "";
    return { ok: false, status: resp.status, error: String(errMsg), code: String(errCode) };
  }

  return { ok: true, user: data };
}

module.exports = async function handler(req, res) {
  const rawOrigin = req.headers && typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  const allowedOrigin = getAllowedOrigin(req);

  if (rawOrigin && !allowedOrigin) {
    return res.status(403).json({
      ok: false,
      error: "FORBIDDEN_ORIGIN",
      message: "Bu kaynaktan gelen isteğe izin verilmiyor."
    });
  }

  if (allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Vary", "Origin");
  }

  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "METHOD_NOT_ALLOWED",
      message: "Yalnızca POST istekleri desteklenir."
    });
  }

  // Per-IP rate limit
  const clientIp = getClientIp(req);
  if (!checkRateLimit(`ip:${clientIp}`, IP_MAX_REQUESTS)) {
    return res.status(429).json({
      ok: false,
      error: "RATE_LIMITED",
      message: "Çok fazla istek gönderildi. Lütfen bir dakika bekleyip tekrar deneyin."
    });
  }

  // Check Supabase Admin configuration (no external email provider required)
  const supabaseUrl = (process.env.SUPABASE_URL || "https://fzxrqvobatablbtssggo.supabase.co").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!serviceRoleKey) {
    return res.status(503).json({
      ok: false,
      error: "AUTH_ADMIN_NOT_CONFIGURED",
      fallback: true,
      message: "Sunucu kayıt servisi henüz yapılandırılmamış."
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (_) {
      return res.status(400).json({
        ok: false,
        error: "INVALID_JSON",
        message: "Geçersiz istek formatı."
      });
    }
  }

  const action = String((body && body.action) || "signup").trim().toLowerCase();
  const email = String((body && body.email) || "").trim().toLowerCase();

  if (!["signup", "reset_password"].includes(action)) {
    return res.status(400).json({
      ok: false,
      error: "INVALID_ACTION",
      message: "Geçersiz işlem türü."
    });
  }

  // 1. Strict email format check (also block disposable domains on signup)
  const formatCheck = validateEmailFormat(email, { checkDisposable: action === "signup" });
  if (!formatCheck.ok) {
    return res.status(400).json({
      ok: false,
      error: formatCheck.code,
      message: formatCheck.message
    });
  }

  // Per-email rate limit
  if (!checkRateLimit(`email:${action}:${email}`, EMAIL_MAX_REQUESTS)) {
    return res.status(429).json({
      ok: false,
      error: "RATE_LIMITED",
      message: "Bu e-posta adresi için çok fazla deneme yapıldı. Lütfen bir dakika bekleyip tekrar deneyin."
    });
  }

  // --------------------------------------------------------------------------
  // ACTION: RESET PASSWORD (Direct Admin API update, no email sent)
  // --------------------------------------------------------------------------
  if (action === "reset_password") {
    const newPassword = String((body && body.newPassword) || "");
    if (newPassword.length < 6) {
      return res.status(400).json({
        ok: false,
        error: "WEAK_PASSWORD",
        message: "Yeni şifreniz en az 6 karakterden oluşmalıdır."
      });
    }

    try {
      res.setHeader("Cache-Control", "no-store");

      const existingUser = await findSupabaseUserByEmail(supabaseUrl, serviceRoleKey, email);
      if (!existingUser || !existingUser.id) {
        return res.status(404).json({
          ok: false,
          error: "USER_NOT_FOUND",
          message: "Bu e-posta adresiyle kayıtlı bir hesap bulunamadı."
        });
      }

      const updateRes = await updateSupabaseUserPassword(supabaseUrl, serviceRoleKey, existingUser.id, newPassword);
      if (!updateRes.ok) {
        return res.status(502).json({
          ok: false,
          error: "SUPABASE_PASSWORD_UPDATE_FAILED",
          message: "Şifre güncellenirken bir sunucu hatası oluştu. Lütfen tekrar deneyin."
        });
      }

      return res.status(200).json({
        ok: true,
        action: "reset_password",
        message: "Şifreniz başarıyla güncellendi!"
      });
    } catch (err) {
      const isTimeout = err && err.name === "AbortError";
      return res.status(isTimeout ? 504 : 502).json({
        ok: false,
        error: isTimeout ? "UPSTREAM_TIMEOUT" : "INTERNAL_ERROR",
        message: isTimeout
          ? "Sunucu yanıt vermedi (zaman aşımı). Lütfen tekrar deneyin."
          : "Sunucuyla iletişim kurulurken bir hata oluştu. Lütfen tekrar deneyin."
      });
    }
  }

  const password = String((body && body.password) || "");
  const fullName = String((body && body.fullName) || "").trim().slice(0, 80);

  if (password.length < 6) {
    return res.status(400).json({
      ok: false,
      error: "WEAK_PASSWORD",
      message: "Şifreniz en az 6 karakterden oluşmalıdır."
    });
  }

  try {
    res.setHeader("Cache-Control", "no-store");

    // 2. Verify domain DNS MX records
    const mxCheck = await verifyDomainMx(formatCheck.domain);
    if (!mxCheck.ok) {
      return res.status(400).json({
        ok: false,
        error: mxCheck.code,
        message: mxCheck.message
      });
    }

    // 3. Create immediately confirmed user via Supabase Admin API (no email sent)
    const createRes = await createConfirmedSupabaseUser(supabaseUrl, serviceRoleKey, {
      email,
      password,
      fullName
    });

    if (!createRes.ok) {
      const lower = `${createRes.error} ${createRes.code}`.toLowerCase();
      if (
        createRes.status === 422 ||
        lower.includes("already") ||
        lower.includes("exists") ||
        lower.includes("email_exists") ||
        lower.includes("registered")
      ) {
        return res.status(409).json({
          ok: false,
          error: "USER_ALREADY_EXISTS",
          message: "Bu e-posta adresi ile zaten kayıtlı bir hesap var. Lütfen giriş yapınız."
        });
      }
      return res.status(502).json({
        ok: false,
        error: "SUPABASE_SIGNUP_FAILED",
        message: "Hesap oluşturulurken bir sunucu hatası oluştu. Lütfen tekrar deneyin."
      });
    }

    const createdUser = createRes.user || {};
    return res.status(200).json({
      ok: true,
      action: "signup",
      user: {
        id: createdUser.id || null,
        email: createdUser.email || email,
        email_confirmed_at: createdUser.email_confirmed_at || new Date().toISOString()
      },
      message: "Hesabınız başarıyla oluşturuldu! Giriş yapılıyor..."
    });
  } catch (err) {
    const isTimeout = err && err.name === "AbortError";
    return res.status(isTimeout ? 504 : 502).json({
      ok: false,
      error: isTimeout ? "UPSTREAM_TIMEOUT" : "INTERNAL_ERROR",
      message: isTimeout
        ? "Sunucu yanıt vermedi (zaman aşımı). Lütfen tekrar deneyin."
        : "Sunucuyla iletişim kurulurken bir hata oluştu. Lütfen tekrar deneyin."
    });
  }
};

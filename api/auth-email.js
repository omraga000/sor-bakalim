// Serverless Custom Auth Email Sender for Sor Bakalım (Vercel / Node.js)
// Generates official Supabase Auth links server-side (using SUPABASE_SERVICE_ROLE_KEY)
// and delivers branded Turkish HTML emails via Custom SMTP (e.g. Outlook SMTP) when
// SMTP_USER + SMTP_PASS (or OUTLOOK_USER + OUTLOOK_PASS) are set, with Gmail SMTP
// (GMAIL_USER + GMAIL_APP_PASSWORD) and Resend (RESEND_API_KEY) as fallbacks.
// Never expose SUPABASE_SERVICE_ROLE_KEY, SMTP_PASS, OUTLOOK_PASS, GMAIL_APP_PASSWORD, or RESEND_API_KEY in client code.

const nodemailer = require("nodemailer");

const DEFAULT_APP_URL = "https://sor-bakalim-weld.vercel.app";
const FETCH_TIMEOUT_MS = 10000;

// Sliding-window in-memory rate limits (per serverless instance)
const RATE_WINDOW_MS = 60 * 1000;
const IP_MAX_REQUESTS = 10;
const EMAIL_MAX_REQUESTS = 4;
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

function sanitizeRedirectUrl(rawUrl, fallbackPath, req) {
  const appBase = String(process.env.APP_URL || DEFAULT_APP_URL).trim().replace(/\/+$/, "");
  const fallback = `${appBase}/${fallbackPath.replace(/^\/+/, "")}`;
  if (!rawUrl || typeof rawUrl !== "string") return fallback;

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch (_) {
    return fallback;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return fallback;
  }

  const allowedOrigins = String(process.env.ALLOWED_ORIGINS || DEFAULT_APP_URL)
    .split(",")
    .map(s => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  const host = req.headers && typeof req.headers.host === "string" ? req.headers.host.trim().toLowerCase() : "";
  const isAllowed =
    allowedOrigins.includes(parsed.origin) ||
    parsed.origin === appBase ||
    (host && parsed.host.toLowerCase() === host) ||
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1";

  return isAllowed ? parsed.href : fallback;
}

function isValidEmail(email) {
  return /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(email);
}

function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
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

function buildEmailHtml({ badge, heading, greeting, bodyLines, ctaLabel, ctaUrl, footerNote }) {
  const safeBadge = escapeHtml(badge);
  const safeHeading = escapeHtml(heading);
  const safeGreeting = escapeHtml(greeting);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeCtaUrl = escapeHtml(ctaUrl);
  const safeFooterNote = escapeHtml(footerNote);
  const bodyHtml = bodyLines
    .map(line => `<p style="margin:0 0 14px;color:#d1d5db;font-size:15px;line-height:1.6;">${escapeHtml(line)}</p>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${safeHeading} · Sor Bakalım</title>
</head>
<body style="margin:0;padding:0;background-color:#0b1120;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#0b1120;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#111827;border:1px solid #1f2937;border-radius:16px;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,0.45);">
          <tr>
            <td style="background:linear-gradient(135deg,#f97316 0%,#ea580c 100%);padding:24px 28px;text-align:center;">
              <div style="font-size:24px;font-weight:900;letter-spacing:-0.02em;color:#ffffff;">Sor Bakalım</div>
              <div style="margin-top:6px;font-size:13px;font-weight:600;color:#ffedd5;">İki Takımlı Bilgi Yarışması</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px 28px;">
              <div style="display:inline-block;padding:6px 12px;border-radius:9999px;background-color:rgba(249,115,22,0.16);border:1px solid rgba(249,115,22,0.4);color:#fb923c;font-size:12px;font-weight:700;margin-bottom:16px;">
                ${safeBadge}
              </div>
              <h1 style="margin:0 0 14px;color:#ffffff;font-size:22px;line-height:1.3;font-weight:800;">
                ${safeHeading}
              </h1>
              <p style="margin:0 0 14px;color:#f3f4f6;font-size:15px;line-height:1.6;font-weight:600;">
                ${safeGreeting}
              </p>
              ${bodyHtml}
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0 22px;">
                <tr>
                  <td align="center" style="border-radius:12px;background-color:#f97316;">
                    <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:800;color:#ffffff;text-decoration:none;border-radius:12px;background-color:#f97316;">
                      ${safeCtaLabel}
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px;color:#9ca3af;font-size:12px;line-height:1.5;">
                Düğme çalışmıyorsa aşağıdaki bağlantıyı tarayıcınıza yapıştırabilirsiniz:
              </p>
              <p style="margin:0 0 18px;word-break:break-all;font-size:12px;line-height:1.5;">
                <a href="${safeCtaUrl}" style="color:#fb923c;text-decoration:underline;">${safeCtaUrl}</a>
              </p>
              <hr style="border:none;border-top:1px solid #1f2937;margin:20px 0 16px;">
              <p style="margin:0;color:#9ca3af;font-size:12px;line-height:1.55;">
                ${safeFooterNote}
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#0f172a;padding:16px 28px;text-align:center;border-top:1px solid #1f2937;">
              <p style="margin:0;color:#6b7280;font-size:12px;">
                © Sor Bakalım · <a href="${escapeHtml(DEFAULT_APP_URL)}" style="color:#f97316;text-decoration:none;">sor-bakalim-weld.vercel.app</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function generateSupabaseLink(supabaseUrl, serviceRoleKey, payload) {
  const resp = await fetchWithTimeout(
    `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/admin/generate_link`,
    {
      method: "POST",
      headers: {
        "apikey": serviceRoleKey,
        "Authorization": `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    }
  );

  let data = null;
  try {
    data = await resp.json();
  } catch (_) {}

  if (!resp.ok) {
    const errMsg = (data && (data.msg || data.message || data.error_description || data.error)) || "Supabase link error";
    const errCode = (data && (data.error_code || data.code)) || "";
    return { ok: false, status: resp.status, error: String(errMsg), code: String(errCode) };
  }

  const actionLink =
    (data && data.action_link) ||
    (data && data.properties && data.properties.action_link) ||
    "";

  return { ok: true, data, actionLink };
}

async function findSupabaseUserByEmail(supabaseUrl, serviceRoleKey, email) {
  const resp = await fetchWithTimeout(
    `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/admin/users?page=1&per_page=50&filter=${encodeURIComponent(email)}`,
    {
      method: "GET",
      headers: {
        "apikey": serviceRoleKey,
        "Authorization": `Bearer ${serviceRoleKey}`
      }
    }
  );
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => null);
  const users = Array.isArray(data && data.users) ? data.users : (Array.isArray(data) ? data : []);
  const target = email.toLowerCase();
  return users.find(u => u && typeof u.email === "string" && u.email.toLowerCase() === target) || null;
}

async function sendViaCustomSmtp({ smtpHost, smtpPort, smtpUser, smtpPass, to, subject, html, text }) {
  const host = (smtpHost || "smtp-mail.outlook.com").trim();
  const parsedPort = Number(smtpPort || 587);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: false,
    auth: {
      user: smtpUser,
      pass: smtpPass
    },
    connectionTimeout: FETCH_TIMEOUT_MS,
    greetingTimeout: FETCH_TIMEOUT_MS,
    socketTimeout: FETCH_TIMEOUT_MS
  });

  let timeoutId;
  try {
    const info = await Promise.race([
      transporter.sendMail({
        from: "Sor Bakalım <" + smtpUser + ">",
        to,
        subject,
        html,
        text
      }),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          const timeoutErr = new Error("SMTP timeout");
          timeoutErr.name = "AbortError";
          reject(timeoutErr);
        }, FETCH_TIMEOUT_MS);
      })
    ]);
    return { ok: true, provider: "smtp", id: info && info.messageId ? info.messageId : null };
  } catch (err) {
    return {
      ok: false,
      provider: "smtp",
      isTimeout: Boolean(err && err.name === "AbortError"),
      error: (err && err.message) || "Custom SMTP delivery failed"
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    try {
      if (typeof transporter.close === "function") transporter.close();
    } catch (_) {}
  }
}

async function sendViaGmailSmtp({ gmailUser, gmailAppPassword, to, subject, html, text }) {
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: gmailUser,
      pass: gmailAppPassword
    },
    connectionTimeout: FETCH_TIMEOUT_MS,
    greetingTimeout: FETCH_TIMEOUT_MS,
    socketTimeout: FETCH_TIMEOUT_MS
  });

  let timeoutId;
  try {
    const info = await Promise.race([
      transporter.sendMail({
        from: "Sor Bakalım <" + gmailUser + ">",
        to,
        subject,
        html,
        text
      }),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          const timeoutErr = new Error("SMTP timeout");
          timeoutErr.name = "AbortError";
          reject(timeoutErr);
        }, FETCH_TIMEOUT_MS);
      })
    ]);
    return { ok: true, provider: "gmail", id: info && info.messageId ? info.messageId : null };
  } catch (err) {
    return {
      ok: false,
      provider: "gmail",
      isTimeout: Boolean(err && err.name === "AbortError"),
      error: (err && err.message) || "Gmail SMTP delivery failed"
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    try {
      if (typeof transporter.close === "function") transporter.close();
    } catch (_) {}
  }
}

async function sendViaResend({ apiKey, from, to, subject, html, text }) {
  const resp = await fetchWithTimeout("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text
    })
  });

  let data = null;
  try {
    data = await resp.json();
  } catch (_) {}

  if (!resp.ok) {
    const msg = (data && (data.message || data.name || data.error)) || `Resend HTTP ${resp.status}`;
    return { ok: false, provider: "resend", status: resp.status, error: String(msg) };
  }

  return { ok: true, provider: "resend", id: data && data.id ? data.id : null };
}

async function deliverAuthEmail({
  smtpHost,
  smtpPort,
  smtpUser,
  smtpPass,
  gmailUser,
  gmailAppPassword,
  resendApiKey,
  mailFrom,
  to,
  subject,
  html,
  text
}) {
  if (smtpUser && smtpPass) {
    return await sendViaCustomSmtp({ smtpHost, smtpPort, smtpUser, smtpPass, to, subject, html, text });
  }
  if (gmailUser && gmailAppPassword) {
    return await sendViaGmailSmtp({ gmailUser, gmailAppPassword, to, subject, html, text });
  }
  return await sendViaResend({ apiKey: resendApiKey, from: mailFrom, to, subject, html, text });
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

  // Check server configuration (never expose secrets)
  const supabaseUrl = (process.env.SUPABASE_URL || "https://fzxrqvobatablbtssggo.supabase.co").trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const smtpHost = (process.env.SMTP_HOST || "smtp-mail.outlook.com").trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = (process.env.SMTP_USER || process.env.OUTLOOK_USER || "").trim();
  const smtpPass = (process.env.SMTP_PASS || process.env.OUTLOOK_PASS || "").trim();
  const gmailUser = (process.env.GMAIL_USER || "").trim();
  const gmailAppPassword = (process.env.GMAIL_APP_PASSWORD || "").trim();
  const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
  const mailFrom = (process.env.MAIL_FROM || "").trim();

  const hasCustomSmtp = Boolean(smtpUser && smtpPass);
  const hasGmail = Boolean(gmailUser && gmailAppPassword);
  const hasResend = Boolean(resendApiKey && mailFrom);

  if (!serviceRoleKey || (!hasCustomSmtp && !hasGmail && !hasResend)) {
    return res.status(503).json({
      ok: false,
      error: "AUTH_EMAIL_NOT_CONFIGURED",
      fallback: true,
      message: "Özel e-posta servisi henüz yapılandırılmamış."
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

  const action = String((body && body.action) || "").trim().toLowerCase();
  const email = String((body && body.email) || "").trim().toLowerCase();

  if (!["signup", "resend_signup", "recovery"].includes(action)) {
    return res.status(400).json({
      ok: false,
      error: "INVALID_ACTION",
      message: "Geçersiz işlem türü."
    });
  }

  if (!email || !isValidEmail(email)) {
    return res.status(400).json({
      ok: false,
      error: "INVALID_EMAIL",
      message: "Lütfen geçerli bir e-posta adresi girin."
    });
  }

  // Per-email rate limit
  if (!checkRateLimit(`email:${action}:${email}`, EMAIL_MAX_REQUESTS)) {
    return res.status(429).json({
      ok: false,
      error: "RATE_LIMITED",
      message: "Bu e-posta adresi için çok fazla istek gönderildi. Lütfen birkaç dakika bekleyip tekrar deneyin."
    });
  }

  try {
    res.setHeader("Cache-Control", "no-store");

    // ------------------------------------------------------------------------
    // 1. SIGN-UP + CONFIRMATION EMAIL
    // ------------------------------------------------------------------------
    if (action === "signup") {
      const password = String((body && body.password) || "");
      const fullName = String((body && body.fullName) || "").trim().slice(0, 80);

      if (password.length < 6) {
        return res.status(400).json({
          ok: false,
          error: "WEAK_PASSWORD",
          message: "Şifreniz en az 6 karakterden oluşmalıdır."
        });
      }

      const redirectTo = sanitizeRedirectUrl(body && body.redirectTo, "giris.html?verified=1", req);
      const linkRes = await generateSupabaseLink(supabaseUrl, serviceRoleKey, {
        type: "signup",
        email,
        password,
        data: fullName ? { full_name: fullName } : {},
        redirect_to: redirectTo
      });

      if (!linkRes.ok) {
        const lower = `${linkRes.error} ${linkRes.code}`.toLowerCase();
        if (lower.includes("already") || lower.includes("exists") || lower.includes("email_exists")) {
          return res.status(409).json({
            ok: false,
            error: "USER_ALREADY_EXISTS",
            message: "Bu e-posta adresi ile zaten kayıtlı bir hesap var. Lütfen giriş yapınız."
          });
        }
        return res.status(502).json({
          ok: false,
          error: "SUPABASE_LINK_FAILED",
          message: "Hesap oluşturulurken bir sunucu hatası oluştu. Lütfen tekrar deneyin."
        });
      }

      if (!linkRes.actionLink) {
        return res.status(502).json({
          ok: false,
          error: "MISSING_ACTION_LINK",
          message: "Doğrulama bağlantısı oluşturulamadı. Lütfen tekrar deneyin."
        });
      }

      const greetingName = fullName ? `Merhaba ${fullName},` : "Merhaba,";
      const html = buildEmailHtml({
        badge: "🎉 Hoş Geldin · Hesap Doğrulama",
        heading: "E-posta Adresini Doğrula",
        greeting: greetingName,
        bodyLines: [
          "Sor Bakalım'a katıldığın için teşekkürler! Hesabını aktifleştirmek ve iki takımlı bilgi yarışmasına başlamak için aşağıdaki düğmeye tıkla.",
          "Doğrulama tamamlandığında doğrudan giriş sayfasına yönlendirileceksin."
        ],
        ctaLabel: "E-postamı Doğrula",
        ctaUrl: linkRes.actionLink,
        footerNote: "Bu hesap oluşturma talebini sen yapmadıysan bu e-postayı güvenle yok sayabilirsin."
      });

      const mailRes = await deliverAuthEmail({
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPass,
        gmailUser,
        gmailAppPassword,
        resendApiKey,
        mailFrom,
        to: email,
        subject: "Sor Bakalım · E-posta Adresini Doğrula",
        html,
        text: `${greetingName}\n\nSor Bakalım hesabını doğrulamak için bu bağlantıya tıkla:\n${linkRes.actionLink}\n\nBu işlemi sen yapmadıysan bu e-postayı yok sayabilirsin.`
      });

      if (!mailRes.ok) {
        return res.status(mailRes.isTimeout ? 504 : 502).json({
          ok: false,
          error: mailRes.isTimeout ? "EMAIL_TIMEOUT" : "EMAIL_SEND_FAILED",
          message: "Hesabınız oluşturuldu ancak doğrulama e-postası gönderilemedi. Lütfen 'Tekrar Gönder' düğmesini kullanın."
        });
      }

      return res.status(200).json({
        ok: true,
        action: "signup",
        user: {
          id: linkRes.data && linkRes.data.id ? linkRes.data.id : null,
          email
        },
        message: "Kayıt başarılı! Lütfen e-posta adresinize gönderilen doğrulama bağlantısına tıklayın ve ardından giriş yapın."
      });
    }

    // ------------------------------------------------------------------------
    // 2. RESEND SIGN-UP CONFIRMATION EMAIL
    // ------------------------------------------------------------------------
    if (action === "resend_signup") {
      const existingUser = await findSupabaseUserByEmail(supabaseUrl, serviceRoleKey, email);
      if (!existingUser) {
        return res.status(200).json({
          ok: true,
          action: "resend_signup",
          message: "Eğer bu e-posta adresiyle doğrulanmamış bir hesap varsa doğrulama bağlantısı tekrar gönderildi."
        });
      }

      if (existingUser.email_confirmed_at) {
        return res.status(200).json({
          ok: true,
          action: "resend_signup",
          alreadyConfirmed: true,
          message: "E-posta adresiniz zaten doğrulanmış! Doğrudan giriş yapabilirsiniz."
        });
      }

      const redirectTo = sanitizeRedirectUrl(body && body.redirectTo, "giris.html?verified=1", req);
      const linkRes = await generateSupabaseLink(supabaseUrl, serviceRoleKey, {
        type: "magiclink",
        email,
        redirect_to: redirectTo
      });

      if (!linkRes.ok || !linkRes.actionLink) {
        return res.status(502).json({
          ok: false,
          error: "SUPABASE_LINK_FAILED",
          message: "Doğrulama bağlantısı oluşturulamadı. Lütfen biraz bekleyip tekrar deneyin."
        });
      }

      const fullName =
        (existingUser.user_metadata && existingUser.user_metadata.full_name) || "";
      const greetingName = fullName ? `Merhaba ${fullName},` : "Merhaba,";

      const html = buildEmailHtml({
        badge: "📧 Hesap Doğrulama",
        heading: "E-posta Doğrulama Bağlantın Hazır",
        greeting: greetingName,
        bodyLines: [
          "Sor Bakalım hesabını aktifleştirmek için yeni doğrulama bağlantını aşağıda bulabilirsin.",
          "Bağlantıya tıkladıktan sonra giriş ekranından hesabına hemen ulaşabilirsin."
        ],
        ctaLabel: "E-postamı Doğrula",
        ctaUrl: linkRes.actionLink,
        footerNote: "Bu talebi sen oluşturmadıysan bu e-postayı güvenle silebilirsin."
      });

      const mailRes = await deliverAuthEmail({
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPass,
        gmailUser,
        gmailAppPassword,
        resendApiKey,
        mailFrom,
        to: email,
        subject: "Sor Bakalım · Doğrulama Bağlantısı",
        html,
        text: `${greetingName}\n\nSor Bakalım hesabını doğrulamak için bu bağlantıya tıkla:\n${linkRes.actionLink}`
      });

      if (!mailRes.ok) {
        return res.status(mailRes.isTimeout ? 504 : 502).json({
          ok: false,
          error: mailRes.isTimeout ? "EMAIL_TIMEOUT" : "EMAIL_SEND_FAILED",
          message: "Doğrulama e-postası gönderilemedi. Lütfen biraz bekleyip tekrar deneyin."
        });
      }

      return res.status(200).json({
        ok: true,
        action: "resend_signup",
        message: `Doğrulama e-postası ${email} adresine tekrar gönderildi. Gelen kutunuzu ve spam klasörünü kontrol edin.`
      });
    }

    // ------------------------------------------------------------------------
    // 3. PASSWORD RESET (ŞİFREMİ UNUTTUM)
    // ------------------------------------------------------------------------
    if (action === "recovery") {
      const redirectTo = sanitizeRedirectUrl(body && body.redirectTo, "sifre-sifirla.html", req);
      const linkRes = await generateSupabaseLink(supabaseUrl, serviceRoleKey, {
        type: "recovery",
        email,
        redirect_to: redirectTo
      });

      if (!linkRes.ok) {
        const lower = `${linkRes.error} ${linkRes.code}`.toLowerCase();
        // Prevent account enumeration when email does not exist
        if (linkRes.status === 404 || lower.includes("not found") || lower.includes("no user")) {
          return res.status(200).json({
            ok: true,
            action: "recovery",
            message: "Şifre sıfırlama bağlantısı e-posta adresinize gönderildi. Lütfen gelen kutunuzu ve spam klasörünü kontrol edin."
          });
        }
        return res.status(502).json({
          ok: false,
          error: "SUPABASE_LINK_FAILED",
          message: "Şifre sıfırlama bağlantısı oluşturulamadı. Lütfen daha sonra tekrar deneyin."
        });
      }

      if (!linkRes.actionLink) {
        return res.status(502).json({
          ok: false,
          error: "MISSING_ACTION_LINK",
          message: "Şifre sıfırlama bağlantısı oluşturulamadı. Lütfen tekrar deneyin."
        });
      }

      const html = buildEmailHtml({
        badge: "🔑 Şifre Sıfırlama",
        heading: "Yeni Şifreni Belirle",
        greeting: "Merhaba,",
        bodyLines: [
          "Sor Bakalım hesabın için bir şifre sıfırlama talebi aldık.",
          "Yeni şifreni hemen belirlemek için aşağıdaki düğmeye tıklayabilirsin. Güvenliğin için bu bağlantı sınırlı süre geçerlidir."
        ],
        ctaLabel: "Şifremi Sıfırla",
        ctaUrl: linkRes.actionLink,
        footerNote: "Eğer şifre sıfırlama talebini sen yapmadıysan hesabın güvendedir; bu e-postayı güvenle yok sayabilirsin."
      });

      const mailRes = await deliverAuthEmail({
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPass,
        gmailUser,
        gmailAppPassword,
        resendApiKey,
        mailFrom,
        to: email,
        subject: "Sor Bakalım · Şifre Sıfırlama Bağlantısı",
        html,
        text: `Merhaba,\n\nSor Bakalım şifreni sıfırlamak için aşağıdaki bağlantıya tıkla:\n${linkRes.actionLink}\n\nBu talebi sen yapmadıysan bu e-postayı yok sayabilirsin.`
      });

      if (!mailRes.ok) {
        return res.status(mailRes.isTimeout ? 504 : 502).json({
          ok: false,
          error: mailRes.isTimeout ? "EMAIL_TIMEOUT" : "EMAIL_SEND_FAILED",
          message: "Şifre sıfırlama e-postası gönderilemedi. Lütfen daha sonra tekrar deneyin."
        });
      }

      return res.status(200).json({
        ok: true,
        action: "recovery",
        message: "Şifre sıfırlama bağlantısı e-posta adresinize gönderildi. Lütfen gelen kutunuzu ve spam klasörünü kontrol edin."
      });
    }
  } catch (err) {
    const isTimeout = err && err.name === "AbortError";
    return res.status(isTimeout ? 504 : 502).json({
      ok: false,
      error: isTimeout ? "UPSTREAM_TIMEOUT" : "INTERNAL_ERROR",
      message: isTimeout
        ? "E-posta sunucusu zaman aşımına uğradı. Lütfen tekrar deneyin."
        : "Sunucuyla iletişim kurulurken bir hata oluştu. Lütfen tekrar deneyin."
    });
  }
};

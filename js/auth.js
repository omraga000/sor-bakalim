/**
 * Sor Bakalım - Supabase Frontend Authentication & Shared Navbar Profile Module
 * Safe Auth Client - No plain-text passwords stored or logged.
 */
(function () {
  'use strict';

  const SUPABASE_URL = "https://fzxrqvobatablbtssggo.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_orCsNwYborsnhOhixAez_Q_H_Aw73tM";
  const ADMIN_EMAIL = "sorbakalim.iletisim@outlook.com";

  let supabaseClient = null;

  // Initialize or get the Supabase Client safely
  function getClient() {
    if (supabaseClient) return supabaseClient;
    if (window.supabaseClient) {
      supabaseClient = window.supabaseClient;
      return supabaseClient;
    }
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      try {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        });
        window.supabaseClient = supabaseClient;
      } catch (err) {
        console.error("Supabase istemcisi oluşturulurken hata:", err);
      }
    } else {
      console.warn("Supabase SDK henüz yüklenmedi veya tanımlanmadı.");
    }
    return supabaseClient;
  }

  // Helper to format ISO date to readable Turkish date
  function formatTurkishDate(isoString) {
    if (!isoString) return "Yeni Üye";
    try {
      const d = new Date(isoString);
      return new Intl.DateTimeFormat("tr-TR", {
        day: "numeric",
        month: "long",
        year: "numeric"
      }).format(d);
    } catch (_) {
      return "Bilinmiyor";
    }
  }

  // Generate 2-character initials from full name or email
  function getInitials(name, email) {
    if (name && typeof name === 'string' && name.trim()) {
      const parts = name.trim().split(/\s+/);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }
      return parts[0].slice(0, 2).toUpperCase();
    }
    if (email && typeof email === 'string') {
      return email.slice(0, 2).toUpperCase();
    }
    return "SB";
  }

  // Safe HTML string escape
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Interactive Toast notification helper (matches index.html style)
  function showToast(message, type = "info") {
    let container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    let icon = "ℹ️";
    if (type === "warning") icon = "⚠️";
    if (type === "error") icon = "❌";
    if (type === "success") icon = "✅";

    toast.innerHTML = `<span style="font-size:1.15rem; flex-shrink:0;">${icon}</span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add("toast-hiding");
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 250);
    }, 3800);
  }

  // Update Dynamic Navbar across all pages
  function updateNavbars(user) {
    const containers = document.querySelectorAll(".auth, #navAuth, #adminAuthNav, #gameAuthNav");
    if (!containers.length) return;

    const currentPath = (window.location.pathname || '').toLowerCase();
    const isGiris = currentPath.includes("giris.html");
    const isKayit = currentPath.includes("kayit.html");

    containers.forEach((container, index) => {
      if (!user) {
        // User is LOGGED OUT
        container.classList.remove("is-logged-in");
        container.innerHTML = `
          <a href="giris.html" class="${isGiris ? 'on' : ''}" title="Hesabına Giriş Yap">Giriş Yap</a>
          <span class="sep"></span>
          <a href="kayit.html" class="${isKayit ? 'on' : ''}" title="Yeni Hesap Oluştur">Hesap Oluştur</a>
        `;
      } else {
        // User is LOGGED IN
        container.classList.add("is-logged-in");
        const fullName = (user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)) || user.email.split("@")[0];
        const email = user.email || "";
        const isAdmin = Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
        const initials = getInitials(fullName, email);
        const joinDate = formatTurkishDate(user.created_at);
        const uniqueId = `profileMenu_${index}_${Math.random().toString(36).substr(2, 4)}`;

        container.innerHTML = `
          <div class="user-profile-menu" id="${uniqueId}">
            <button type="button" class="user-avatar-btn" aria-label="Kullanıcı Profili: ${escapeHtml(fullName)}" aria-expanded="false" title="${escapeHtml(fullName)} (${escapeHtml(email)})">
              <span class="avatar-initials">${escapeHtml(initials)}</span>
            </button>
            <div class="user-dropdown-card" style="display: none;" role="menu">
              <div class="dropdown-header">
                <div class="dropdown-avatar-circle">${escapeHtml(initials)}</div>
                <div class="dropdown-user-details">
                  <div class="dropdown-user-name" title="${escapeHtml(fullName)}">${escapeHtml(fullName)}</div>
                  <div class="dropdown-user-email" title="${escapeHtml(email)}">${escapeHtml(email)}</div>
                  <span class="dropdown-status-badge">${isAdmin ? "🛡️ Admin" : "🎮 Oyuncu"}</span>
                </div>
              </div>
              <div class="dropdown-meta">
                <span class="meta-label">Kayıt Tarihi:</span>
                <span class="meta-val">${joinDate}</span>
              </div>
              <div class="dropdown-divider"></div>
              <div class="dropdown-actions">
                <a href="index.html#oyun" class="dropdown-item-link" title="Yeni Bilgi Yarışması Başlat">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                  <span>Oyun Başlat</span>
                </a>
                <a href="oyunlarim.html" class="dropdown-item-link" title="Kayıtlı ve Geçmiş Oyunlarım">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                  <span>Oyunlarım</span>
                </a>
                <a href="ayarlar.html" class="dropdown-item-link" title="Hesap Bilgileri ve Şifre Ayarları">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
                  <span>Hesabım &amp; Ayarlar</span>
                </a>
                <a href="iletisim.html" class="dropdown-item-link" title="Geri Bildirim &amp; İletişim">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
                  <span>İletişim &amp; Destek</span>
                </a>
                ${isAdmin ? `
                <a href="admin.html" class="dropdown-item-link" title="Yönetim Panelini Aç">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
                  <span>Admin Paneli</span>
                </a>
                ` : ''}
                <button type="button" class="dropdown-logout-btn" data-action="logout" title="Oturumu Güvenli Şekilde Sonlandır">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
                  <span>Çıkış Yap</span>
                </button>
              </div>
            </div>
          </div>
        `;

        // Bind dropdown events
        const menuEl = container.querySelector(".user-profile-menu");
        const btn = menuEl.querySelector(".user-avatar-btn");
        const card = menuEl.querySelector(".user-dropdown-card");
        const logoutBtn = menuEl.querySelector('[data-action="logout"]');

        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const isClosed = card.style.display === "none";
          // Close all open menus first
          document.querySelectorAll(".user-dropdown-card").forEach(c => { c.style.display = "none"; });
          document.querySelectorAll(".user-avatar-btn").forEach(b => { b.setAttribute("aria-expanded", "false"); });

          if (isClosed) {
            card.style.display = "block";
            btn.setAttribute("aria-expanded", "true");
          }
        });

        if (logoutBtn) {
          logoutBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            logoutBtn.disabled = true;
            logoutBtn.innerHTML = `<span>Çıkış Yapılıyor...</span>`;
            await window.SorBakalimAuth.signOut();
            showToast("Başarıyla çıkış yapıldı.", "info");
          });
        }
      }
    });
  }

  // Close dropdown on outside click or escape key
  window.addEventListener("click", (e) => {
    if (!e.target.closest(".user-profile-menu")) {
      document.querySelectorAll(".user-dropdown-card").forEach(c => {
        c.style.display = "none";
      });
      document.querySelectorAll(".user-avatar-btn").forEach(b => {
        b.setAttribute("aria-expanded", "false");
      });
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".user-dropdown-card").forEach(c => {
        c.style.display = "none";
      });
      document.querySelectorAll(".user-avatar-btn").forEach(b => {
        b.setAttribute("aria-expanded", "false");
      });
    }
  });

  // Timeout guard so auth/email requests never hang the UI
  function withTimeout(promise, ms = 15000, timeoutMsg = "İstek zaman aşımına uğradı. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.") {
    let timerId = null;
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        const err = new Error(timeoutMsg);
        err.code = "REQUEST_TIMEOUT";
        err.isTurkish = true;
        reject(err);
      }, ms);
    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
      if (timerId) clearTimeout(timerId);
    });
  }

  // Server-side Instant Signup & Email Validation API (/api/auth-email)
  async function callAuthSignupApi(payload) {
    if (typeof fetch !== "function") {
      return { ok: false, fallback: true };
    }
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timerId = null;
    try {
      if (controller) {
        timerId = setTimeout(() => {
          try { controller.abort(); } catch (_) {}
        }, 15000);
      }

      const resp = await fetch("/api/auth-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      });

      const contentType = (resp.headers && resp.headers.get("content-type")) || "";
      if (!contentType.includes("application/json")) {
        // Local static server without /api/auth-email route
        return { ok: false, fallback: true };
      }

      const data = await resp.json().catch(() => null);
      if (!data) {
        return { ok: false, fallback: resp.status === 404 || resp.status === 503 };
      }

      if (resp.ok && data.ok) {
        return { ok: true, data };
      }

      if (resp.status === 404 || (resp.status === 503 && data.fallback)) {
        return { ok: false, fallback: true };
      }

      return {
        ok: false,
        fallback: false,
        status: resp.status,
        error: data.error || "API_ERROR",
        message: data.message || "İşlem tamamlanamadı. Lütfen tekrar deneyin."
      };
    } catch (err) {
      if (err && err.name === "AbortError") {
        return {
          ok: false,
          fallback: false,
          status: 504,
          error: "REQUEST_TIMEOUT",
          message: "Sunucu yanıt vermedi (zaman aşımı). Lütfen tekrar deneyin."
        };
      }
      return { ok: false, fallback: true };
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  // Global Auth Helper API
  window.SorBakalimAuth = {
    getClient: getClient,

    getSession: async function () {
      const client = getClient();
      if (!client) return null;
      try {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        return data.session;
      } catch (err) {
        console.warn("Session alma hatası:", err);
        return null;
      }
    },

    getUser: async function () {
      const client = getClient();
      if (!client) return null;
      try {
        const { data: { user } } = await client.auth.getUser();
        return user;
      } catch (_) {
        return null;
      }
    },

    signUp: async function (email, password, fullName) {
      const client = getClient();
      if (!client) throw new Error("Supabase bağlantısı kurulamadı.");

      // 1. Validate email (syntax + disposable block + DNS MX) & create confirmed user via /api/auth-email
      const apiRes = await callAuthSignupApi({
        action: "signup",
        email: email,
        password: password,
        fullName: fullName
      });

      if (apiRes.ok) {
        // Account is created with email_confirm: true — log in immediately
        const signInRes = await withTimeout(
          client.auth.signInWithPassword({
            email: email,
            password: password
          }),
          15000
        );

        if (signInRes && signInRes.error) {
          return {
            data: { user: (apiRes.data && apiRes.data.user) || { email: email }, session: null },
            error: {
              message: "Hesabınız oluşturuldu ancak otomatik giriş yapılamadı. Lütfen giriş sayfasından oturum açın.",
              code: "AUTO_LOGIN_FAILED",
              isTurkish: true
            }
          };
        }

        return {
          data: signInRes.data,
          error: null,
          message: apiRes.data && apiRes.data.message
        };
      }

      if (!apiRes.fallback) {
        return {
          data: null,
          error: {
            message: apiRes.message,
            code: apiRes.error,
            status: apiRes.status,
            isTurkish: true
          }
        };
      }

      // 2. Fallback to direct Supabase Auth if /api/auth-email is unavailable (e.g. local static preview)
      const signUpRes = await withTimeout(
        client.auth.signUp({
          email: email,
          password: password,
          options: {
            data: {
              full_name: fullName
            }
          }
        }),
        15000
      );

      if (signUpRes && !signUpRes.error && signUpRes.data && !signUpRes.data.session) {
        const directLogin = await withTimeout(
          client.auth.signInWithPassword({
            email: email,
            password: password
          }),
          15000
        ).catch(() => null);
        if (directLogin && directLogin.data && directLogin.data.session) {
          return directLogin;
        }
      }

      return signUpRes;
    },

    resetPasswordDirect: async function (email, newPassword) {
      const apiRes = await callAuthSignupApi({
        action: "reset_password",
        email: email,
        newPassword: newPassword
      });

      if (apiRes.ok) {
        return {
          data: apiRes.data,
          error: null,
          message: (apiRes.data && apiRes.data.message) || "Şifreniz başarıyla güncellendi!"
        };
      }

      if (apiRes.fallback) {
        return {
          data: null,
          error: {
            message: "Şifre sıfırlama servisi şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.",
            code: "RESET_SERVICE_UNAVAILABLE",
            isTurkish: true
          }
        };
      }

      return {
        data: null,
        error: {
          message: apiRes.message || "Şifre güncellenemedi. Lütfen tekrar deneyin.",
          code: apiRes.error || "RESET_FAILED",
          status: apiRes.status,
          isTurkish: true
        }
      };
    },

    updateProfileName: async function (fullName) {
      const client = getClient();
      if (!client) throw new Error("Supabase bağlantısı kurulamadı.");
      const res = await withTimeout(
        client.auth.updateUser({
          data: {
            full_name: fullName
          }
        }),
        15000
      );
      if (res && !res.error && res.data && res.data.user) {
        updateNavbars(res.data.user);
      }
      return res;
    },

    updatePassword: async function (newPassword) {
      const client = getClient();
      if (!client) throw new Error("Supabase bağlantısı kurulamadı.");
      return await withTimeout(
        client.auth.updateUser({
          password: newPassword
        }),
        15000
      );
    },

    isAdminEmail: function (email) {
      return Boolean(email && String(email).toLowerCase() === ADMIN_EMAIL.toLowerCase());
    },

    formatTurkishDate: formatTurkishDate,
    getInitials: getInitials,

    isEmailVerified: function (user) {
      return Boolean(user && user.email_confirmed_at);
    },

    signIn: async function (email, password) {
      const client = getClient();
      if (!client) throw new Error("Supabase bağlantısı kurulamadı.");
      return await withTimeout(
        client.auth.signInWithPassword({
          email: email,
          password: password
        }),
        15000
      );
    },

    signOut: async function () {
      const client = getClient();
      if (!client) return;
      try {
        await client.auth.signOut();
      } catch (e) {
        console.warn("Sign out hatası:", e);
      }
      updateNavbars(null);
    },

    updateNavbars: updateNavbars
  };

  // Auto-init on page load
  async function setup() {
    const client = getClient();
    if (!client) {
      updateNavbars(null);
      return;
    }

    try {
      const { data: { session } } = await client.auth.getSession();
      updateNavbars(session ? session.user : null);
    } catch (_) {
      updateNavbars(null);
    }

    // Subscribe to real-time auth changes
    client.auth.onAuthStateChange((event, session) => {
      updateNavbars(session ? session.user : null);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();


/* ==========================================================================
   UI PROTECTION: PREVENT ACCIDENTAL IMAGE DRAG, COPY & CONTEXT MENU
   (Preserves full typing/selection inside inputs, textareas & contenteditable)
   ========================================================================== */
(function initSorBakalimUIProtect() {
  if (window.__sorBakalimUIProtectInit) return;
  window.__sorBakalimUIProtectInit = true;

  function isEditable(el) {
    if (!el || el.nodeType !== 1) return false;
    return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
  }

  function isActiveGamePage() {
    const p = String((window.location && window.location.pathname) || "").toLowerCase();
    return p.endsWith("/game.html") || p.endsWith("/soru.html") || p === "game.html" || p === "soru.html";
  }

  document.addEventListener("dragstart", function (e) {
    if (!isEditable(e.target)) {
      e.preventDefault();
    }
  });

  if (isActiveGamePage()) {
    document.addEventListener("copy", function (e) {
      if (!isEditable(e.target) && !isEditable(document.activeElement)) {
        e.preventDefault();
      }
    });

    document.addEventListener("contextmenu", function (e) {
      if (!isEditable(e.target)) {
        e.preventDefault();
      }
    });
  }
})();

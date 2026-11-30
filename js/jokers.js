/* ==========================================================================
   SOR BAKALIM - JOKER SYSTEM, INFO POPOVERS & AI DOSTUM (VOICE + CHAT)
   ========================================================================== */
(function () {
  "use strict";

  const JOKER_ORDER = ["double", "ai", "rest", "trap"];

  const JOKERS = {
    double: {
      key: "double",
      name: "Cevabı İkiye Katla",
      shortName: "2x Puan",
      iconPath: "img/jokers/double-2x.svg",
      accent: "#F59E0B",
      rule: "Bu sorunun puan değerini katlayarak takımına büyük bir avantaj sağlar. Doğru cevabı bilen takım ekstra puan kazanır.",
      svg: `<svg class="joker-svg" viewBox="0 -960 960 960" aria-hidden="true" focusable="false"><path fill="currentColor" d="M120-240v-210q0-38 26-64t64-26h150v-90H120v-90h240q38 0 64 26t26 64v90q0 38-26 64t-64 26H210v90h240v90H120Zm370 0 120-240-120-240h102l70 144 70-144h102L714-480l120 240H732l-70-144-70 144H490Z"/></svg>`
    },
    ai: {
      key: "ai",
      name: "AI Dostum",
      shortName: "AI Dostum",
      iconPath: "img/jokers/ai-dostum.svg",
      accent: "#2563EB",
      rule: "15 saniye boyunca sesli ve yazılı sohbetle yardım almanı sağlar. Kesin cevap vermeden, bir arkadaş gibi sesli düşünerek ipuçları sunar.",
      svg: `<svg class="joker-svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect fill="currentColor" x="29" y="5" width="6" height="11" rx="3"/><rect fill="currentColor" x="0" y="29" width="7" height="19" rx="3.5"/><rect fill="currentColor" x="57" y="29" width="7" height="19" rx="3.5"/><path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" d="M18 16h28a8 8 0 0 1 8 8v26a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8Zm4 20a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm20 0a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM19 45h7v4h-7v-4Zm10 0h6v4h-6v-4Zm9 0h7v4h-7v-4Z"/></svg>`
    },
    rest: {
      key: "rest",
      name: "Dinlen",
      shortName: "Dinlen",
      iconPath: "img/jokers/stop-hand.svg",
      accent: "#EA580C",
      rule: "Rakip takımı bu turda devre dışı bırakır. Rakip cevap veremez ve puan alma şansını kaybeder.",
      svg: `<svg class="joker-svg" viewBox="0 -960 960 960" aria-hidden="true" focusable="false"><path fill="currentColor" d="M510-40q-109 0-191.5-64T209-269L94-553q-9-23 2-46t35-30q23-7 45 4.5t31 33.5l73 175v-384q0-21 14.5-35.5T330-850q21 0 35.5 14.5T380-800v260h40v-340q0-21 14.5-35.5T470-930q21 0 35.5 14.5T520-880v340h40v-300q0-21 14.5-35.5T610-890q21 0 35.5 14.5T660-840v300h40v-220q0-21 14.5-35.5T750-810q21 0 35.5 14.5T800-760v430q0 121-84.5 205.5T510-40Z"/></svg>`
    },
    trap: {
      key: "trap",
      name: "Tuzak",
      shortName: "Tuzak",
      iconPath: "img/jokers/bomb.svg",
      accent: "#DC2626",
      rule: "Rakip takımı baskı altına alan stratejik bir tuzaktır. Doğru cevap çıkmazsa rakip takım puan kaybeder.",
      svg: `<svg class="joker-svg" viewBox="0 -960 960 960" aria-hidden="true" focusable="false"><path fill="currentColor" d="M350-80q-117 0-198.5-81.5T70-360q0-117 81.5-198.5T350-640q24 0 47.5 4.5T443-623l34-34q15-15 35.5-15t35.5 15l15 15 24-24q28-28 67.5-28t67.5 28l18 18-56 56-18-18q-5-5-11.5-5t-11.5 5l-24 24 15 15q15 15 15 35.5T635-485l-34 34q8 22 12.5 45.5T618-358q0 116-81.5 197T350-80Zm370-620v-140h80v140h-80Zm100 100v-80h140v80H820Zm-42-82-56-56 98-98 56 56-98 98Z"/></svg>`
    }
  };

  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function normalizeKey(key) {
    if (!key) return null;
    if (key === "call") return "ai";
    if (key === "pit") return "trap";
    return JOKERS[key] ? key : null;
  }

  function normalizeList(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    list.forEach(k => {
      const nk = normalizeKey(k);
      if (nk && !out.includes(nk)) out.push(nk);
    });
    return out;
  }

  function getJoker(key) {
    const nk = normalizeKey(key);
    return nk ? JOKERS[nk] : null;
  }

  /* ==========================================================================
     FLOATING "!" EXPLANATION POPOVER (Hover on Desktop + Tap on Mobile)
     ========================================================================== */
  let popoverEl = null;
  let activeAnchor = null;
  let hideTimer = null;

  function ensurePopover() {
    if (popoverEl && document.body.contains(popoverEl)) return popoverEl;
    popoverEl = document.createElement("div");
    popoverEl.id = "jokerInfoPopover";
    popoverEl.className = "joker-info-popover";
    popoverEl.setAttribute("role", "tooltip");
    popoverEl.style.display = "none";
    document.body.appendChild(popoverEl);

    popoverEl.addEventListener("mouseenter", () => {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    });
    popoverEl.addEventListener("mouseleave", () => {
      scheduleHide();
    });
    return popoverEl;
  }

  function hidePopover() {
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    if (popoverEl) {
      popoverEl.style.display = "none";
      popoverEl.classList.remove("is-open");
    }
    if (activeAnchor) {
      activeAnchor.setAttribute("aria-expanded", "false");
      activeAnchor = null;
    }
  }

  function scheduleHide() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(hidePopover, 160);
  }

  function showPopover(anchor, key, extraNote) {
    const joker = getJoker(key);
    if (!joker || !anchor) return;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }

    const pop = ensurePopover();
    const noteText = extraNote || anchor.getAttribute("data-joker-note") || "";

    pop.innerHTML = `
      <div class="joker-pop-head">
        <span class="joker-pop-icon" style="--joker-accent:${joker.accent}">${joker.svg}</span>
        <strong class="joker-pop-title">${esc(joker.name)}</strong>
        <button type="button" class="joker-pop-close" aria-label="Kapat">✕</button>
      </div>
      <p class="joker-pop-desc">${esc(joker.rule)}</p>
      ${noteText ? `<div class="joker-pop-note">${esc(noteText)}</div>` : ""}
    `;

    const closeBtn = pop.querySelector(".joker-pop-close");
    if (closeBtn) {
      closeBtn.onclick = (e) => {
        e.stopPropagation();
        hidePopover();
      };
    }

    pop.style.display = "block";
    pop.style.visibility = "hidden";
    pop.classList.add("is-open");

    const rect = anchor.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = rect.left + rect.width / 2 - popRect.width / 2;
    if (left < pad) left = pad;
    if (left + popRect.width > vw - pad) left = Math.max(pad, vw - popRect.width - pad);

    let top = rect.top - popRect.height - 10;
    if (top < pad) {
      top = rect.bottom + 10;
    }
    if (top + popRect.height > vh - pad) {
      top = Math.max(pad, vh - popRect.height - pad);
    }

    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
    pop.style.visibility = "visible";

    if (activeAnchor && activeAnchor !== anchor) {
      activeAnchor.setAttribute("aria-expanded", "false");
    }
    activeAnchor = anchor;
    anchor.setAttribute("aria-expanded", "true");
  }

  // Global delegated events for "!" badges
  document.addEventListener("click", (e) => {
    const badge = e.target.closest(".joker-info-badge");
    if (badge) {
      e.preventDefault();
      e.stopPropagation();
      const key = badge.getAttribute("data-joker-info");
      if (activeAnchor === badge && popoverEl && popoverEl.style.display === "block") {
        hidePopover();
      } else {
        showPopover(badge, key);
      }
      return;
    }
    if (popoverEl && popoverEl.style.display === "block" && !e.target.closest("#jokerInfoPopover")) {
      hidePopover();
    }
  }, true);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      hidePopover();
      closeAIDostum();
    }
    const badge = e.target.closest && e.target.closest(".joker-info-badge");
    if (badge && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      e.stopPropagation();
      const key = badge.getAttribute("data-joker-info");
      showPopover(badge, key);
    }
  });

  // Desktop hover support (fine pointer only so mobile tap doesn't conflict)
  if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.addEventListener("mouseover", (e) => {
      const badge = e.target.closest(".joker-info-badge");
      if (badge) {
        showPopover(badge, badge.getAttribute("data-joker-info"));
      }
    });
    document.addEventListener("mouseout", (e) => {
      const badge = e.target.closest(".joker-info-badge");
      if (badge) {
        const rel = e.relatedTarget;
        if (!rel || (!badge.contains(rel) && !(popoverEl && popoverEl.contains(rel)))) {
          scheduleHide();
        }
      }
    });
  }

  window.addEventListener("scroll", hidePopover, true);
  window.addEventListener("resize", hidePopover);

  /* ==========================================================================
     AI DOSTUM — 15-SECOND VOICE (ELEVENLABS + FALLBACK) + CHAT HELPER
     (STRICTLY NEVER RECEIVES THE STORED ANSWER)
     ========================================================================== */
  const AI_DEFAULT_DURATION = 15;
  let aiModalEl = null;
  let aiVoiceEnabled = true;
  let aiContext = null;
  let aiHistory = [];
  let aiOnCloseCb = null;
  let aiOnExpireCb = null;

  // 15-second wall-clock session state (closing modal never pauses or extends the window)
  let aiDurationSecs = AI_DEFAULT_DURATION;
  let aiRemainingSecs = AI_DEFAULT_DURATION;
  let aiExpiresAt = 0;
  let aiSessionStarted = false;
  let aiSessionExpired = false;
  let aiTimerInterval = null;
  let aiAutoCloseTimer = null;

  // Active ElevenLabs audio + abort controller
  let currentAudioEl = null;
  let currentAudioUrl = null;
  let currentTtsAbort = null;

  function getTtsConfig() {
    const cfg = window.SOR_BAKALIM_TTS_CONFIG || {};
    return {
      endpoint: typeof cfg.endpoint === "string" && cfg.endpoint.trim() ? cfg.endpoint.trim() : "/api/tts",
      modelId: typeof cfg.modelId === "string" && cfg.modelId.trim() ? cfg.modelId.trim() : "eleven_multilingual_v2"
    };
  }

  async function getSupabaseAccessToken() {
    try {
      if (window.SorBakalimAuth && typeof window.SorBakalimAuth.getSession === "function") {
        const sess = await window.SorBakalimAuth.getSession();
        if (sess && sess.access_token) return sess.access_token;
      }
      if (window.supabaseClient && window.supabaseClient.auth && typeof window.supabaseClient.auth.getSession === "function") {
        const res = await window.supabaseClient.auth.getSession();
        if (res && res.data && res.data.session && res.data.session.access_token) {
          return res.data.session.access_token;
        }
      }
    } catch (_) {}
    return null;
  }

  function stopSpeaking() {
    if (currentTtsAbort) {
      try { currentTtsAbort.abort(); } catch (_) {}
      currentTtsAbort = null;
    }
    if (currentAudioEl) {
      try {
        currentAudioEl.pause();
        currentAudioEl.currentTime = 0;
        currentAudioEl.src = "";
      } catch (_) {}
      currentAudioEl = null;
    }
    if (currentAudioUrl) {
      try { URL.revokeObjectURL(currentAudioUrl); } catch (_) {}
      currentAudioUrl = null;
    }
    try {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
  }

  function speakWithBrowserFallback(text) {
    if (!aiVoiceEnabled || !text || aiSessionExpired) return;
    try {
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "tr-TR";
      utter.rate = 1.04;
      utter.pitch = 1.04;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const trVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith("tr"));
      if (trVoice) utter.voice = trVoice;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  async function speakTurkish(text) {
    if (!aiVoiceEnabled || !text || aiSessionExpired) return;
    stopSpeaking();

    const cfg = getTtsConfig();
    if (typeof fetch !== "function" || !cfg.endpoint) {
      speakWithBrowserFallback(text);
      return;
    }

    const accessToken = await getSupabaseAccessToken();
    if (!accessToken || !aiVoiceEnabled || aiSessionExpired || !aiModalEl || !aiModalEl.classList.contains("is-open")) {
      if (aiVoiceEnabled && !aiSessionExpired && aiModalEl && aiModalEl.classList.contains("is-open")) {
        speakWithBrowserFallback(text);
      }
      return;
    }

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    currentTtsAbort = controller;
    let timeoutId = null;

    try {
      if (controller) {
        timeoutId = setTimeout(() => {
          try { controller.abort(); } catch (_) {}
        }, 3500);
      }

      const res = await fetch(cfg.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          text: String(text).slice(0, 420),
          languageCode: "tr",
          modelId: cfg.modelId
        }),
        signal: controller ? controller.signal : undefined
      });

      if (timeoutId) { clearTimeout(timeoutId); timeoutId = null; }

      // If session expired or user muted/closed while request was in-flight, drop audio
      if (!aiVoiceEnabled || aiSessionExpired || !aiModalEl || !aiModalEl.classList.contains("is-open")) {
        return;
      }

      const contentType = (res.headers && res.headers.get("content-type")) || "";
      if (!res.ok || !contentType.includes("audio")) {
        speakWithBrowserFallback(text);
        return;
      }

      const blob = await res.blob();
      if (!aiVoiceEnabled || aiSessionExpired || !aiModalEl || !aiModalEl.classList.contains("is-open")) {
        return;
      }

      const url = URL.createObjectURL(blob);
      currentAudioUrl = url;
      const audio = new Audio(url);
      currentAudioEl = audio;
      audio.onended = () => {
        if (currentAudioEl === audio) currentAudioEl = null;
        if (currentAudioUrl === url) {
          try { URL.revokeObjectURL(url); } catch (_) {}
          currentAudioUrl = null;
        }
      };
      audio.onerror = () => {
        stopSpeaking();
        speakWithBrowserFallback(text);
      };

      await audio.play().catch(() => {
        stopSpeaking();
        speakWithBrowserFallback(text);
      });
    } catch (_) {
      if (timeoutId) clearTimeout(timeoutId);
      if (aiVoiceEnabled && !aiSessionExpired && aiModalEl && aiModalEl.classList.contains("is-open")) {
        speakWithBrowserFallback(text);
      }
    } finally {
      if (currentTtsAbort === controller) currentTtsAbort = null;
    }
  }

  function extractKeywords(text) {
    const stopWords = new Set([
      "bir", "ve", "ile", "icin", "için", "nedir", "hangi", "kimdir", "kimin", "nerede",
      "nasil", "nasıl", "kac", "kaç", "olan", "olarak", "daha", "çok", "cok", "gibi",
      "kadar", "bu", "şu", "su", "o", "en", "mi", "mı", "mu", "mü", "de", "da", "ki",
      "veya", "ya", "ama", "fakat", "ise", "diye", "gore", "göre", "ait", "sonra", "once",
      "önce", "yilda", "yılda", "yili", "yılı", "soru", "cevap", "verilen", "bilinen",
      "adi", "adı", "isim", "ismi", "hangisidir", "kim", "ne", "zaman"
    ]);
    const cleaned = String(text || "")
      .replace(/[?!.,:;"'()\[\]{}«»“”]/g, " ")
      .split(/\s+/)
      .map(w => w.trim())
      .filter(w => w.length >= 4 && !stopWords.has(w.toLocaleLowerCase("tr-TR")));
    return Array.from(new Set(cleaned)).slice(0, 5);
  }

  function detectQuestionCue(qText, catName) {
    const lower = (qText + " " + catName).toLocaleLowerCase("tr-TR");
    if (/kimdir|kimin|yazar|şair|yönetmen|oyuncu|şarkıcı|padişah|lider|kurucu|sanatçı|kim\b/.test(lower)) {
      return {
        kind: "person",
        clue: "Burada bir kişi ismi arıyoruz gibi görünüyor. Dönemini ve hangi alanda ünlü olduğunu daraltırsak doğru kişiyi yakalayabiliriz.",
        angle: "Önce bu alanda en çok bilinen 2-3 ismi aklından geçir; özellikle Türk kültüründe ya da popüler hafızada ilk öne çıkan isimlere odaklan."
      };
    }
    if (/hangi yıl|kaç yılında|ne zaman|tarih|yüzyıl|dönem|savaş|antlaşma|fetih|cumhuriyet/.test(lower)) {
      return {
        kind: "history",
        clue: "Soru tarihsel bir olaya veya döneme işaret ediyor. Tam yıldan emin olmasam da büyük dönüm noktalarına göre yakınlaştırmak işe yarar.",
        angle: "Olayın Osmanlı mı, Kurtuluş Savaşı mı, yoksa yakın dönem mi olduğunu netleştir; sonra bildiğin en yakın tarihten ileri/geri say."
      };
    }
    if (/nerede|hangi il|hangi şehir|başkent|ülke|bölge|dağ|nehir|deniz|ada|coğrafya/.test(lower)) {
      return {
        kind: "place",
        clue: "Coğrafi bir yer ya da şehir soruluyor gibi. Bölgeyi zihninde harita gibi canlandırmak genelde çok yardımcı oluyor.",
        angle: "Önce hangi bölge/kıta olduğunu daralt; komşu şehirleri ya da o yerin meşhur özelliğini hatırlamaya çalış."
      };
    }
    if (/kaç |sayısı|tane|uzunluk|yükseklik|yüzde|oran/.test(lower)) {
      return {
        kind: "number",
        clue: "Sayısal bir bilgi isteniyor, burada kesin konuşmak zor! Ama mantıklı bir aralık belirleyip en tanıdık sayıyı seçebiliriz.",
        angle: "Aşırı uç değerleri ele; günlük hayatta sık duyduğun yuvarlak veya klasik rakamlara dikkat et."
      };
    }
    if (/dizi|film|karakter|replik|sinema|müzik|şarkı|albüm|oyun|takım|futbol|spor/.test(lower)) {
      return {
        kind: "pop",
        clue: "Popüler kültür / eğlence tarafından bir soru! Bazen ilk akla gelen klasik cevap en doğrusu çıkıyor ama küçük bir ters köşe de olabilir.",
        angle: "Sahneyi, melodiyi ya da karakterin en meşhur özelliğini gözünün önüne getir; takım arkadaşlarınla ilk çağrışımı paylaş."
      };
    }
    if (/yemek|mutfak|tatlı|çorba|baharat|malzeme|kahve|çay/.test(lower)) {
      return {
        kind: "food",
        clue: "Mutfak ve lezzetlerle ilgili bir soru! Genelde yöresi veya ana malzemesi doğrudan cevabı ele verir.",
        angle: "Bu lezzetin hangi yöreye ait olduğunu ve içindeki en belirgin malzemeyi düşün; isim çoğu zaman oradan geliyor."
      };
    }
    return {
      kind: "general",
      clue: "Sorudaki anahtar kelimelere bakınca belirli bir kavram ya da özel isim öne çıkıyor ama %100 emin değilim.",
      angle: "Soruyu parçalara bölüp en dikkat çekici iki kelimenin ortak çağrışımını yakalamaya çalışın."
    };
  }

  function buildInitialAIGreeting(ctx) {
    const cue = detectQuestionCue(ctx.question, ctx.category);
    const kws = extractKeywords(ctx.question);
    const kwNote = kws.length >= 2
      ? `Özellikle "${kws[0]}" ve "${kws[1]}" ifadeleri dikkatimi çekti.`
      : (kws.length === 1 ? `Özellikle "${kws[0]}" ifadesi bana bir şeyler çağrıştırıyor.` : "");

    return `Hmm, selam ${ctx.teamName}! "${ctx.category}" kategorisinden güzel bir ${ctx.points} puanlık soru gelmiş... Dur bir düşüneyim, %100 emin değilim ama sesli düşünüyorum: ${cue.clue} ${kwNote} Aklınızda bir tahmin varsa yazın, birlikte değerlendirelim!`.replace(/\s+/g, " ").trim();
  }

  function buildAIReply(userMsg, ctx) {
    const msg = String(userMsg || "").trim();
    const lower = msg.toLocaleLowerCase("tr-TR");
    const cue = detectQuestionCue(ctx.question, ctx.category);
    const kws = extractKeywords(ctx.question);

    if (/ipucu|yardım|yardim|tüyo|tuyo|ne dersin/.test(lower)) {
      const kwHint = kws.length > 0
        ? `Sorudaki "${kws.slice(0, 2).join('" ve "')}" ipuçlarına tekrar bak.`
        : "Sorunun son cümlesindeki vurguya tekrar odaklan.";
      return `Tam emin olamıyorum ama bence şöyle yaklaşalım: ${cue.angle} ${kwHint} Sence buradan hangi seçenek öne çıkıyor?`;
    }

    if (/emin misin|kesin mi|doğru mu|dogru mu|garanti/.test(lower)) {
      return `Açık söyleyeyim, %100 emin değilim — ben de senin gibi tahminde bulunuyorum! Yanılma payım var, o yüzden takımca son kararı siz verin. İstersen aklındaki tahmini söyle, mantıklı mı diye birlikte bakalım.`;
    }

    if (/hangi açıdan|nasıl düşün|nasil dusun|strateji|eleme/.test(lower)) {
      return `İyi soru! ${cue.angle} Bir de "${ctx.category}" kategorisinin genel tarzını düşün: genelde en bilinen ama bir anlık dalgınlıkla unutulan detaylar soruluyor.`;
    }

    if (/olabilir mi|mı\?|mi\?|mu\?|mü\?|bence|sanırım|sanirim|tahmin/.test(lower)) {
      const starters = [
        "Hmm, kulağa oldukça mantıklı geliyor ama tamamen emin olamıyorum...",
        "İlginç bir tahmin! Açıkçası bana da yakın geldi ama küçük bir şüphe payı bırakıyorum.",
        "Bak bunu düşününce mantık kurabiliyorum, fakat kesin budur diyemem."
      ];
      const pick = starters[aiHistory.length % starters.length];
      return `${pick} "${ctx.category}" bağlamında sorudaki her detayla uyuşuyor mu diye bir kez daha kontrol edin. Eğer içinize siniyorsa güçlü bir aday gibi duruyor!`;
    }

    const fallback = [
      `Hmm, "${msg}" üzerinden düşününce bir bağlantı kurmaya çalışıyorum... %100 emin değilim ama ${cue.angle}`,
      `Bunu duyunca aklım biraz daha netleşti gibi ama hâlâ kesin konuşamam! ${cue.clue} Takımca en güçlü iki tahmini karşılaştırın bence.`
    ];
    return fallback[aiHistory.length % fallback.length];
  }

  function appendAIMessage(role, text) {
    if (!aiModalEl) return;
    const list = aiModalEl.querySelector("#aiChatMessages");
    if (!list) return;

    const item = document.createElement("div");
    item.className = `ai-msg ai-msg-${role}`;

    if (role === "bot") {
      item.innerHTML = `
        <div class="ai-msg-avatar">${JOKERS.ai.svg}</div>
        <div class="ai-msg-bubble">
          <div class="ai-msg-text">${esc(text)}</div>
          <button type="button" class="ai-replay-voice-btn" title="Sesli Dinle">🔊 Dinle</button>
        </div>
      `;
      const replayBtn = item.querySelector(".ai-replay-voice-btn");
      if (replayBtn) {
        replayBtn.onclick = () => {
          const prev = aiVoiceEnabled;
          aiVoiceEnabled = true;
          speakTurkish(text);
          aiVoiceEnabled = prev;
        };
      }
    } else {
      item.innerHTML = `
        <div class="ai-msg-bubble ai-msg-bubble-user">
          <div class="ai-msg-text">${esc(text)}</div>
        </div>
      `;
    }

    list.appendChild(item);
    list.scrollTop = list.scrollHeight;
  }

  function clearAITimers() {
    if (aiTimerInterval) {
      clearInterval(aiTimerInterval);
      aiTimerInterval = null;
    }
    if (aiAutoCloseTimer) {
      clearTimeout(aiAutoCloseTimer);
      aiAutoCloseTimer = null;
    }
  }

  function paintAITimerUI() {
    if (!aiModalEl) return;
    const badge = aiModalEl.querySelector("#aiTimerBadge");
    const barFill = aiModalEl.querySelector("#aiTimerBarFill");
    const secStr = "00:" + String(Math.max(0, aiRemainingSecs)).padStart(2, "0");

    if (badge) {
      badge.textContent = "⏱️ " + secStr;
      badge.classList.toggle("is-urgent", aiSessionStarted && aiRemainingSecs <= 5 && aiRemainingSecs > 0);
      badge.classList.toggle("is-expired", aiSessionExpired);
    }
    if (barFill) {
      const pct = Math.max(0, Math.min(100, (aiRemainingSecs / Math.max(1, aiDurationSecs)) * 100));
      barFill.style.width = pct + "%";
      barFill.classList.toggle("is-urgent", aiSessionStarted && aiRemainingSecs <= 5);
    }
  }

  function setAIChatInteractive(enabled) {
    if (!aiModalEl) return;
    const input = aiModalEl.querySelector("#aiChatInput");
    const sendBtn = aiModalEl.querySelector(".ai-chat-send");
    const chips = aiModalEl.querySelectorAll(".ai-quick-chip");
    if (input) input.disabled = !enabled;
    if (sendBtn) sendBtn.disabled = !enabled;
    chips.forEach(c => { c.disabled = !enabled; });
  }

  function expireAISession() {
    clearAITimers();
    aiSessionExpired = true;
    aiRemainingSecs = 0;
    stopSpeaking();
    paintAITimerUI();
    setAIChatInteractive(false);

    if (aiModalEl) {
      const expiredBanner = aiModalEl.querySelector("#aiExpiredBanner");
      if (expiredBanner) {
        expiredBanner.textContent = "⏱️ 15 saniye doldu! AI Dostum bu soru için kilitlendi.";
        expiredBanner.style.display = "block";
      }
    }

    if (typeof aiOnExpireCb === "function") {
      const cb = aiOnExpireCb;
      aiOnExpireCb = null;
      cb();
    }

    aiAutoCloseTimer = setTimeout(() => {
      closeAIDostum();
    }, 1150);
  }

  function syncWallClockRemaining() {
    if (!aiSessionStarted || !aiExpiresAt) return aiRemainingSecs;
    aiRemainingSecs = Math.max(0, Math.ceil((aiExpiresAt - Date.now()) / 1000));
    return aiRemainingSecs;
  }

  function startAICountdown() {
    clearAITimers();
    if (aiSessionExpired) return;
    if (!aiExpiresAt) {
      aiExpiresAt = Date.now() + aiDurationSecs * 1000;
    }
    syncWallClockRemaining();
    paintAITimerUI();
    if (aiRemainingSecs <= 0) {
      expireAISession();
      return;
    }
    aiTimerInterval = setInterval(() => {
      if (aiSessionExpired) {
        clearAITimers();
        return;
      }
      syncWallClockRemaining();
      paintAITimerUI();
      if (aiRemainingSecs <= 0) {
        expireAISession();
      }
    }, 250);
  }

  function beginAISession() {
    if (!aiModalEl || !aiContext || aiSessionExpired) return;
    aiSessionStarted = true;
    aiExpiresAt = Date.now() + aiDurationSecs * 1000;

    const gate = aiModalEl.querySelector("#aiPreStartGate");
    const chatBody = aiModalEl.querySelector("#aiChatBody");
    if (gate) gate.style.display = "none";
    if (chatBody) chatBody.style.display = "flex";

    setAIChatInteractive(true);
    startAICountdown();

    if (aiHistory.length === 0) {
      const greeting = buildInitialAIGreeting(aiContext);
      aiHistory.push({ role: "bot", text: greeting });
      appendAIMessage("bot", greeting);
      speakTurkish(greeting);
    }

    const input = aiModalEl.querySelector("#aiChatInput");
    if (input) setTimeout(() => input.focus(), 80);
  }

  function closeAIDostum() {
    // Stop audio immediately; keep wall-clock expiration running if session started
    if (aiAutoCloseTimer) {
      clearTimeout(aiAutoCloseTimer);
      aiAutoCloseTimer = null;
    }
    stopSpeaking();
    if (aiModalEl) {
      aiModalEl.style.display = "none";
      aiModalEl.classList.remove("is-open");
    }
    if (typeof aiOnCloseCb === "function") {
      const cb = aiOnCloseCb;
      aiOnCloseCb = null;
      cb();
    }
  }

  function openAIDostum(safeContext, onClose) {
    // STRICT GUARD: Never accept or inspect any answer field (a / answer)
    const nextQuestion = String((safeContext && safeContext.question) || "");
    const isSameQuestion = Boolean(aiContext && aiContext.question === nextQuestion);

    aiContext = {
      question: nextQuestion,
      category: String((safeContext && safeContext.category) || "Genel"),
      points: Number((safeContext && safeContext.points) || 200),
      teamName: String((safeContext && safeContext.teamName) || "Takım")
    };
    aiDurationSecs = Number((safeContext && safeContext.durationSeconds) || AI_DEFAULT_DURATION);
    aiOnCloseCb = typeof onClose === "function" ? onClose : null;
    if (safeContext && typeof safeContext.onExpire === "function") {
      aiOnExpireCb = safeContext.onExpire;
    }

    if (!isSameQuestion) {
      aiHistory = [];
      aiSessionStarted = false;
      aiSessionExpired = false;
      aiExpiresAt = 0;
      aiRemainingSecs = aiDurationSecs;
    }

    if (aiSessionStarted && aiExpiresAt && Date.now() >= aiExpiresAt) {
      expireAISession();
      return;
    }

    if (aiSessionExpired) {
      return;
    }

    if (!aiModalEl || !document.body.contains(aiModalEl)) {
      aiModalEl = document.createElement("div");
      aiModalEl.id = "aiDostumOverlay";
      aiModalEl.className = "ai-dostum-overlay";
      aiModalEl.innerHTML = `
        <div class="ai-dostum-panel" role="dialog" aria-modal="true" aria-labelledby="aiDostumTitle">
          <div class="ai-dostum-header">
            <div class="ai-dostum-title-wrap">
              <span class="ai-dostum-badge">${JOKERS.ai.svg}</span>
              <div>
                <h3 id="aiDostumTitle">AI Dostum</h3>
                <p class="ai-dostum-sub">Sesli & Yazılı Yardımcı · 15 Saniye Süre</p>
              </div>
            </div>
            <div class="ai-dostum-header-actions">
              <span class="ai-timer-badge notranslate" id="aiTimerBadge" translate="no" aria-live="off">⏱️ 00:15</span>
              <button type="button" class="ai-voice-toggle" id="aiVoiceToggle" aria-pressed="true" title="Sesli Okumayı Aç/Kapat">🔊</button>
              <button type="button" class="ai-close-btn" id="aiCloseBtn" aria-label="Kapat">✕</button>
            </div>
          </div>

          <div class="ai-timer-track" aria-hidden="true">
            <div class="ai-timer-bar-fill" id="aiTimerBarFill"></div>
          </div>

          <div class="ai-dostum-context" id="aiDostumContext"></div>

          <div class="ai-expired-banner" id="aiExpiredBanner" style="display:none;" role="status"></div>

          <div class="ai-prestart-gate" id="aiPreStartGate">
            <div class="ai-prestart-pill">⏱️ 15 Saniye Süre Sınırı</div>
            <h4>Hızlıca Sor, İpucunu Kap!</h4>
            <p>AI Dostum ile yalnızca <strong>15 saniye</strong> boyunca sesli ve yazılı konuşabilirsin. Süre dolduğunda ses kapanır ve yardımcı bu soru için kilitlenir.</p>
            <button type="button" class="ai-start-session-btn" id="aiStartSessionBtn">🎙️ 15 Saniyeyi Başlat</button>
          </div>

          <div class="ai-chat-body" id="aiChatBody" style="display:none;">
            <div class="ai-chat-messages" id="aiChatMessages" aria-live="polite"></div>

            <div class="ai-quick-prompts" id="aiQuickPrompts">
              <button type="button" class="ai-quick-chip" data-prompt="Bir ipucu verir misin?">💡 İpucu ver</button>
              <button type="button" class="ai-quick-chip" data-prompt="Hangi açıdan düşünmeliyim?">🧭 Nasıl düşünelim?</button>
              <button type="button" class="ai-quick-chip" data-prompt="Sence emin misin?">🤔 Emin misin?</button>
            </div>

            <form class="ai-chat-form" id="aiChatForm">
              <input type="text" id="aiChatInput" class="ai-chat-input" placeholder="Tahminini yaz veya hızlıca sor..." autocomplete="off">
              <button type="submit" class="ai-chat-send">Gönder</button>
            </form>
          </div>
        </div>
      `;
      document.body.appendChild(aiModalEl);

      aiModalEl.addEventListener("click", (e) => {
        if (e.target === aiModalEl) closeAIDostum();
      });

      const closeBtn = aiModalEl.querySelector("#aiCloseBtn");
      if (closeBtn) closeBtn.onclick = closeAIDostum;

      const startBtn = aiModalEl.querySelector("#aiStartSessionBtn");
      if (startBtn) startBtn.onclick = beginAISession;

      const voiceBtn = aiModalEl.querySelector("#aiVoiceToggle");
      if (voiceBtn) {
        voiceBtn.onclick = () => {
          aiVoiceEnabled = !aiVoiceEnabled;
          voiceBtn.setAttribute("aria-pressed", String(aiVoiceEnabled));
          voiceBtn.textContent = aiVoiceEnabled ? "🔊" : "🔇";
          voiceBtn.classList.toggle("is-muted", !aiVoiceEnabled);
          if (!aiVoiceEnabled) stopSpeaking();
        };
      }

      const sendUserPrompt = (text) => {
        const clean = String(text || "").trim();
        if (!clean || !aiContext || !aiSessionStarted || aiSessionExpired) return;
        aiHistory.push({ role: "user", text: clean });
        appendAIMessage("user", clean);

        const reply = buildAIReply(clean, aiContext);
        setTimeout(() => {
          if (aiSessionExpired) return;
          aiHistory.push({ role: "bot", text: reply });
          appendAIMessage("bot", reply);
          speakTurkish(reply);
        }, 220);
      };

      const form = aiModalEl.querySelector("#aiChatForm");
      const input = aiModalEl.querySelector("#aiChatInput");
      if (form && input) {
        form.onsubmit = (e) => {
          e.preventDefault();
          const val = input.value.trim();
          if (!val) return;
          input.value = "";
          sendUserPrompt(val);
        };
      }

      aiModalEl.querySelectorAll(".ai-quick-chip").forEach(chip => {
        chip.onclick = () => {
          sendUserPrompt(chip.getAttribute("data-prompt"));
        };
      });
    }

    const ctxEl = aiModalEl.querySelector("#aiDostumContext");
    if (ctxEl) {
      ctxEl.innerHTML = `<span class="ai-ctx-pill">${esc(aiContext.category)} · ${aiContext.points} Puan</span><span class="ai-ctx-q">${esc(aiContext.question)}</span>`;
    }

    const expiredBanner = aiModalEl.querySelector("#aiExpiredBanner");
    if (expiredBanner) expiredBanner.style.display = "none";

    const gate = aiModalEl.querySelector("#aiPreStartGate");
    const chatBody = aiModalEl.querySelector("#aiChatBody");
    const list = aiModalEl.querySelector("#aiChatMessages");

    if (!isSameQuestion && list) {
      list.innerHTML = "";
    }

    aiModalEl.style.display = "flex";
    aiModalEl.classList.add("is-open");
    paintAITimerUI();

    if (aiSessionStarted) {
      if (gate) gate.style.display = "none";
      if (chatBody) chatBody.style.display = "flex";
      setAIChatInteractive(true);
      startAICountdown();
      const input = aiModalEl.querySelector("#aiChatInput");
      if (input) setTimeout(() => input.focus(), 80);
    } else {
      if (gate) gate.style.display = "flex";
      if (chatBody) chatBody.style.display = "none";
      setAIChatInteractive(false);
    }
  }

  window.addEventListener("beforeunload", () => { clearAITimers(); stopSpeaking(); });
  window.addEventListener("pagehide", () => { clearAITimers(); stopSpeaking(); });

  window.SorBakalimJokers = {
    ORDER: JOKER_ORDER,
    JOKERS: JOKERS,
    normalizeKey: normalizeKey,
    normalizeList: normalizeList,
    get: getJoker,
    showPopover: showPopover,
    hidePopover: hidePopover,
    openAIDostum: openAIDostum,
    closeAIDostum: closeAIDostum,
    stopSpeaking: stopSpeaking
  };
})();

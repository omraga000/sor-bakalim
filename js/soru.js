const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const read = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) || fb; } catch (e) { return fb; } };

function sanitizeImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return trimmed;
  } catch (_) {}
  return "";
}

const TIME = 30;                               // saniye

const setup = read("setup", {});
const game = read("game", null);
const params = new URLSearchParams(location.search);
const catId = params.get("c");
const idx = parseInt(params.get("i"), 10);
let cat = (window.QUESTIONS || {})[catId];
let item = cat && cat.items && cat.items[idx];
const key = catId + "-" + idx;
const NAMES = [setup.team1 || "Birinci Takım", setup.team2 || "İkinci Takım"];

let secs = TIME, paused = false, view = "q";

// Aktif soruda kullanılan joker durumları (Yalnızca bu soru için geçerli)
const activeJokers = {
  double: false,
  rest: false,
  trap: false,
  ai: false,
  aiExpired: false,
  activator: game ? game.turn : 0
};

function ensureUsedLifelines() {
  if (!game) return;
  if (!game.usedLifelines || typeof game.usedLifelines !== "object") {
    game.usedLifelines = { 0: [], 1: [] };
  }
  if (!Array.isArray(game.usedLifelines[0])) game.usedLifelines[0] = [];
  if (!Array.isArray(game.usedLifelines[1])) game.usedLifelines[1] = [];
}

function effectivePoints() {
  const base = Number((item && item.p) || 0);
  return activeJokers.double ? base * 2 : base;
}

function getTrapPenalty() {
  const base = Number((item && item.p) || 0);
  return Math.round(base / 2);
}

function persistGame() {
  try { localStorage.setItem("game", JSON.stringify(game)); } catch (_) {}
}

function showJokerNotice(text, tone = "info") {
  let el = $("jokerLiveNotice");
  if (!el) {
    el = document.createElement("div");
    el.id = "jokerLiveNotice";
    el.className = "joker-live-notice";
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.className = `joker-live-notice is-visible tone-${tone}`;
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => {
    el.classList.remove("is-visible");
  }, 3200);
}

function buildActiveJokersBanner() {
  const pills = [];
  const api = window.SorBakalimJokers;
  const otherName = NAMES[1 - activeJokers.activator];

  if (activeJokers.double) {
    const def = api && api.get("double");
    pills.push(`<div class="active-joker-pill joker-pill-double">
      <span class="active-joker-svg">${def ? def.svg : "2x"}</span>
      <span>2x Aktif: <strong>${effectivePoints()} Puan</strong></span>
    </div>`);
  }
  if (activeJokers.rest) {
    const def = api && api.get("rest");
    pills.push(`<div class="active-joker-pill joker-pill-rest">
      <span class="active-joker-svg">${def ? def.svg : "✋"}</span>
      <span>Dinlen Aktif: <strong>${esc(otherName)}</strong> bu soruda oynayamaz</span>
    </div>`);
  }
  if (activeJokers.trap) {
    const def = api && api.get("trap");
    pills.push(`<div class="active-joker-pill joker-pill-trap">
      <span class="active-joker-svg">${def ? def.svg : "💣"}</span>
      <span>Tuzak Aktif: <strong>${esc(otherName)}</strong> bilemezse <strong>-${getTrapPenalty()} puan</strong></span>
    </div>`);
  }
  if (activeJokers.ai) {
    const def = api && api.get("ai");
    if (activeJokers.aiExpired) {
      pills.push(`<div class="active-joker-pill joker-pill-ai is-expired">
        <span class="active-joker-svg">${def ? def.svg : "🤖"}</span>
        <span>AI Dostum · <strong>15 sn Süre Doldu</strong></span>
      </div>`);
    } else {
      pills.push(`<button type="button" class="active-joker-pill joker-pill-ai" id="reopenAIDostumBtn" title="AI Dostum sohbetini tekrar aç">
        <span class="active-joker-svg">${def ? def.svg : "🤖"}</span>
        <span>AI Dostum (15 sn) · <strong>Sohbeti Aç</strong></span>
      </button>`);
    }
  }

  if (!pills.length) return "";
  return `<div class="active-jokers-strip">${pills.join("")}</div>`;
}

function bindReopenAIButton() {
  const btn = $("reopenAIDostumBtn");
  if (btn) {
    btn.onclick = () => openAIHelper();
  }
}

function openAIHelper() {
  if (activeJokers.aiExpired) {
    showJokerNotice("AI Dostum 15 saniyelik süresi doldu ve bu soru için kilitlendi.", "warn");
    return;
  }
  const api = window.SorBakalimJokers;
  if (!api || typeof api.openAIDostum !== "function") return;
  const wasPaused = paused;
  if (view === "q" && !paused) {
    paused = true;
    paintTimer();
  }
  // STRICT: Only pass question text, category name, points, and team name — NEVER item.a!
  api.openAIDostum(
    {
      question: item.q,
      category: cat.name,
      points: item.p,
      teamName: NAMES[game.turn],
      durationSeconds: 15,
      onExpire: () => {
        activeJokers.aiExpired = true;
        renderSide();
        updateQuestionHeaderUI();
        showJokerNotice("⏱️ AI Dostum 15 saniyelik süresi doldu!", "warn");
      }
    },
    () => {
      if (!wasPaused && view === "q") {
        paused = false;
        paintTimer();
      }
    }
  );
}

function activateJoker(jokerKey) {
  const api = window.SorBakalimJokers;
  const def = api && api.get ? api.get(jokerKey) : null;
  if (!def) return;

  if (view !== "q") {
    showJokerNotice("Jokerler yalnızca soru açıkken kullanılır.", "warn");
    return;
  }

  ensureUsedLifelines();
  const t = game.turn;
  const usedArr = game.usedLifelines[t];

  if (activeJokers[jokerKey]) {
    if (jokerKey === "ai") {
      if (activeJokers.aiExpired) {
        showJokerNotice("AI Dostum 15 saniyelik süresi doldu ve bu soru için kilitlendi.", "warn");
      } else {
        openAIHelper();
      }
    }
    return;
  }

  if (usedArr.includes(jokerKey)) {
    showJokerNotice(`${def.name} jokeri bu maçta zaten kullanıldı.`, "warn");
    return;
  }

  usedArr.push(jokerKey);
  activeJokers[jokerKey] = true;
  activeJokers.activator = t;
  persistGame();

  if (jokerKey === "double") {
    showJokerNotice(`2x Aktif! Bu soru artık ${effectivePoints()} puan değerinde!`, "success");
  } else if (jokerKey === "rest") {
    showJokerNotice(`Dinlen Aktif! ${NAMES[1 - t]} bu soruda cevap veremez!`, "success");
  } else if (jokerKey === "trap") {
    showJokerNotice(`Tuzak Kuruldu! ${NAMES[1 - t]} bilemezse -${getTrapPenalty()} puan kaybeder!`, "success");
  } else if (jokerKey === "ai") {
    showJokerNotice("AI Dostum bağlanıyor...", "info");
  }

  renderSide();
  updateQuestionHeaderUI();

  if (jokerKey === "ai") {
    openAIHelper();
  }
}

function updateQuestionHeaderUI() {
  const ptsEl = $("qPtsBadge");
  if (ptsEl) {
    ptsEl.innerHTML = activeJokers.double
      ? `<span class="q-pts-old">${item.p}</span> <strong>${effectivePoints()} Puan (2x)</strong>`
      : `${effectivePoints()} Puan`;
    ptsEl.classList.toggle("is-doubled", activeJokers.double);
  }
  const stripHost = $("activeJokersHost");
  if (stripHost) {
    stripHost.innerHTML = buildActiveJokersBanner();
    bindReopenAIButton();
  }
}

function start() {
  if (!cat || !item) {
    showFatal("Soru veya kategori bulunamadı.");
    return;
  }
  ensureUsedLifelines();
  activeJokers.activator = game.turn;
  $("roomTitle").textContent = "Sor Bakalım - " + (setup.gameName || "Özel Maç");
  $("currentTurnBadge").textContent = "Sıra: " + NAMES[game.turn];
  renderSide();
  showQuestion();
  setInterval(tick, 1000);
}

function renderSide() {
  ensureUsedLifelines();
  const api = window.SorBakalimJokers;

  $("side").innerHTML = [0, 1].map(t => {
    const rawList = (setup.lifelines && setup.lifelines[t + 1]) || [];
    const list = (api && api.normalizeList) ? api.normalizeList(rawList) : rawList;
    const usedArr = game.usedLifelines[t] || [];
    const isTurnTeam = game.turn === t;

    const chips = list.map(k => {
      const def = api && api.get ? api.get(k) : null;
      if (!def) return "";
      const isActiveNow = isTurnTeam && Boolean(activeJokers[k]) && !(k === "ai" && activeJokers.aiExpired);
      const isUsed = (usedArr.includes(k) && !isActiveNow) || (k === "ai" && activeJokers.aiExpired && isTurnTeam);
      const canActivate = isTurnTeam && !isUsed && !isActiveNow && view === "q";

      const stateClass = isActiveNow
        ? "is-active-now"
        : isUsed
          ? "is-used"
          : canActivate
            ? "is-ready"
            : "is-locked";

      const statusText = (k === "ai" && activeJokers.aiExpired && isTurnTeam)
        ? "Süre Doldu"
        : isActiveNow
          ? "Aktif"
          : isUsed
            ? "Kullanıldı"
            : canActivate
              ? "Kullan"
              : (isTurnTeam ? "Soru Açıkken" : "Rakip Sırası");

      const noteText = isActiveNow
        ? "Bu soruda aktif."
        : isUsed
          ? "Bu maçta kullanıldı."
          : canActivate
            ? "Kullanmak için dokun."
            : (isTurnTeam ? "Yalnızca soru açıkken kullanılır." : "Yalnızca sırası gelen takım kullanabilir.");

      return `<button type="button" class="q-joker-btn ${stateClass}" data-team="${t}" data-joker="${k}" ${(!canActivate && !(isActiveNow && k === "ai")) ? 'aria-disabled="true"' : ""}>
        <span class="q-joker-icon">${def.svg}</span>
        <span class="q-joker-meta">
          <span class="q-joker-name">${esc(def.shortName)}</span>
          <span class="q-joker-status">${esc(statusText)}</span>
        </span>
        <span role="button" tabindex="0" class="joker-info-badge joker-info-badge-sm" data-joker-info="${k}" data-joker-note="${esc(noteText)}" aria-label="${esc(def.name)} açıklaması" aria-expanded="false">!</span>
      </button>`;
    }).join("");

    return `<div class="q-team ${isTurnTeam ? "turn" : ""}">
      <div class="q-team-name">${esc(NAMES[t])}</div>
      <div class="q-team-score notranslate" translate="no">${game.score[t]}</div>
      <div class="q-help">${isTurnTeam ? "Jokerler (Tıkla & Kullan)" : "Jokerler"}</div>
      <div class="q-icons q-jokers-list">${chips}</div>
    </div>`;
  }).join("");

  $("side").querySelectorAll(".q-joker-btn").forEach(btn => {
    btn.onclick = (e) => {
      if (e.target.closest(".joker-info-badge")) return;
      const t = Number(btn.dataset.team);
      const k = btn.dataset.joker;

      if (t !== game.turn) {
        showJokerNotice("Sadece sırası gelen takım kendi jokerini kullanabilir!", "warn");
        return;
      }
      if (activeJokers[k] && k === "ai") {
        openAIHelper();
        return;
      }
      if (btn.classList.contains("is-used")) {
        showJokerNotice("Bu joker bu maçta zaten kullanıldı.", "warn");
        return;
      }
      if (view !== "q") {
        showJokerNotice("Jokerler yalnızca soru açıkken kullanılır.", "warn");
        return;
      }
      activateJoker(k);
    };
  });
}

/* ---------- zamanlayıcı ---------- */
const fmt = s => "00:" + String(s).padStart(2, "0");
function paintTimer() {
  const t = $("tTime");
  if (!t) return;
  t.textContent = fmt(secs);
  t.classList.toggle("end", secs === 0);
  $("tPause").textContent = paused ? "▶" : "⏸";
}
function tick() {
  if (view !== "q" || paused || secs <= 0) return;
  secs--;
  paintTimer();
}

/* ---------- 1. sayfa: soru (Yalnızca 1. Fotoğraf: question_image) ---------- */
function showQuestion() {
  view = "q";
  const qImg = sanitizeImageUrl(item.question_image || item.img || "");
  $("frame").innerHTML = `
    <div class="q-timer">
      <button id="tPause" title="Durdur">⏸</button>
      <span id="tTime" class="notranslate" translate="no">${fmt(secs)}</span>
      <button id="tReset" title="Sıfırla">↻</button>
    </div>
    <div class="q-pts ${activeJokers.double ? "is-doubled" : ""}" id="qPtsBadge">${activeJokers.double ? `<span class="q-pts-old notranslate" translate="no">${item.p}</span> <strong>${effectivePoints()} Puan (2x)</strong>` : `${effectivePoints()} Puan`}</div>
    <div id="activeJokersHost">${buildActiveJokersBanner()}</div>
    ${qImg ? `<div style="text-align:center;margin:10px 0;"><img src="${esc(qImg)}" alt="Soru Görseli" style="max-height:220px;max-width:90%;border-radius:12px;object-fit:cover;box-shadow:0 4px 15px rgba(0,0,0,0.4);"></div>` : ''}
    <div class="q-text">${esc(item.q)}</div>
    <button class="q-btn q-green q-left" id="toAns">Cevap</button>
    <div class="q-btn q-tag q-right">${esc(cat.name)}</div>`;
  $("tPause").onclick = () => { paused = !paused; paintTimer(); };
  $("tReset").onclick = () => { secs = TIME; paused = false; paintTimer(); };
  $("toAns").onclick = showAnswer;
  bindReopenAIButton();
  renderSide();
  paintTimer();
}

/* ---------- 2. sayfa: cevap (Yalnızca 2. Fotoğraf: answer_image) ---------- */
function showAnswer() {
  view = "a";
  if (window.SorBakalimJokers && window.SorBakalimJokers.closeAIDostum) {
    window.SorBakalimJokers.closeAIDostum();
  }
  const aImg = sanitizeImageUrl(item.answer_image || "");
  $("frame").innerHTML = `
    <div class="q-pts ${activeJokers.double ? "is-doubled" : ""}" id="qPtsBadge">${activeJokers.double ? `<span class="q-pts-old notranslate" translate="no">${item.p}</span> <strong>${effectivePoints()} Puan (2x)</strong>` : `${effectivePoints()} Puan`}</div>
    <div id="activeJokersHost">${buildActiveJokersBanner()}</div>
    ${aImg ? `<div style="text-align:center;margin:10px 0;"><img src="${esc(aImg)}" alt="Cevap Görseli" style="max-height:220px;max-width:90%;border-radius:12px;object-fit:cover;box-shadow:0 4px 15px rgba(0,0,0,0.4);"></div>` : ''}
    <div class="q-sub">${esc(item.q)}</div>
    <div class="q-answer">${esc(item.a)}</div>
    <button class="q-btn q-blue q-left" id="toWho">Hangi takım?</button>
    <button class="q-btn q-red q-right" id="toQ">Soruya Dön</button>`;
  $("toWho").onclick = showWho;
  $("toQ").onclick = showQuestion;
  renderSide();
}

/* ---------- 3. sayfa: hangi takım doğru bildi ---------- */
function showWho() {
  view = "w";
  const activator = activeJokers.activator;
  const other = 1 - activator;
  const pts = effectivePoints();
  const penalty = getTrapPenalty();

  const teamBtnHtml = (t) => {
    const blocked = activeJokers.rest && t === other;
    let sub = "";
    if (blocked) {
      sub = "🚫 Dinlen Aktif — Bu turda oynayamaz";
    } else if (activeJokers.trap) {
      sub = t === activator
        ? `+${pts} puan · ${NAMES[other]} 0 kaybeder`
        : `+${pts} puan · 0 puan kaybeder`;
    } else if (activeJokers.double) {
      sub = `+${pts} puan (2x)`;
    }
    return `<button class="q-team-btn ${blocked ? "is-blocked-by-rest" : ""}" data-w="${t}" ${blocked ? "disabled" : ""}>
      <span class="q-team-btn-title">${esc(NAMES[t])}</span>
      ${sub ? `<span class="q-team-btn-sub">${esc(sub)}</span>` : ""}
    </button>`;
  };

  const noneSub = activeJokers.trap
    ? `💣 Tuzak: ${NAMES[other]} -${penalty} puan kaybeder!`
    : "";

  $("frame").innerHTML = `
    <div id="activeJokersHost">${buildActiveJokersBanner()}</div>
    <div class="q-text">Hangi takım doğru cevapladı?</div>
    <div class="q-teams">
      ${teamBtnHtml(0)}
      ${teamBtnHtml(1)}
      <button class="q-team-btn q-none ${activeJokers.trap ? "has-trap-penalty" : ""}" data-w="-1">
        <span class="q-team-btn-title">Kimse bilemedi</span>
        ${noneSub ? `<span class="q-team-btn-sub">${esc(noneSub)}</span>` : ""}
      </button>
    </div>
    <button class="q-btn q-green q-left" id="toAns2">Cevaba dön</button>`;
  $("toAns2").onclick = showAnswer;
  document.querySelectorAll(".q-team-btn").forEach(b => {
    if (b.disabled) return;
    b.onclick = () => finish(+b.dataset.w);
  });
  renderSide();
}

function finish(w) {
  // Tek aktif maç koruması: başka sekmede yeni maç başladıysa eski soruyu yazma
  const latestSetup = read("setup", {});
  if (setup.matchId && latestSetup.matchId && latestSetup.matchId !== setup.matchId) {
    location.replace("game.html");
    return;
  }

  const activator = activeJokers.activator;
  const other = 1 - activator;

  // Dinlen jokeri aktifse rakip takım seçilemez
  if (activeJokers.rest && w === other) {
    return;
  }

  const pts = effectivePoints();

  if (w >= 0) {
    game.score[w] += pts;
    const extras = [];
    if (activeJokers.double) extras.push("2x Joker");
    if (activeJokers.trap) extras.push("Tuzak: 0 puan ceza");
    game.msg = NAMES[w] + " " + pts + " puan kazandı!" + (extras.length ? " (" + extras.join(" · ") + ")" : "");
  } else {
    if (activeJokers.trap) {
      const penalty = getTrapPenalty();
      game.score[other] = Math.max(0, (game.score[other] || 0) - penalty);
      game.msg = "💣 Tuzak patladı! " + NAMES[other] + " bilemedi ve -" + penalty + " puan kaybetti!";
    } else {
      game.msg = "Kimse bilemedi. Puan yok, sıra değişti.";
    }
  }

  game.used[key] = 1;
  game.turn = 1 - game.turn;                   // her sorudan sonra sıra değişir
  game.matchId = setup.matchId || game.matchId;
  persistGame();

  // Oyun oturumu anlık kütüphane güncellemesi
  try {
    const raw = localStorage.getItem("sorBakalimSavedGames");
    if (raw && setup.matchId) {
      let list = JSON.parse(raw);
      if (Array.isArray(list)) {
        const match = list.find(g => g.id === setup.matchId);
        if (match) {
          match.score = [game.score[0] || 0, game.score[1] || 0];
          match.turn = game.turn;
          match.used = { ...game.used };
          match.usedLifelines = game.usedLifelines;
          match.answeredCount = Object.keys(game.used || {}).length;
          match.updatedAt = new Date().toISOString();
          localStorage.setItem("sorBakalimSavedGames", JSON.stringify(list));
        }
      }
    }
  } catch (_) {}

  if (window.SorBakalimJokers && window.SorBakalimJokers.stopSpeaking) {
    window.SorBakalimJokers.stopSpeaking();
  }

  try { sessionStorage.setItem("sorBakalimValidGameEntry", "from_soru"); } catch (_) {}
  location.href = "game.html";
}

/* ---------- başlat (her şey tanımlandıktan sonra) ---------- */
function initSoru() {
  if (!game) {
    location.replace("index.html");               // oyun oturumu yoksa → ana sayfaya dön
    return;
  }
  if (game.used && game.used[key]) {
    try { sessionStorage.setItem("sorBakalimValidGameEntry", "from_soru"); } catch (_) {}
    location.replace("game.html");               // zaten oynanmış soru → tahtaya dön
    return;
  }

  let currentQ = window.QUESTIONS || {};
  if (Array.isArray(setup.categoriesData)) {
    const fromSetup = setup.categoriesData.find(c => c && c.id === catId);
    if (fromSetup && fromSetup.items && fromSetup.items[idx]) {
      cat = fromSetup;
      item = fromSetup.items[idx];
    }
  }
  if (!cat || !item) {
    cat = currentQ[catId];
    item = cat && cat.items && cat.items[idx];
  }

  function returnToBoardSafely() {
    try { sessionStorage.setItem("sorBakalimValidGameEntry", "from_soru"); } catch (_) {}
    location.replace("game.html");
  }

  if (cat && item) {
    start();
  } else if (window.SorBakalimData && typeof window.SorBakalimData.loadGlobalCategories === 'function') {
    window.SorBakalimData.loadGlobalCategories().then(() => {
      const qAfter = window.QUESTIONS || {};
      cat = qAfter[catId];
      item = cat && cat.items && cat.items[idx];
      if (cat && item) {
        start();
      } else {
        returnToBoardSafely();
      }
    }).catch(() => {
      returnToBoardSafely();
    });
  } else {
    returnToBoardSafely();
  }
}

initSoru();

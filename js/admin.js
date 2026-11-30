/**
 * Sor Bakalım - Admin Dashboard & Kategori / Soru Yönetim Sistemi
 * Vanilla JavaScript CRUD Engine & Tam Senkronizasyon (localStorage)
 */

(function () {
  'use strict';

  // --- STRICT ADMIN ACCESS CONFIGURATION ---
  const ADMIN_EMAIL = "sorbakalim.iletisim@outlook.com";
  const SUPABASE_URL = "https://fzxrqvobatablbtssggo.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_orCsNwYborsnhOhixAez_Q_H_Aw73tM";

  function getAdminSupabaseClient() {
    if (window.SorBakalimAuth && typeof window.SorBakalimAuth.getClient === 'function') {
      const authClient = window.SorBakalimAuth.getClient();
      if (authClient) return authClient;
    }
    if (window.supabaseClient) return window.supabaseClient;
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      try {
        window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        });
        return window.supabaseClient;
      } catch (e) {
        console.error("Admin Supabase istemcisi başlatılamadı:", e);
      }
    }
    return null;
  }

  function isAuthorizedAdmin(session) {
    return Boolean(
      session &&
      session.user &&
      typeof session.user.email === 'string' &&
      session.user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
    );
  }

  function revealAdminUI() {
    const header = document.getElementById('adminHeader');
    const main = document.getElementById('adminMainContainer') || document.querySelector('main.admin-container');
    const footer = document.getElementById('adminFooter');
    if (header) header.style.display = '';
    if (main) main.style.display = '';
    if (footer) footer.style.display = '';
  }

  // --- LOCAL STORAGE KEYS (Yalnızca Mesajlar - Kategoriler, Sorular ve İstatistikler Canlı) ---
  const STORAGE_KEYS = {
    MESSAGES: 'sorBakalimMessages'
  };

  // --- STATE ---
  let categories = [];
  let questions = [];
  let stats = {
    loading: true,
    visitors30d: 0,
    visitorsGrowthText: '—',
    gamesPlayed: 0,
    categoryPlays: {}
  };
  let editingQuestionId = null;
  let stickyCategoryId = '';
  let questionPendingDeleteId = null;
  let categoryPendingDeleteId = null;
  let currentCategoryBase64 = '';
  let currentQuestionBase64 = '';
  let currentAnswerImageUrl = '';

  // --- DOM SELECTORS ---
  const el = {
    // Stats
    statVisitors: document.getElementById('statVisitors'),
    statVisitorsGrowth: document.getElementById('statVisitorsGrowth'),
    statGamesPlayed: document.getElementById('statGamesPlayed'),
    statTotalCategories: document.getElementById('statTotalCategories'),
    statTotalQuestions: document.getElementById('statTotalQuestions'),
    categoriesRankingGrid: document.getElementById('categoriesRankingGrid'),

    // Category Management
    categoryForm: document.getElementById('categoryForm'),
    categoryNameInput: document.getElementById('categoryNameInput'),
    categoryEmojiInput: document.getElementById('categoryEmojiInput'),
    categoryInfoInput: document.getElementById('categoryInfoInput'),
    categoryImageInput: document.getElementById('categoryImageInput'),
    categoryImagePreviewWrap: document.getElementById('categoryImagePreviewWrap'),
    categoryImagePreviewImg: document.getElementById('categoryImagePreviewImg'),
    removeCategoryImgBtn: document.getElementById('removeCategoryImgBtn'),
    categoryCardsGrid: document.getElementById('categoryCardsGrid'),
    categoryCountBadge: document.getElementById('categoryCountBadge'),

    // Question Management Form
    questionForm: document.getElementById('questionForm'),
    formTitle: document.getElementById('formTitle'),
    editBadgeIndicator: document.getElementById('editBadgeIndicator'),
    questionIdInput: document.getElementById('questionIdInput'),
    categorySelect: document.getElementById('categorySelect'),
    questionTextInput: document.getElementById('questionTextInput'),
    questionImageInput: document.getElementById('questionImageInput'),
    imagePreviewWrap: document.getElementById('imagePreviewWrap'),
    imagePreviewImg: document.getElementById('imagePreviewImg'),
    removeQuestionImgBtn: document.getElementById('removeQuestionImgBtn'),
    answerImageInput: document.getElementById('answerImageInput'),
    answerImagePreviewWrap: document.getElementById('answerImagePreviewWrap'),
    answerImagePreviewImg: document.getElementById('answerImagePreviewImg'),
    removeAnswerImgBtn: document.getElementById('removeAnswerImgBtn'),
    answerInput: document.getElementById('answerInput'),
    submitBtn: document.getElementById('submitBtn'),
    cancelEditBtn: document.getElementById('cancelEditBtn'),
    resetFormBtn: document.getElementById('resetFormBtn'),

    // Questions Table & Filters
    questionsTableBody: document.getElementById('questionsTableBody'),
    tableEmptyState: document.getElementById('tableEmptyState'),
    tableCountBadge: document.getElementById('tableCountBadge'),
    searchInput: document.getElementById('searchInput'),
    filterCategory: document.getElementById('filterCategory'),
    filterPoints: document.getElementById('filterPoints'),
    quickAddBtn: document.getElementById('quickAddBtn'),
    resetDataBtn: document.getElementById('resetDataBtn'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),

    // Modals
    deleteModal: document.getElementById('deleteModal'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    deleteModalQuestionText: document.getElementById('deleteModalQuestionText'),

    deleteCategoryModal: document.getElementById('deleteCategoryModal'),
    cancelDeleteCategoryBtn: document.getElementById('cancelDeleteCategoryBtn'),
    confirmDeleteCategoryBtn: document.getElementById('confirmDeleteCategoryBtn'),
    delCatModalDesc: document.getElementById('delCatModalDesc'),
    delCatWarningBox: document.getElementById('delCatWarningBox'),

    imageModal: document.getElementById('imageModal'),
    modalPreviewPic: document.getElementById('modalPreviewPic'),
    closeImageModalBtn: document.getElementById('closeImageModalBtn'),

    // Messages Modal & Buttons
    viewMessagesBtn: document.getElementById('viewMessagesBtn'),
    messagesCountBadge: document.getElementById('messagesCountBadge'),
    messagesModal: document.getElementById('messagesModal'),
    modalMessagesCount: document.getElementById('modalMessagesCount'),
    clearAllMessagesBtn: document.getElementById('clearAllMessagesBtn'),
    messagesListContainer: document.getElementById('messagesListContainer'),
    closeMessagesModalBtn: document.getElementById('closeMessagesModalBtn'),

    // Supabase Cloud Sync UI Elements
    syncSupabaseBtn: document.getElementById('syncSupabaseBtn'),
    supabaseSyncStatus: document.getElementById('supabaseSyncStatus'),
    supabaseStatusText: document.getElementById('supabaseStatusText'),

    // Admin Credits Top-Up Card
    adminAddCreditsForm: document.getElementById('adminAddCreditsForm'),
    adminCreditEmailInput: document.getElementById('adminCreditEmailInput'),
    adminCreditAmountInput: document.getElementById('adminCreditAmountInput'),
    adminAddCreditsBtn: document.getElementById('adminAddCreditsBtn'),
    adminCreditsResult: document.getElementById('adminCreditsResult'),
    adminOwnCreditsBadge: document.getElementById('adminOwnCreditsBadge'),

    // Toast Container
    toastContainer: document.getElementById('toastContainer')
  };

  // --- SUPABASE STATUS HELPER ---
  function updateSupabaseStatus(text, statusClass = '') {
    if (el.supabaseStatusText) el.supabaseStatusText.textContent = text;
    if (el.supabaseSyncStatus) {
      el.supabaseSyncStatus.classList.remove('online', 'error');
      if (statusClass) el.supabaseSyncStatus.classList.add(statusClass);
    }
  }

  // Helper: Refresh Admin's Own Live Credit Balance Badge
  async function refreshAdminOwnCredits() {
    const supabase = getAdminSupabaseClient();
    if (!supabase) return null;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data: row, error } = await supabase
        .from('user_game_credits')
        .select('games_remaining, total_purchased')
        .eq('user_id', user.id)
        .maybeSingle();

      const bal = (!error && row && typeof row.games_remaining === 'number') ? row.games_remaining : 0;
      if (el.adminOwnCreditsBadge) {
        el.adminOwnCreditsBadge.textContent = `🎟️ Kalan Oyun Hakkım: ${bal}`;
      }
      if (window.SorBakalimCredits && typeof window.SorBakalimCredits.fetchCredits === 'function') {
        window.SorBakalimCredits.fetchCredits().catch(() => {});
      }
      return { user, row, balance: bal };
    } catch (_) {
      return null;
    }
  }

  // --- INITIALIZATION ---
  async function init() {
    // 1. Strict Admin Session Verification (Hide UI & halt until verified)
    const supabase = getAdminSupabaseClient();
    if (!supabase) {
      window.location.replace("index.html");
      return;
    }

    try {
      const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
      if (sessionErr || !isAuthorizedAdmin(session)) {
        window.location.replace("index.html");
        return;
      }
      // Sunucu doğrulamalı JWT kontrolü (getUser) — yerel sahte oturumları engeller
      const { data: { user }, error: userErr } = await supabase.auth.getUser();
      if (userErr || !user || typeof user.email !== 'string' || user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
        window.location.replace("index.html");
        return;
      }
    } catch (authErr) {
      console.warn("Admin oturum doğrulaması başarısız:", authErr);
      window.location.replace("index.html");
      return;
    }

    // 2. Real-time Auth State Change Guard (Redirect immediately on sign out)
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !isAuthorizedAdmin(session)) {
        window.location.replace("index.html");
      }
    });

    // 3. Verified Admin — Reveal Admin UI and load live data
    revealAdminUI();
    refreshAdminOwnCredits();

    try {
      loadStats();
      renderCategoriesGrid();
      populateCategoryDropdowns();
      renderStats();
      renderQuestionsTable();
      updateMessagesBadge();
      setupEventListeners();

      // Supabase'den güncel satırları TEK ORTAK FONKSİYONDAN çek (Single Source of Truth)
      if (window.SorBakalimData && typeof window.SorBakalimData.loadGlobalCategories === 'function') {
        updateSupabaseStatus("Bağlanıyor...", "");
        try {
          const res = await window.SorBakalimData.loadGlobalCategories();
          if (res && res.success) {
            categories = window.SorBakalimData.getCategories();
            questions = window.SorBakalimData.getQuestions();
            renderCategoriesGrid();
            populateCategoryDropdowns();
            renderStats();
            renderQuestionsTable();
            updateSupabaseStatus(`Aktif (${res.count} Kategori)`, "online");
          } else {
            categories = window.SorBakalimData.getCategories();
            questions = window.SorBakalimData.getQuestions();
            renderCategoriesGrid();
            populateCategoryDropdowns();
            renderStats();
            renderQuestionsTable();
            updateSupabaseStatus("Çevrimdışı / Tablo Bekleniyor", "error");
          }
          await loadStats();
          renderStats();
        } catch (err) {
          console.warn("admin.html Supabase bağlantı uyarısı:", err);
          updateSupabaseStatus("Bağlantı Hatası", "error");
        }
      }
    } catch (err) {
      console.error("admin.html başlatılırken yakalanan hata:", err);
    }
  }

  // ==========================================================================
  // CATEGORIES LOGIC (CRUD)
  // ==========================================================================

  async function handleCategorySubmit(e) {
    e.preventDefault();

    const name = el.categoryNameInput.value.trim();
    if (!name) {
      showToast("Lütfen bir kategori adı girin.", "error");
      el.categoryNameInput.focus();
      return;
    }

    // Check duplicate name
    const nameExists = categories.some(c => c.name.toLowerCase() === name.toLowerCase());
    if (nameExists) {
      showToast(`'${name}' adında bir kategori zaten mevcut.`, "error");
      el.categoryNameInput.focus();
      return;
    }

    const emoji = el.categoryEmojiInput.value.trim() || "🎯";
    const info = el.categoryInfoInput.value.trim() || `${name} kategorisi hakkında sorular`;
    const img = currentCategoryBase64 || "";

    // Generate unique slug
    const slugBase = slugifyTurkish(name);
    let id = slugBase;
    let counter = 1;
    while (categories.some(c => c.id === id)) {
      id = `${slugBase}-${counter++}`;
    }

    const newCategory = {
      id: id,
      name: name,
      emoji: emoji,
      img: img,
      info: info,
      created_at: new Date().toISOString()
    };

    // Reset Form & Base64
    el.categoryForm.reset();
    el.categoryEmojiInput.value = "🎯";
    currentCategoryBase64 = '';
    if (el.categoryImageInput) el.categoryImageInput.value = '';
    if (el.categoryImagePreviewWrap) el.categoryImagePreviewWrap.style.display = 'none';
    if (el.categoryImagePreviewImg) el.categoryImagePreviewImg.src = '';

    updateSupabaseStatus("Kaydediliyor...", "");

    // Doğrudan Supabase'e yaz ve listeyi Supabase'den canlı yenile
    if (window.SorBakalimData && typeof window.SorBakalimData.saveCategory === 'function') {
      try {
        const res = await window.SorBakalimData.saveCategory(newCategory, []);
        if (res && res.success) {
          stickyCategoryId = newCategory.id;
          categories = window.SorBakalimData.getCategories();
          questions = window.SorBakalimData.getQuestions();
          renderCategoriesGrid();
          populateCategoryDropdowns();
          renderStats();
          renderQuestionsTable();

          showToast(`'${name}' kategorisi Supabase bulut veritabanına kaydedildi! 🌐`, "success");
          updateSupabaseStatus(`Aktif (${categories.length} Kategori)`, "online");
        } else {
          showToast(`Hata: ${res.error || 'Kategori kaydedilemedi'}`, "error");
          updateSupabaseStatus("Bağlantı Hatası", "error");
        }
      } catch (err) {
        showToast(`Hata: ${err.message || err}`, "error");
        updateSupabaseStatus("Bağlantı Hatası", "error");
      }
    } else {
      showToast("Supabase senkronizasyon motoru hazır değil.", "error");
    }
  }

  function promptDeleteCategory(catId) {
    const cat = categories.find(c => c.id === catId);
    if (!cat) return;

    categoryPendingDeleteId = catId;

    // Count how many questions belong to this category
    const catQuestionsCount = questions.filter(q => 
      q.categoryId === catId || 
      (q.category && q.category.toLowerCase() === cat.name.toLowerCase())
    ).length;

    if (el.delCatModalDesc) {
      el.delCatModalDesc.innerHTML = `<strong>${escapeHtml(cat.emoji)} ${escapeHtml(cat.name)}</strong> kategorisini silmek üzeresiniz.`;
    }

    if (el.delCatWarningBox) {
      el.delCatWarningBox.innerHTML = `⚠️ DİKKAT: Bu kategoriyi sildiğinizde, bu kategoriye ait <strong>${catQuestionsCount} adet soru</strong> da otomatik olarak sistemden ve oyundan silinecektir!`;
    }

    openModal(el.deleteCategoryModal);
  }

  async function confirmDeleteCategory() {
    if (!categoryPendingDeleteId) return;

    const cat = categories.find(c => c.id === categoryPendingDeleteId);
    const catName = cat ? cat.name : categoryPendingDeleteId;
    const catId = categoryPendingDeleteId;

    closeModal(el.deleteCategoryModal);
    categoryPendingDeleteId = null;

    updateSupabaseStatus("Siliniyor...", "");

    // Doğrudan Supabase'den sil ve listeyi Supabase'den canlı yenile
    if (window.SorBakalimData && typeof window.SorBakalimData.deleteCategory === 'function') {
      try {
        const res = await window.SorBakalimData.deleteCategory(catId);
        if (res && res.success) {
          if (stickyCategoryId === catId) stickyCategoryId = '';
          categories = window.SorBakalimData.getCategories();
          questions = window.SorBakalimData.getQuestions();
          renderCategoriesGrid();
          populateCategoryDropdowns();
          renderStats();
          renderQuestionsTable();

          showToast(`'${catName}' kategorisi Supabase veritabanından kalıcı olarak silindi. 🌐`, "info");
          updateSupabaseStatus(`Aktif (${categories.length} Kategori)`, "online");
        } else {
          showToast(`Silme hatası: ${res.error || 'Silinemedi'}`, "error");
          updateSupabaseStatus("Bağlantı Hatası", "error");
        }
      } catch (err) {
        showToast(`Silme hatası: ${err.message || err}`, "error");
        updateSupabaseStatus("Bağlantı Hatası", "error");
      }
    } else {
      showToast("Supabase senkronizasyon motoru hazır değil.", "error");
    }
  }

  function renderCategoriesGrid() {
    if (!el.categoryCardsGrid) return;

    if (el.categoryCountBadge) {
      el.categoryCountBadge.textContent = `${categories.length} Kategori`;
    }

    if (categories.length === 0) {
      el.categoryCardsGrid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 2.5rem; color: var(--text-dim);">
          <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">🏷️</div>
          <p style="font-weight: 600; color: #FFFFFF;">Henüz kategori eklenmemiş.</p>
          <p style="font-size: 0.85rem;">Soldaki formu kullanarak ilk kategorinizi ekleyebilirsiniz.</p>
        </div>
      `;
      return;
    }

    el.categoryCardsGrid.innerHTML = categories.map(cat => {
      // Count questions in this category
      const qCount = questions.filter(q => 
        q.categoryId === cat.id || 
        (q.category && q.category.toLowerCase() === cat.name.toLowerCase())
      ).length;

      const safeCatImg = sanitizeImageUrl(cat.img);
      const hasImg = safeCatImg.length > 5;
      const safeCatId = escapeHtml(cat.id);

      return `
        <div class="cat-admin-card" data-cat-id="${safeCatId}">
          <div class="cat-card-top">
            <div class="cat-emoji-avatar">
              ${hasImg ? `<img src="${escapeHtml(safeCatImg)}" alt="${escapeHtml(cat.name)}">` : escapeHtml(cat.emoji || '🎯')}
            </div>
            <div class="cat-card-details">
              <h4 class="cat-card-title" title="${escapeHtml(cat.name)}">${escapeHtml(cat.name)}</h4>
              <span class="cat-card-slug">id: ${safeCatId}</span>
              <p class="cat-card-desc" title="${escapeHtml(cat.info)}">${escapeHtml(cat.info || 'Açıklama belirtilmedi.')}</p>
            </div>
          </div>
          <div class="cat-card-bottom">
            <span class="cat-q-badge">${qCount} Soru</span>
            <button type="button" class="btn btn-danger btn-sm" data-action="delete-category" data-cat-id="${safeCatId}" title="Bu kategoriyi ve tüm sorularını sil">
              Sil
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  // ==========================================================================
  // QUESTIONS LOGIC (CRUD)
  // ==========================================================================

  function populateCategoryDropdowns() {
    // Populate Question Form Category Select (Preserve sticky selected category)
    if (el.categorySelect) {
      const currentSelected = el.categorySelect.value || stickyCategoryId;
      if (categories.length === 0) {
        el.categorySelect.innerHTML = `<option value="" disabled selected>Önce yukarıdan kategori ekleyin</option>`;
      } else {
        const hasValidSelected = Boolean(currentSelected && categories.some(c => c.id === currentSelected));
        el.categorySelect.innerHTML = `
          <option value="" disabled ${!hasValidSelected ? 'selected' : ''}>Kategori Seçin...</option>
          ${categories.map(c => `
            <option value="${escapeHtml(c.id)}" ${hasValidSelected && currentSelected === c.id ? 'selected' : ''}>
              ${escapeHtml(c.emoji || '🏷️')} ${escapeHtml(c.name)}
            </option>
          `).join('')}
        `;
        if (hasValidSelected) {
          el.categorySelect.value = currentSelected;
          stickyCategoryId = currentSelected;
        }
      }
    }

    // Populate Table Filter Category Select
    if (el.filterCategory) {
      const curFilter = el.filterCategory.value;
      el.filterCategory.innerHTML = `
        <option value="all">Tüm Kategoriler (${questions.length})</option>
        ${categories.map(c => {
          const count = questions.filter(q => q.categoryId === c.id || (q.category && q.category.toLowerCase() === c.name.toLowerCase())).length;
          return `<option value="${escapeHtml(c.id)}" ${curFilter === c.id ? 'selected' : ''}>
            ${escapeHtml(c.emoji || '🏷️')} ${escapeHtml(c.name)} (${count})
          </option>`;
        }).join('')}
      `;
    }
  }

  async function handleQuestionSubmit(e) {
    e.preventDefault();

    const categoryId = el.categorySelect.value;
    if (!categoryId) {
      showToast("Lütfen bir kategori seçin.", "error");
      el.categorySelect.focus();
      return;
    }

    const selectedCategory = categories.find(c => c.id === categoryId);
    const categoryName = selectedCategory ? selectedCategory.name : categoryId;
    const categoryEmoji = selectedCategory ? selectedCategory.emoji : "🎯";

    const questionText = el.questionTextInput.value.trim();
    if (!questionText) {
      showToast("Lütfen soru metnini yazın.", "error");
      el.questionTextInput.focus();
      return;
    }

    const answer = el.answerInput.value.trim();
    if (!answer) {
      showToast("Lütfen doğru cevabı belirtin.", "error");
      el.answerInput.focus();
      return;
    }

    const pointsRadio = document.querySelector('input[name="points"]:checked');
    const points = pointsRadio ? parseInt(pointsRadio.value, 10) : 200;
    const questionImgUrl = currentQuestionBase64 || "";
    const answerImgUrl = currentAnswerImageUrl || "";

    // Seçili kategoriyi yapışkan (sticky) olarak koru
    stickyCategoryId = categoryId;

    const questionObj = {
      id: editingQuestionId || ("q_" + Date.now() + "_" + Math.floor(Math.random() * 1000)),
      categoryId: categoryId,
      category: categoryName,
      categoryEmoji: categoryEmoji,
      points: points,
      question: questionText,
      answer: answer,
      imageUrl: questionImgUrl,
      question_image: questionImgUrl,
      answer_image: answerImgUrl
    };

    updateSupabaseStatus("Kaydediliyor...", "");
    resetQuestionForm(true);

    // Doğrudan Supabase'e yaz ve listeyi Supabase'den canlı yenile
    if (window.SorBakalimData && typeof window.SorBakalimData.saveQuestion === 'function') {
      try {
        const res = await window.SorBakalimData.saveQuestion(questionObj, categoryId);
        if (res && res.success) {
          stickyCategoryId = categoryId;
          categories = window.SorBakalimData.getCategories();
          questions = window.SorBakalimData.getQuestions();
          renderCategoriesGrid();
          populateCategoryDropdowns();
          renderStats();
          renderQuestionsTable();

          showToast(`Soru Supabase bulut veritabanına kaydedildi! 🌐`, "success");
          updateSupabaseStatus(`Aktif (${categories.length} Kategori)`, "online");
        } else {
          showToast(`Hata: ${res.error || 'Soru kaydedilemedi'}`, "error");
          updateSupabaseStatus("Bağlantı Hatası", "error");
        }
      } catch (err) {
        showToast(`Hata: ${err.message || err}`, "error");
        updateSupabaseStatus("Bağlantı Hatası", "error");
      }
    } else {
      showToast("Supabase senkronizasyon motoru hazır değil.", "error");
    }
  }

  function startEditQuestion(id) {
    const q = questions.find(item => item.id === id);
    if (!q) {
      showToast("Soru bulunamadı.", "error");
      return;
    }

    editingQuestionId = id;
    el.questionIdInput.value = q.id;

    // Set category select
    const matchingCat = categories.find(c => c.id === q.categoryId || c.name.toLowerCase() === (q.category || '').toLowerCase());
    if (matchingCat) {
      el.categorySelect.value = matchingCat.id;
      stickyCategoryId = matchingCat.id;
    }

    el.questionTextInput.value = q.question;
    el.answerInput.value = q.answer;
    currentQuestionBase64 = q.question_image || q.imageUrl || '';
    currentAnswerImageUrl = q.answer_image || '';

    // Set points radio
    const targetRadio = document.querySelector(`input[name="points"][value="${q.points}"]`);
    if (targetRadio) targetRadio.checked = true;

    // Update 1st (question) image preview
    if (currentQuestionBase64) {
      if (el.imagePreviewImg) el.imagePreviewImg.src = currentQuestionBase64;
      if (el.imagePreviewWrap) el.imagePreviewWrap.style.display = 'flex';
    } else {
      if (el.imagePreviewWrap) el.imagePreviewWrap.style.display = 'none';
      if (el.imagePreviewImg) el.imagePreviewImg.src = '';
    }

    // Update 2nd (answer) image preview
    if (currentAnswerImageUrl) {
      if (el.answerImagePreviewImg) el.answerImagePreviewImg.src = currentAnswerImageUrl;
      if (el.answerImagePreviewWrap) el.answerImagePreviewWrap.style.display = 'flex';
    } else {
      if (el.answerImagePreviewWrap) el.answerImagePreviewWrap.style.display = 'none';
      if (el.answerImagePreviewImg) el.answerImagePreviewImg.src = '';
    }

    // UI State changes
    el.formTitle.innerHTML = '✏️ Soruyu Düzenle';
    el.editBadgeIndicator.style.display = 'inline-block';
    el.submitBtn.textContent = 'Değişiklikleri Güncelle';
    el.cancelEditBtn.style.display = 'inline-flex';

    // Smooth scroll to form
    el.questionForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.questionTextInput.focus();
  }

  function resetQuestionForm(preserveCategory = true) {
    const prevCatId = preserveCategory && el.categorySelect ? (el.categorySelect.value || stickyCategoryId) : '';
    editingQuestionId = null;
    el.questionForm.reset();
    el.questionIdInput.value = '';
    el.formTitle.innerHTML = '➕ Yeni Soru Ekle';
    el.editBadgeIndicator.style.display = 'none';
    el.submitBtn.textContent = '💾 Kaydet';
    el.cancelEditBtn.style.display = 'none';
    currentQuestionBase64 = '';
    currentAnswerImageUrl = '';

    // Seçili kategoriyi koru (hızlı ardışık soru ekleme)
    if (prevCatId && el.categorySelect && categories.some(c => c.id === prevCatId)) {
      el.categorySelect.value = prevCatId;
      stickyCategoryId = prevCatId;
    }

    // Reset default points to 200
    const radio200 = document.querySelector('input[name="points"][value="200"]');
    if (radio200) radio200.checked = true;

    // Clear 1st (question) preview & file input
    if (el.questionImageInput) el.questionImageInput.value = '';
    if (el.imagePreviewWrap) el.imagePreviewWrap.style.display = 'none';
    if (el.imagePreviewImg) el.imagePreviewImg.src = '';

    // Clear 2nd (answer) preview & file input
    if (el.answerImageInput) el.answerImageInput.value = '';
    if (el.answerImagePreviewWrap) el.answerImagePreviewWrap.style.display = 'none';
    if (el.answerImagePreviewImg) el.answerImagePreviewImg.src = '';
  }

  function promptDeleteQuestion(id) {
    const q = questions.find(item => item.id === id);
    if (!q) return;

    questionPendingDeleteId = id;
    if (el.deleteModalQuestionText) {
      el.deleteModalQuestionText.textContent = `"${q.question}"`;
    }
    openModal(el.deleteModal);
  }

  async function confirmDeleteQuestion() {
    if (!questionPendingDeleteId) return;

    const q = questions.find(item => item.id === questionPendingDeleteId);
    const qId = questionPendingDeleteId;
    const catId = q ? q.categoryId : null;

    closeModal(el.deleteModal);
    questionPendingDeleteId = null;

    if (editingQuestionId === qId) {
      resetQuestionForm();
    }

    updateSupabaseStatus("Siliniyor...", "");

    // Doğrudan Supabase'den sil ve listeyi Supabase'den canlı yenile
    if (catId && window.SorBakalimData && typeof window.SorBakalimData.deleteQuestion === 'function') {
      try {
        const res = await window.SorBakalimData.deleteQuestion(qId, catId);
        if (res && res.success) {
          categories = window.SorBakalimData.getCategories();
          questions = window.SorBakalimData.getQuestions();
          renderCategoriesGrid();
          populateCategoryDropdowns();
          renderStats();
          renderQuestionsTable();

          showToast("Soru Supabase bulut veritabanından silindi! 🌐", "info");
          updateSupabaseStatus(`Aktif (${categories.length} Kategori)`, "online");
        } else {
          showToast(`Soru silme hatası: ${res.error || 'Silinemedi'}`, "error");
          updateSupabaseStatus("Bağlantı Hatası", "error");
        }
      } catch (err) {
        showToast(`Soru silme hatası: ${err.message || err}`, "error");
        updateSupabaseStatus("Bağlantı Hatası", "error");
      }
    } else {
      showToast("Supabase senkronizasyon motoru hazır değil.", "error");
    }
  }

  function renderQuestionsTable() {
    if (!el.questionsTableBody) return;

    const searchTerm = (el.searchInput ? el.searchInput.value.trim().toLowerCase() : '');
    const categoryFilter = (el.filterCategory ? el.filterCategory.value : 'all');
    const pointsFilter = (el.filterPoints ? el.filterPoints.value : 'all');

    const filtered = questions.filter(q => {
      // Category filter match
      if (categoryFilter !== 'all') {
        const cat = categories.find(c => c.id === categoryFilter);
        const matchesId = q.categoryId === categoryFilter;
        const matchesName = cat && q.category && q.category.toLowerCase() === cat.name.toLowerCase();
        if (!matchesId && !matchesName) return false;
      }

      // Points match
      if (pointsFilter !== 'all' && q.points.toString() !== pointsFilter) {
        return false;
      }

      // Search match
      if (searchTerm) {
        const inQuestion = (q.question || '').toLowerCase().includes(searchTerm);
        const inAnswer = (q.answer || '').toLowerCase().includes(searchTerm);
        const inCategory = (q.category || '').toLowerCase().includes(searchTerm);
        if (!inQuestion && !inAnswer && !inCategory) return false;
      }

      return true;
    });

    // Update count badge
    if (el.tableCountBadge) {
      el.tableCountBadge.textContent = `${filtered.length} / ${questions.length} Soru`;
    }

    if (filtered.length === 0) {
      el.questionsTableBody.innerHTML = '';
      if (el.tableEmptyState) el.tableEmptyState.style.display = 'flex';
      return;
    }

    if (el.tableEmptyState) el.tableEmptyState.style.display = 'none';

    el.questionsTableBody.innerHTML = filtered.map((q, idx) => {
      // Find category details
      const cat = categories.find(c => c.id === q.categoryId || (c.name && q.category && c.name.toLowerCase() === q.category.toLowerCase()));
      const catDisplayName = cat ? cat.name : (q.category || 'Genel');
      const emoji = cat ? (cat.emoji || '🎯') : (q.categoryEmoji || '🏷️');
      const pointClass = `pts-badge-${parseInt(q.points, 10) || 200}`;
      const qImg = sanitizeImageUrl(q.question_image || q.imageUrl || '');
      const aImg = sanitizeImageUrl(q.answer_image || '');
      const hasQuestionImage = qImg.length > 5;
      const hasAnswerImage = aImg.length > 5;
      const safeQId = escapeHtml(q.id);

      return `
        <tr data-id="${safeQId}">
          <td class="td-id">#${idx + 1}</td>
          <td class="td-category">
            <span class="cat-chip">
              <span>${escapeHtml(emoji)}</span>
              <span>${escapeHtml(catDisplayName)}</span>
            </span>
          </td>
          <td class="td-question">
            <div class="q-text-bold">${escapeHtml(q.question)}</div>
            ${hasQuestionImage ? `
              <div class="q-image-thumbnail" data-action="view-question-img" data-id="${safeQId}">
                Soru Görseli
              </div>
            ` : ''}
            ${hasAnswerImage ? `
              <div class="q-image-thumbnail" data-action="view-answer-img" data-id="${safeQId}">
                Cevap Görseli
              </div>
            ` : ''}
          </td>
          <td class="td-points">
            <span class="pts-badge ${pointClass}">${parseInt(q.points, 10) || 200} Puan</span>
          </td>
          <td class="td-answer" title="${escapeHtml(q.answer)}">
            ${escapeHtml(q.answer)}
          </td>
          <td class="td-actions">
            <div class="actions-wrap">
              <button type="button" class="btn-table-action btn-edit" data-action="edit-question" data-id="${safeQId}" title="Soruyu Düzenle">
                Düzenle
              </button>
              <button type="button" class="btn-table-action btn-delete" data-action="delete-question" data-id="${safeQId}" title="Soruyu Sil">
                Sil
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  // ==========================================================================
  // LIVE STATS ENGINE (100% Real Data — Zero Mock/Hardcoded Numbers)
  // ==========================================================================

  async function loadStats() {
    stats.loading = true;
    renderStats();

    try {
      if (window.SorBakalimAnalytics && typeof window.SorBakalimAnalytics.fetchAdminStats === 'function') {
        const live = await window.SorBakalimAnalytics.fetchAdminStats(categories);
        stats = {
          loading: false,
          visitors30d: live.visitors30d || 0,
          visitorsGrowthText: live.visitorsGrowthText || '—',
          visitorsGrowthClass: live.visitorsGrowthClass || '',
          gamesPlayed: live.gamesPlayed || 0,
          categoryPlays: live.categoryPlays || {}
        };
      } else {
        stats = {
          loading: false,
          visitors30d: 0,
          visitorsGrowthText: '—',
          visitorsGrowthClass: '',
          gamesPlayed: 0,
          categoryPlays: {}
        };
      }
    } catch (e) {
      console.warn("Canlı istatistikler yüklenemedi:", e);
      stats = {
        loading: false,
        visitors30d: 0,
        visitorsGrowthText: '—',
        visitorsGrowthClass: '',
        gamesPlayed: 0,
        categoryPlays: {}
      };
    }
  }

  function renderStats() {
    if (el.statVisitors) {
      el.statVisitors.textContent = stats.loading
        ? '—'
        : Number(stats.visitors30d || 0).toLocaleString('tr-TR');
    }

    if (el.statVisitorsGrowth) {
      el.statVisitorsGrowth.textContent = stats.loading
        ? '—'
        : (stats.visitorsGrowthText || '—');
    }

    if (el.statGamesPlayed) {
      el.statGamesPlayed.textContent = stats.loading
        ? '—'
        : Number(stats.gamesPlayed || 0).toLocaleString('tr-TR');
    }

    if (el.statTotalCategories) {
      el.statTotalCategories.textContent = categories.length;
    }

    if (el.statTotalQuestions) {
      el.statTotalQuestions.textContent = questions.length;
    }

    // Render live category leaderboard
    if (el.categoriesRankingGrid) {
      if (stats.loading) {
        el.categoriesRankingGrid.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; color: var(--text-dim); padding: 1rem;">
            Canlı istatistikler yükleniyor...
          </div>
        `;
        return;
      }

      const countsMap = { ...(stats.categoryPlays || {}) };
      // Aktif kategorileri 0 oyun ile dahil et (hiç oynanmadıysa temiz 0 oyun göster)
      categories.forEach(c => {
        if (c && c.name && !(c.name in countsMap)) {
          countsMap[c.name] = 0;
        }
      });

      const playEntries = Object.entries(countsMap)
        .sort((a, b) => b[1] - a[1]);

      if (playEntries.length === 0) {
        el.categoriesRankingGrid.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; color: var(--text-dim); padding: 1rem;">
            Henüz kategori oyunu verisi kaydedilmedi.
          </div>
        `;
        return;
      }

      const maxPlays = Math.max(...playEntries.map(e => e[1]), 0);

      el.categoriesRankingGrid.innerHTML = playEntries.slice(0, 6).map(([catName, count], index) => {
        const percentage = maxPlays > 0 ? Math.round((count / maxPlays) * 100) : 0;
        let rankClass = "rank-other";
        if (index === 0) rankClass = "rank-1";
        else if (index === 1) rankClass = "rank-2";
        else if (index === 2) rankClass = "rank-3";

        const cat = categories.find(c => c.name.toLowerCase() === catName.toLowerCase());
        const emoji = cat ? (cat.emoji || "🎯") : "🏷️";

        return `
          <div class="ranking-item">
            <div class="ranking-item-top">
              <div class="ranking-info">
                <span class="ranking-badge ${rankClass}">#${index + 1}</span>
                <span class="ranking-name">${escapeHtml(emoji)} ${escapeHtml(catName)}</span>
              </div>
              <span class="ranking-count">${Number(count).toLocaleString('tr-TR')} oyun</span>
            </div>
            <div class="ranking-progress-track">
              <div class="ranking-progress-fill" style="width: ${percentage}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // ==========================================================================
  // BACKUP & RESET LOGIC
  // ==========================================================================

  async function resetAllToDefault() {
    if (confirm("Supabase bulut veritabanındaki güncel kategori ve soruları yeniden çekip ekranı yenilemek istiyor musunuz?")) {
      if (window.SorBakalimData && typeof window.SorBakalimData.loadGlobalCategories === 'function') {
        updateSupabaseStatus("Yenileniyor...", "");
        try {
          const res = await window.SorBakalimData.loadGlobalCategories(true);
          categories = window.SorBakalimData.getCategories();
          questions = window.SorBakalimData.getQuestions();
          resetQuestionForm();
          renderCategoriesGrid();
          populateCategoryDropdowns();
          renderStats();
          renderQuestionsTable();
          updateSupabaseStatus(`Aktif (${categories.length} Kategori)`, "online");
          showToast("Kategoriler ve sorular Supabase'den başarıyla yenilendi. 🌐", "success");
        } catch (err) {
          showToast("Yenileme hatası: " + (err.message || err), "error");
          updateSupabaseStatus("Bağlantı Hatası", "error");
        }
      }
    }
  }

  function exportAllDataJson() {
    try {
      const backupData = {
        app: "Sor Bakalım",
        exportDate: new Date().toISOString(),
        categories: categories,
        questions: questions,
        stats: stats
      };

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `sor_bakalim_yedek_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      showToast("Tüm kategori ve sorular JSON dosyası olarak indirildi.", "success");
    } catch (e) {
      showToast("Dışa aktarma başarısız: " + e.message, "error");
    }
  }

  // ==========================================================================
  // HELPERS & MODALS
  // ==========================================================================

  /**
   * Dosyayı FileReader API kullanarak Base64 Data URL'e dönüştürür.
   * Tarayıcı localStorage hafıza limitini aşmamak için yüksek çözünürlüklü
   * fotoğrafları canvas ile makul boyutlara optimize eder.
   */
  function readFileAsBase64(file, maxWidth = 800, maxHeight = 800) {
    return new Promise((resolve, reject) => {
      if (!file) {
        resolve('');
        return;
      }
      if (!file.type || !file.type.startsWith('image/')) {
        reject(new Error("Lütfen geçerli bir görsel dosyası (PNG, JPG, WEBP vb.) seçin."));
        return;
      }

      const reader = new FileReader();
      reader.onload = function (e) {
        const dataUrl = e.target.result;
        const img = new Image();
        img.onload = function () {
          // Eğer görsel zaten belirlenen boyutlardan küçükse ve boyutu 250KB'dan azsa doğrudan kabul et
          if (img.width <= maxWidth && img.height <= maxHeight && file.size < 250 * 1024) {
            resolve(dataUrl);
            return;
          }

          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          // JPEG formatında Base64 üret
          const optimized = canvas.toDataURL('image/jpeg', 0.85);
          resolve(optimized);
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      };
      reader.onerror = err => reject(err);
      reader.readAsDataURL(file);
    });
  }

  function sanitizeImageUrl(url) {
    if (!url || typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed;
    try {
      const parsed = new URL(trimmed, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed;
    } catch (_) {}
    return '';
  }

  function viewQuestionImage(id) {
    const q = questions.find(item => item.id === id);
    const imgUrl = sanitizeImageUrl(q && (q.question_image || q.imageUrl));
    if (!imgUrl || !el.imageModal || !el.modalPreviewPic) return;
    el.modalPreviewPic.src = imgUrl;
    openModal(el.imageModal);
  }

  function viewAnswerImage(id) {
    const q = questions.find(item => item.id === id);
    const imgUrl = sanitizeImageUrl(q && q.answer_image);
    if (!imgUrl || !el.imageModal || !el.modalPreviewPic) return;
    el.modalPreviewPic.src = imgUrl;
    openModal(el.imageModal);
  }

  function viewImageModal(url) {
    const safeUrl = sanitizeImageUrl(url);
    if (!safeUrl || !el.imageModal || !el.modalPreviewPic) return;
    el.modalPreviewPic.src = safeUrl;
    openModal(el.imageModal);
  }

  function openModal(modal) {
    if (modal) {
      modal.classList.add('active');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeModal(modal) {
    if (modal) {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    }
  }

  function showToast(message, type = 'info') {
    if (!el.toastContainer) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    if (type === 'error') icon = '⚠️';

    toast.innerHTML = `
      <div class="toast-icon">${icon}</div>
      <div class="toast-message">${escapeHtml(message)}</div>
    `;

    el.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast-hiding');
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3500);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function slugifyTurkish(text) {
    const trMap = {
      'ç': 'c', 'Ç': 'c',
      'ğ': 'g', 'Ğ': 'g',
      'ı': 'i', 'I': 'i', 'İ': 'i',
      'ö': 'o', 'Ö': 'o',
      'ş': 's', 'Ş': 's',
      'ü': 'u', 'Ü': 'u'
    };
    return text
      .split('')
      .map(char => trMap[char] || char)
      .join('')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/[\s-]+/g, '-');
  }

  function isValidHttpUrl(string) {
    try {
      const url = new URL(string);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch (_) {
      return false;
    }
  }

  function debounce(fn, delay) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  // ==========================================================================
  // INCOMING CONTACT MESSAGES (sorBakalimMessages)
  // ==========================================================================

  function getStoredMessages() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MESSAGES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  }

  function saveStoredMessages(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.MESSAGES, JSON.stringify(list));
    } catch (e) {
      console.warn('Mesajlar kaydedilemedi:', e);
    }
  }

  function updateMessagesBadge() {
    const list = getStoredMessages();
    if (el.messagesCountBadge) {
      el.messagesCountBadge.textContent = list.length;
      el.messagesCountBadge.style.display = list.length > 0 ? 'inline-block' : 'none';
    }
  }

  function renderMessagesList() {
    const list = getStoredMessages();
    if (el.modalMessagesCount) {
      el.modalMessagesCount.textContent = `${list.length} Mesaj`;
    }
    if (el.clearAllMessagesBtn) {
      el.clearAllMessagesBtn.style.display = list.length > 0 ? 'inline-block' : 'none';
    }

    if (!el.messagesListContainer) return;

    if (list.length === 0) {
      el.messagesListContainer.innerHTML = `
        <div style="text-align: center; padding: 40px 20px; color: var(--text-muted); background: #FFF9F2; border: 2px dashed var(--border-color); border-radius: var(--radius-md);">
          <div style="font-size: 2.5rem; margin-bottom: 8px;">📭</div>
          <h4 style="font-family: var(--font-display); font-size: 1.15rem; font-weight: 800; color: var(--text-main); margin-bottom: 4px;">Gelen Mesaj Yok</h4>
          <p style="font-size: 0.9rem; margin: 0;">iletisim.html sayfasından gönderilen form mesajları burada listelenir.</p>
        </div>
      `;
      return;
    }

    el.messagesListContainer.innerHTML = list.map((msg, idx) => {
      const safeName = escapeHtml(msg.name || 'İsimsiz');
      const safeEmail = escapeHtml(msg.email || '');
      const safeSubject = escapeHtml(msg.subject || 'Genel İletişim');
      const safeDate = escapeHtml(msg.dateFormatted || (msg.date ? new Date(msg.date).toLocaleString('tr-TR') : ''));
      const safeMessage = escapeHtml(msg.message || '');
      const safeMsgId = escapeHtml(msg.id || 'msg_' + idx);

      return `
        <div class="message-item-card" data-id="${safeMsgId}" style="background: #FFF9F2; border: 2px solid var(--border-color); box-shadow: 0 3px 0 var(--border-color); border-radius: var(--radius-md); padding: 16px; position: relative;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; flex-wrap: wrap; gap: 8px;">
            <div>
              <span style="display: inline-block; font-size: 0.78rem; font-weight: 800; background: var(--primary-orange-light); color: var(--primary-orange-deep); padding: 2px 8px; border-radius: 9999px; border: 1px solid var(--border-color); margin-bottom: 4px;">
                ${safeSubject}
              </span>
              <h4 style="font-family: var(--font-display); font-size: 1.05rem; font-weight: 800; color: var(--text-main); margin: 0;">
                ${safeName}
              </h4>
              <a href="mailto:${safeEmail}" style="font-size: 0.88rem; font-weight: 600; color: var(--primary-orange); text-decoration: underline;">
                ${safeEmail}
              </a>
            </div>
            <div style="text-align: right;">
              <span style="font-size: 0.78rem; font-weight: 600; color: var(--text-dim); display: block; margin-bottom: 6px;">
                ${safeDate}
              </span>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete-message" data-msg-id="${safeMsgId}" title="Bu mesajı sil" style="padding: 4px 10px; font-size: 0.78rem;">
                Sil
              </button>
            </div>
          </div>
          <div style="background: #FFFFFF; border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 12px; font-size: 0.92rem; font-weight: 500; color: var(--text-main); white-space: pre-wrap; line-height: 1.45;">
            ${safeMessage}
          </div>
        </div>
      `;
    }).join('');
  }

  function openMessagesModal() {
    renderMessagesList();
    openModal(el.messagesModal);
  }

  function deleteSingleMessage(msgId) {
    let list = getStoredMessages();
    list = list.filter(m => m.id !== msgId);
    saveStoredMessages(list);
    updateMessagesBadge();
    renderMessagesList();
    showToast('Mesaj başarıyla silindi.', 'info');
  }

  function clearAllMessages() {
    if (!confirm('Tüm gelen mesajları kalıcı olarak silmek istediğinize emin misiniz?')) return;
    saveStoredMessages([]);
    updateMessagesBadge();
    renderMessagesList();
    showToast('Tüm mesajlar temizlendi.', 'info');
  }

  // ==========================================================================
  // EVENT LISTENERS
  // ==========================================================================

  function setupEventListeners() {
    // Delegated clicks for category cards, questions table, and messages list (XSS-safe)
    if (el.categoryCardsGrid) {
      el.categoryCardsGrid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action="delete-category"]');
        if (btn && btn.dataset.catId) {
          promptDeleteCategory(btn.dataset.catId);
        }
      });
    }

    if (el.questionsTableBody) {
      el.questionsTableBody.addEventListener('click', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target || !target.dataset.id) return;
        const action = target.dataset.action;
        const id = target.dataset.id;
        if (action === 'view-question-img') viewQuestionImage(id);
        else if (action === 'view-answer-img') viewAnswerImage(id);
        else if (action === 'edit-question') startEditQuestion(id);
        else if (action === 'delete-question') promptDeleteQuestion(id);
      });
    }

    if (el.messagesListContainer) {
      el.messagesListContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action="delete-message"]');
        if (btn && btn.dataset.msgId) {
          deleteSingleMessage(btn.dataset.msgId);
        }
      });
    }

    // Category Form Submit
    if (el.categoryForm) {
      el.categoryForm.addEventListener('submit', handleCategorySubmit);
    }

    // Category Delete Confirmation
    if (el.confirmDeleteCategoryBtn) {
      el.confirmDeleteCategoryBtn.addEventListener('click', confirmDeleteCategory);
    }
    if (el.cancelDeleteCategoryBtn) {
      el.cancelDeleteCategoryBtn.addEventListener('click', () => closeModal(el.deleteCategoryModal));
    }

    // Question Form Submit
    if (el.questionForm) {
      el.questionForm.addEventListener('submit', handleQuestionSubmit);
    }
    if (el.categorySelect) {
      el.categorySelect.addEventListener('change', () => {
        stickyCategoryId = el.categorySelect.value || '';
      });
    }
    if (el.cancelEditBtn) {
      el.cancelEditBtn.addEventListener('click', () => resetQuestionForm(true));
    }
    if (el.resetFormBtn) {
      el.resetFormBtn.addEventListener('click', () => resetQuestionForm(true));
    }

    // Category Image File Select (Supabase Storage 'category-images' -> Public URL, Base64 fallback)
    if (el.categoryImageInput) {
      el.categoryImageInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          let imageUrl = '';
          let uploadedToCloud = false;
          if (window.SorBakalimData && typeof window.SorBakalimData.uploadImage === 'function') {
            showToast("Kategori görseli yükleniyor...", "info");
            const res = await window.SorBakalimData.uploadImage(file, 'categories', 400, 400);
            imageUrl = res.url;
            uploadedToCloud = Boolean(res.storage);
          } else {
            imageUrl = await readFileAsBase64(file, 400, 400);
          }
          currentCategoryBase64 = imageUrl;
          if (el.categoryImagePreviewImg) el.categoryImagePreviewImg.src = imageUrl;
          if (el.categoryImagePreviewWrap) el.categoryImagePreviewWrap.style.display = 'flex';
          showToast(
            uploadedToCloud
              ? "Kategori görseli Supabase Storage'a yüklendi! ☁️"
              : "Kategori görseli yüklendi (Storage kovası hazır olduğunda buluta aktarılır).",
            uploadedToCloud ? "success" : "info"
          );
        } catch (err) {
          showToast(err.message || "Görsel yüklenemedi.", "error");
        }
      });
    }

    if (el.removeCategoryImgBtn) {
      el.removeCategoryImgBtn.addEventListener('click', () => {
        currentCategoryBase64 = '';
        if (el.categoryImageInput) el.categoryImageInput.value = '';
        if (el.categoryImagePreviewWrap) el.categoryImagePreviewWrap.style.display = 'none';
        if (el.categoryImagePreviewImg) el.categoryImagePreviewImg.src = '';
      });
    }

    // Question Image File Select (Supabase Storage 'category-images' -> Public URL, Base64 fallback)
    if (el.questionImageInput) {
      el.questionImageInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          let imageUrl = '';
          let uploadedToCloud = false;
          if (window.SorBakalimData && typeof window.SorBakalimData.uploadImage === 'function') {
            showToast("Soru görseli yükleniyor...", "info");
            const res = await window.SorBakalimData.uploadImage(file, 'questions', 800, 800);
            imageUrl = res.url;
            uploadedToCloud = Boolean(res.storage);
          } else {
            imageUrl = await readFileAsBase64(file, 800, 800);
          }
          currentQuestionBase64 = imageUrl;
          if (el.imagePreviewImg) el.imagePreviewImg.src = imageUrl;
          if (el.imagePreviewWrap) el.imagePreviewWrap.style.display = 'flex';
          showToast(
            uploadedToCloud
              ? "Soru görseli Supabase Storage'a yüklendi! ☁️"
              : "Soru görseli yüklendi (Storage kovası hazır olduğunda buluta aktarılır).",
            uploadedToCloud ? "success" : "info"
          );
        } catch (err) {
          showToast(err.message || "Görsel yüklenemedi.", "error");
        }
      });
    }

    if (el.removeQuestionImgBtn) {
      el.removeQuestionImgBtn.addEventListener('click', () => {
        currentQuestionBase64 = '';
        if (el.questionImageInput) el.questionImageInput.value = '';
        if (el.imagePreviewWrap) el.imagePreviewWrap.style.display = 'none';
        if (el.imagePreviewImg) el.imagePreviewImg.src = '';
      });
    }

    // Answer Image File Select (Separate second photo shown only on answer reveal)
    if (el.answerImageInput) {
      el.answerImageInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          let imageUrl = '';
          let uploadedToCloud = false;
          if (window.SorBakalimData && typeof window.SorBakalimData.uploadImage === 'function') {
            showToast("Cevap görseli yükleniyor...", "info");
            const res = await window.SorBakalimData.uploadImage(file, 'answers', 800, 800);
            imageUrl = res.url;
            uploadedToCloud = Boolean(res.storage);
          } else {
            imageUrl = await readFileAsBase64(file, 800, 800);
          }
          currentAnswerImageUrl = imageUrl;
          if (el.answerImagePreviewImg) el.answerImagePreviewImg.src = imageUrl;
          if (el.answerImagePreviewWrap) el.answerImagePreviewWrap.style.display = 'flex';
          showToast(
            uploadedToCloud
              ? "Cevap görseli Supabase Storage'a yüklendi! ☁️"
              : "Cevap görseli yüklendi (Storage kovası hazır olduğunda buluta aktarılır).",
            uploadedToCloud ? "success" : "info"
          );
        } catch (err) {
          showToast(err.message || "Cevap görseli yüklenemedi.", "error");
        }
      });
    }

    if (el.removeAnswerImgBtn) {
      el.removeAnswerImgBtn.addEventListener('click', () => {
        currentAnswerImageUrl = '';
        if (el.answerImageInput) el.answerImageInput.value = '';
        if (el.answerImagePreviewWrap) el.answerImagePreviewWrap.style.display = 'none';
        if (el.answerImagePreviewImg) el.answerImagePreviewImg.src = '';
      });
    }

    // Question Filters & Search
    if (el.searchInput) {
      el.searchInput.addEventListener('input', debounce(renderQuestionsTable, 250));
    }
    if (el.filterCategory) {
      el.filterCategory.addEventListener('change', renderQuestionsTable);
    }
    if (el.filterPoints) {
      el.filterPoints.addEventListener('change', renderQuestionsTable);
    }

    // Question Delete Confirmation
    if (el.confirmDeleteBtn) {
      el.confirmDeleteBtn.addEventListener('click', confirmDeleteQuestion);
    }
    if (el.cancelDeleteBtn) {
      el.cancelDeleteBtn.addEventListener('click', () => closeModal(el.deleteModal));
    }

    // Image Preview Modal Close
    if (el.closeImageModalBtn) {
      el.closeImageModalBtn.addEventListener('click', () => closeModal(el.imageModal));
    }

    function showAdminCreditResult(message, isSuccess) {
      if (!el.adminCreditsResult) return;
      el.adminCreditsResult.textContent = isSuccess ? `✅ ${message}` : `⚠️ ${message}`;
      el.adminCreditsResult.style.background = isSuccess ? '#D1FAE5' : '#FFEAE8';
      el.adminCreditsResult.style.color = isSuccess ? '#065F46' : '#DC2626';
      el.adminCreditsResult.style.border = isSuccess ? '1.5px solid #10B981' : '1.5px solid #DC2626';
      el.adminCreditsResult.style.display = 'block';
    }

    // Admin Credits Top-Up Form
    if (el.adminAddCreditsForm) {
      el.adminAddCreditsForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const emailValue = (el.adminCreditEmailInput ? el.adminCreditEmailInput.value.trim().toLowerCase() : '');
        const amountValue = (el.adminCreditAmountInput ? el.adminCreditAmountInput.value : '');
        const parsedAmount = parseInt(amountValue, 10);

        if (!emailValue || !emailValue.includes('@')) {
          showToast("Lütfen geçerli bir e-posta adresi girin.", "error");
          if (el.adminCreditEmailInput) el.adminCreditEmailInput.focus();
          return;
        }
        if (isNaN(parsedAmount) || parsedAmount <= 0) {
          showToast("Lütfen 1 veya daha büyük bir oyun adedi girin.", "error");
          if (el.adminCreditAmountInput) el.adminCreditAmountInput.focus();
          return;
        }

        const supabase = getAdminSupabaseClient();
        if (!supabase) {
          showToast("Supabase bağlantısı hazır değil.", "error");
          return;
        }

        const btn = el.adminAddCreditsBtn;
        const originalBtnText = btn ? btn.textContent : '➕ Oyun Hakkı Ekle';
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Ekleniyor...";
        }
        if (el.adminCreditsResult) {
          el.adminCreditsResult.style.display = 'none';
        }

        try {
          // Yalnızca sunucu doğrulamalı SECURITY DEFINER RPC kullan (istemciden doğrudan upsert yapılmaz)
          const { data: rpcData, error: rpcError } = await supabase.rpc('admin_add_credits', {
            target_email: emailValue,
            amount: parsedAmount
          });

          if (!rpcError && rpcData !== null && rpcData !== undefined) {
            const successMsg = `${emailValue} hesabına +${parsedAmount} oyun hakkı eklendi. Yeni bakiye: ${rpcData}`;
            showAdminCreditResult(successMsg, true);
            showToast(`Oyun hakkı eklendi! Yeni bakiye: ${rpcData}`, "success");
            await refreshAdminOwnCredits();
            return;
          }

          if (rpcError) {
            console.warn("admin_add_credits RPC hatası:", rpcError.message);
          }

          const rawErr = String((rpcError && rpcError.message) || "").toLowerCase();
          let errMsg = `'${emailValue}' e-posta adresine ait kayıt bulunamadı. Kullanıcının önce kayıt olup giriş yapması gerekir.`;
          if (rawErr.includes("unauthorized") || rawErr.includes("forbidden") || rawErr.includes("permission")) {
            errMsg = "Bu işlem için yönetici yetkisi gerekiyor.";
          } else if (rawErr.includes("not found") || rawErr.includes("no user")) {
            errMsg = `'${emailValue}' e-posta adresine ait kullanıcı bulunamadı.`;
          } else if (rpcError) {
            errMsg = "Oyun hakkı eklenirken bir sunucu hatası oluştu. Lütfen tekrar deneyin.";
          }

          showAdminCreditResult(`Hata: ${errMsg}`, false);
          showToast(`Hata: ${errMsg}`, "error");
        } catch (err) {
          console.warn("admin_add_credits istisnası:", err);
          const errMsg = "İşlem sırasında bağlantı hatası oluştu. Lütfen tekrar deneyin.";
          showAdminCreditResult(errMsg, false);
          showToast(errMsg, "error");
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = originalBtnText;
          }
        }
      });
    }

    // Reset Data & Export Buttons
    if (el.resetDataBtn) {
      el.resetDataBtn.addEventListener('click', resetAllToDefault);
    }
    if (el.exportJsonBtn) {
      el.exportJsonBtn.addEventListener('click', exportAllDataJson);
    }

    // Messages Modal Listeners
    if (el.viewMessagesBtn) {
      el.viewMessagesBtn.addEventListener('click', openMessagesModal);
    }
    if (el.closeMessagesModalBtn) {
      el.closeMessagesModalBtn.addEventListener('click', () => closeModal(el.messagesModal));
    }
    if (el.clearAllMessagesBtn) {
      el.clearAllMessagesBtn.addEventListener('click', clearAllMessages);
    }

    // Supabase Cloud Sync Buttons
    if (el.syncSupabaseBtn) {
      el.syncSupabaseBtn.addEventListener('click', async () => {
        if (!window.SorBakalimData || typeof window.SorBakalimData.loadGlobalCategories !== 'function') {
          showToast("Supabase senkronizasyon motoru henüz hazır değil.", "warning");
          return;
        }
        updateSupabaseStatus("Eşitleniyor...", "");
        showToast("Supabase bulut veritabanıyla eşitleniyor...", "info");
        try {
          const res = await window.SorBakalimData.loadGlobalCategories(true);
          categories = window.SorBakalimData.getCategories();
          questions = window.SorBakalimData.getQuestions();
          renderCategoriesGrid();
          populateCategoryDropdowns();
          renderStats();
          renderQuestionsTable();

          if (res.success) {
            updateSupabaseStatus(`Aktif (${res.count} Kategori)`, "online");
            showToast(`Bulut senkronizasyonu tamamlandı! (${res.count} kategori güncellendi) 🌐`, "success");
          } else {
            updateSupabaseStatus("Bağlantı Uyarısı", "error");
            showToast(`Supabase bulut uyarısı: ${res.error || 'Tablo kontrol ediniz'}`, "warning");
          }
        } catch (err) {
          updateSupabaseStatus("Hata", "error");
          showToast(`Senkronizasyon hatası: ${err.message || err}`, "error");
        }
      });
    }

    // Live Supabase Sync Event Listener (Triggers when data arrives from cloud)
    window.addEventListener('sorBakalimDataSynced', (e) => {
      if (window.SorBakalimData) {
        categories = window.SorBakalimData.getCategories();
        questions = window.SorBakalimData.getQuestions();
      } else {
        categories = (e.detail && e.detail.categories) || [];
        questions = (e.detail && e.detail.questions) || [];
      }
      renderCategoriesGrid();
      populateCategoryDropdowns();
      renderStats();
      renderQuestionsTable();
      const count = (e.detail && e.detail.count) || categories.length;
      updateSupabaseStatus(`Aktif (${count} Kategori)`, "online");
    });

    // Quick Add button
    if (el.quickAddBtn) {
      el.quickAddBtn.addEventListener('click', () => {
        resetQuestionForm();
        if (el.questionTextInput) el.questionTextInput.focus();
      });
    }

    // Modals backdrop and escape key
    window.addEventListener('click', (e) => {
      if (e.target === el.deleteModal) closeModal(el.deleteModal);
      if (e.target === el.deleteCategoryModal) closeModal(el.deleteCategoryModal);
      if (e.target === el.imageModal) closeModal(el.imageModal);
      if (e.target === el.messagesModal) closeModal(el.messagesModal);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal(el.deleteModal);
        closeModal(el.deleteCategoryModal);
        closeModal(el.imageModal);
        closeModal(el.messagesModal);
      }
    });
  }

  // --- GLOBAL EXPORTS (For inline button clicks) ---
  window.SorBakalimAdmin = {
    setCategoryEmoji: function (emoji) {
      if (el.categoryEmojiInput) {
        el.categoryEmojiInput.value = emoji;
      }
    },
    deleteCategory: promptDeleteCategory,
    editQuestion: startEditQuestion,
    deleteQuestion: promptDeleteQuestion,
    viewImage: viewImageModal,
    viewQuestionImage: viewQuestionImage,
    viewAnswerImage: viewAnswerImage,
    deleteSingleMessage: deleteSingleMessage
  };

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

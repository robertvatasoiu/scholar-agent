/**
 * ScholarAgent — Frontend Client
 * Integrat cu FastAPI Semantic RAG Backend & Client-Side Fallback
 */

// Optional active-session E-nformation HAN hosts (user-added; session tokens rotate per session)
function loadEnformationHosts() {
  try {
    const raw = localStorage.getItem('scholar_enformation_hosts_v2');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    // ignore
  }
  return {};
}

const _savedEzproxy = localStorage.getItem('scholar_ezproxy');
const _cleanEzproxy = (_savedEzproxy && _savedEzproxy.includes('am.e-nformation.ro')) ? '' : (_savedEzproxy || '');
const _savedEnfEnabled = localStorage.getItem('scholar_enformation_enabled');

// Application State
const state = {
  currentQuery: '',
  papers: [],
  filteredPapers: [],
  activeFilter: 'all',
  currentSort: 'semantic', // 'semantic', 'citations', 'year_desc'
  limitPerPage: parseInt(localStorage.getItem('scholar_limit') || '25', 10),
  yearFrom: null,
  yearTo: null,
  currentPage: 1,
  isLoadingMore: false,
  selectedPaper: null,
  isSearching: false,
  backendOnline: false,
  settings: {
    backendUrl: localStorage.getItem('scholar_backend_url') || (window.location.port === '8000' ? '' : 'http://localhost:8000'),
    enformationEnabled: _savedEnfEnabled === null ? true : _savedEnfEnabled === 'true',
    enformationInstitution: localStorage.getItem('scholar_enformation_inst') || 'PoliBuc',
    enformationHosts: loadEnformationHosts(),
    ezproxy: _cleanEzproxy,
    geminiKey: localStorage.getItem('scholar_gemini_key') || '',
    openalexKey: localStorage.getItem('scholar_openalex_key') || '',
    ieeeKey: localStorage.getItem('scholar_ieee_key') || '',
    elsevierKey: localStorage.getItem('scholar_elsevier_key') || '',
    email: localStorage.getItem('scholar_email') || 'academic.researcher@scholaragent.app'
  }
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
  if (window.lucide) window.lucide.createIcons();

  initThemeToggle();
  initSettingsUI();
  initEnformationGuide();
  initEventListeners();
  checkBackendHealth();

  const urlParams = new URLSearchParams(window.location.search);
  const fromParam = urlParams.get('from');
  const toParam = urlParams.get('to');
  const yearFromEl = document.getElementById('year-from');
  const yearToEl = document.getElementById('year-to');
  if (yearFromEl && fromParam) yearFromEl.value = fromParam;
  if (yearToEl && toParam) yearToEl.value = toParam;
  getYearRange();

  const q = urlParams.get('q');
  if (q) {
    const searchInput = document.getElementById('search-query');
    if (searchInput) searchInput.value = q;
    updateClearSearchButton();
    executeSearch(q);
  }
});

/* ==========================================================================
   0. Theme (Light / Dark) & Home Reset
   ========================================================================== */
function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  localStorage.setItem('scholar_theme', isDark ? 'dark' : 'light');

  const btn = document.getElementById('btn-toggle-theme');
  if (btn) {
    btn.innerHTML = `<i id="theme-icon" data-lucide="${isDark ? 'sun' : 'moon'}" class="w-4 h-4"></i>`;
    btn.title = isDark ? 'Comută pe tema Light' : 'Comută pe tema Dark';
    if (window.lucide) window.lucide.createIcons();
  }
}

function initThemeToggle() {
  const saved = localStorage.getItem('scholar_theme') || 'light';
  applyTheme(saved);

  const btn = document.getElementById('btn-toggle-theme');
  if (btn) {
    btn.addEventListener('click', () => {
      const currentlyDark = document.documentElement.classList.contains('dark');
      applyTheme(currentlyDark ? 'light' : 'dark');
    });
  }
}

function updateClearSearchButton() {
  const searchInput = document.getElementById('search-query');
  const btnClear = document.getElementById('btn-clear-search');
  if (!btnClear || !searchInput) return;
  const shouldShow = Boolean(searchInput.value.trim() || state.papers.length > 0 || state.currentQuery);
  btnClear.classList.toggle('hidden', !shouldShow);
}

function getYearRange() {
  const fromInput = document.getElementById('year-from');
  const toInput = document.getElementById('year-to');
  const clearBtn = document.getElementById('btn-clear-years');

  let yearFrom = fromInput ? parseInt(fromInput.value, 10) : NaN;
  let yearTo = toInput ? parseInt(toInput.value, 10) : NaN;

  yearFrom = Number.isInteger(yearFrom) && yearFrom >= 1900 && yearFrom <= 2030 ? yearFrom : null;
  yearTo = Number.isInteger(yearTo) && yearTo >= 1900 && yearTo <= 2030 ? yearTo : null;

  if (yearFrom && yearTo && yearFrom > yearTo) {
    [yearFrom, yearTo] = [yearTo, yearFrom];
    if (fromInput) fromInput.value = String(yearFrom);
    if (toInput) toInput.value = String(yearTo);
  }

  state.yearFrom = yearFrom;
  state.yearTo = yearTo;

  if (clearBtn) {
    clearBtn.classList.toggle('hidden', !yearFrom && !yearTo);
  }
  return { yearFrom, yearTo };
}

function resetSearch() {
  state.currentQuery = '';
  state.papers = [];
  state.filteredPapers = [];
  state.currentPage = 1;
  state.yearFrom = null;
  state.yearTo = null;
  state.activeFilter = 'all';
  state.selectedPaper = null;
  state.isSearching = false;
  state.isLoadingMore = false;

  const searchInput = document.getElementById('search-query');
  if (searchInput) {
    searchInput.value = '';
    searchInput.focus();
  }
  const yearFromInput = document.getElementById('year-from');
  const yearToInput = document.getElementById('year-to');
  const clearYearsBtn = document.getElementById('btn-clear-years');
  if (yearFromInput) yearFromInput.value = '';
  if (yearToInput) yearToInput.value = '';
  if (clearYearsBtn) clearYearsBtn.classList.add('hidden');

  document.getElementById('results-container').innerHTML = '';
  document.getElementById('results-meta-bar').classList.add('hidden');
  document.getElementById('loading-state').classList.add('hidden');
  document.getElementById('rag-qa-section').classList.add('hidden');
  document.getElementById('empty-state').classList.remove('hidden');
  const heroIntro = document.getElementById('hero-intro');
  if (heroIntro) heroIntro.classList.remove('hidden');

  const ragAnswerBox = document.getElementById('rag-answer-container');
  const ragInput = document.getElementById('rag-question-input');
  if (ragAnswerBox) ragAnswerBox.classList.add('hidden');
  if (ragInput) ragInput.value = '';

  const loadMoreBox = document.getElementById('load-more-container');
  if (loadMoreBox) loadMoreBox.classList.add('hidden');

  const exportBtn = document.getElementById('btn-export-all-bib');
  if (exportBtn) {
    exportBtn.classList.add('hidden');
    exportBtn.classList.remove('flex');
  }

  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  const filterAll = document.getElementById('filter-all');
  if (filterAll) filterAll.classList.add('active');

  updateClearSearchButton();

  // Remove ?q= from URL without reloading
  if (window.location.search) {
    window.history.replaceState({}, '', window.location.pathname);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function initEnformationGuide() {
  const modal = document.getElementById('enformation-guide-modal');
  const btnOpen = document.getElementById('btn-open-guide');
  const btnCardOpen = document.getElementById('btn-card-open-guide');
  const btnClose = document.getElementById('btn-close-guide');
  const btnAck = document.getElementById('btn-guide-ack');
  const btnOpenSettings = document.getElementById('btn-guide-open-settings');
  const settingsModal = document.getElementById('settings-modal');

  if (!modal) return;

  const openGuide = () => {
    modal.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  };

  const closeGuide = (markSeen = true) => {
    modal.classList.add('hidden');
    if (markSeen) {
      localStorage.setItem('scholar_guide_seen', '1');
    }
  };

  if (btnOpen) btnOpen.addEventListener('click', openGuide);
  if (btnCardOpen) btnCardOpen.addEventListener('click', openGuide);
  if (btnClose) btnClose.addEventListener('click', () => closeGuide(true));
  if (btnAck) btnAck.addEventListener('click', () => closeGuide(true));

  modal.addEventListener('click', (e) => {
    if (e.target.id === 'enformation-guide-modal') closeGuide(true);
  });

  if (btnOpenSettings) {
    btnOpenSettings.addEventListener('click', () => {
      closeGuide(true);
      if (typeof renderEnformationHostsList === 'function') renderEnformationHostsList();
      if (settingsModal) settingsModal.classList.remove('hidden');
    });
  }

  // Auto-show once for brand-new users (when no ?q= deep search is active)
  const hasQueryParam = Boolean(new URLSearchParams(window.location.search).get('q'));
  if (!localStorage.getItem('scholar_guide_seen') && !hasQueryParam) {
    openGuide();
  }
}

/* ==========================================================================
   1. Backend Health & Connectivity
   ========================================================================== */
async function checkBackendHealth() {
  const badge = document.getElementById('backend-status-badge');
  const dot = document.getElementById('backend-status-dot');
  const text = document.getElementById('backend-status-text');

  badge.classList.remove('hidden');

  try {
    const base = state.settings.backendUrl.replace(/\/+$/, '');
    const res = await fetch(`${base}/api/health`, { method: 'GET' });
    if (res.ok) {
      const data = await res.json();
      state.backendOnline = true;
      badge.className = 'flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-medium';
      dot.className = 'w-2 h-2 rounded-full bg-emerald-600';
      text.textContent = data.dense_embeddings_loaded ? 'Backend: Dense Vector RAG' : 'Backend: Semantic TF-IDF';
      text.className = 'text-emerald-800 font-medium';
      return;
    }
  } catch (err) {
    // Backend offline
  }

  state.backendOnline = false;
  badge.className = 'flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 border border-slate-200 text-[11px] text-slate-700 font-medium';
  dot.className = 'w-2 h-2 rounded-full bg-slate-500';
  text.textContent = 'Mod: Client Direct (Web)';
  text.className = 'text-slate-700 font-medium';
}

/* ==========================================================================
   2. Event Listeners & UI Binding
   ========================================================================== */
function initEventListeners() {
  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-query');
  const btnHomeReset = document.getElementById('btn-home-reset');
  const btnClearSearch = document.getElementById('btn-clear-search');

  if (btnHomeReset) {
    btnHomeReset.addEventListener('click', (e) => {
      e.preventDefault();
      resetSearch();
    });
  }

  if (btnClearSearch) {
    btnClearSearch.addEventListener('click', () => {
      resetSearch();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', updateClearSearchButton);
  }

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (query) {
      updateClearSearchButton();
      executeSearch(query);
    }
  });

  // Preset topic pills
  document.querySelectorAll('.preset-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      const topic = btn.getAttribute('data-topic');
      searchInput.value = topic;
      updateClearSearchButton();
      executeSearch(topic);
    });
  });

  // Year range inputs & quick presets
  const yearFromInput = document.getElementById('year-from');
  const yearToInput = document.getElementById('year-to');
  const btnClearYears = document.getElementById('btn-clear-years');

  [yearFromInput, yearToInput].forEach(inp => {
    if (!inp) return;
    inp.addEventListener('input', () => {
      if (btnClearYears) {
        const hasVal = Boolean((yearFromInput && yearFromInput.value.trim()) || (yearToInput && yearToInput.value.trim()));
        btnClearYears.classList.toggle('hidden', !hasVal);
      }
    });
    inp.addEventListener('change', () => {
      getYearRange();
      if (state.currentQuery) executeSearch(state.currentQuery);
    });
  });

  document.querySelectorAll('.year-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const span = parseInt(btn.getAttribute('data-years'), 10);
      const now = new Date().getFullYear();
      if (yearFromInput) yearFromInput.value = String(now - span);
      if (yearToInput) yearToInput.value = String(now);
      getYearRange();
      if (state.currentQuery) {
        executeSearch(state.currentQuery);
      } else {
        showToast(`Interval selectat: ${now - span}–${now}`);
      }
    });
  });

  if (btnClearYears) {
    btnClearYears.addEventListener('click', () => {
      if (yearFromInput) yearFromInput.value = '';
      if (yearToInput) yearToInput.value = '';
      state.yearFrom = null;
      state.yearTo = null;
      btnClearYears.classList.add('hidden');
      if (state.currentQuery) executeSearch(state.currentQuery);
    });
  }

  // IEEE session reuse inline controls in Paper Modal
  const btnModalSaveIeee = document.getElementById('btn-modal-save-ieee-session');
  const btnModalClearIeee = document.getElementById('btn-modal-clear-ieee-session');
  if (btnModalSaveIeee) {
    btnModalSaveIeee.addEventListener('click', () => {
      const inp = document.getElementById('modal-ieee-session-input');
      const parsed = parseEnformationHanUrl(inp ? inp.value.trim() : '');
      if (!parsed) {
        showToast('URL invalid. Lipește un link de forma https://0d106...-y-https-ieeexplore-ieee-org.z.e-nformation.ro/...');
        return;
      }
      state.settings.enformationHosts[parsed.originHost] = parsed.hanHost;
      localStorage.setItem('scholar_enformation_hosts_v2', JSON.stringify(state.settings.enformationHosts));
      if (inp) inp.value = '';
      if (typeof renderEnformationHostsList === 'function') renderEnformationHostsList();
      if (state.papers.length) renderPaperCards();
      if (state.selectedPaper) {
        updateModalProxyButtons(state.selectedPaper);
        updateModalIeeeFixBox(state.selectedPaper);
      }
      showToast('Sesiunea IEEE a fost salvată! Toate articolele IEEE vor reutiliza acest subdomeniu.');
    });
  }
  if (btnModalClearIeee) {
    btnModalClearIeee.addEventListener('click', () => {
      delete state.settings.enformationHosts['ieeexplore.ieee.org'];
      localStorage.setItem('scholar_enformation_hosts_v2', JSON.stringify(state.settings.enformationHosts));
      if (typeof renderEnformationHostsList === 'function') renderEnformationHostsList();
      if (state.papers.length) renderPaperCards();
      if (state.selectedPaper) {
        updateModalProxyButtons(state.selectedPaper);
        updateModalIeeeFixBox(state.selectedPaper);
      }
      showToast('Sesiunea IEEE a fost resetată.');
    });
  }

  // Filter tabs
  document.getElementById('filter-all').addEventListener('click', () => setFilter('all'));
  document.getElementById('filter-oa').addEventListener('click', () => setFilter('oa'));
  document.getElementById('filter-paywalled').addEventListener('click', () => setFilter('paywalled'));

  // Limit per page dropdown
  const limitSelect = document.getElementById('limit-select');
  if (limitSelect) {
    limitSelect.value = state.limitPerPage.toString();
    limitSelect.addEventListener('change', (e) => {
      state.limitPerPage = parseInt(e.target.value, 10);
      localStorage.setItem('scholar_limit', state.limitPerPage.toString());
      const loadMoreText = document.getElementById('load-more-text');
      if (loadMoreText) loadMoreText.textContent = `Încarcă încă ${state.limitPerPage} de lucrări`;
      if (state.currentQuery) {
        executeSearch(state.currentQuery);
      }
    });
  }

  // Load more button
  const btnLoadMore = document.getElementById('btn-load-more');
  if (btnLoadMore) {
    btnLoadMore.addEventListener('click', loadMorePapers);
  }

  // Sort dropdown
  document.getElementById('sort-select').addEventListener('change', (e) => {
    state.currentSort = e.target.value;
    applySortAndFilter();
  });

  // Toggle RAG QA Drawer
  document.getElementById('btn-toggle-qa').addEventListener('click', () => {
    const sec = document.getElementById('rag-qa-section');
    sec.classList.toggle('hidden');
  });

  // RAG QA Ask Form
  const ragForm = document.getElementById('rag-ask-form');
  ragForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('rag-question-input').value.trim();
    if (q) executeRAGQuestion(q);
  });

  // Copy RAG Answer
  document.getElementById('btn-copy-rag-answer').addEventListener('click', () => {
    const text = document.getElementById('rag-answer-text').innerText;
    navigator.clipboard.writeText(text).then(() => {
      showToast('Răspunsul RAG a fost copiat în clipboard!');
    });
  });

  // Export BibTeX
  document.getElementById('btn-export-all-bib').addEventListener('click', exportAllBibTeX);

  // Modal events
  document.getElementById('btn-close-modal').addEventListener('click', closeModal);
  document.getElementById('btn-close-modal-bottom').addEventListener('click', closeModal);
  document.getElementById('paper-modal').addEventListener('click', (e) => {
    if (e.target.id === 'paper-modal') closeModal();
  });

  // Force Abstract re-fetch in modal
  document.getElementById('btn-force-abstract').addEventListener('click', () => {
    if (state.selectedPaper) {
      triggerAbstractRecovery(state.selectedPaper);
    }
  });

  // BibTeX Copy in modal
  document.getElementById('btn-copy-bibtex').addEventListener('click', () => {
    if (state.selectedPaper) {
      const bib = generateBibTeX(state.selectedPaper);
      navigator.clipboard.writeText(bib).then(() => {
        showToast('Citarea BibTeX a fost copiată!');
      });
    }
  });
}

/* ==========================================================================
   3. Settings UI
   ========================================================================== */
function initSettingsUI() {
  const modal = document.getElementById('settings-modal');
  const btnOpen = document.getElementById('btn-open-settings');
  const btnClose = document.getElementById('btn-close-settings');
  const btnSave = document.getElementById('btn-save-settings');

  const inputBackend = document.getElementById('setting-backend-url');
  const inputEzproxy = document.getElementById('setting-ezproxy');
  const inputGemini = document.getElementById('setting-gemini-key');
  const inputOpenalex = document.getElementById('setting-openalex-key');
  const inputIeee = document.getElementById('setting-ieee-key');
  const inputElsevier = document.getElementById('setting-elsevier-key');

  const chkEnfEnabled = document.getElementById('setting-enformation-enabled');
  const inputEnfInst = document.getElementById('setting-enformation-inst');
  const inputAddEnfUrl = document.getElementById('input-add-enformation-url');
  const btnAddEnfUrl = document.getElementById('btn-add-enformation-url');
  const proxyBadge = document.getElementById('proxy-status-badge');

  inputBackend.value = state.settings.backendUrl;
  if (chkEnfEnabled) chkEnfEnabled.checked = state.settings.enformationEnabled;
  if (inputEnfInst) inputEnfInst.value = state.settings.enformationInstitution;
  if (inputEzproxy) inputEzproxy.value = state.settings.ezproxy;
  inputGemini.value = state.settings.geminiKey;
  if (inputOpenalex) inputOpenalex.value = state.settings.openalexKey;
  if (inputIeee) inputIeee.value = state.settings.ieeeKey;
  inputElsevier.value = state.settings.elsevierKey;

  renderEnformationHostsList();
  updateProxyBadge();

  if (btnAddEnfUrl && inputAddEnfUrl) {
    btnAddEnfUrl.addEventListener('click', () => {
      const parsed = parseEnformationHanUrl(inputAddEnfUrl.value.trim());
      if (!parsed) {
        showToast('URL invalid. Lipește un link de forma https://...-y-https-....z.e-nformation.ro/...');
        return;
      }
      state.settings.enformationHosts[parsed.originHost] = parsed.hanHost;
      localStorage.setItem('scholar_enformation_hosts_v2', JSON.stringify(state.settings.enformationHosts));
      inputAddEnfUrl.value = '';
      renderEnformationHostsList();
      if (state.papers.length) renderPaperCards();
      showToast(`Adăugat link direct de sesiune pentru ${parsed.label}!`);
    });
  }

  btnOpen.addEventListener('click', () => {
    renderEnformationHostsList();
    modal.classList.remove('hidden');
  });
  if (proxyBadge) {
    proxyBadge.addEventListener('click', () => {
      renderEnformationHostsList();
      modal.classList.remove('hidden');
    });
  }
  btnClose.addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => {
    if (e.target.id === 'settings-modal') modal.classList.add('hidden');
  });

  btnSave.addEventListener('click', () => {
    state.settings.backendUrl = inputBackend.value.trim();
    state.settings.enformationEnabled = chkEnfEnabled ? chkEnfEnabled.checked : true;
    state.settings.enformationInstitution = (inputEnfInst ? inputEnfInst.value.trim() : '') || 'PoliBuc';
    state.settings.ezproxy = inputEzproxy ? inputEzproxy.value.trim() : '';
    state.settings.geminiKey = inputGemini.value.trim();
    state.settings.openalexKey = inputOpenalex ? inputOpenalex.value.trim() : '';
    state.settings.ieeeKey = inputIeee ? inputIeee.value.trim() : '';
    state.settings.elsevierKey = inputElsevier.value.trim();

    localStorage.setItem('scholar_backend_url', state.settings.backendUrl);
    localStorage.setItem('scholar_enformation_enabled', String(state.settings.enformationEnabled));
    localStorage.setItem('scholar_enformation_inst', state.settings.enformationInstitution);
    localStorage.setItem('scholar_enformation_hosts_v2', JSON.stringify(state.settings.enformationHosts));
    localStorage.setItem('scholar_ezproxy', state.settings.ezproxy);
    localStorage.setItem('scholar_gemini_key', state.settings.geminiKey);
    localStorage.setItem('scholar_openalex_key', state.settings.openalexKey);
    localStorage.setItem('scholar_ieee_key', state.settings.ieeeKey);
    localStorage.setItem('scholar_elsevier_key', state.settings.elsevierKey);

    modal.classList.add('hidden');
    updateProxyBadge();
    if (state.papers.length) renderPaperCards();
    checkBackendHealth();
    showToast('Setările au fost salvate cu succes!');
  });
}

/**
 * Numărul documentului IEEE Xplore (arnumber) dedus din DOI, doar când este sigur; altfel null.
 *  - 10.1109/5.771073: format vechi, sufixul este arnumber.
 *  - 10.1109/ICASSP.2018.8461375: conferință, sufixul este arnumber.
 *  - 10.1109/TPAMI.2020.2992934: revistă, sufixul este un ID intern, NU arnumber.
 * Conferințele și revistele au același format, dar ID-urile revistelor sunt mult sub arnumber-ele din acei ani.
 */
function ieeeArnumberFromDoi(doi) {
  if (!doi) return null;
  const legacy = doi.match(/^10\.1109\/\d+\.([1-9]\d{4,})$/);
  if (legacy) return legacy[1];
  const dated = doi.match(/^10\.1109\/.+\.((?:19|20)\d{2})\.([1-9]\d{6,})$/);
  if (!dated) return null;
  const minArnumber = Number(dated[1]) >= 2018 ? 8000000 : 4000000;
  return Number(dated[2]) >= minArnumber ? dated[2] : null;
}

// Known publisher metadata for E-nformation deep-linking (all 19 verified PoliBuc Anelis Plus sourceIDs)
// Canonical deep-link format verified live:
//   https://z.e-nformation.ro/<Institution>?action=source&sourceID=<sourceId>&url=<targetPublisherUrl>
const PUBLISHER_RULES = [
  {
    key: 'ieeexplore.ieee.org',
    sourceId: 'IEEE_IEL_AnelisPlus',
    label: 'IEEE Xplore',
    shortLabel: 'IEEE',
    hostPatterns: ['ieeexplore.ieee.org'],
    doiPrefixes: ['10.1109/'],
    publisherRegex: /\bieee\b/i,
    targetUrl: (query, doi) => {
      const arnumber = ieeeArnumberFromDoi(doi);
      if (arnumber) return `https://ieeexplore.ieee.org/document/${arnumber}`;
      return `https://ieeexplore.ieee.org/search/searchresult.jsp?queryText=${encodeURIComponent(query)}`;
    }
  },
  {
    key: 'www.sciencedirect.com',
    sourceId: 'ScienceDirectEbooks_AnelisPlus',
    label: 'ScienceDirect',
    shortLabel: 'ScienceDirect',
    hostPatterns: ['sciencedirect.com'],
    doiPrefixes: ['10.1016/'],
    publisherRegex: /elsevier|sciencedirect|cell press/i,
    targetUrl: (query) => `https://www.sciencedirect.com/search?qs=${encodeURIComponent(query)}`
  },
  {
    key: 'link.springer.com',
    sourceId: 'SpringerLink_AnelisPlus',
    label: 'SpringerLink',
    shortLabel: 'Springer',
    hostPatterns: ['link.springer.com', 'springer.com'],
    doiPrefixes: ['10.1007/', '10.1057/', '10.1186/'],
    publisherRegex: /springer/i,
    targetUrl: (query) => `https://link.springer.com/search?query=${encodeURIComponent(query)}`
  },
  {
    key: 'www.nature.com',
    sourceId: 'Nature_AnelisPlus',
    label: 'Nature',
    shortLabel: 'Nature',
    hostPatterns: ['nature.com'],
    doiPrefixes: ['10.1038/'],
    publisherRegex: /\bnature\b/i,
    targetUrl: (query, doi) => {
      if (doi && /^10\.1038\/[^/]+$/i.test(doi)) {
        return `https://www.nature.com/articles/${doi.replace(/^10\.1038\//i, '')}`;
      }
      return `https://www.nature.com/search?q=${encodeURIComponent(query)}`;
    }
  },
  {
    key: 'onlinelibrary.wiley.com',
    sourceId: 'WileyJournals_AnelisPlus',
    label: 'Wiley',
    shortLabel: 'Wiley',
    hostPatterns: ['onlinelibrary.wiley.com', 'wiley.com'],
    doiPrefixes: ['10.1002/', '10.1111/'],
    publisherRegex: /\bwiley\b/i,
    targetUrl: (query, doi) => doi ? `https://onlinelibrary.wiley.com/doi/${doi}` : `https://onlinelibrary.wiley.com/action/doSearch?AllField=${encodeURIComponent(query)}`
  },
  {
    key: 'digital-library.theiet.org',
    sourceId: 'IETDL_AnelisPlus',
    label: 'IET Journals',
    shortLabel: 'IET',
    hostPatterns: ['digital-library.theiet.org', 'ietresearch.onlinelibrary.wiley.com', 'theiet.org'],
    doiPrefixes: ['10.1049/'],
    publisherRegex: /institution of engineering and technology|\biet\b/i,
    targetUrl: (query, doi) => doi ? `https://digital-library.theiet.org/doi/${doi}` : `https://digital-library.theiet.org/action/doSearch?AllField=${encodeURIComponent(query)}`
  },
  {
    key: 'www.tandfonline.com',
    sourceId: 'TandFJournals_AnelisPlus',
    label: 'Taylor & Francis',
    shortLabel: 'T&F',
    hostPatterns: ['tandfonline.com'],
    doiPrefixes: ['10.1080/'],
    publisherRegex: /taylor\s*&\s*francis|informa/i,
    targetUrl: (query, doi) => doi ? `https://www.tandfonline.com/doi/full/${doi}` : `https://www.tandfonline.com/action/doSearch?AllField=${encodeURIComponent(query)}`
  },
  {
    key: 'journals.sagepub.com',
    sourceId: 'SageJournals_AnelisPlus',
    label: 'SAGE Journals',
    shortLabel: 'SAGE',
    hostPatterns: ['sagepub.com'],
    doiPrefixes: ['10.1177/'],
    publisherRegex: /\bsage\b/i,
    targetUrl: (query, doi) => doi ? `https://journals.sagepub.com/doi/${doi}` : `https://journals.sagepub.com/action/doSearch?AllField=${encodeURIComponent(query)}`
  },
  {
    key: 'pubs.acs.org',
    sourceId: 'ACS_AnelisPlus',
    label: 'ACS Publications',
    shortLabel: 'ACS',
    hostPatterns: ['pubs.acs.org'],
    doiPrefixes: ['10.1021/'],
    publisherRegex: /american chemical society|\bacs\b/i,
    targetUrl: (query, doi) => doi ? `https://pubs.acs.org/doi/${doi}` : `https://pubs.acs.org/action/doSearch?AllField=${encodeURIComponent(query)}`
  },
  {
    key: 'scitation.org',
    sourceId: 'AIP_AnelisPlus',
    label: 'AIP Publishing',
    shortLabel: 'AIP',
    hostPatterns: ['pubs.aip.org', 'scitation.org'],
    doiPrefixes: ['10.1063/'],
    publisherRegex: /american institute of physics|\baip\b/i,
    targetUrl: (query) => `https://pubs.aip.org/search-results?q=${encodeURIComponent(query)}`
  },
  {
    key: 'journals.aps.org',
    sourceId: 'APS_AnelisPlus',
    label: 'APS Journals',
    shortLabel: 'APS',
    hostPatterns: ['journals.aps.org'],
    doiPrefixes: ['10.1103/'],
    publisherRegex: /american physical society|\baps\b/i,
    targetUrl: (query, doi) => doi ? `https://journals.aps.org/doi/${doi}` : `https://journals.aps.org/search/results?q=${encodeURIComponent(query)}`
  },
  {
    key: 'iopscience.iop.org',
    sourceId: 'IOPJournals_AnelisPlus',
    label: 'IOPscience',
    shortLabel: 'IOP',
    hostPatterns: ['iopscience.iop.org'],
    doiPrefixes: ['10.1088/'],
    publisherRegex: /iop publishing|institute of physics/i,
    targetUrl: (query, doi) => doi ? `https://iopscience.iop.org/article/${doi}` : `https://iopscience.iop.org/nsearch?terms=${encodeURIComponent(query)}`
  },
  {
    key: 'pubs.rsc.org',
    sourceId: 'RSCJournals_AnelisPlus',
    label: 'Royal Society of Chemistry',
    shortLabel: 'RSC',
    hostPatterns: ['pubs.rsc.org'],
    doiPrefixes: ['10.1039/'],
    publisherRegex: /royal society of chemistry|\brsc\b/i,
    targetUrl: (query) => `https://pubs.rsc.org/en/results?searchtext=${encodeURIComponent(query)}`
  },
  {
    key: 'www.emerald.com',
    sourceId: 'EmeraldeBooks_AnelisPlus',
    label: 'Emerald Insight',
    shortLabel: 'Emerald',
    hostPatterns: ['emerald.com'],
    doiPrefixes: ['10.1108/'],
    publisherRegex: /\bemerald\b/i,
    targetUrl: (query, doi) => doi ? `https://www.emerald.com/insight/content/doi/${doi}/full/html` : `https://www.emerald.com/insight/search?q=${encodeURIComponent(query)}`
  },
  {
    key: 'www.degruyterbrill.com',
    sourceId: 'DeGruytereBooks_AnelisPlus',
    label: 'De Gruyter',
    shortLabel: 'De Gruyter',
    hostPatterns: ['degruyter.com', 'degruyterbrill.com'],
    doiPrefixes: ['10.1515/'],
    publisherRegex: /de gruyter/i,
    targetUrl: (query, doi) => doi ? `https://www.degruyterbrill.com/document/doi/${doi}/html` : `https://www.degruyterbrill.com/search?query=${encodeURIComponent(query)}`
  },
  {
    key: 'www.cabidigitallibrary.org',
    sourceId: 'CabiDL_AnelisPlus',
    label: 'CABI Digital Library',
    shortLabel: 'CABI',
    hostPatterns: ['cabidigitallibrary.org'],
    doiPrefixes: ['10.1079/'],
    publisherRegex: /\bcabi\b/i,
    targetUrl: (query, doi) => doi ? `https://www.cabidigitallibrary.org/doi/${doi}` : `https://www.cabidigitallibrary.org/action/doSearch?AllField=${encodeURIComponent(query)}`
  },
  {
    key: 'www.proquest.com',
    sourceId: 'PQCentral_AnelisPlus',
    label: 'ProQuest Central',
    shortLabel: 'ProQuest',
    hostPatterns: ['proquest.com'],
    doiPrefixes: [],
    publisherRegex: /proquest/i,
    targetUrl: (query) => `https://www.proquest.com/results?searchQuery=${encodeURIComponent(query)}`
  },
  {
    key: 'www.scopus.com',
    sourceId: 'Scopus_AnelisPlus',
    label: 'Scopus',
    shortLabel: 'Scopus',
    hostPatterns: ['scopus.com'],
    doiPrefixes: [],
    publisherRegex: /^$/i,
    targetUrl: (query) => `https://www.scopus.com/results/results.uri?s=${encodeURIComponent(query)}`
  },
  {
    key: 'www.webofscience.com',
    sourceId: 'ClarivateWoS_AnelisPlus',
    label: 'Web of Science',
    shortLabel: 'WoS',
    hostPatterns: ['webofscience.com'],
    doiPrefixes: [],
    publisherRegex: /^$/i,
    targetUrl: () => `https://www.webofscience.com/wos/woscc/basic-search`
  }
];

function parseEnformationHanUrl(rawInput) {
  if (!rawInput) return null;
  let host = rawInput.trim();
  try {
    if (/^https?:\/\//i.test(host)) {
      host = new URL(host).hostname;
    } else {
      host = host.split('/')[0];
    }
  } catch {
    return null;
  }

  const match = host.match(/^([a-z0-9]+)-y-https?-([a-z0-9-]+)\.z\.e-nformation\.ro$/i);
  if (!match) return null;

  const dashedDomain = match[2].toLowerCase();
  // Try matching known publisher rule first for exact dots
  for (const rule of PUBLISHER_RULES) {
    const ruleDashed = rule.key.replace(/\./g, '-');
    if (dashedDomain === ruleDashed || dashedDomain.endsWith(ruleDashed)) {
      return { originHost: rule.key, hanHost: host.toLowerCase(), label: rule.label };
    }
  }
  // Fallback: replace dashes with dots
  const inferredHost = dashedDomain.replace(/-/g, '.');
  return { originHost: inferredHost, hanHost: host.toLowerCase(), label: inferredHost };
}

function renderEnformationHostsList() {
  const container = document.getElementById('enformation-hosts-list');
  if (!container) return;

  const entries = Object.entries(state.settings.enformationHosts || {});
  if (!entries.length) {
    container.innerHTML = '<div class="text-slate-400 italic">Niciun domeniu z.e-nformation.ro configurat.</div>';
    return;
  }

  container.innerHTML = entries.map(([originHost, hanHost]) => {
    const rule = PUBLISHER_RULES.find(r => r.key === originHost);
    const name = rule ? rule.label : originHost;
    return `
      <div class="flex items-center justify-between gap-2 py-0.5">
        <div class="truncate">
          <span class="font-semibold text-indigo-800">${escapeHtml(name)}</span>
          <span class="text-slate-400 mx-1">&rarr;</span>
          <span class="font-mono text-[10px] text-slate-600">${escapeHtml(hanHost)}</span>
        </div>
        <button type="button" onclick="removeEnformationHost('${escapeHtml(originHost)}')" class="text-slate-400 hover:text-red-600 text-[10px] shrink-0" title="Elimină">
          &times;
        </button>
      </div>
    `;
  }).join('');
}

function removeEnformationHost(originHost) {
  delete state.settings.enformationHosts[originHost];
  localStorage.setItem('scholar_enformation_hosts_v2', JSON.stringify(state.settings.enformationHosts));
  renderEnformationHostsList();
  if (state.papers.length) renderPaperCards();
}

function updateProxyBadge() {
  const badge = document.getElementById('proxy-status-badge');
  const text = document.getElementById('proxy-status-text');
  if (!badge || !text) return;

  if (state.settings.enformationEnabled) {
    const inst = state.settings.enformationInstitution || 'PoliBuc';
    badge.className = 'hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] text-indigo-800 font-medium transition';
    text.textContent = `E-nformation (${inst})`;
  } else if ((state.settings.ezproxy || '').trim()) {
    badge.className = 'hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] text-blue-800 font-medium transition';
    text.textContent = 'EZProxy: Activ';
  } else {
    badge.className = 'hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] text-slate-500 font-medium transition';
    text.textContent = 'Proxy: Off';
  }
}

function resolveProxyAction(paper) {
  if (!paper) return null;

  const cleanDoi = paper.doi ? paper.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() : '';
  const landingUrl = paper.landingUrl || (cleanDoi ? `https://doi.org/${cleanDoi}` : '');

  // 1. E-nformation HAN (z.e-nformation.ro) mode
  if (state.settings.enformationEnabled) {
    const hosts = state.settings.enformationHosts || {};
    const inst = encodeURIComponent(state.settings.enformationInstitution || 'PoliBuc');

    // 1a. Optional active-session direct hostname match (if user pasted an active session HAN host)
    if (landingUrl) {
      try {
        const parsed = new URL(landingUrl);
        const h = parsed.hostname.toLowerCase();
        for (const [originHost, hanHost] of Object.entries(hosts)) {
          const cleanOrigin = originHost.replace(/^www\./, '');
          if (h === originHost || h === cleanOrigin || h.endsWith(`.${cleanOrigin}`)) {
            const rule = PUBLISHER_RULES.find(r => r.key === originHost);
            return {
              url: `https://${hanHost}${parsed.pathname}${parsed.search}${parsed.hash}`,
              label: `Via E-nformation (${rule ? rule.shortLabel : cleanOrigin})`,
              mode: 'direct'
            };
          }
        }
      } catch {
        // ignore URL parse error
      }
    }

    // 1b. Match publisher against all 19 verified Anelis Plus sourceIDs -> direct deep-link via &url=
    for (const rule of PUBLISHER_RULES) {
      const doiMatch = cleanDoi && rule.doiPrefixes.some(p => cleanDoi.toLowerCase().startsWith(p));
      const pubMatch = paper.publisher && rule.publisherRegex.test(paper.publisher);
      const urlMatch = landingUrl && rule.hostPatterns.some(hp => landingUrl.toLowerCase().includes(hp));

      if (doiMatch || pubMatch || urlMatch) {
        const query = cleanDoi || paper.title;
        // Prefer the exact publisher landingUrl if it's already on the publisher's own domain (not doi.org)
        const isDirectPublisherUrl = landingUrl && rule.hostPatterns.some(hp => landingUrl.toLowerCase().includes(hp));
        const destUrl = isDirectPublisherUrl ? landingUrl : rule.targetUrl(query, cleanDoi);

        // If user also added an active-session HAN host override, rewrite directly to that host
        const activeHanHost = hosts[rule.key];
        if (activeHanHost && destUrl) {
          try {
            const parsedDest = new URL(destUrl);
            return {
              url: `https://${activeHanHost}${parsedDest.pathname}${parsedDest.search}${parsedDest.hash}`,
              label: `Via E-nformation (${rule.shortLabel})`,
              mode: 'direct'
            };
          } catch {
            // fall through to sourceID deep-link
          }
        }

        // Canonical permanent deep-link: z.e-nformation.ro/<inst>?action=source&sourceID=<ID>&url=<destUrl>
        if (rule.sourceId) {
          return {
            url: `https://z.e-nformation.ro/${inst}?action=source&sourceID=${encodeURIComponent(rule.sourceId)}&url=${destUrl}`,
            label: `Via E-nformation (${rule.shortLabel})`,
            mode: 'direct'
          };
        }
      }
    }

    // 1c. Other paywalled publisher -> copy DOI + open E-nformation resources list
    if (!paper.isOpenAccess && (cleanDoi || paper.title)) {
      return {
        url: 'https://www.e-nformation.ro/profil-acces/#resurse',
        label: 'Via E-nformation (Copiază DOI)',
        publisherLabel: 'E-nformation',
        mode: 'source'
      };
    }
  }

  // 2. Optional custom EZProxy fallback
  const rawProxy = (state.settings.ezproxy || '').trim();
  if (rawProxy && landingUrl) {
    if (rawProxy.startsWith('.') || !/^https?:\/\//i.test(rawProxy)) {
      try {
        const parsed = new URL(landingUrl);
        const suffix = rawProxy.replace(/^\.+/, '').replace(/\/+$/, '');
        const rewrittenHost = `${parsed.hostname.replace(/\./g, '-')}.${suffix}`;
        return {
          url: `${parsed.protocol}//${rewrittenHost}${parsed.pathname}${parsed.search}${parsed.hash}`,
          label: 'Via Proxy Instituțional',
          mode: 'direct'
        };
      } catch {
        return null;
      }
    }
    let prefix = rawProxy;
    if (!prefix.includes('?')) {
      prefix = prefix.replace(/\/+$/, '');
      prefix = prefix.endsWith('/login') ? `${prefix}?url=` : `${prefix}/login?url=`;
    }
    return {
      url: `${prefix}${landingUrl}`,
      label: 'Via Proxy Instituțional',
      mode: 'direct'
    };
  }

  return null;
}

function openEnformationSourceWithCopy(paperId, targetUrl, publisherLabel) {
  const paper = state.papers.find(p => p.id === paperId);
  const cleanDoi = paper && paper.doi ? paper.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() : '';
  const textToCopy = cleanDoi || (paper ? paper.title : '');
  if (textToCopy && navigator.clipboard) {
    navigator.clipboard.writeText(textToCopy).catch(() => {});
  }
  showToast(cleanDoi
    ? `DOI (${cleanDoi}) copiat! Lipește (Cmd+V / Ctrl+V) în căutarea ${publisherLabel || 'E-nformation'}.`
    : `Titlul a fost copiat! Deschid ${publisherLabel || 'E-nformation'}...`
  );
  window.open(targetUrl, '_blank', 'noopener,noreferrer');
}

function normalizeBackendPaper(p) {
  return {
    id: p.id,
    title: p.title,
    authors: p.authors || ['Unknown Author'],
    year: p.year || 'N/A',
    publicationDate: p.publication_date,
    citations: p.citations || 0,
    isOpenAccess: p.is_open_access,
    oaStatus: p.oa_status,
    oaPdfUrl: p.oa_pdf_url,
    doi: p.doi,
    doiUrl: p.doi_url,
    landingUrl: p.landing_url,
    venue: p.venue || 'Academic Venue',
    publisher: p.publisher || 'Publisher',
    concepts: p.concepts || [],
    abstract: p.abstract || 'Abstract indisponibil',
    abstractSource: p.abstract_source || 'Index',
    semanticScore: p.semantic_score
  };
}

/* ==========================================================================
   4. Search Pipeline (Backend Semantic RAG or Client-Side)
   ========================================================================== */
async function executeSearch(query) {
  state.currentQuery = query;
  state.isSearching = true;
  state.currentPage = 1;
  state.papers = [];
  state.filteredPapers = [];

  document.getElementById('empty-state').classList.add('hidden');
  const heroIntro = document.getElementById('hero-intro');
  if (heroIntro) heroIntro.classList.add('hidden');
  document.getElementById('results-meta-bar').classList.add('hidden');
  document.getElementById('results-container').innerHTML = '';
  document.getElementById('loading-state').classList.remove('hidden');

  const loadMoreBox = document.getElementById('load-more-container');
  if (loadMoreBox) loadMoreBox.classList.add('hidden');

  // Reset previous RAG answer when starting a new search
  const ragAnswerBox = document.getElementById('rag-answer-container');
  const ragInput = document.getElementById('rag-question-input');
  if (ragAnswerBox) ragAnswerBox.classList.add('hidden');
  if (ragInput) ragInput.value = '';

  const enableSemantic = document.getElementById('chk-semantic-rerank').checked;
  const limit = state.limitPerPage || 25;
  const { yearFrom, yearTo } = getYearRange();

  try {
    let papers = [];
    // Încearcă căutare prin backend dacă este online
    if (state.backendOnline) {
      const base = state.settings.backendUrl.replace(/\/+$/, '');
      const res = await fetch(`${base}/api/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query,
          limit: limit,
          page: 1,
          year_from: yearFrom,
          year_to: yearTo,
          enable_semantic_rerank: enableSemantic,
          openalex_key: state.settings.openalexKey || null,
          gemini_key: state.settings.geminiKey || null,
          ieee_key: state.settings.ieeeKey || null,
          elsevier_key: state.settings.elsevierKey || null,
          email: state.settings.email
        })
      });

      if (!res.ok) throw new Error(`Backend error HTTP ${res.status}`);
      const data = await res.json();
      papers = (data.papers || []).map(normalizeBackendPaper);
      if (data.notice) showToast(data.notice);
    } else {
      // Fallback: Client-Side Search Direct din browser
      papers = await clientSideSearch(query, limit, 1, yearFrom, yearTo);
    }

    state.papers = papers;

    document.getElementById('loading-state').classList.add('hidden');
    document.getElementById('results-meta-bar').classList.remove('hidden');
    document.getElementById('rag-qa-section').classList.remove('hidden');
    document.getElementById('btn-export-all-bib').classList.remove('hidden');

    applySortAndFilter();

    if (loadMoreBox) {
      if (papers.length >= limit) {
        loadMoreBox.classList.remove('hidden');
        const loadMoreText = document.getElementById('load-more-text');
        if (loadMoreText) loadMoreText.textContent = `Încarcă încă ${limit} de lucrări`;
      } else {
        loadMoreBox.classList.add('hidden');
      }
    }

  } catch (err) {
    console.error('Search failed:', err);
    // Dacă backend-ul a eșuat la runtime, încearcă fallback client-side
    try {
      if (!state.backendOnline) throw err; // căutarea directă a eșuat deja, nu o repetăm
      state.papers = await clientSideSearch(query, limit, 1, yearFrom, yearTo);
      document.getElementById('loading-state').classList.add('hidden');
      document.getElementById('results-meta-bar').classList.remove('hidden');
      document.getElementById('rag-qa-section').classList.remove('hidden');
      applySortAndFilter();

      if (loadMoreBox) {
        if (state.papers.length >= limit) {
          loadMoreBox.classList.remove('hidden');
          const loadMoreText = document.getElementById('load-more-text');
          if (loadMoreText) loadMoreText.textContent = `Încarcă încă ${limit} de lucrări`;
        }
      }
    } catch (fallbackErr) {
      document.getElementById('loading-state').classList.add('hidden');
      document.getElementById('results-container').innerHTML = `
        <div class="p-6 rounded border border-red-300 bg-red-50 text-red-900 text-center space-y-2">
          <i data-lucide="alert-triangle" class="w-8 h-8 text-red-600 mx-auto"></i>
          <h4 class="font-bold">Eroare la căutarea literaturii</h4>
          <p class="text-xs text-red-700">${escapeHtml(fallbackErr.message)}</p>
          ${fallbackErr.needsOpenAlexKey ? `
          <button type="button" id="btn-error-openalex-key" class="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded text-xs font-medium transition">
            ${state.settings.openalexKey ? 'Verifică cheia OpenAlex' : 'Adaugă cheia OpenAlex'}
          </button>` : ''}
        </div>
      `;
      const btnKey = document.getElementById('btn-error-openalex-key');
      if (btnKey) btnKey.addEventListener('click', openOpenAlexKeySettings);
      if (window.lucide) window.lucide.createIcons();
    }
  } finally {
    state.isSearching = false;
  }
}

/**
 * Paginare: Încarcă următoarele lucrări și le adaugă la corpusul existent
 */
async function loadMorePapers() {
  if (state.isLoadingMore || !state.currentQuery) return;
  state.isLoadingMore = true;

  const btn = document.getElementById('btn-load-more');
  const textEl = document.getElementById('load-more-text');
  const originalText = textEl ? textEl.textContent : 'Încarcă mai multe';
  if (textEl) textEl.textContent = 'Se contactează baze de date...';
  if (btn) btn.disabled = true;

  const limit = state.limitPerPage || 25;
  const nextPage = state.currentPage + 1;
  const { yearFrom, yearTo } = getYearRange();

  try {
    let nextBatch = [];
    if (state.backendOnline) {
      const base = state.settings.backendUrl.replace(/\/+$/, '');
      const res = await fetch(`${base}/api/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: state.currentQuery,
          limit: limit,
          page: nextPage,
          year_from: yearFrom,
          year_to: yearTo,
          enable_semantic_rerank: document.getElementById('chk-semantic-rerank').checked,
          openalex_key: state.settings.openalexKey || null,
          gemini_key: state.settings.geminiKey || null,
          ieee_key: state.settings.ieeeKey || null,
          elsevier_key: state.settings.elsevierKey || null,
          email: state.settings.email
        })
      });
      if (res.ok) {
        const data = await res.json();
        nextBatch = (data.papers || []).map(normalizeBackendPaper);
      }
    } else {
      nextBatch = await clientSideSearch(state.currentQuery, limit, nextPage, yearFrom, yearTo);
    }

    if (nextBatch.length > 0) {
      state.currentPage = nextPage;
      const existingIds = new Set(state.papers.map(p => p.id));
      const existingDois = new Set(state.papers.map(p => p.doi).filter(Boolean));

      let addedCount = 0;
      for (const p of nextBatch) {
        if (!existingIds.has(p.id) && (!p.doi || !existingDois.has(p.doi))) {
          state.papers.push(p);
          existingIds.add(p.id);
          if (p.doi) existingDois.add(p.doi);
          addedCount++;
        }
      }

      applySortAndFilter();
      showToast(`S-au adăugat ${addedCount} lucrări noi în corpus!`);

      const loadMoreBox = document.getElementById('load-more-container');
      if (loadMoreBox) {
        if (nextBatch.length < limit) {
          loadMoreBox.classList.add('hidden');
        } else {
          loadMoreBox.classList.remove('hidden');
        }
      }
    } else {
      const loadMoreBox = document.getElementById('load-more-container');
      if (loadMoreBox) loadMoreBox.classList.add('hidden');
      showToast('Nu mai există alte lucrări pentru această căutare.');
    }
  } catch (err) {
    console.error('Load more failed:', err);
    showToast(err.needsOpenAlexKey ? err.message : 'Eroare la încărcarea paginii următoare.');
  } finally {
    state.isLoadingMore = false;
    if (btn) btn.disabled = false;
    if (textEl) textEl.textContent = originalText;
    if (window.lucide) window.lucide.createIcons();
  }
}

/**
 * Traduce statusul HTTP OpenAlex într-un mesaj pe care utilizatorul îl poate rezolva
 */
function openAlexError(status) {
  const hasKey = Boolean(state.settings.openalexKey);
  let message = `OpenAlex a răspuns cu o eroare (HTTP ${status}). Încearcă din nou mai târziu.`;
  if (status === 429) {
    message = hasKey
      ? 'Limita OpenAlex pentru cheia ta a fost atinsă. Încearcă din nou mai târziu.'
      : 'Limita zilnică gratuită OpenAlex pentru rețeaua ta a fost atinsă. Adaugă o cheie gratuită în Setări.';
  } else if (hasKey && (status === 401 || status === 403)) {
    message = 'Cheia OpenAlex nu este validă sau nu a fost activată. Verific-o în Setări și confirmă emailul primit de la OpenAlex.';
  }
  const error = new Error(message);
  error.needsOpenAlexKey = status === 429 || (hasKey && (status === 401 || status === 403));
  return error;
}

function openOpenAlexKeySettings() {
  document.getElementById('settings-modal').classList.remove('hidden');
  document.getElementById('openalex-key-help').open = true;
  const input = document.getElementById('setting-openalex-key');
  input.scrollIntoView({ block: 'center' });
  input.focus();
}

/**
 * Căutare client-side de rezervă dacă backend-ul nu este pornit
 */
async function clientSideSearch(query, limit = 25, page = 1, yearFrom = null, yearTo = null) {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  let filterPart = '';
  if (yearFrom || yearTo) {
    filterPart = `&filter=publication_year:${yearFrom || 1900}-${yearTo || 2030}`;
  }
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per_page=${safeLimit}&page=${page}${filterPart}&mailto=${encodeURIComponent(state.settings.email)}`;
  const key = state.settings.openalexKey;
  const res = await fetch(url, key ? { headers: { Authorization: `Bearer ${key}` } } : undefined);
  if (!res.ok) throw openAlexError(res.status);
  const data = await res.json();
  return (data.results || []).map(w => {
    const rawDoi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : null;
    const authors = (w.authorships || []).map(a => a.author?.display_name).filter(Boolean);
    const concepts = (w.concepts || []).slice(0, 5).map(c => c.display_name);
    const isOa = Boolean(w.open_access?.is_oa);

    // Reconstruct abstract
    let abs = 'Abstractul nu este disponibil în indexul inițial.';
    if (w.abstract_inverted_index) {
      const words = [];
      for (const [word, pos] of Object.entries(w.abstract_inverted_index)) {
        for (const p of pos) words[p] = word;
      }
      abs = words.join(' ').trim();
    }

    return {
      id: w.id,
      title: w.title || 'Untitled',
      authors: authors.length ? authors : ['Unknown Author'],
      year: w.publication_year || 'N/A',
      publicationDate: w.publication_date,
      citations: w.cited_by_count || 0,
      isOpenAccess: isOa,
      oaStatus: w.open_access?.oa_status || (isOa ? 'open' : 'closed'),
      oaPdfUrl: w.open_access?.oa_url || w.primary_location?.pdf_url || null,
      doi: rawDoi,
      doiUrl: rawDoi ? `https://doi.org/${rawDoi}` : null,
      landingUrl: w.primary_location?.landing_page_url || (rawDoi ? `https://doi.org/${rawDoi}` : null),
      venue: w.primary_location?.source?.display_name || 'Academic Venue',
      publisher: w.primary_location?.source?.publisher || 'Publisher',
      concepts: concepts,
      abstract: abs,
      abstractSource: 'OpenAlex',
      semanticScore: null
    };
  });
}

/* ==========================================================================
   5. RAG Question Answering on Abstracts
   ========================================================================== */
async function executeRAGQuestion(question) {
  const btn = document.getElementById('btn-rag-ask');
  const container = document.getElementById('rag-answer-container');
  const answerEl = document.getElementById('rag-answer-text');

  btn.disabled = true;
  btn.classList.add('opacity-50');
  container.classList.remove('hidden');
  answerEl.innerHTML = `
    <div class="flex items-center gap-2 text-slate-400 py-3">
      <div class="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      <span>RAG Semantic Retriever analizează abstractele pentru a genera răspunsul...</span>
    </div>
  `;

  try {
    // 1. Încearcă prin Backend RAG Endpoint dacă e activ
    if (state.backendOnline) {
      const base = state.settings.backendUrl.replace(/\/+$/, '');
      const res = await fetch(`${base}/api/rag/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question,
          papers: state.papers.map(p => ({
            id: p.id,
            title: p.title,
            authors: p.authors,
            year: p.year,
            publication_date: p.publicationDate,
            citations: p.citations,
            is_open_access: p.isOpenAccess,
            oa_status: p.oaStatus,
            oa_pdf_url: p.oaPdfUrl,
            doi: p.doi,
            doi_url: p.doiUrl,
            landing_url: p.landingUrl,
            venue: p.venue,
            publisher: p.publisher,
            concepts: p.concepts,
            abstract: p.abstract,
            abstract_source: p.abstractSource,
            semantic_score: p.semanticScore
          })),
          top_k: 5,
          gemini_key: state.settings.geminiKey || null
        })
      });

      if (!res.ok) throw new Error(`RAG API error: ${res.status}`);
      const ragData = await res.json();
      renderRAGAnswer(ragData.answer);
      return;
    }

    // 2. Client-side local RAG Fallback
    const localAnswer = generateLocalRAGAnswer(question, state.papers);
    renderRAGAnswer(localAnswer);

  } catch (err) {
    console.warn('RAG processing failed:', err);
    const localAnswer = generateLocalRAGAnswer(question, state.papers);
    renderRAGAnswer(localAnswer);
  } finally {
    btn.disabled = false;
    btn.classList.remove('opacity-50');
  }
}

function renderRAGAnswer(rawMarkdown) {
  const answerEl = document.getElementById('rag-answer-text');
  let parsed = window.marked ? window.marked.parse(rawMarkdown) : `<pre>${rawMarkdown}</pre>`;

  // Înlocuiește referințele [1], [2] cu butoane interactive de evidențiere a articolului
  parsed = parsed.replace(/\[(\d+)\]/g, (match, num) => {
    return `<span class="citation-chip" onclick="highlightPaperByRank(${num})">[${num}]</span>`;
  });

  answerEl.innerHTML = parsed;
}

function highlightPaperByRank(rank) {
  const index = rank - 1;
  const paper = state.filteredPapers[index];
  if (paper) {
    const el = document.getElementById(`paper-card-${paper.id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('highlighted');
      setTimeout(() => el.classList.remove('highlighted'), 2500);
    } else {
      openPaperModal(paper.id);
    }
  }
}

function generateLocalRAGAnswer(question, papers) {
  const valid = papers.filter(p => p.abstract && p.abstract.length > 50).slice(0, 5);
  let text = `### Răspuns Extractiv RAG pentru: *"${question}"*\n\n`;
  valid.forEach((p, i) => {
    text += `* **[${i+1}] ${p.title}** (${p.authors[0] || 'Autor'}, ${p.year})\n`;
    text += `  > "${p.abstract.slice(0, 220)}..."\n`;
    text += `  *(Acces: ${p.isOpenAccess ? 'Open Access' : 'Paywalled'} | [DOI: ${p.doi || 'N/A'}](${p.doiUrl || '#'}))*\n\n`;
  });
  return text;
}

/* ==========================================================================
   6. Filtering, Sorting & Card Rendering
   ========================================================================== */
function setFilter(filterType) {
  state.activeFilter = filterType;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  if (filterType === 'all') document.getElementById('filter-all').classList.add('active');
  if (filterType === 'oa') document.getElementById('filter-oa').classList.add('active');
  if (filterType === 'paywalled') document.getElementById('filter-paywalled').classList.add('active');
  applySortAndFilter();
}

function applySortAndFilter() {
  let list = [...state.papers];

  if (state.activeFilter === 'oa') list = list.filter(p => p.isOpenAccess);
  if (state.activeFilter === 'paywalled') list = list.filter(p => !p.isOpenAccess);

  if (state.currentSort === 'semantic') {
    list.sort((a, b) => (b.semanticScore || 0) - (a.semanticScore || 0));
  } else if (state.currentSort === 'citations') {
    list.sort((a, b) => b.citations - a.citations);
  } else if (state.currentSort === 'year_desc') {
    list.sort((a, b) => parseInt(b.year, 10) - parseInt(a.year, 10));
  }

  state.filteredPapers = list;
  renderPaperCards();
}

function renderPaperCards() {
  const container = document.getElementById('results-container');
  const countBadge = document.getElementById('results-count-badge');
  countBadge.textContent = `${state.filteredPapers.length} lucrări afișate (din ${state.papers.length} identificate)`;

  if (!state.filteredPapers.length) {
    container.innerHTML = `
      <div class="text-center py-12 px-4 rounded border border-slate-200 bg-white text-slate-500">
        <p class="text-xs">Nu a fost găsit niciun articol cu filtrul selectat.</p>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  container.innerHTML = state.filteredPapers.map((paper, idx) => {
    const oaStatusText = paper.isOpenAccess
      ? `<span class="paper-oa-badge">[Open Access &bull; PDF Gratuit]</span>`
      : `<span class="paper-paywalled-badge">[Paywalled]</span>`;

    const semanticScoreText = paper.semanticScore !== null && paper.semanticScore !== undefined
      ? `<span class="paper-score-badge">Relevanță: ${Math.round(paper.semanticScore * 100)}%</span>`
      : '';

    const formattedAuthors = paper.authors.slice(0, 4).join(', ') + (paper.authors.length > 4 ? ' et al.' : '');
    const proxyAction = resolveProxyAction(paper);
    const publisherLink = getPublisherLink(paper);
    const proxyBtnClass = !paper.isOpenAccess ? 'paper-action-link proxy-paywalled' : 'paper-action-link proxy-oa';

    return `
      <article id="paper-card-${paper.id}" class="paper-entry space-y-2">
        <div class="space-y-1">
          <h3 class="leading-snug m-0 p-0">
            <a href="javascript:void(0)" onclick="openPaperModal('${paper.id}')" class="paper-title">
              ${escapeHtml(paper.title)}
            </a>
          </h3>

          <!-- Academic citation line (Google Scholar style) -->
          <div class="paper-citation-line flex items-center gap-1.5 flex-wrap">
            ${oaStatusText}
            <span class="paper-authors">${escapeHtml(formattedAuthors)}</span>
            <span class="paper-sep">&mdash;</span>
            <span class="paper-venue">${escapeHtml(paper.venue)} (${paper.year})</span>
            ${paper.doi ? `<span class="paper-sep">&bull;</span> <span class="paper-doi">doi:${escapeHtml(paper.doi)}</span>` : ''}
            ${paper.citations > 0 ? `<span class="paper-sep">&bull;</span> <span class="paper-citations">Citat de ${paper.citations.toLocaleString()} ori</span>` : ''}
            ${semanticScoreText}
          </div>
        </div>

        <!-- Abstract snippet -->
        <p class="paper-snippet leading-relaxed my-1.5">
          ${escapeHtml(paper.abstract)}
        </p>

        <!-- Academic action bar -->
        <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div class="flex items-center gap-2 flex-wrap">
            ${paper.isOpenAccess && paper.oaPdfUrl ? `
              <a href="${paper.oaPdfUrl}" target="_blank" rel="noopener noreferrer" class="paper-action-link primary">
                <i data-lucide="file-text" class="w-3.5 h-3.5"></i>
                <span>Descarcă PDF</span>
              </a>
            ` : ''}
            ${proxyAction && proxyAction.mode === 'direct' ? `
              <a href="${escapeHtml(proxyAction.url)}" target="_blank" rel="noopener" class="${proxyBtnClass}" title="Deschide articolul direct prin sesiunea ta E-nformation">
                <i data-lucide="key-round" class="w-3.5 h-3.5"></i>
                <span>${escapeHtml(proxyAction.label)}</span>
              </a>
            ` : (proxyAction && proxyAction.mode === 'source' ? `
              <button onclick="openEnformationSourceWithCopy('${paper.id}', '${escapeHtml(proxyAction.url)}', '${escapeHtml(proxyAction.publisherLabel || 'E-nformation')}')" class="${proxyBtnClass}" title="Copiază DOI-ul în clipboard și deschide platforma autentificată prin E-nformation">
                <i data-lucide="key-round" class="w-3.5 h-3.5"></i>
                <span>${escapeHtml(proxyAction.label)}</span>
              </button>
            ` : '')}
            ${publisherLink ? `
              <a href="${escapeHtml(publisherLink.url)}" target="_blank" rel="noopener noreferrer" class="paper-action-link">
                <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
                <span>${publisherLink.label}</span>
              </a>
            ` : ''}
            <button onclick="copySingleBibTeX('${paper.id}')" class="paper-action-link cursor-pointer">
              <i data-lucide="quote" class="w-3.5 h-3.5"></i>
              <span>Citează</span>
            </button>
            <button onclick="openPaperModal('${paper.id}')" class="paper-action-link cursor-pointer">
              <i data-lucide="info" class="w-3.5 h-3.5"></i>
              <span>Abstract & Detalii</span>
            </button>
          </div>

          <div class="paper-source-tag hidden sm:block">
            Sursă: ${escapeHtml(paper.abstractSource || 'Index')}
          </div>
        </div>
      </article>
    `;
  }).join('');

  if (window.lucide) window.lucide.createIcons();
}

function copySingleBibTeX(paperId) {
  const paper = state.papers.find(p => p.id === paperId);
  if (paper) {
    const bib = generateBibTeX(paper);
    navigator.clipboard.writeText(bib).then(() => {
      showToast('Referința BibTeX a fost copiată!');
    });
  }
}

/* ==========================================================================
   7. Paper Inspection Modal & Abstract Recovery
   ========================================================================== */
function openPaperModal(paperId) {
  const paper = state.papers.find(p => p.id === paperId);
  if (!paper) return;

  state.selectedPaper = paper;
  const modal = document.getElementById('paper-modal');

  document.getElementById('modal-title').textContent = paper.title;
  document.getElementById('modal-authors').textContent = paper.authors.join(', ');
  document.getElementById('modal-year-badge').textContent = `An: ${paper.year}`;
  document.getElementById('modal-citations-badge').textContent = `${paper.citations.toLocaleString()} Citări`;
  document.getElementById('modal-venue').textContent = paper.venue || 'Nespecificat';
  document.getElementById('modal-publisher').textContent = paper.publisher || 'Nespecificat';
  document.getElementById('modal-doi').textContent = paper.doi ? `doi:${paper.doi}` : 'Fără DOI';
  document.getElementById('modal-abstract').textContent = paper.abstract;

  // Semantic Score badge
  const semBadge = document.getElementById('modal-semantic-badge');
  if (paper.semanticScore !== null && paper.semanticScore !== undefined) {
    semBadge.textContent = `Relevanță: ${Math.round(paper.semanticScore * 100)}%`;
    semBadge.classList.remove('hidden');
  } else {
    semBadge.classList.add('hidden');
  }

  // Abstract Source tag
  const sourceEl = document.getElementById('modal-abstract-source');
  sourceEl.textContent = `Sursă: ${paper.abstractSource || 'Index'}`;

  // Badges
  document.getElementById('modal-oa-badge').innerHTML = paper.isOpenAccess
    ? `<span class="text-emerald-700 font-semibold text-xs">[Open Access &bull; ${paper.oaStatus}]</span>`
    : `<span class="text-slate-600 font-medium text-xs">[Paywalled / Abonament]</span>`;

  // Buttons
  const btnDownloadPdf = document.getElementById('modal-btn-download-pdf');
  const btnPublisher = document.getElementById('modal-btn-publisher');

  if (paper.isOpenAccess && paper.oaPdfUrl) {
    btnDownloadPdf.href = paper.oaPdfUrl;
    btnDownloadPdf.classList.remove('hidden');
  } else {
    btnDownloadPdf.classList.add('hidden');
  }

  const publisherLink = getPublisherLink(paper);
  if (publisherLink) {
    btnPublisher.href = publisherLink.url;
    document.getElementById('modal-btn-publisher-label').textContent = publisherLink.label;
    btnPublisher.classList.remove('hidden');
  } else {
    btnPublisher.classList.add('hidden');
  }

  updateModalProxyButtons(paper);
  updateModalIeeeFixBox(paper);

  document.getElementById('modal-bibtex').textContent = generateBibTeX(paper);

  // Trigger live Unpaywall check
  checkUnpaywallStatus(paper);

  modal.classList.remove('hidden');
  if (window.lucide) window.lucide.createIcons();
}

function getIeeeArnumber(paper) {
  if (!paper) return null;
  if (paper.landingUrl) {
    const urlMatch = paper.landingUrl.match(/\/document\/(\d{6,})/);
    if (urlMatch) return urlMatch[1];
  }
  const cleanDoi = paper.doi ? paper.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() : '';
  return ieeeArnumberFromDoi(cleanDoi);
}

function isIeeePaper(paper) {
  if (!paper) return false;
  const cleanDoi = paper.doi ? paper.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim().toLowerCase() : '';
  return (
    cleanDoi.startsWith('10.1109/') ||
    Boolean(paper.publisher && /\bieee\b/i.test(paper.publisher)) ||
    Boolean(paper.landingUrl && paper.landingUrl.toLowerCase().includes('ieeexplore.ieee.org'))
  );
}

/**
 * Linkul oficial al articolului: IEEE Xplore (fără proxy) pentru lucrările IEEE, altfel pagina editorului / DOI.
 * Pentru IEEE folosim DOI-ul, care redirecționează la documentul corect; sufixul DOI nu este mereu arnumber.
 */
function getPublisherLink(paper) {
  if (isIeeePaper(paper)) {
    let url = `https://ieeexplore.ieee.org/search/searchresult.jsp?queryText=${encodeURIComponent(paper.title)}`;
    if (/^https?:\/\/ieeexplore\.ieee\.org\//i.test(paper.landingUrl || '')) url = paper.landingUrl;
    else if (paper.doiUrl) url = paper.doiUrl;
    return { url, label: 'IEEE Xplore' };
  }
  return paper.landingUrl ? { url: paper.landingUrl, label: 'Publisher / DOI' } : null;
}

function updateModalProxyButtons(paper) {
  const btnProxy = document.getElementById('modal-btn-proxy');
  const modalProxyAction = resolveProxyAction(paper);
  const modalProxyLabel = document.getElementById('modal-btn-proxy-label');
  if (!btnProxy) return;

  if (modalProxyAction && modalProxyAction.mode === 'direct') {
    btnProxy.href = modalProxyAction.url;
    btnProxy.onclick = null;
    if (modalProxyLabel) modalProxyLabel.textContent = modalProxyAction.label;
    btnProxy.classList.remove('hidden');
  } else if (modalProxyAction && modalProxyAction.mode === 'source') {
    btnProxy.href = modalProxyAction.url;
    btnProxy.onclick = (e) => {
      e.preventDefault();
      openEnformationSourceWithCopy(paper.id, modalProxyAction.url, modalProxyAction.publisherLabel);
    };
    if (modalProxyLabel) modalProxyLabel.textContent = modalProxyAction.label;
    btnProxy.classList.remove('hidden');
  } else {
    btnProxy.onclick = null;
    btnProxy.classList.add('hidden');
  }
}

function updateModalIeeeFixBox(paper) {
  const box = document.getElementById('modal-ieee-fix-box');
  const activeRow = document.getElementById('modal-ieee-session-active');
  const setupRow = document.getElementById('modal-ieee-session-setup');
  const activeHostEl = document.getElementById('modal-ieee-active-host');
  const homeLink = document.getElementById('modal-ieee-home-link');
  const btnIeeePdf = document.getElementById('modal-btn-ieee-pdf');

  if (!box) return;

  if (!state.settings.enformationEnabled || !isIeeePaper(paper)) {
    box.classList.add('hidden');
    if (btnIeeePdf) btnIeeePdf.classList.add('hidden');
    return;
  }

  box.classList.remove('hidden');
  const inst = encodeURIComponent(state.settings.enformationInstitution || 'PoliBuc');
  if (homeLink) {
    homeLink.href = `https://z.e-nformation.ro/${inst}?action=source&sourceID=IEEE_IEL_AnelisPlus`;
  }

  const activeIeeeHost = (state.settings.enformationHosts || {})['ieeexplore.ieee.org'];
  const arnumber = getIeeeArnumber(paper);

  if (activeIeeeHost) {
    if (activeRow) activeRow.classList.remove('hidden');
    if (setupRow) setupRow.classList.add('hidden');
    if (activeHostEl) activeHostEl.textContent = activeIeeeHost;
    if (btnIeeePdf) {
      if (arnumber) {
        btnIeeePdf.href = `https://${activeIeeeHost}/stamp/stamp.jsp?tp=&arnumber=${arnumber}`;
        btnIeeePdf.classList.remove('hidden');
      } else {
        btnIeeePdf.classList.add('hidden');
      }
    }
  } else {
    if (activeRow) activeRow.classList.add('hidden');
    if (setupRow) setupRow.classList.remove('hidden');
    if (btnIeeePdf) btnIeeePdf.classList.add('hidden');
  }
}

async function checkUnpaywallStatus(paper) {
  const statusEl = document.getElementById('modal-unpaywall-status');
  const infoEl = document.getElementById('modal-unpaywall-info');
  const btnDownloadPdf = document.getElementById('modal-btn-download-pdf');
  if (!statusEl || !infoEl) return;

  const cleanDoi = paper && paper.doi ? paper.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() : '';
  if (!cleanDoi) {
    statusEl.className = 'text-slate-500 font-medium';
    statusEl.textContent = 'Indisponibil (fără DOI)';
    infoEl.textContent = 'Lucrarea nu are un DOI asociat pentru interogarea Unpaywall.';
    return;
  }

  statusEl.className = 'text-slate-500 animate-pulse';
  statusEl.textContent = 'Verificare...';
  infoEl.textContent = '';

  try {
    const email = state.settings.email || 'academic.researcher@scholaragent.app';
    const res = await fetch(`https://api.unpaywall.org/v2/${encodeURIComponent(cleanDoi)}?email=${encodeURIComponent(email)}`);
    if (!state.selectedPaper || state.selectedPaper.id !== paper.id) return;

    if (!res.ok) {
      statusEl.className = 'text-slate-600 font-medium';
      statusEl.textContent = 'Neindexat în Unpaywall';
      infoEl.textContent = paper.isOpenAccess
        ? 'Articolul este marcat Open Access în indexul principal.'
        : 'Folosește butonul Via E-nformation de mai jos pentru acces instituțional.';
      return;
    }

    const data = await res.json();
    if (!state.selectedPaper || state.selectedPaper.id !== paper.id) return;

    if (data.is_oa) {
      const oaLabel = data.oa_status ? data.oa_status.toUpperCase() : 'OA';
      const bestLoc = data.best_oa_location || {};
      const pdfUrl = bestLoc.url_for_pdf || bestLoc.url;
      statusEl.className = 'text-emerald-700 font-semibold';
      statusEl.textContent = `Open Access (${oaLabel})`;
      infoEl.textContent = bestLoc.host_type
        ? `Versiune legală gratuită găsită (${bestLoc.host_type}${bestLoc.version ? ' • ' + bestLoc.version : ''}).`
        : 'Versiune Open Access disponibilă legal.';
      if (pdfUrl && btnDownloadPdf) {
        btnDownloadPdf.href = pdfUrl;
        btnDownloadPdf.classList.remove('hidden');
      }
    } else {
      statusEl.className = 'text-slate-700 font-medium';
      statusEl.textContent = 'Paywalled (fără copie gratuită)';
      infoEl.textContent = 'Nu există o versiune Open Access în Unpaywall. Folosește butonul Via E-nformation de mai jos pentru acces instituțional.';
    }
  } catch (err) {
    if (!state.selectedPaper || state.selectedPaper.id !== paper.id) return;
    statusEl.className = 'text-slate-500 font-medium';
    statusEl.textContent = paper.isOpenAccess ? 'Open Access (din index)' : 'Verificare indisponibilă';
    infoEl.textContent = 'Nu s-a putut contacta API-ul Unpaywall în acest moment.';
  }
}

function closeModal() {
  document.getElementById('paper-modal').classList.add('hidden');
  state.selectedPaper = null;
}

async function triggerAbstractRecovery(paper) {
  if (!paper.doi) {
    showToast('Această intrare nu are un DOI pentru interogare.');
    return;
  }

  const sourceEl = document.getElementById('modal-abstract-source');
  const abstractEl = document.getElementById('modal-abstract');
  sourceEl.innerHTML = '<span class="animate-pulse">Recuperare prin API-uri...</span>';

  try {
    if (state.backendOnline) {
      const base = state.settings.backendUrl.replace(/\/+$/, '');
      const res = await fetch(`${base}/api/abstract/recover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doi: paper.doi,
          email: state.settings.email,
          ieee_key: state.settings.ieeeKey || null,
          elsevier_key: state.settings.elsevierKey || null
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.recovered && data.abstract) {
          paper.abstract = data.abstract;
          paper.abstractSource = data.source;
          abstractEl.textContent = data.abstract;
          sourceEl.textContent = `Sursă: ${data.source}`;
          showToast(`Abstract recuperat cu succes din ${data.source}!`);
          return;
        }
      }
    }

    // Direct Europe PMC fallback in browser
    const epmcQuery = encodeURIComponent(`DOI:"${paper.doi}"`);
    const epmcRes = await fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${epmcQuery}&format=json&resultType=core`);
    if (epmcRes.ok) {
      const epmcData = await epmcRes.json();
      const res = epmcData.resultList?.result?.[0];
      if (res && res.abstractText) {
        const cleaned = res.abstractText.replace(/<[^>]*>/g, '').trim();
        paper.abstract = cleaned;
        paper.abstractSource = 'Europe PMC (Public)';
        abstractEl.textContent = cleaned;
        sourceEl.textContent = 'Sursă: Europe PMC (Public)';
        showToast('Abstract recuperat din Europe PMC!');
        return;
      }
    }

    showToast('Nu s-a putut recupera abstractul din API-urile libere.');
    sourceEl.textContent = 'Sursă: Nerecuperat';
  } catch (err) {
    showToast('Eroare de comunicare la recuperarea abstractului.');
  }
}

/* ==========================================================================
   8. BibTeX Generator & Helpers
   ========================================================================== */
function generateBibTeX(p) {
  const firstAuthor = p.authors[0] ? p.authors[0].split(' ').pop().toLowerCase().replace(/[^a-z0-9]/gi, '') : 'author';
  const cleanYear = p.year !== 'N/A' ? p.year : '2024';
  const citeKey = `${firstAuthor}${cleanYear}${p.title.slice(0, 10).toLowerCase().replace(/[^a-z0-9]/gi, '')}`;

  return `@article{${citeKey},
  title = {${p.title.replace(/[{}]/g, '')}},
  author = {${p.authors.join(' and ')}},
  year = {${cleanYear}},
  journal = {${p.venue || p.publisher || 'Scholarly Publication'}},
  ${p.doi ? `doi = {${p.doi}},` : ''}
  ${p.landingUrl ? `url = {${p.landingUrl}},` : ''}
  publisher = {${p.publisher || 'Unknown'}}
}`;
}

function exportAllBibTeX() {
  if (!state.papers.length) return;
  const allBib = state.papers.map(generateBibTeX).join('\n\n');
  const blob = new Blob([allBib], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `scholar_rag_${state.currentQuery.slice(0, 15).replace(/[^a-z0-9]/gi, '_')}.bib`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Au fost exportate ${state.papers.length} citări BibTeX!`);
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

function showToast(message) {
  const existing = document.getElementById('scholar-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'scholar-toast';
  toast.className = 'fixed bottom-5 right-5 z-50 px-3.5 py-2.5 rounded bg-slate-900 text-white text-xs shadow-md border border-slate-700 flex items-center gap-2 animate-fade-in';
  toast.innerHTML = `<i data-lucide="info" class="w-4 h-4 text-blue-400"></i><span>${escapeHtml(message)}</span>`;
  document.body.appendChild(toast);
  if (window.lucide) window.lucide.createIcons();

  setTimeout(() => toast.remove(), 3500);
}

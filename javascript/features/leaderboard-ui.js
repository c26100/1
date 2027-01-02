// ============================================
// leaderboard-ui.js
// ============================================

import {
    fetchTop5,
    LeaderboardCache,
    PersonalRecord,
    getPendingScoreUpload,
    flushPendingScore
} from './leaderboard-core.js';
import { escapeHTML, getDeviceId, getStaticHexId } from '../core/utils.js';
import {
    api,
    getToken,
    getWeightInfo,
    SCORE_WEIGHTS,
    ALL_SUBJECTS_KEY,
    getLoginHex
} from './subjects-scores.js';
import { showAccountModal } from './subjects-account.js';

// ✅ كل متغيرات الحالة في أول الملف لمنع TDZ ReferenceError
let _currentSubject = null;
let _currentWeight = 100;
let _currentScope = 'batch';   // group | group_plus | batch
let _currentGender = 'all';    // all | female | male
let _board = null;
let _boardRequest = 0;

// ✅ فلتر المواد لوضع «جميع المواد»
let _selectedSubjects = null;   // null = الكل، أو Set<string>
let _allSubjectsList = [];      // المواد اللي عندي درجات فيها

let _lbLayoutRaf = null;
let _lbObserver = null;
let _lbResizeObserver = null;
let _accountModalWatchRaf = null;
let _subjectPickerWired = false;
let _weightPickerWired = false;

const WHATSAPP_NUMBER = '201556081322';

const PRIVACY_LABELS = {
    private: '🔒 Private',
    close: '🤝 Close friends only',
    friends: '👥 Friends',
    public: '🌐 Public'
};

const SCOPE_LABELS = {
    group: '👥 جروبي',
    group_plus: '🏫 جروبي + جروب المحاضرات',
    batch: '🎓 الدفعة'
};

const GENDER_LABELS = {
    all: 'All',
    female: '♀️',
    male: '♂️'
};

function privacyCacheKey(subjectKey) {
    return `lb_privacy_${String(subjectKey || '')}`;
}

function readCachedPrivacy(subjectKey) {
    try {
        const val = localStorage.getItem(privacyCacheKey(subjectKey));
        const normalized = val === 'over' ? 'public' : val;
        return normalized && PRIVACY_LABELS[normalized] ? normalized : '';
    } catch (e) {
        return '';
    }
}

function writeCachedPrivacy(subjectKey, privacy) {
    try {
        if (!subjectKey || !PRIVACY_LABELS[privacy]) return;
        localStorage.setItem(privacyCacheKey(subjectKey), privacy);
    } catch (e) {}
}

export function getCurrentLeaderboardSubject() { return _currentSubject; }
export function getCurrentLeaderboardWeight() { return _currentWeight; }

function isCurrentEntry(e, currentDeviceId) {
    if (!e || !currentDeviceId) return false;
    if (e.device_id === currentDeviceId) return true;
    return Array.isArray(e.deviceIds) && e.deviceIds.indexOf(currentDeviceId) !== -1;
}

function rankBadge(i) {
    const medals = ['🥇', '🥈', '🥉'];
    if (i < 3) return medals[i];
    return `#${i + 1}`;
}

function renderStatusWithRefresh(statusEl, text, className, onRefresh) {
    if (!statusEl) return;
    statusEl.innerHTML = `${text} <button type="button" class="lb-refresh-btn" title="تحديث الكاش" aria-label="تحديث الكاش">🔄</button>`;
    statusEl.className = className;
    const btn = statusEl.querySelector('.lb-refresh-btn');
    if (btn) {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (btn.disabled) return;
            btn.disabled = true;
            btn.textContent = '⏳';
            try { onRefresh(); } catch (err) {}
        });
    }
}

function formatPlayerLabel(e) {
    if (!e) return '';
    const name = e.name ? String(e.name).trim() : '';
    if (name) return escapeHTML(name);
    const uniId = e.universityId ? String(e.universityId).trim() : '';
    if (uniId) return escapeHTML(uniId);
    return '';
}

export function renderLeaderboard(listEl, top5, currentDeviceId) {
    if (!listEl) return;
    if (!top5 || !top5.length) {
        listEl.innerHTML = `<li class="leaderboard-item">
            <span class="leaderboard-rank">-</span>
            <span class="leaderboard-name">لا توجد نتائج بعد</span>
            <span class="leaderboard-score">-</span>
        </li>`;
        return;
    }
    const rows = mergeLeaderboardEntries(top5);
    listEl.innerHTML = rows.map((e, i) => {
        const topClass = i < 3 ? `top${i + 1}` : '';
        const cur = isCurrentEntry(e, currentDeviceId) ? 'current-player' : '';
        return `<li class="leaderboard-item ${topClass} ${cur}">
            <span class="leaderboard-rank">#${i + 1}</span>
            <span class="leaderboard-name">${formatPlayerLabel(e)}</span>
            <span class="leaderboard-score">${escapeHTML(e.score)} ⭐</span>
        </li>`;
    }).join('');
}

export function renderLiveLeaderboard(listEl, top5, currentDeviceId, fromCache = false, statusEl = null, source = '') {
    if (!listEl) return;

    const refresh = () => {
        loadLiveLeaderboard(listEl, currentDeviceId, statusEl, { forceCloud: true }).catch(() => {});
    };

    if (!top5 || !top5.length) {
        listEl.innerHTML = `<li class="live-lb-empty">لا توجد نتائج بعد 🎮</li>`;
        let text = 'فارغ';
        let cls = 'live-lb-status';
        if (source === 'stale-cache') { text = '📦 كاش قديم (فشل التحديث)'; cls = 'live-lb-status loaded'; }
        else if (source === 'cloud') { text = '☁️ سحابة'; cls = 'live-lb-status loaded'; }
        else if (fromCache || source === 'cache') { text = '📦 من الكاش'; cls = 'live-lb-status loaded'; }
        renderStatusWithRefresh(statusEl, text, cls, refresh);
        watchLeaderboardLayout();
        syncRefreshCacheButton();
        return;
    }

    const rows = mergeLeaderboardEntries(top5);
    listEl.innerHTML = rows.map((e, i) => {
        const rankClass = i < 3 ? `lb-rank-${i + 1}` : '';
        const cur = isCurrentEntry(e, currentDeviceId) ? 'lb-current' : '';
        return `<li class="live-lb-item ${rankClass} ${cur}" style="animation-delay:${Math.min(i * 20, 500)}ms">
            <span class="live-lb-rank">${rankBadge(i)}</span>
            <span class="live-lb-name">${formatPlayerLabel(e)}</span>
            <span class="live-lb-score">${escapeHTML(e.score)} ⭐</span>
        </li>`;
    }).join('');

    let text = fromCache ? '📦 من الكاش' : '☁️ مُحدَّثة';
    let cls = 'live-lb-status loaded';
    if (source === 'stale-cache') text = '📦 كاش قديم (فشل التحديث)';
    else if (source === 'cloud') text = '☁️ سحابة';
    else if (fromCache || source === 'cache') text = '📦 من الكاش';

    renderStatusWithRefresh(statusEl, text, cls, refresh);
    watchLeaderboardLayout();
    syncRefreshCacheButton();
}

export function renderLeaderboardError(listEl, currentDeviceId, statusEl) {
    if (statusEl) {
        statusEl.innerHTML = '⚠️ تعذر التحديث <button type="button" class="lb-retry-btn" title="إعادة المحاولة" aria-label="إعادة المحاولة">🔄</button>';
        statusEl.className = 'live-lb-status error';

        const btn = statusEl.querySelector('.lb-retry-btn');
        if (btn) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (btn.disabled) return;
                btn.disabled = true;
                btn.textContent = '⏳';
                loadLiveLeaderboard(listEl, currentDeviceId, statusEl, { forceCloud: true }).catch(() => {});
            });
        }
    }

    if (listEl) {
        listEl.innerHTML = `<li class="live-lb-empty">
            تعذر تحميل لوحة الصدارة
            <button type="button" class="lb-retry-btn lb-retry-inline">إعادة المحاولة</button>
        </li>`;
        const inlineBtn = listEl.querySelector('.lb-retry-inline');
        if (inlineBtn) {
            inlineBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (inlineBtn.disabled) return;
                inlineBtn.disabled = true;
                inlineBtn.textContent = '⏳ جاري...';
                loadLiveLeaderboard(listEl, currentDeviceId, statusEl, { forceCloud: true }).catch(() => {});
            });
        }
    }
    watchLeaderboardLayout();
    syncRefreshCacheButton();
}

export async function loadLiveLeaderboard(listEl, currentDeviceId, statusEl = null, options = {}) {
    const { forceCloud = false } = options;

    if (_currentSubject) {
        renderSubjectLeaderboard(listEl, _currentSubject, statusEl);
        return;
    }

    if (!forceCloud) {
        const cached = LeaderboardCache.loadStale();
        if (cached !== null) {
            renderLiveLeaderboard(listEl, cached, currentDeviceId, true, statusEl, 'cache');
            return;
        }
    }

    if (statusEl) {
        statusEl.textContent = forceCloud ? '⏳ جاري تحديث الكاش...' : '⏳ جاري التحميل...';
        statusEl.className = 'live-lb-status';
    }

    if (forceCloud) {
        try {
            if (getPendingScoreUpload() && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
                await flushPendingScore();
            }
        } catch (e) {}
    }

    try {
        const result = await fetchTop5(true);
        const data = result && Array.isArray(result.data) ? result.data : [];
        const fromCache = !!(result && result.fromCache);
        const source = (result && result.source) || '';

        if (source === 'error') {
            renderLeaderboardError(listEl, currentDeviceId, statusEl);
            return;
        }

        renderLiveLeaderboard(listEl, data, currentDeviceId, fromCache, statusEl, source);
    } catch (e) {
        renderLeaderboardError(listEl, currentDeviceId, statusEl);
    }
}

export function refreshPersonalRecordUI(elementId = 'personalRecordValue') {
    const el = document.getElementById(elementId);
    if (el) el.textContent = PersonalRecord.get();
}

function mergeLeaderboardEntries(entries = []) {
    const map = new Map();

    for (const e of entries) {
        if (!e) continue;

        const hex = e.staticHex ? String(e.staticHex).trim().toUpperCase() : '';
        const nameKey = e.name ? String(e.name).trim().toLowerCase().replace(/\s+/g, ' ') : '';
        const key = nameKey || hex;
        if (!key) continue;

        const score = Number(e.score) || 0;
        const prev = map.get(key);

        if (!prev) {
            map.set(key, { ...e, score });
            continue;
        }

        const prevScore = Number(prev.score) || 0;
        const best = score > prevScore ? { ...prev, ...e, score } : { ...e, ...prev, score: prevScore };
        const mergedDevices = Array.from(new Set([
            ...(Array.isArray(prev.deviceIds) ? prev.deviceIds : []),
            ...(Array.isArray(e.deviceIds) ? e.deviceIds : []),
            prev.device_id,
            e.device_id
        ].filter(Boolean)));

        map.set(key, {
            ...best,
            staticHex: prev.staticHex || e.staticHex || '',
            deviceIds: mergedDevices
        });
    }

    return Array.from(map.values()).sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
}

async function fetchSubjectPrivacy(subjectKey) {
    if (!getToken() || !subjectKey) return '';
    try {
        const prof = await api('profile', { subject: subjectKey });
        const list = Array.isArray(prof?.subjects) ? prof.subjects : [];
        const section = list.find(s => s.subject === subjectKey) || list[0];
        const privacy = section && section.privacy ? String(section.privacy) : '';
        const normalized = privacy === 'over' ? 'public' : privacy;
        if (normalized && PRIVACY_LABELS[normalized]) {
            writeCachedPrivacy(subjectKey, normalized);
            return normalized;
        }
    } catch (_) {}
    return '';
}

async function fetchMyAllSubjectsList() {
    // نجيب المواد اللي المستخدم عنده درجات فيها (بدون __ALL__)
    try {
        const prof = await api('profile', {});
        const subs = (prof?.subjects || [])
            .map(s => s && s.subject)
            .filter(s => s && s !== ALL_SUBJECTS_KEY);
        _allSubjectsList = Array.from(new Set(subs));
        return _allSubjectsList;
    } catch (e) {
        _allSubjectsList = [];
        return [];
    }
}

export async function renderSubjectLeaderboard(listEl, subjectKey, statusEl = null) {
    if (!listEl) return;
    const request = ++_boardRequest;
    const isStale = () => request !== _boardRequest || _currentSubject !== subjectKey;

    _board = null;
    listEl.innerHTML = `<li class="live-lb-empty">⏳ جاري التحميل...</li>`;
    if (statusEl) {
        statusEl.textContent = '⏳';
        statusEl.className = 'live-lb-status';
    }

    const boardReq = {
        subject: subjectKey,
        scope: _currentScope,
        gender: _currentGender
    };
    // ✅ لو ALL ومختار مواد معينة، ابعت الفلتر للخادم
    if (subjectKey === ALL_SUBJECTS_KEY && _selectedSubjects !== null) {
        const selected = Array.from(_selectedSubjects);
        if (selected.length === 0) {
            if (isStale()) return;
            listEl.innerHTML = `<li class="live-lb-empty">لم تختر أي مادة 📚</li>`;
            if (statusEl) {
                statusEl.textContent = '⚠️';
                statusEl.className = 'live-lb-status error';
            }
            attachSubjectsFilterButton();
            return;
        }
        boardReq.subjects = selected;
    }

    try {
        const [board, fetchedPrivacy] = await Promise.all([
            api('board', boardReq),
            fetchSubjectPrivacy(subjectKey)
        ]);
        if (isStale()) return;
        const privacy = fetchedPrivacy || board?.privacy || readCachedPrivacy(subjectKey);
        _board = {
            ...(board || {}),
            entries: Array.isArray(board?.entries) ? board.entries : [],
            key: subjectKey,
            privacy
        };
        drawSubjectBoard(listEl, statusEl);
        watchLeaderboardLayout();
    } catch (err) {
        if (isStale()) return;
        listEl.innerHTML = `<li class="live-lb-empty">${escapeHTML(err.message)}</li>`;
        if (statusEl) {
            statusEl.textContent = '⚠️';
            statusEl.className = 'live-lb-status error';
        }
        watchLeaderboardLayout();
    }
}

// ── تمدد لوحة الصدارة ──

function ensureExpandLeaderboardStyles() {
    if (document.getElementById('lb-expand-style')) return;

    const st = document.createElement('style');
    st.id = 'lb-expand-style';
    st.textContent = `
        #liveLeaderboardList {
            max-height: none !important;
            height: auto !important;
            overflow-y: visible !important;
            overflow: visible !important;
            flex: none !important;
        }

        div:has(> #liveLeaderboardList),
        .live-lb-box,
        .live-lb-card,
        .live-lb-list,
        .live-leaderboard,
        .live-leaderboard-container,
        .leaderboard-panel,
        .leaderboard-section,
        .leaderboard-card {
            max-height: none !important;
            height: auto !important;
            overflow-y: visible !important;
            overflow: visible !important;
            flex: none !important;
        }

        html.lb-expanded,
        body.lb-expanded {
            height: auto !important;
            min-height: 100% !important;
            overflow-y: auto !important;
        }

        body.lb-expanded #group-selection-screen,
        body.lb-expanded #loading-overlay,
        body.lb-expanded .screen,
        body.lb-expanded .overlay,
        body.lb-expanded .main-screen,
        body.lb-expanded .main-panel,
        body.lb-expanded .content-panel {
            max-height: none !important;
            height: auto !important;
            min-height: 100% !important;
            overflow-y: auto !important;
            align-items: flex-start !important;
            justify-content: flex-start !important;
        }

        body.lb-expanded #loading-content,
        body.lb-expanded .loading-content {
            max-height: none !important;
            height: auto !important;
            overflow-y: visible !important;
        }
    `;
    document.head.appendChild(st);
}

function expandLeaderboardLayout() {
    const listEl = document.getElementById('liveLeaderboardList');
    if (!listEl) return;

    ensureExpandLeaderboardStyles();

    document.documentElement.classList.add('lb-expanded');
    document.body.classList.add('lb-expanded');

    listEl.style.maxHeight = 'none';
    listEl.style.height = 'auto';
    listEl.style.overflowY = 'visible';
    listEl.style.overflow = 'visible';
    listEl.style.flex = 'none';

    let el = listEl.parentElement;
    let topScreen = null;
    const bodyEl = document.body;

    while (el && el !== bodyEl && el !== document.documentElement) {
        const isDirectScreen =
            el.parentElement === bodyEl ||
            /group-selection-screen|loading-overlay/i.test(el.id || '');

        if (isDirectScreen) {
            topScreen = el;
        } else {
            const cs = getComputedStyle(el);
            const isScrollable = cs.overflowY === 'auto' || cs.overflowY === 'scroll';
            const hasMaxH = cs.maxHeight && cs.maxHeight !== 'none';
            const clipped = el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1;

            if (isScrollable || hasMaxH || clipped) {
                el.style.maxHeight = 'none';
                el.style.height = 'auto';
                el.style.overflowY = 'visible';
                el.style.flex = 'none';
            }
        }
        el = el.parentElement;
    }

    if (topScreen) {
        topScreen.style.maxHeight = 'none';
        topScreen.style.height = 'auto';
        topScreen.style.minHeight = '100%';
        topScreen.style.overflowY = 'auto';
        topScreen.style.alignItems = 'flex-start';
        topScreen.style.justifyContent = 'flex-start';
    }
}

// ── زر تحديث الكاش في منتصف شريط لوحة الصدارة (شاشة اللعبة فقط) ──

function ensureRefreshCacheButtonStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('lb-refresh-cache-style')) return;

    const st = document.createElement('style');
    st.id = 'lb-refresh-cache-style';
    st.textContent = `
        .live-lb-header { position: relative; }
        .live-lb-refresh-cache-btn {
            position: absolute;
            left: 40%;  /* ✅ شمال شوية عشان ما يتداخلش مع زر المادة على اليمين */
            top: 50%;
            transform: translate(-50%, -50%);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            background: rgba(255, 204, 0, 0.12);
            border: 1px solid rgba(255, 204, 0, 0.45);
            color: #ffcc00;
            font-family: inherit;
            font-size: 12px;
            font-weight: 700;
            padding: 5px 10px;
            border-radius: 10px;
            cursor: pointer;
            white-space: nowrap;
            line-height: 1.2;
            transition: all 0.2s ease;
            z-index: 2;
        }
        .live-lb-refresh-cache-btn:hover {
            background: rgba(255, 204, 0, 0.25);
            border-color: #ffcc00;
            color: #fff;
        }
        .live-lb-refresh-cache-btn:active {
            transform: translate(-50%, -50%) scale(0.97);
        }
        .live-lb-refresh-cache-btn:disabled {
            opacity: 0.6;
            cursor: wait;
        }
    `;
    document.head.appendChild(st);
}

function syncRefreshCacheButton() {
    if (typeof document === 'undefined') return;
    const header = document.querySelector('#live-leaderboard-section .live-lb-header');
    if (!header) return;

    ensureRefreshCacheButtonStyles();
    if (getComputedStyle(header).position === 'static') {
        header.style.position = 'relative';
    }

    let btn = document.getElementById('live-lb-refresh-cache-btn');
    if (!btn) {
        btn = document.createElement('button');
        btn.id = 'live-lb-refresh-cache-btn';
        btn.type = 'button';
        btn.className = 'live-lb-refresh-cache-btn';
        btn.title = 'تحديث الكاش';
        btn.setAttribute('aria-label', 'تحديث الكاش');
        btn.textContent = '🔄 تحديث كاش';

        const statusEl = document.getElementById('liveLeaderboardStatus');
        if (statusEl && statusEl.parentNode === header) {
            header.insertBefore(btn, statusEl);
        } else {
            header.appendChild(btn);
        }

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (btn.disabled || _currentSubject) return;

            const listEl = document.getElementById('liveLeaderboardList');
            const statusEl2 = document.getElementById('liveLeaderboardStatus');
            if (!listEl) return;

            btn.disabled = true;
            btn.textContent = '⏳ جاري التحديث...';

            Promise.resolve(
                loadLiveLeaderboard(listEl, getDeviceId(), statusEl2, { forceCloud: true })
            ).catch(() => {}).finally(() => {
                btn.disabled = false;
                btn.textContent = '🔄 تحديث كاش';
                syncRefreshCacheButton();
            });
        });
    }

    btn.style.display = _currentSubject ? 'none' : 'inline-flex';
}

// ── الوضع العرضي ──

const LB_COL_WIDTH = 340;
const lbWideQuery = typeof window !== 'undefined'
    ? window.matchMedia('(orientation: landscape) and (min-width: 560px)')
    : null;

function joinLbColumns(listEl, keep = true) {
    const row = listEl.parentElement;
    row.classList.remove('lb-fill');
    row.querySelectorAll('.lb-extra').forEach(col => {
        if (keep) listEl.append(...col.children);
        col.remove();
    });
}

function layoutLbColumns() {
    const listEl = document.getElementById('liveLeaderboardList');
    const section = document.getElementById('live-leaderboard-section');
    const screen = document.getElementById('preload-screen');
    const card = screen?.querySelector('.preload-container');
    if (!listEl || !section || !card) return;
    const row = listEl.parentElement;

    joinLbColumns(listEl);
    screen.classList.add('lb-wide');
    if (section.parentElement !== screen) screen.appendChild(section);

    [screen, card, section, row, listEl].forEach(el => {
        ['height', 'minHeight', 'maxHeight', 'overflow', 'overflowY', 'flex', 'alignItems', 'justifyContent']
            .forEach(prop => { el.style[prop] = ''; });
    });

    const items = [...listEl.children];
    if (!items.length) return;

    const gap = parseFloat(getComputedStyle(listEl).rowGap) || 0;
    const itemH = Math.max(...items.map(li => li.offsetHeight));
    const perCol = Math.max(1, Math.floor((listEl.clientHeight + gap) / (itemH + gap)));

    const maxCols = Math.max(1, Math.round(row.clientWidth / LB_COL_WIDTH));
    const cols = Math.min(maxCols, Math.ceil(items.length / perCol));
    const fits = items.length <= perCol * cols;

    let start = 0;
    for (let c = 0; c < cols; c++) {
        const count = c === cols - 1 ? items.length - start
            : fits ? Math.ceil((items.length - start) / (cols - c)) : perCol;
        if (c > 0) {
            const col = document.createElement('ul');
            col.className = 'live-lb-list lb-extra';
            col.append(...items.slice(start, start + count));
            row.appendChild(col);
        }
        start += count;
    }
    row.classList.add('lb-fill');
}

function restoreLbColumns() {
    const screen = document.getElementById('preload-screen');
    if (!screen?.classList.contains('lb-wide')) return;
    joinLbColumns(document.getElementById('liveLeaderboardList'));
    screen.classList.remove('lb-wide');
    screen.querySelector('.preload-container')
        .appendChild(document.getElementById('live-leaderboard-section'));
}

function watchLeaderboardLayout() {
    if (_lbLayoutRaf) cancelAnimationFrame(_lbLayoutRaf);
    _lbLayoutRaf = requestAnimationFrame(() => {
        _lbLayoutRaf = null;
        if (lbWideQuery?.matches) {
            layoutLbColumns();
        } else {
            restoreLbColumns();
            expandLeaderboardLayout();
        }
        _lbObserver?.takeRecords();
    });
}

function ensureLeaderboardObserver() {
    const listEl = document.getElementById('liveLeaderboardList');
    if (!listEl) return;

    if (!_lbObserver) {
        _lbObserver = new MutationObserver((records) => {
            if (records.some(r => r.target === listEl && r.addedNodes.length)) {
                joinLbColumns(listEl, false);
            }
            watchLeaderboardLayout();
        });
    }
    try {
        _lbObserver.disconnect();
        _lbObserver.observe(listEl, {
            childList: true,
            subtree: true,
            characterData: true
        });
    } catch (e) {}

    if (typeof ResizeObserver !== 'undefined' && !_lbResizeObserver) {
        _lbResizeObserver = new ResizeObserver(() => {
            watchLeaderboardLayout();
        });
    }
    if (_lbResizeObserver) {
        try {
            _lbResizeObserver.disconnect();
            _lbResizeObserver.observe(listEl.parentElement);
        } catch (e) {}
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            ensureExpandLeaderboardStyles();
            watchLeaderboardLayout();
            ensureLeaderboardObserver();
            lbWideQuery?.addEventListener?.('change', watchLeaderboardLayout);
            attachScopeButtonToHeader();
            watchAccountModalForAuthButtons();
            syncRefreshCacheButton();
        });
    } else {
        ensureExpandLeaderboardStyles();
        watchLeaderboardLayout();
        ensureLeaderboardObserver();
        lbWideQuery?.addEventListener?.('change', watchLeaderboardLayout);
        attachScopeButtonToHeader();
        watchAccountModalForAuthButtons();
        syncRefreshCacheButton();
    }
}

// ── إضافة درجات (مودال + إرسال واتساب) ────────────────

function escapeSqlString(v) {
    return String(v ?? '').replace(/'/g, "''");
}

function sanitizeFloatInput(raw) {
    let s = String(raw ?? '')
        .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[^0-9.]/g, '');

    const firstDot = s.indexOf('.');
    if (firstDot !== -1) {
        s = s.slice(0, firstDot + 1) + s.slice(firstDot + 1).replace(/\./g, '');
    }
    return s;
}

function parseGradeValue(raw, label, min, max) {
    const s = String(raw ?? '').trim();
    if (!s) return 0;

    if (!/^(?:\d+\.?\d*|\.\d+)$/.test(s)) {
        throw new Error(`${label}: أرقام عشرية فقط`);
    }

    const n = Number(s);
    if (!Number.isFinite(n)) {
        throw new Error(`${label}: رقم غير صحيح`);
    }
    if (n < min || n > max) {
        throw new Error(`${label}: لازم يكون بين ${min} و ${max}`);
    }
    return n;
}

function ensureAddGradesStyles() {
    if (document.getElementById('add-grades-style')) return;

    const st = document.createElement('style');
    st.id = 'add-grades-style';
    st.textContent = `
        @keyframes agmPop {
            from { opacity: 0; transform: scale(.92) translateY(8px); }
            to   { opacity: 1; transform: scale(1) translateY(0); }
        }
        .agm-overlay { position: fixed; inset: 0; z-index: 2147483647; background: rgba(0,0,0,.78); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 18px; direction: rtl; font-family: 'Segoe UI', Tahoma, sans-serif; overflow-y: auto; }
        .agm-box { width: 100%; max-width: 420px; margin:auto; max-height:calc(100vh - 36px); max-height:calc(100dvh - 36px); overflow-y:auto; background: linear-gradient(165deg, #22252a 0%, #141518 100%); border: 1px solid rgba(255,204,0,.35); border-radius: 22px; padding: 20px 18px 16px; color: #fff; box-shadow: 0 25px 70px rgba(0,0,0,.85); animation: agmPop .22s cubic-bezier(.2,.9,.3,1.2); }
        .agm-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid rgba(255,204,0,.25); }
        .agm-header h3 { margin: 0; font-size: 16px; color: #ffcc00; font-weight: 800; }
        .agm-close { background: rgba(255,255,255,.06); border: 0; color: #bbb; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; font-size: 15px; display: inline-flex; align-items: center; justify-content: center; }
        .agm-close:hover { background: rgba(255,255,255,.12); color: #fff; }
        .agm-meta { font-size: 12px; color: #9aa0a6; line-height: 1.6; margin-bottom: 12px; }
        .agm-meta b { color: #ffcc00; }
        .agm-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        .agm-field { display: flex; flex-direction: column; gap: 5px; }
        .agm-field label { font-size: 12px; color: #bbb; font-weight: 700; }
        .agm-field small { color: #777; font-size: 10px; }
        .agm-field-full { grid-column: 1 / -1; }
        .agm-input { width: 100%; box-sizing: border-box; padding: 12px 10px; border-radius: 12px; border: 1px solid rgba(255,255,255,.15); background: #0f1012; color: #fff; font-family: inherit; font-size: 16px; font-weight: 700; direction: ltr; text-align: center; outline: none; }
        .agm-input:focus { border-color: #ffcc00; box-shadow: 0 0 0 2px rgba(255,204,0,.15); }
        .agm-select { direction: rtl; text-align: right; padding: 12px 12px; font-size: 14px; cursor: pointer; }
        .agm-select option { background: #1a1c20; color: #fff; }
        .agm-error { color: #ff7b7b; min-height: 18px; margin: 10px 0 4px; font-size: 12px; text-align: center; }
        .agm-actions { display: flex; gap: 8px; margin-top: 10px; }
        .agm-submit, .agm-cancel { flex: 1; padding: 12px 10px; border-radius: 12px; font-family: inherit; font-weight: 800; font-size: 14px; cursor: pointer; transition: all .15s ease; }
        .agm-submit { border: 1px solid rgba(37,211,102,.6); background: linear-gradient(135deg, #25D366 0%, #1ebe5d 100%); color: #04260f; }
        .agm-submit:hover { filter: brightness(1.05); transform: translateY(-1px); }
        .agm-submit:active { transform: scale(.98); }
        .agm-cancel { border: 1px solid rgba(255,255,255,.15); background: rgba(255,255,255,.06); color: #ccc; }
        .agm-cancel:hover { background: rgba(255,255,255,.12); color: #fff; }
        .lb-add-grades-btn { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%; border: 1px solid rgba(37,211,102,.5); background: rgba(37,211,102,.12); color: #8df0b0; font-size: 14px; cursor: pointer; padding: 0; line-height: 1; }
        .lb-add-grades-btn:hover { background: rgba(37,211,102,.25); color: #fff; }
    `;
    document.head.appendChild(st);
}

export function showAddGradesModal(subjectKey = _currentSubject) {
    const subject = subjectKey || _currentSubject;

    if (!subject || subject === ALL_SUBJECTS_KEY) {
        alert('اختار مادة محددة الأول (مش "جميع المواد") عشان تضيف درجات.');
        return;
    }

    document.getElementById('add-grades-modal')?.remove();
    ensureAddGradesStyles();

    const privacyRaw =
        (_board && _board.key === subject && _board.privacy)
            ? _board.privacy
            : (readCachedPrivacy(subject) || 'private');

    const privacy = PRIVACY_LABELS[privacyRaw]
        ? privacyRaw
        : (privacyRaw === 'over' ? 'public' : 'private');

    let hex = '';
    try {
        hex = getLoginHex() || getStaticHexId() || '';
    } catch (e) {}

    if (!hex) {
        alert('HEX مش موجود — سجل دخول الأول.');
        return;
    }

    const privacyOptions = Object.entries(PRIVACY_LABELS)
        .map(([val, label]) =>
            `<option value="${val}"${val === privacy ? ' selected' : ''}>${label}</option>`
        ).join('');

    const overlay = document.createElement('div');
    overlay.id = 'add-grades-modal';
    overlay.className = 'agm-overlay';

    overlay.innerHTML = `
        <div class="agm-box">
            <div class="agm-header">
                <h3>➕ إضافة درجات</h3>
                <button type="button" class="agm-close" data-close>✖</button>
            </div>

            <div class="agm-meta">
                المادة: <b>${escapeHTML(subject)}</b><br>
                HEX: <b style="direction:ltr;display:inline-block">${escapeHTML(hex)}</b>
            </div>

            <div class="agm-grid">
                <div class="agm-field">
                    <label>ميد 1</label>
                    <small>0 إلى 30</small>
                    <input class="agm-input" data-field="mid1" type="text" inputmode="decimal" placeholder="0" autocomplete="off">
                </div>
                <div class="agm-field">
                    <label>ميد 2</label>
                    <small>0 إلى 20</small>
                    <input class="agm-input" data-field="mid2" type="text" inputmode="decimal" placeholder="0" autocomplete="off">
                </div>
                <div class="agm-field">
                    <label>نشاط</label>
                    <small>0 إلى 10</small>
                    <input class="agm-input" data-field="activities" type="text" inputmode="decimal" placeholder="0" autocomplete="off">
                </div>
                <div class="agm-field">
                    <label>فاينال</label>
                    <small>0 إلى 40</small>
                    <input class="agm-input" data-field="final" type="text" inputmode="decimal" placeholder="0" autocomplete="off">
                </div>
                <div class="agm-field agm-field-full">
                    <label>الخصوصية</label>
                    <small>مين يقدر يشوف الدرجة</small>
                    <select class="agm-input agm-select" data-field="privacy">
                        ${privacyOptions}
                    </select>
                </div>
            </div>

            <div class="agm-error" data-error></div>

            <div class="agm-actions">
                <button type="button" class="agm-submit" data-send>📲 إرسال النتيجة واتساب</button>
                <button type="button" class="agm-cancel" data-close>إلغاء</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    let close = () => {};
    const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
    };
    close = () => { document.removeEventListener('keydown', onKey); overlay.remove(); };
    document.addEventListener('keydown', onKey);

    overlay.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', close));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    overlay.querySelectorAll('.agm-input').forEach(inp => {
        if (inp.tagName === 'SELECT') return;
        inp.addEventListener('input', () => {
            const cleaned = sanitizeFloatInput(inp.value);
            if (inp.value !== cleaned) inp.value = cleaned;
        });
    });

    const sendBtn = overlay.querySelector('[data-send]');
    sendBtn.addEventListener('click', () => {
        const errEl = overlay.querySelector('[data-error]');
        errEl.textContent = '';
        try {
            const mid1 = parseGradeValue(overlay.querySelector('[data-field="mid1"]').value, 'ميد 1', 0, 30);
            const mid2 = parseGradeValue(overlay.querySelector('[data-field="mid2"]').value, 'ميد 2', 0, 20);
            const activities = parseGradeValue(overlay.querySelector('[data-field="activities"]').value, 'نشاط', 0, 10);
            const final = parseGradeValue(overlay.querySelector('[data-field="final"]').value, 'فاينال', 0, 40);

            if (mid1 === 0 && mid2 === 0 && activities === 0 && final === 0) {
                throw new Error('لازم تدخل رقم واحد على الأقل (مش كله صفر)');
            }

            const privacyEl = overlay.querySelector('[data-field="privacy"]');
            const privacyValue = privacyEl ? privacyEl.value : privacy;
            const finalPrivacy = PRIVACY_LABELS[privacyValue] ? privacyValue : 'private';

            const cols = ['subject', 'hex'];
            const vals = [`'${escapeSqlString(subject)}'`, `'${escapeSqlString(hex)}'`];

            if (activities !== 0) { cols.push('activities'); vals.push(String(activities)); }
            if (mid1       !== 0) { cols.push('mid1');       vals.push(String(mid1)); }
            if (mid2       !== 0) { cols.push('mid2');       vals.push(String(mid2)); }
            if (final      !== 0) { cols.push('final');      vals.push(String(final)); }

            cols.push('privacy');
            vals.push(`'${escapeSqlString(finalPrivacy)}'`);

            const sql =
`INSERT INTO grades (${cols.join(', ')})
VALUES
(${vals.join(', ')})`;

            const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(sql)}`;
            window.open(waUrl, '_blank', 'noopener,noreferrer');
            close();
        } catch (err) {
            errEl.textContent = err.message;
        }
    });
}

function drawSubjectBoard(listEl, statusEl) {
    if (!_board || !Array.isArray(_board.entries)) return;
    const weightInfo = getWeightInfo(_currentWeight);
    const isCombined = _board.key === ALL_SUBJECTS_KEY;
    const subjectCount = Number(_board.subjectCount) || 1;
    const maxScore = weightInfo.value * (isCombined ? subjectCount : 1);

    const scores = _board.entries.map(e => {
        const hideForMe = !e.isMe && Boolean(e.hidden);
        return {
            ...e,
            score: hideForMe ? 0 : weightInfo.compute(e)
        };
    });

    if (!scores.length) {
        listEl.innerHTML = `<li class="live-lb-empty">لا توجد درجات لهذه المادة بعد 📚</li>`;
    } else {
        listEl.innerHTML = scores.map((e, i) => {
            const rankClass = i < 3 ? `lb-rank-${i + 1}` : '';
            const cur = e.isMe ? 'lb-current' : '';
            const hideForMe = !e.isMe && Boolean(e.hidden);

            const label = hideForMe ? '🔒' : escapeHTML(e.name || '');

            const subjectCountText = isCombined && !hideForMe
                ? ` <span class="lb-subject-count">(${e.subjects} مواد)</span>`
                : '';

            const scoreText = hideForMe
                ? '🔒'
                : `${escapeHTML(e.score)} / ${maxScore}`;

            return `<li class="live-lb-item ${rankClass} ${cur}" style="animation-delay:${Math.min(i * 20, 500)}ms">
                <span class="live-lb-rank">${rankBadge(i)}</span>
                <span class="live-lb-name">${label}${subjectCountText}</span>
                <span class="live-lb-score">${scoreText}</span>
            </li>`;
        }).join('');
    }

    if (statusEl) {
        const currentSubjectKey = _board.key || _currentSubject;
        const privKey = _board.privacy || readCachedPrivacy(currentSubjectKey);
        const privBadge = privKey
            ? `<span class="lb-privacy-badge" data-privacy="${escapeHTML(privKey)}">${escapeHTML(PRIVACY_LABELS[privKey] || privKey)}</span>`
            : '';

        const modeText = isCombined ? '📊 جميع المواد' : `📚 ${_board.key}`;
        statusEl.innerHTML = `
            <span>${modeText} • من ${weightInfo.value} • ${scores.length} طالب</span>
            <span class="lb-privacy-wrap">               
                <button type="button" class="lb-privacy-btn" title="الخصوصية والأصدقاء">${privBadge} ⚙️</button>
                <button type="button" class="lb-add-grades-btn" title="إضافة درجات" aria-label="إضافة درجات">➕</button>
            </span>
        `;
        statusEl.className = 'live-lb-status loaded';

        const privacyBtn = statusEl.querySelector('.lb-privacy-btn');
        if (privacyBtn) {
            privacyBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                showAccountModal(currentSubjectKey, () => {
                    if (_currentSubject) renderSubjectLeaderboard(listEl, _currentSubject, statusEl);
                });
            });
        }

        const addGradesBtn = statusEl.querySelector('.lb-add-grades-btn');
        if (addGradesBtn) {
            addGradesBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                showAddGradesModal(_board.key || _currentSubject);
            });
        }
    }

    attachScopeButtonToHeader();
    watchLeaderboardLayout();
    syncRefreshCacheButton();
}

function selectSubject(subjectKey) {
    _currentSubject = subjectKey || null;
    _selectedSubjects = null;  // ✅ ريسِت الفلتر لما تغير المادة

    const titleText = document.getElementById('live-lb-title-text');
    if (titleText) {
        titleText.textContent = _currentSubject
            ? `📚 ${_currentSubject === ALL_SUBJECTS_KEY ? 'جميع المواد' : _currentSubject}`
            : '🏆 أفضل 50 لاعبين';
    }

    const weightBtn = document.getElementById('live-lb-weight-btn');
    if (weightBtn) {
        weightBtn.style.display = _currentSubject ? 'inline-flex' : 'none';
    }

    if (_currentSubject) {
        const weightText = document.getElementById('live-lb-weight-text');
        if (weightText) weightText.textContent = `من ${_currentWeight}`;
    }

    // ✅ لو ALL، هات قائمة المواد اللي عندي درجات فيها
    if (_currentSubject === ALL_SUBJECTS_KEY) {
        fetchMyAllSubjectsList().catch(() => {}).then(() => {
            attachScopeButtonToHeader();
        });
    }

    const listEl = document.getElementById('liveLeaderboardList');
    const statusEl = document.getElementById('liveLeaderboardStatus');
    const deviceId = getDeviceId();
    if (listEl) loadLiveLeaderboard(listEl, deviceId, statusEl).catch(() => {});

    attachScopeButtonToHeader();
    syncRefreshCacheButton();
}

function selectWeight(weight) {
    _currentWeight = Number(weight) || 100;

    const weightText = document.getElementById('live-lb-weight-text');
    if (weightText) weightText.textContent = `من ${_currentWeight}`;

    const listEl = document.getElementById('liveLeaderboardList');
    const statusEl = document.getElementById('liveLeaderboardStatus');
    if (listEl && _currentSubject) {
        drawSubjectBoard(listEl, statusEl);
        watchLeaderboardLayout();
    }
}

// ── ستايل وربط زرّين (الوزن + النطاق) تحت زر المادة ──

function ensureScopeHeaderStyles() {
    if (typeof document === 'undefined') return;
    const existing = document.getElementById('lb-scope-header-style');
    if (existing) existing.remove();

    const st = document.createElement('style');
    st.id = 'lb-scope-header-style';
    st.textContent = `
        .lb-title-stack {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 4px;
            min-width: 0;
            flex: 0 0 auto;
            box-sizing: border-box;
        }

        .lb-controls-row {
            display: flex;
            align-items: center;
            gap: 4px;
            box-sizing: border-box;
        }

        .lb-controls-row > * {
            flex: 1 1 0;
            min-width: 0;
        }

        .lb-scope-header-btn {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: rgba(255, 204, 0, 0.12);
            border: 1px solid rgba(255, 204, 0, 0.4);
            color: #ffcc00;
            font-family: inherit;
            font-size: 12px;
            font-weight: 700;
            padding: 6px 10px;
            border-radius: 10px;
            cursor: pointer;
            transition: all 0.2s ease;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            min-width: 0;
            box-sizing: border-box;
            line-height: 1.2;
        }
        .lb-scope-header-btn:hover {
            background: rgba(255, 204, 0, 0.25);
            border-color: #ffcc00;
            transform: translateY(-1px);
        }
        .lb-scope-header-btn:active {
            transform: translateY(0) scale(0.97);
        }
    `;
    document.head.appendChild(st);
}

function attachScopeButtonToHeader() {
    if (typeof document === 'undefined') return;
    const titleBtn = document.getElementById('live-lb-title-btn');
    const weightBtn = document.getElementById('live-lb-weight-btn');
    if (!titleBtn || !weightBtn) return;

    ensureScopeHeaderStyles();

    const oldWrapper = document.getElementById('lb-scope-weight-wrapper');
    if (oldWrapper) {
        const parent = oldWrapper.parentNode;
        while (oldWrapper.firstChild) {
            parent.insertBefore(oldWrapper.firstChild, oldWrapper);
        }
        oldWrapper.remove();
    }

    let stack = document.getElementById('lb-title-stack');
    if (!stack) {
        stack = document.createElement('div');
        stack.id = 'lb-title-stack';
        stack.className = 'lb-title-stack';
        titleBtn.parentNode.insertBefore(stack, titleBtn);
        stack.appendChild(titleBtn);
    }

    let row = document.getElementById('lb-controls-row');
    if (!row) {
        row = document.createElement('div');
        row.id = 'lb-controls-row';
        row.className = 'lb-controls-row';
        stack.appendChild(row);
    }

    if (weightBtn.parentNode !== row) {
        row.appendChild(weightBtn);
    }

    let scopeBtn = document.getElementById('live-lb-scope-btn');
    if (!scopeBtn) {
        scopeBtn = document.createElement('button');
        scopeBtn.id = 'live-lb-scope-btn';
        scopeBtn.type = 'button';
        scopeBtn.className = 'lb-scope-header-btn';
        scopeBtn.title = 'حجم دائرة البحث';
        row.appendChild(scopeBtn);
        scopeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            showScopePickerModal();
        });
    }

    const label = SCOPE_LABELS[_currentScope] || _currentScope;
    const genderLabel = _currentGender === 'all' ? '' : ` ${GENDER_LABELS[_currentGender] || ''}`;
    scopeBtn.textContent = `${genderLabel}${label}`;

    const visible = !!_currentSubject;
    row.style.display = visible ? 'flex' : 'none';

    if (visible) {
        requestAnimationFrame(() => {
            const w = titleBtn.offsetWidth;
            if (w > 0) {
                row.style.width = w + 'px';
                row.style.maxWidth = w + 'px';
            }
        });
    }

    attachSubjectsFilterButton();
    syncRefreshCacheButton();
}

// ── فلتر اختيار المواد لوضع «جميع المواد» ──

function attachSubjectsFilterButton() {
    if (typeof document === 'undefined') return;
    const row = document.getElementById('lb-controls-row');
    if (!row) return;

    let btn = document.getElementById('live-lb-subjects-filter-btn');
    const isAll = _currentSubject === ALL_SUBJECTS_KEY;

    if (!isAll) {
        if (btn) btn.style.display = 'none';
        return;
    }

    if (!btn) {
        btn = document.createElement('button');
        btn.id = 'live-lb-subjects-filter-btn';
        btn.type = 'button';
        btn.className = 'lb-scope-header-btn';
        btn.title = 'اختر المواد';
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            showSubjectsFilterModal();
        });
        row.appendChild(btn);
    }

    btn.style.display = 'inline-flex';
    const total = _allSubjectsList.length;
    const selected = _selectedSubjects === null ? total : _selectedSubjects.size;
    btn.textContent = `📊 ${selected}/${total}`;
}

function ensureSubjectsFilterStyles() {
    if (document.getElementById('subjects-filter-style')) return;
    const st = document.createElement('style');
    st.id = 'subjects-filter-style';
    st.textContent = `
        .subj-check-item {
            position: relative;
            transition: all 0.15s ease;
        }
        .subj-check-name {
            font-weight: 800;
            transition: color 0.15s ease;
        }
        .subj-check-box {
            font-size: 18px;
            line-height: 1;
        }
        .subj-check-on {
            border-color: rgba(74, 222, 128, 0.6) !important;
            background: rgba(74, 222, 128, 0.08) !important;
        }
        .subj-check-on .subj-check-name {
            color: #4ade80 !important;
        }
        .subj-check-off {
            border-color: rgba(248, 113, 113, 0.6) !important;
            background: rgba(248, 113, 113, 0.08) !important;
        }
        .subj-check-off .subj-check-name {
            color: #f87171 !important;
        }
    `;
    document.head.appendChild(st);
}

export function showSubjectsFilterModal() {
    const existing = document.getElementById('subjects-filter-modal');
    if (existing) existing.remove();

    ensurePickerStyles();
    ensureSubjectsFilterStyles();

    const overlay = document.createElement('div');
    overlay.id = 'subjects-filter-modal';
    overlay.className = 'spm-overlay';
    const box = document.createElement('div');
    box.className = 'spm-box';
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const draw = () => {
        const list = _allSubjectsList;
        if (!list.length) {
            box.innerHTML = `
                <div class="spm-header">
                    <h3>📊 اختر المواد</h3>
                    <button type="button" class="spm-close" data-close>✖</button>
                </div>
                <div class="spm-empty">لا توجد مواد عندك درجات فيها</div>
            `;
            box.querySelector('[data-close]').addEventListener('click', close);
            return;
        }

        const items = list.map(subj => {
            const checked = _selectedSubjects === null || _selectedSubjects.has(subj);
            const cls = checked ? 'subj-check-on' : 'subj-check-off';
            return `<button type="button" class="spm-item subj-check-item ${cls}" data-subject="${escapeHTML(subj)}">
                <span class="subj-check-name">${escapeHTML(subj)}</span>
                <span class="subj-check-box">${checked ? '✅' : '❌'}</span>
            </button>`;
        }).join('');

        box.innerHTML = `
            <div class="spm-header">
                <h3>📊 اختر المواد</h3>
                <button type="button" class="spm-close" data-close>✖</button>
            </div>
            <div class="spm-scope-hint">
                اضغط على أي مادة لتضمينها أو استبعادها من المجموع.
                <br>الدرجة النهائية = الدرجة من × عدد المواد المختارة.
            </div>
            <div class="spm-list">${items}</div>
        `;

        box.querySelector('[data-close]').addEventListener('click', close);

        box.querySelectorAll('.subj-check-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const subj = btn.dataset.subject;
                if (_selectedSubjects === null) {
                    _selectedSubjects = new Set(list);
                }
                if (_selectedSubjects.has(subj)) {
                    _selectedSubjects.delete(subj);
                } else {
                    _selectedSubjects.add(subj);
                }
                draw();

                // إعادة تحميل اللوحة فوراً
                const listEl = document.getElementById('liveLeaderboardList');
                const statusEl = document.getElementById('liveLeaderboardStatus');
                if (listEl && _currentSubject === ALL_SUBJECTS_KEY) {
                    renderSubjectLeaderboard(listEl, ALL_SUBJECTS_KEY, statusEl).catch(() => {});
                }
                attachSubjectsFilterButton();
            });
        });
    };

    draw();
}

// ── مودالات الاختيار (مادة / وزن / نطاق) ──

function ensurePickerStyles() {
    if (document.getElementById('subject-picker-style')) return;
    const st = document.createElement('style');
    st.id = 'subject-picker-style';
    st.textContent = `
        @keyframes spmPop { from{opacity:0;transform:scale(.92) translateY(8px)} to{opacity:1;transform:scale(1) translateY(0)} }
        .spm-overlay { position:fixed; inset:0; z-index:2147483647; background:rgba(0,0,0,0.78); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; direction:rtl; font-family:'Segoe UI',Tahoma,sans-serif; overflow-y:auto; }
        .spm-box { width:100%; max-width:400px; display:flex; flex-direction:column; margin:auto; max-height:calc(100vh - 36px); max-height:calc(100dvh - 36px); overflow-y:auto; background:linear-gradient(165deg,#22252a 0%,#141518 100%); border:1px solid rgba(255,204,0,0.35); border-radius:22px; padding:20px 18px 16px; color:#fff; box-shadow:0 25px 70px rgba(0,0,0,0.85); animation:spmPop .22s cubic-bezier(.2,.9,.3,1.2); }
        .spm-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid rgba(255,204,0,0.25); }
        .spm-header h3 { margin:0; font-size:16px; color:#ffcc00; font-weight:800; }
        .spm-close { background:rgba(255,255,255,0.06); border:0; color:#bbb; width:32px; height:32px; border-radius:50%; cursor:pointer; font-size:15px; display:inline-flex; align-items:center; justify-content:center; }
        .spm-close:hover { background:rgba(255,255,255,0.12); color:#fff; }
        .spm-list { display:flex; flex-direction:column; gap:8px; min-height:90px; overflow-y:auto; overflow-x:hidden; scrollbar-width:thin; scrollbar-color:rgba(255,204,0,0.6) transparent; }
        .spm-box > *, .spm-list > * { flex-shrink:0; }
        .spm-box > .spm-list { flex-shrink:1; }
        .spm-item { padding:14px 16px; border-radius:12px; border:1px solid rgba(255,255,255,0.1); background:rgba(255,255,255,0.04); color:#fff; font-weight:700; font-size:14px; cursor:pointer; font-family:inherit; text-align:right; transition:all 0.15s ease; display:flex; justify-content:space-between; align-items:center; }
        .spm-item:hover { background:rgba(255,204,0,0.15); border-color:#ffcc00; transform:translateX(-2px); }
        .spm-item.current { background:rgba(255,204,0,0.2); border-color:#ffcc00; }
        .spm-item-icon { font-size:16px; }
        .spm-item-sub { font-size:11px; color:#888; font-weight:400; }
        .spm-back { width:100%; padding:12px; border-radius:12px; border:1px solid rgba(255,255,255,0.15); background:rgba(255,255,255,0.06); color:#ccc; font-weight:700; font-size:13px; cursor:pointer; font-family:inherit; margin-top:12px; transition:all 0.15s ease; }
        .spm-back:hover { background:rgba(255,255,255,0.12); color:#fff; }
        .spm-empty { text-align:center; color:#888; padding:20px; font-size:13px; }
        .spm-item.all-option { border-color:rgba(255,204,0,0.5); background:rgba(255,204,0,0.08); }
        .lb-privacy-wrap { display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap; justify-content:flex-end; }
        .lb-privacy-badge { font-size:11px; padding:2px 7px; border-radius:999px; background:rgba(255,204,0,0.14); border:1px solid rgba(255,204,0,0.35); color:#ffcc00; font-weight:700; white-space:nowrap; }
        .lb-scope-btn { font-size:11px; padding:3px 8px; border-radius:999px; background:rgba(255,204,0,0.14); border:1px solid rgba(255,204,0,0.35); color:#ffcc00; font-weight:700; white-space:nowrap; cursor:pointer; font-family:inherit; line-height:1.2; }
        .lb-scope-btn:hover { background:rgba(255,204,0,0.25); color:#fff; }
        .spm-gender-row { display:flex; gap:8px; margin-top:12px; }
        .spm-gender-btn { flex:1; padding:10px; border-radius:12px; border:1px solid rgba(255,255,255,0.15); background:rgba(255,255,255,0.04); color:#ccc; font-weight:800; font-size:13px; cursor:pointer; font-family:inherit; }
        .spm-gender-btn.active { background:rgba(255,204,0,0.2); border-color:#ffcc00; color:#ffcc00; }
        .spm-gender-btn:hover { background:rgba(255,255,255,0.1); color:#fff; }
        .spm-scope-hint { font-size:11px; color:#888; line-height:1.5; margin-bottom:10px; text-align:right; }
    `;
    document.head.appendChild(st);
}

export function showScopePickerModal() {
    const existing = document.getElementById('scope-picker-modal');
    if (existing) existing.remove();

    ensurePickerStyles();

    let selectedGender = _currentGender;

    const overlay = document.createElement('div');
    overlay.id = 'scope-picker-modal';
    overlay.className = 'spm-overlay';
    const box = document.createElement('div');
    box.className = 'spm-box';
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const scopeItems = Object.entries(SCOPE_LABELS).map(([val, label]) =>
        `<button type="button" class="spm-item${_currentScope === val ? ' current' : ''}" data-scope="${val}">
            <span>${label}</span>
            <span class="spm-item-icon">${val === 'group' ? '👥' : val === 'group_plus' ? '🏫' : '🎓'}</span>
        </button>`
    ).join('');

    const render = () => {
        box.innerHTML = `
            <div class="spm-header">
                <h3>🎯 حجم دائرة البحث</h3>
                <button type="button" class="spm-close" data-close>✖</button>
            </div>
            <div class="spm-scope-hint">
                اختار الجنس أولاً (اختياري) ثم اضغط على مستوى المقارنة — التنفيذ فوري.
            </div>
            <div class="spm-list">${scopeItems}</div>
            <div class="spm-gender-row">
                <button type="button" class="spm-gender-btn${selectedGender === 'all' ? ' active' : ''}" data-gender="all">All</button>
                <button type="button" class="spm-gender-btn${selectedGender === 'female' ? ' active' : ''}" data-gender="female">♀️</button>
                <button type="button" class="spm-gender-btn${selectedGender === 'male' ? ' active' : ''}" data-gender="male">♂️</button>
            </div>
        `;

        box.querySelector('[data-close]').addEventListener('click', close);

        box.querySelectorAll('.spm-gender-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                selectedGender = btn.dataset.gender;
                box.querySelectorAll('.spm-gender-btn').forEach(b => {
                    b.classList.toggle('active', b.dataset.gender === selectedGender);
                });
            });
        });

        box.querySelectorAll('[data-scope]').forEach(btn => {
            btn.addEventListener('click', () => {
                _currentScope = btn.dataset.scope;
                _currentGender = selectedGender;
                close();

                const listEl = document.getElementById('liveLeaderboardList');
                const statusEl = document.getElementById('liveLeaderboardStatus');
                if (listEl && _currentSubject) {
                    attachScopeButtonToHeader();
                    renderSubjectLeaderboard(listEl, _currentSubject, statusEl).catch(() => {});
                }
            });
        });
    };

    render();
}

export async function showSubjectPickerModal() {
    const existing = document.getElementById('subject-picker-modal');
    if (existing) existing.remove();

    ensurePickerStyles();

    const overlay = document.createElement('div');
    overlay.id = 'subject-picker-modal';
    overlay.className = 'spm-overlay';
    const box = document.createElement('div');
    box.className = 'spm-box';
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const openLoginOnly = () => {
        close();
        showAccountModal('', () => {}, {
            forceLogin: true,
            onLoginSuccess: () => {
                const am = document.getElementById('subject-account-modal');
                if (am) am.remove();
                showSubjectPickerModal();
            }
        });
    };

    const draw = (listHtml) => {
        box.innerHTML = `
            <div class="spm-header">
                <h3>📚 اختر مادة</h3>
                <button type="button" class="spm-close" data-close>✖</button>
            </div>
            <div class="spm-list">${listHtml}</div>
            ${_currentSubject ? `<button type="button" class="spm-back" data-back-game>↩ رجوع للعبة</button>` : ''}
        `;

        box.querySelector('[data-close]').addEventListener('click', close);
        box.querySelectorAll('[data-subject]').forEach(btn => {
            btn.addEventListener('click', () => { close(); selectSubject(btn.dataset.subject); });
        });
        box.querySelector('[data-back-game]')?.addEventListener('click', () => { close(); selectSubject(null); });
        box.querySelector('[data-open-login]')?.addEventListener('click', openLoginOnly);
    };

    if (!getToken()) {
        draw(`
            <div class="spm-empty" style="display:flex;flex-direction:column;gap:12px;align-items:center;">
                <span>🔒 سجل دخول عشان تشوف المواد</span>
                <button type="button" class="spm-item all-option" data-open-login style="width:100%;justify-content:center;">
                    <span>🔑 تسجيل الدخول (ID + Pass)</span>
                </button>
            </div>
        `);
        return;
    }

    draw(`<div class="spm-empty">⏳ جاري التحميل...</div>`);
    try {
        const { subjects } = await api('subjects');
        const allOption = subjects.length > 1
            ? `<button type="button" class="spm-item all-option${_currentSubject === ALL_SUBJECTS_KEY ? ' current' : ''}" data-subject="${ALL_SUBJECTS_KEY}">
                    <span>📊 جميع المواد <span class="spm-item-sub">(مجموع الكل)</span></span>
                    <span class="spm-item-icon">∑</span>
                </button>`
            : '';
        const items = subjects.map(s => `<button type="button" class="spm-item${s === _currentSubject ? ' current' : ''}" data-subject="${escapeHTML(s)}">
                <span>${escapeHTML(s)}</span>
                <span class="spm-item-icon">📚</span>
            </button>`).join('');
        draw(subjects.length ? allOption + items : `<div class="spm-empty">لا توجد مواد متاحة لك حالياً</div>`);
    } catch (err) {
        if (err && err.status === 401) {
            draw(`
                <div class="spm-empty" style="display:flex;flex-direction:column;gap:12px;align-items:center;">
                    <span>🔒 ${escapeHTML(err.message || 'سجل دخول من جديد')}</span>
                    <button type="button" class="spm-item all-option" data-open-login style="width:100%;justify-content:center;">
                        <span>🔑 تسجيل الدخول (ID + Pass)</span>
                    </button>
                </div>
            `);
            return;
        }
        draw(`<div class="spm-empty">${escapeHTML(err.message)}</div>`);
    }
}

export function showWeightPickerModal() {
    const existing = document.getElementById('weight-picker-modal');
    if (existing) existing.remove();

    ensurePickerStyles();

    const overlay = document.createElement('div');
    overlay.id = 'weight-picker-modal';
    overlay.className = 'spm-overlay';

    const itemsHtml = SCORE_WEIGHTS.map(w => `
        <button type="button" class="spm-item${w.value === _currentWeight ? ' current' : ''}" data-weight="${w.value}">
            <span>${w.label} <span class="spm-item-sub">من ${w.value}</span></span>
            <span class="spm-item-icon">${w.value}</span>
        </button>
    `).join('');

    const box = document.createElement('div');
    box.className = 'spm-box';
    box.innerHTML = `
        <div class="spm-header">
            <h3>🎯 اعرض الدرجة من</h3>
            <button type="button" class="spm-close" data-close>✖</button>
        </div>
        <div class="spm-list">${itemsHtml}</div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    box.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', close));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    box.querySelectorAll('[data-weight]').forEach(btn => {
        btn.addEventListener('click', () => { close(); selectWeight(btn.dataset.weight); });
    });
}

// ── ✅ كلمة السر: بصمة SHA-256 على الجهاز ──────────────────────

async function computeCodeHash(hex, code) {
    const h = String(hex || '').trim().toUpperCase();
    const c = String(code || '').trim().toUpperCase();
    if (!h || !c) throw new Error('missing');

    if (typeof crypto === 'undefined' || !crypto.subtle) {
        throw new Error('المتصفح لا يدعم التشفير — جرب متصفح أحدث أو اتأكد إنك على HTTPS');
    }

    const buf = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(`${h}:${c}`)
    );
    return [...new Uint8Array(buf)]
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

function getSiteLabelForWhatsApp() {
    try {
        const host = window.location.hostname;
        const firstPath = window.location.pathname.split('/').filter(Boolean)[0] || '';
        return firstPath ? `${host}/${firstPath}` : host;
    } catch (e) {
        return '';
    }
}

// ── ✅ زر: نسيت كلمة السر ──────────────────────────────────────

export function showForgotPasswordModal(prefillHex = '') {
    document.getElementById('forgot-password-modal')?.remove();
    document.getElementById('subject-account-modal')?.remove();
    ensureAddGradesStyles();
    ensurePickerStyles();

    const overlay = document.createElement('div');
    overlay.id = 'forgot-password-modal';
    overlay.className = 'spm-overlay';

    const box = document.createElement('div');
    box.className = 'spm-box';
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    box.innerHTML = `
        <div class="spm-header">
            <h3>🔑 استرجاع كلمة السر</h3>
            <button type="button" class="spm-close" data-close>✖</button>
        </div>

        <div class="spm-scope-hint">
            ادخل الـ ID الجامعي (HEX) بتاعك، وهنحولك على واتساب برسالة فيها اسمك (لو مسجل عندنا) عشان تطلب كلمة السر.
        </div>

        <div class="agm-field" style="margin-bottom:12px;">
            <label>الـ ID الجامعي (HEX)</label>
            <input class="agm-input" data-forgot-hex type="text"
                   placeholder="مثال: 261008604"
                   value="${escapeHTML(prefillHex)}"
                   style="direction:ltr;text-align:center;"
                   autocomplete="off">
        </div>

        <div class="agm-error" data-forgot-error></div>

        <div class="agm-actions">
            <button type="button" class="agm-submit" data-forgot-send>📲 إرسال طلب واتساب</button>
            <button type="button" class="agm-cancel" data-close>إلغاء</button>
        </div>
    `;

    box.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', close));

    const inputEl = box.querySelector('[data-forgot-hex]');
    const errEl = box.querySelector('[data-forgot-error]');
    const sendBtn = box.querySelector('[data-forgot-send]');

    const SEND_TEXT = '📲 إرسال طلب واتساب';
    const CREATE_TEXT = '🆕 إنشاء كلمة سر';
    let btnMode = 'send'; // 'send' | 'create'

    const setBtnMode = (mode) => {
        btnMode = mode === 'create' ? 'create' : 'send';
        sendBtn.textContent = btnMode === 'create' ? CREATE_TEXT : SEND_TEXT;
        sendBtn.disabled = false;
    };

    inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            sendBtn.click();
        }
    });

    inputEl.addEventListener('input', () => {
        errEl.textContent = '';
        if (btnMode !== 'send') {
            setBtnMode('send');
        } else {
            sendBtn.disabled = false;
        }
    });

    sendBtn.addEventListener('click', async () => {
        if (btnMode === 'create') {
            const rawHex = String(inputEl.value || '').trim().toUpperCase();
            close();
            showCreatePasswordModal(rawHex);
            return;
        }

        const rawHex = String(inputEl.value || '').trim().toUpperCase();
        if (!rawHex) {
            errEl.textContent = 'من فضلك ادخل الـ ID الجامعي';
            return;
        }

        errEl.textContent = '';
        sendBtn.disabled = true;
        sendBtn.textContent = '⏳ جاري البحث...';

        try {
            const res = await api('lookupName', { hex: rawHex });
            const foundName = res && res.found && res.name ? String(res.name).trim() : '';

            if (!foundName) {
                errEl.textContent = 'أنت لا تملك كلمة سر';
                setBtnMode('create');
                return;
            }

            const site = getSiteLabelForWhatsApp();
            const message = `أنا ${foundName} عايز كلمة السر الخاصة بي في موقع ${site}`;

            const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
            window.open(waUrl, '_blank', 'noopener,noreferrer');
            close();
        } catch (err) {
            errEl.textContent = 'أنت لا تملك كلمة سر';
            setBtnMode('create');
        }
    });
}

// ── ✅ زر: إنشاء كلمة سر لأول مرة (واتساب SQL + اختيار الجروب A-F) ──

export function showCreatePasswordModal(prefillHex = '') {
    document.getElementById('create-password-modal')?.remove();
    document.getElementById('subject-account-modal')?.remove();
    ensureAddGradesStyles();
    ensurePickerStyles();

    const overlay = document.createElement('div');
    overlay.id = 'create-password-modal';
    overlay.className = 'spm-overlay';

    const box = document.createElement('div');
    box.className = 'spm-box';
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const groupOptions = ['A','B','C','D','E','F']
        .map(g => `<option value="${g}">Group ${g}</option>`).join('');

    box.innerHTML = `
        <div class="spm-header">
            <h3>🆕 إنشاء كلمة سر</h3>
            <button type="button" class="spm-close" data-close>✖</button>
        </div>

        <div class="spm-scope-hint">
            أول مرة تستخدم النظام؟ ادخل الـ ID الجامعي، الاسم، الجروب، وكلمة السر مرتين.
            الباس نفسه مش هيتسجل عندنا — بس بصمته (SHA-256) — وهيتبعت طلب الإضافة على واتساب.
        </div>

        <div class="agm-field" style="margin-bottom:10px;">
            <label>الـ ID الجامعي (HEX)</label>
            <input class="agm-input" data-cp-hex type="text"
                   placeholder="مثال: 261008604"
                   value="${escapeHTML(prefillHex)}"
                   style="direction:ltr;text-align:center;"
                   autocomplete="off">
        </div>

        <div class="agm-field" style="margin-bottom:10px;">
            <label>الاسم بالكامل</label>
            <input class="agm-input" data-cp-name type="text"
                   placeholder="مثال: محمد أحمد"
                   style="direction:rtl;text-align:right;font-weight:600;"
                   autocomplete="off">
        </div>

        <div class="agm-field" style="margin-bottom:10px;">
            <label>الجروب</label>
            <select class="agm-input agm-select" data-cp-group>
                ${groupOptions}
            </select>
        </div>

        <div class="agm-field" style="margin-bottom:10px;">
            <label>كلمة السر</label>
            <input class="agm-input" data-cp-pass type="password"
                   placeholder="6 أحرف على الأقل"
                   style="direction:ltr;text-align:center;"
                   autocomplete="new-password">
        </div>

        <div class="agm-field" style="margin-bottom:10px;">
            <label>تأكيد كلمة السر</label>
            <input class="agm-input" data-cp-pass2 type="password"
                   placeholder="اكتبها تاني"
                   style="direction:ltr;text-align:center;"
                   autocomplete="new-password">
        </div>

        <div class="agm-error" data-cp-error></div>

        <div class="agm-actions">
            <button type="button" class="agm-submit" data-cp-submit>📲 إرسال طلب الإنشاء واتساب</button>
            <button type="button" class="agm-cancel" data-close>إلغاء</button>
        </div>
    `;

    box.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', close));

    const hexEl = box.querySelector('[data-cp-hex]');
    const nameEl = box.querySelector('[data-cp-name]');
    const groupEl = box.querySelector('[data-cp-group]');
    const passEl = box.querySelector('[data-cp-pass]');
    const pass2El = box.querySelector('[data-cp-pass2]');
    const errEl = box.querySelector('[data-cp-error]');
    const submitBtn = box.querySelector('[data-cp-submit]');

    const setErr = (msg) => { errEl.textContent = msg; };
    const setLoading = (loading) => {
        submitBtn.disabled = loading;
        submitBtn.textContent = loading ? '⏳ جاري التحقق...' : '📲 إرسال طلب الإنشاء واتساب';
    };

    submitBtn.addEventListener('click', async () => {
        setErr('');

        const hex = String(hexEl.value || '').trim().toUpperCase();
        const name = String(nameEl.value || '').trim();
        const group = String(groupEl.value || '').trim().toUpperCase();
        const pass = String(passEl.value || '');
        const pass2 = String(pass2El.value || '');

        if (!hex) return setErr('من فضلك ادخل الـ ID الجامعي');
        if (/\s/.test(hex)) return setErr('الـ ID لازم يكون بدون مسافات');
        if (name.length < 2) return setErr('من فضلك ادخل الاسم (حرفين على الأقل)');
        if (!['A','B','C','D','E','F'].includes(group)) return setErr('اختر الجروب من A إلى F');
        if (pass.length < 6) return setErr('كلمة السر لازم 6 أحرف على الأقل');
        if (pass !== pass2) return setErr('كلمتا السر مش متطابقتين');

        setLoading(true);
        try {
            const lookup = await api('lookupName', { hex });
            if (lookup && lookup.found) {
                setErr('⚠️ لديك كلمة سر بالفعل — استخدم زر "نسيت كلمة السر"');
                setLoading(false);
                return;
            }

            const code_hash = await computeCodeHash(hex, pass);

            const sql =
`INSERT INTO "main"."students" ("hex", "name", "code_hash", "group_key") VALUES('${escapeSqlString(hex)}', '${escapeSqlString(name)}', '${escapeSqlString(code_hash)}', '${escapeSqlString(group)}') RETURNING rowid, *`;

            const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(sql)}`;
            window.open(waUrl, '_blank', 'noopener,noreferrer');

            close();
        } catch (err) {
            if (err && err.status === 409) {
                setErr('⚠️ لديك كلمة سر بالفعل — استخدم زر "نسيت كلمة السر"');
            } else {
                setErr((err && err.message) ? err.message : 'حصل خطأ، جرب تاني');
            }
            setLoading(false);
        }
    });
}

// ── ✅ زر: تغيير كلمة السر (على السيرفر مباشرةً) ───────────────

export function showChangePasswordModal(prefillHex = '') {
    document.getElementById('change-password-modal')?.remove();
    document.getElementById('subject-account-modal')?.remove();
    ensureAddGradesStyles();
    ensurePickerStyles();

    const overlay = document.createElement('div');
    overlay.id = 'change-password-modal';
    overlay.className = 'spm-overlay';

    const box = document.createElement('div');
    box.className = 'spm-box';
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const passField = (key, label, autocomplete, placeholder = '') => `
        <div class="agm-field" style="margin-bottom:10px;">
            <label>${label}</label>
            <input class="agm-input" data-ch-${key} type="password"
                   placeholder="${placeholder}" autocomplete="${autocomplete}">
        </div>`;

    box.innerHTML = `
        <div class="spm-header">
            <h3>🔁 تغيير كلمة السر</h3>
            <button type="button" class="spm-close" data-close>✖</button>
        </div>

        <div class="spm-scope-hint">
            ادخل الـ ID الجامعي وكلمة السر القديمة، وبعدها الجديدة مرتين.
        </div>

        <div class="agm-field" style="margin-bottom:10px;">
            <label>الـ ID الجامعي (HEX)</label>
            <input class="agm-input" data-ch-hex type="text"
                   placeholder="مثال: 261008604"
                   value="${escapeHTML(prefillHex)}" autocomplete="off">
        </div>
        ${passField('old', 'كلمة السر القديمة', 'current-password')}
        ${passField('new', 'كلمة السر الجديدة', 'new-password', '6 أحرف على الأقل')}
        ${passField('new2', 'تأكيد كلمة السر الجديدة', 'new-password', 'اكتبها تاني')}

        <div class="agm-error" data-ch-error></div>

        <div class="agm-actions">
            <button type="button" class="agm-submit" data-ch-submit>✅ تغيير كلمة السر</button>
            <button type="button" class="agm-cancel" data-close>إلغاء</button>
        </div>
    `;

    box.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', close));

    const field = (key) => box.querySelector(`[data-ch-${key}]`);
    const errEl = field('error');
    const submitBtn = field('submit');

    const setErr = (msg) => { errEl.textContent = msg; };
    const setLoading = (loading) => {
        submitBtn.disabled = loading;
        submitBtn.textContent = loading ? '⏳ جاري التغيير...' : '✅ تغيير كلمة السر';
    };

    submitBtn.addEventListener('click', async () => {
        setErr('');

        const hex = String(field('hex').value || '').trim().toUpperCase();
        const oldCode = String(field('old').value || '');
        const newCode = String(field('new').value || '');

        if (!hex) return setErr('من فضلك ادخل الـ ID الجامعي');
        if (!oldCode.trim()) return setErr('من فضلك ادخل كلمة السر القديمة');
        if (newCode !== String(field('new2').value || '')) return setErr('كلمتا السر الجديدتين مش متطابقتين');

        setLoading(true);
        try {
            await api('changePassword', { hex, oldCode, newCode });
            close();
            alert('✅ كلمة السر اتغيرت — سجل دخول بالكلمة الجديدة');
            showAccountModal('', () => {}, { forceLogin: true, prefillHex: hex });
        } catch (err) {
            setErr((err && err.message) ? err.message : 'حصل خطأ، جرب تاني');
            setLoading(false);
        }
    });
}

// ── حقن أزرار (إنشاء / تغيير / نسيت) جوه مودال تسجيل الدخول ──

function injectAuthButtonsIntoLoginModal() {
    if (typeof document === 'undefined') return;
    const modal = document.getElementById('subject-account-modal');
    if (!modal) return;

    const existing = modal.querySelector('.lb-login-extra-actions');
    if (!modal.querySelector('[data-login]')) { existing?.remove(); return; }
    if (existing) return;

    ensureAddGradesStyles();

    const box = modal.querySelector('.sac-box') || modal;

    const wrap = document.createElement('div');
    wrap.className = 'lb-login-extra-actions';
    wrap.style.cssText = 'display:flex;gap:6px;margin-top:10px;';

    const makeButton = (className, label, border, color, openModal) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `${className} spm-back`;
        btn.textContent = label;
        btn.style.cssText = `margin-top:0;flex:1;padding:10px 4px;font-size:12px;border-color:${border};color:${color};`;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const hex = String(modal.querySelector('[data-hex]')?.value || '').trim().toUpperCase();
            modal.remove();
            openModal(hex);
        });
        return btn;
    };

    wrap.append(
        makeButton('lb-create-pass-btn', '🆕 إنشاء كلمة سر', 'rgba(37,211,102,0.5)', '#8df0b0', showCreatePasswordModal),
        makeButton('lb-change-pass-btn', '🔁 تغيير كلمة السر', 'rgba(90,170,255,0.5)', '#9ccbff', showChangePasswordModal),
        makeButton('lb-forgot-pass-btn', '🔑 نسيت كلمة السر', 'rgba(255,204,0,0.4)', '#ffcc00', showForgotPasswordModal)
    );
    box.appendChild(wrap);
}

function watchAccountModalForAuthButtons() {
    if (typeof document === 'undefined') return;

    const check = () => {
        if (_accountModalWatchRaf) return;
        _accountModalWatchRaf = requestAnimationFrame(() => {
            _accountModalWatchRaf = null;
            injectAuthButtonsIntoLoginModal();
        });
    };

    check();

    if (typeof MutationObserver !== 'undefined') {
        const obs = new MutationObserver(() => {
            if (document.getElementById('subject-account-modal')) check();
        });
        obs.observe(document.body, { childList: true, subtree: true });
    }
}

// ── اختصارات أسفل الملف ──────────────────────────────

export function wireSubjectPickerButton() {
    if (_subjectPickerWired) return;
    const btn = document.getElementById('live-lb-title-btn');
    if (!btn) return;
    _subjectPickerWired = true;
    btn.addEventListener('click', (e) => { e.stopPropagation(); showSubjectPickerModal(); });
}

export function wireWeightPickerButton() {
    if (_weightPickerWired) return;
    const btn = document.getElementById('live-lb-weight-btn');
    if (!btn) return;
    _weightPickerWired = true;
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!_currentSubject) return;
        showWeightPickerModal();
    });
}
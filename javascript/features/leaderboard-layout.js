// ============================================
// leaderboard-layout.js
// تخطيط لوحة الصدارة: expand + landscape columns + observers
// ✅ مستقل تماماً — لا يعتمد على أي حالة خارجية
// ============================================

const LB_COL_WIDTH = 340;
const lbWideQuery = typeof window !== 'undefined'
    ? window.matchMedia('(orientation: landscape) and (min-width: 560px)')
    : null;

let _lbLayoutRaf = null;
let _lbObserver = null;
let _lbResizeObserver = null;

// ── تمدد لوحة الصدارة ──

export function ensureExpandLeaderboardStyles() {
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

export function expandLeaderboardLayout() {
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

// ── الوضع العرضي (أعمدة) ──

export function joinLbColumns(listEl, keep = true) {
    const row = listEl.parentElement;
    row.classList.remove('lb-fill');
    row.querySelectorAll('.lb-extra').forEach(col => {
        if (keep) listEl.append(...col.children);
        col.remove();
    });
}

export function layoutLbColumns() {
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

export function restoreLbColumns() {
    const screen = document.getElementById('preload-screen');
    if (!screen?.classList.contains('lb-wide')) return;
    joinLbColumns(document.getElementById('liveLeaderboardList'));
    screen.classList.remove('lb-wide');
    screen.querySelector('.preload-container')
        .appendChild(document.getElementById('live-leaderboard-section'));
}

// ── المراقبة ──

export function watchLeaderboardLayout() {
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

export function ensureLeaderboardObserver() {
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

export function onWideQueryChange(handler) {
    lbWideQuery?.addEventListener?.('change', handler);
}
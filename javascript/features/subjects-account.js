// ============================================
// subjects-account.js
// ============================================
import { escapeHTML, getStaticHexId } from '../core/utils.js';
import { api, login, logout, getToken, getLoginHex } from './subjects-scores.js';

const LEVEL_LABELS = {
    private: 'Private',
    close: 'Close friends Only',
    friends: 'Friends',
    public: 'Public'
};

function ensureStyles() {
    if (document.getElementById('subject-account-style')) return;
    const st = document.createElement('style');
    st.id = 'subject-account-style';
    st.textContent = `
        .sac-overlay { position:fixed; inset:0; z-index:1000001; background:rgba(0,0,0,.78); display:flex; align-items:center; justify-content:center; padding:18px; direction:rtl; font-family:'Segoe UI',Tahoma,sans-serif; }
        .sac-box { position:relative; width:100%; max-width:400px; max-height:85vh; overflow-y:auto; background:#1a1c20; border:1px solid rgba(255,204,0,.35); border-radius:22px; padding:18px; color:#fff; font-size:13px; }
        .sac-loading-bar { display:none; position:absolute; top:0; left:0; right:0; height:3px; background:linear-gradient(90deg,#ffcc00,#ff9800,#ffcc00); background-size:200% 100%; animation:sacLoad 1s linear infinite; border-radius:22px 22px 0 0; }
        @keyframes sacLoad { from{background-position:200% 0} to{background-position:-200% 0} }
        .sac-box h3 { margin:0 0 12px; color:#ffcc00; font-size:16px; }
        .sac-box h4 { margin:14px 0 8px; color:#ffcc00; font-size:14px; }
        .sac-box h5 { margin:10px 0 6px; color:#ffcc00; font-size:12px; font-weight:800; }
        .sac-box input, .sac-box select { width:100%; box-sizing:border-box; padding:11px; margin-bottom:8px; border-radius:10px; border:1px solid rgba(255,255,255,.15); background:#25272c; color:#fff; font-family:inherit; font-size:14px; }
        .sac-box button { padding:9px 14px; border-radius:10px; border:1px solid rgba(255,204,0,.5); background:rgba(255,204,0,.12); color:#fff; font-family:inherit; font-weight:700; cursor:pointer; }
        .sac-row { display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; }
        .sac-error { color:#ff7b7b; min-height:18px; margin:6px 0; }
        .sac-section { margin-bottom:10px; padding-bottom:10px; border-bottom:1px dashed rgba(255,255,255,.08); }
        .sac-section:last-child { border-bottom:0; }
        .sac-section-hint { font-size:11px; color:#888; margin-bottom:6px; line-height:1.5; }
        .sac-empty-hint { font-size:11px; color:#666; padding:4px 0; margin-bottom:4px; }
        .sac-friend-search { margin-bottom:8px; position:relative; }
        .sac-friend-search input { margin-bottom:0 !important; }
        .sac-suggestions { display:none; margin-top:6px; background:#25272c; border:1px solid rgba(255,255,255,.15); border-radius:10px; overflow:hidden; max-height:180px; overflow-y:auto; }
        .sac-sugg-item { display:flex; justify-content:space-between; align-items:center; width:100%; padding:10px 12px; border:0; border-bottom:1px solid rgba(255,255,255,.06); background:transparent; color:#fff; cursor:pointer; text-align:right; font-family:inherit; font-size:13px; }
        .sac-sugg-item:hover { background:rgba(255,204,0,.12); }
        .sac-sugg-item.active { background:rgba(255,204,0,.2); }
        .sac-sugg-item:last-child { border-bottom:0; }
        .sac-sugg-item.is-me { opacity:.6; cursor:default; }
        .sac-sugg-you { font-size:11px; color:#ffcc00; margin-inline-start:4px; }
        .sac-sugg-name { font-weight:700; }
        .sac-sugg-empty { padding:12px; text-align:center; color:#888; font-size:12px; }
        .sac-login-hint { font-size:11px; color:#9aa0a6; margin-bottom:10px; line-height:1.6; }
    `;
    document.head.appendChild(st);
}

export function showAccountModal(subject = '', onClose = () => {}, options = {}) {
    const { forceLogin = false, prefillHex = '', onLoginSuccess = null } = options || {};

    document.getElementById('subject-account-modal')?.remove();
    ensureStyles();

    const overlay = document.createElement('div');
    overlay.id = 'subject-account-modal';
    overlay.className = 'sac-overlay';
    const box = document.createElement('div');
    box.className = 'sac-box';
    const bar = document.createElement('div');
    bar.className = 'sac-loading-bar';
    const content = document.createElement('div');
    box.appendChild(bar);
    box.appendChild(content);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => { overlay.remove(); onClose(); };
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

    let busy = false;
    let profileSeq = 0;

    // ✅ تخزين HEX بعيد عن الـ DOM
    let hexMap = new Map();
    let hexCounter = 0;
    function nextHexId(hex) {
        const id = 'h' + (++hexCounter);
        hexMap.set(id, hex);
        return id;
    }

    function setBusy(on) {
        busy = !!on;
        bar.style.display = busy ? 'block' : 'none';
    }

    function showError(msg) {
        const el = content.querySelector('.sac-error');
        if (el) el.textContent = msg;
    }

    function captureSearchValues() {
        const map = {};
        content.querySelectorAll('.sac-friend-search').forEach(wrap => {
            const s = wrap.dataset.subject;
            const mode = wrap.dataset.mode || 'friend';
            const key = `${s}|${mode}`;
            const inp = wrap.querySelector('input');
            if (inp) map[key] = inp.value;
        });
        return map;
    }

    function restoreSearchValues(map) {
        content.querySelectorAll('.sac-friend-search').forEach(wrap => {
            const s = wrap.dataset.subject;
            const mode = wrap.dataset.mode || 'friend';
            const key = `${s}|${mode}`;
            const inp = wrap.querySelector('input');
            if (inp && map[key]) inp.value = map[key];
        });
    }

    function renderLogin(message = '') {
        let hex = prefillHex || '';
        if (!hex) {
            try { hex = getLoginHex() || getStaticHexId() || ''; } catch (e) {}
        }
        content.innerHTML = `
            <h3>🔑 تسجيل الدخول</h3>
            <div class="sac-login-hint">
                ادخل الـ ID و Pass بتاعك.
            </div>
            <input data-hex placeholder="ID" value="${escapeHTML(hex)}">
            <input data-code type="password" placeholder="Pass">
            <div class="sac-error">${escapeHTML(message)}</div>
            <div class="sac-row"><button data-login>دخول</button><button data-close>إغلاق</button></div>`;
        content.querySelector('[data-close]').onclick = close;
        const loginBtn = content.querySelector('[data-login]');
        loginBtn.onclick = async () => {
            if (busy) return;
            loginBtn.disabled = true;
            const enteredHex = content.querySelector('[data-hex]').value;
            const enteredCode = content.querySelector('[data-code]').value;
            try {
                await login(enteredHex, enteredCode);
                if (typeof onLoginSuccess === 'function') {
                    await onLoginSuccess(enteredHex);
                    return;
                }
                // ✅ بعد تسجيل الدخول: نعرض اختيار المادة فقط
                close();
                const mod = await import('./leaderboard-ui.js');
                mod.showSubjectPickerModal();
            } catch (err) {
                loginBtn.disabled = false;
                showError(err.message);
            }
        };
    }

    // ✅ مفيش HEX ظاهر في الليبل + علامة prefix اختيارية (⏳ للطلبات المعلقة)
    function person(subjectKey, p, buttons, prefix = '') {
        const label = p.name ? `${prefix}${p.name}` : `${prefix}مستخدم`;
        const actions = buttons.map(([action, text]) => {
            const hid = nextHexId(p.hex);
            return `<button data-action="${action}" data-subject="${escapeHTML(subjectKey)}" data-hex-id="${hid}">${text}</button>`;
        }).join(' ');
        return `<div class="sac-row"><span>${escapeHTML(label)}</span><span>${actions}</span></div>`;
    }

    function renderProfile(me) {
        // ✅ تصفير الـ HEX map مع كل render
        hexMap.clear();
        hexCounter = 0;

        // ✅ «جميع المواد» مادة مستقلة زي أي مادة — نعرض مادة واحدة فقط (المختارة)
        const allSections = (me.subjects || []).filter(s => s && s.subject);

        let validSubjects;
        if (subject) {
            // لو فيه مادة محددة (عادية أو __ALL__) نعرضها بس
            validSubjects = allSections.filter(s => s.subject === subject);
        } else {
            // لو مفيش مادة محددة: نفضل __ALL__ لو موجودة، وإلا أول مادة
            const allSec = allSections.find(s => s.subject === '__ALL__');
            validSubjects = allSec ? [allSec] : (allSections.length ? [allSections[0]] : []);
        }

        const sectionsMap = new Map();
        validSubjects.forEach(s => sectionsMap.set(s.subject, s));

        const sections = validSubjects.map(s => {
            const title = s.subject === '__ALL__' ? 'جميع المواد' : s.subject;

            const closeFriendsHtml = (s.closeFriends || []).length
                ? (s.closeFriends || []).map(p => person(s.subject, p, [['removeCloseFriend', 'حذف']])).join('')
                : '<div class="sac-empty-hint">مفيش أصدقاء مقربين لحد الآن</div>';

            // ✅ مفيش fallback للـ hex
            const closeIncomingHtml = (s.closeIncoming || []).length
                ? `<div class="sac-section-hint">👋 حددوك صديق مقرب (هتشوف أسماؤهم): ${(s.closeIncoming || []).map(p => escapeHTML(p.name || 'مستخدم')).join(' • ')}</div>`
                : '';

            return `
            <h4>📚 ${escapeHTML(title)}</h4>
            <select data-privacy="${escapeHTML(s.subject)}">
                ${Object.entries(LEVEL_LABELS).map(([v, t]) =>
                    `<option value="${v}"${v === s.privacy ? ' selected' : ''}>${t}</option>`).join('')}
            </select>

            <div class="sac-section">
                <h5>🤝 Close friends (${(s.closeFriends || []).length})</h5>
                <div class="sac-section-hint">
                    لو خصوصيتك "Close friends only"، دول اللي هيشوفوا اسمك.<br>
                    وكمان هم هيشوفوا اسمك دايماً لو خصوصيتك Close حتى لو مش أصحابك.
                </div>
                ${closeFriendsHtml}
                ${closeIncomingHtml}
                <div class="sac-friend-search" data-subject="${escapeHTML(s.subject)}" data-mode="close">
                    <input data-friend-input placeholder="🤝 أضف صديق مقرب..." autocomplete="off">
                    <div class="sac-suggestions"></div>
                </div>
            </div>

            <div class="sac-section">
                <h5>👥 Friends (${(s.friends || []).length})</h5>
                ${(s.incoming || []).map(p => person(s.subject, p, [['addFriend', 'قبول'], ['removeFriend', 'رفض']])).join('')}
                ${(s.friends || []).map(p => person(s.subject, p, [['removeFriend', 'حذف']])).join('')}
                ${(s.outgoing || []).map(p => person(s.subject, p, [['removeFriend', 'إلغاء الطلب']], '⏳ ')).join('')}
                <div class="sac-friend-search" data-subject="${escapeHTML(s.subject)}" data-mode="friend">
                    <input data-friend-input placeholder="🔍 ابحث بالاسم الحقيقي..." autocomplete="off">
                    <div class="sac-suggestions"></div>
                </div>
            </div>`;
        }).join('');

        // ✅ الهيدر بيعرض الاسم بس (أو hex لو مفيش اسم — ده HEX بتاعك إنت)
        content.innerHTML = `
            <h3>⚙️ ${escapeHTML(me.name || me.hex || 'حسابي')}</h3>
            ${sections || '<div class="sac-empty-hint">مفيش مواد متاحة لك</div>'}
            <div class="sac-error"></div>
            <div class="sac-row"><button data-logout>خروج</button><button data-close>تم</button></div>`;

        content.querySelector('[data-close]').onclick = close;
        content.querySelector('[data-logout]').onclick = async () => { await logout(); close(); };

        content.querySelectorAll('[data-privacy]').forEach(el => {
            el.dataset.prev = el.value;
            el.onchange = async () => {
                if (busy) { el.value = el.dataset.prev; return; }
                const subjectKey = el.dataset.privacy;
                const newVal = el.value;
                const prevVal = el.dataset.prev;
                setBusy(true);
                try {
                    await api('setPrivacy', { subject: subjectKey, privacy: newVal });
                    el.dataset.prev = newVal;
                } catch (err) {
                    el.value = prevVal;
                    if (err.status === 401) return renderLogin(err.message);
                    showError(err.message);
                } finally {
                    setBusy(false);
                }
            };
        });

        content.querySelectorAll('[data-action]').forEach(el => {
            el.onclick = async () => {
                if (busy) return;
                const searchVals = captureSearchValues();
                setBusy(true);
                try {
                    const hex = hexMap.get(el.dataset.hexId);
                    const res = await api(el.dataset.action, { subject: el.dataset.subject, hex });
                    let payload = res;
                    if (subject && payload && Array.isArray(payload.subjects)) {
                        payload = { ...payload, subjects: payload.subjects.filter(s => s.subject === subject) };
                    }
                    renderProfile(payload);
                    restoreSearchValues(searchVals);
                } catch (err) {
                    if (err.status === 401) return renderLogin(err.message);
                    showError(err.message);
                } finally {
                    setBusy(false);
                }
            };
        });

        content.querySelectorAll('.sac-friend-search').forEach(wrap => {
            const subjectKey = wrap.dataset.subject;
            const mode = wrap.dataset.mode || 'friend';
            const addAction = mode === 'close' ? 'addCloseFriend' : 'addFriend';

            const sec = sectionsMap.get(subjectKey);
            const excludedHexes = new Set();
            if (sec) {
                const list = mode === 'close'
                    ? (sec.closeFriends || [])
                    : [...(sec.friends || []), ...(sec.incoming || []), ...(sec.outgoing || [])];
                list.forEach(p => {
                    if (p && p.hex) excludedHexes.add(String(p.hex).toUpperCase());
                });
            }

            const input = wrap.querySelector('input');
            const sugg = wrap.querySelector('.sac-suggestions');
            let timer = null;
            let currentItems = [];
            let activeIdx = -1;
            let lastQuery = '';

            const hideSugg = () => {
                sugg.style.display = 'none';
                sugg.innerHTML = '';
                currentItems = [];
                activeIdx = -1;
            };
            const highlight = () => {
                sugg.querySelectorAll('.sac-sugg-item').forEach((el, i) => el.classList.toggle('active', i === activeIdx));
            };
            const pickItem = (hex) => {
                hideSugg();
                input.value = '';
                lastQuery = '';
                const searchVals = captureSearchValues();
                setBusy(true);
                api(addAction, { subject: subjectKey, hex })
                    .then(res => {
                        let payload = res;
                        if (subject && payload && Array.isArray(payload.subjects)) {
                            payload = { ...payload, subjects: payload.subjects.filter(s => s.subject === subject) };
                        }
                        renderProfile(payload);
                        restoreSearchValues(searchVals);
                    })
                    .catch(err => {
                        if (err.status === 401) return renderLogin(err.message);
                        showError(err.message);
                    })
                    .finally(() => setBusy(false));
            };

            const doSearch = async () => {
                const raw = input.value.trim();
                if (raw.length < 2) { hideSugg(); return; }
                if (raw === lastQuery) return;
                lastQuery = raw;
                sugg.innerHTML = '<div class="sac-sugg-empty">⏳ جاري البحث...</div>';
                sugg.style.display = 'block';
                try {
                    const { students } = await api('searchStudents', { subject: subjectKey, mode, query: raw });
                    if (input.value.trim() !== raw) return;

                    const filtered = (students || []).filter(st => {
                        const h = String(st.hex || '').toUpperCase();
                        return !excludedHexes.has(h);
                    });

                    if (!filtered.length) {
                        sugg.innerHTML = '<div class="sac-sugg-empty">لا توجد نتائج مطابقة</div>';
                        currentItems = [];
                        return;
                    }
                    currentItems = filtered;
                    activeIdx = -1;
                    sugg.innerHTML = filtered.map((st, i) =>
                        `<button type="button" class="sac-sugg-item${st.isMe ? ' is-me' : ''}" data-idx="${i}"${st.isMe ? ' disabled' : ''}>
                            <span class="sac-sugg-name">${escapeHTML(st.name || 'مستخدم')}${st.isMe ? '<span class="sac-sugg-you"> (أنت)</span>' : ''}</span>
                        </button>`
                    ).join('');
                    sugg.querySelectorAll('.sac-sugg-item').forEach(btn => {
                        if (btn.disabled) return;
                        btn.onmousedown = (e) => e.preventDefault();
                        btn.onclick = () => {
                            const item = currentItems[Number(btn.dataset.idx)];
                            if (item && !item.isMe) pickItem(item.hex);
                        };
                        btn.onmouseenter = () => {
                            activeIdx = Number(btn.dataset.idx);
                            highlight();
                        };
                    });
                } catch (err) {
                    sugg.innerHTML = `<div class="sac-sugg-empty">${escapeHTML(err.message)}</div>`;
                    currentItems = [];
                }
            };

            input.oninput = () => { clearTimeout(timer); timer = setTimeout(doSearch, 250); };
            input.onfocus = () => { if (input.value.trim().length >= 2) doSearch(); };
            input.onblur = () => { setTimeout(hideSugg, 200); };
            input.onkeydown = (e) => {
                if (sugg.style.display !== 'block' || !currentItems.length) return;
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    activeIdx = (activeIdx + 1) % currentItems.length;
                    highlight();
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    activeIdx = (activeIdx - 1 + currentItems.length) % currentItems.length;
                    highlight();
                } else if (e.key === 'Enter' && activeIdx >= 0) {
                    e.preventDefault();
                    const item = currentItems[activeIdx];
                    if (item && !item.isMe) pickItem(item.hex);
                } else if (e.key === 'Escape') {
                    hideSugg();
                }
            };
        });
    }

    async function refresh(action, data) {
        const seq = ++profileSeq;
        setBusy(true);
        try {
            const res = await api(action, data);
            if (seq !== profileSeq) return;
            let payload = res;
            if (subject && payload && Array.isArray(payload.subjects)) {
                payload = { ...payload, subjects: payload.subjects.filter(s => s.subject === subject) };
            }
            renderProfile(payload);
        } catch (err) {
            if (seq !== profileSeq) return;
            if (err.status === 401) return renderLogin(err.message);
            if (content.querySelector('.sac-error')) return showError(err.message);
            content.innerHTML = `<div class="sac-error">${escapeHTML(err.message)}</div><button data-close>إغلاق</button>`;
            content.querySelector('[data-close]').onclick = close;
        } finally {
            if (seq === profileSeq) setBusy(false);
        }
    }

    if (forceLogin || !getToken()) {
        renderLogin();
    } else {
        content.textContent = '⏳ جاري التحميل...';
        refresh('profile', subject ? { subject } : {});
    }
}
// ============================================
// subjects-account.js - تسجيل الدخول + الخصوصية + الأصدقاء
// ============================================
import { escapeHTML, getStaticHexId } from '../core/utils.js';
import { api, login, logout, getToken } from './subjects-scores.js';

const LEVEL_LABELS = {
    private: 'Private - لا حد يشوف اسمى ولا عايز اشوف اسم حد',
    public: 'Public - العادي',
    over: 'Over public - الكل يشوف اسمي حتى اللي مقدرش أشوف اسمه',
    friends: 'Friends - أصحابي بس',
};

function ensureStyles() {
    if (document.getElementById('subject-account-style')) return;
    const st = document.createElement('style');
    st.id = 'subject-account-style';
    st.textContent = `
        .sac-overlay { position:fixed; inset:0; z-index:999999; background:rgba(0,0,0,.78); display:flex; align-items:center; justify-content:center; padding:18px; direction:rtl; font-family:'Segoe UI',Tahoma,sans-serif; }
        .sac-box { width:100%; max-width:400px; max-height:85vh; overflow-y:auto; background:#1a1c20; border:1px solid rgba(255,204,0,.35); border-radius:22px; padding:18px; color:#fff; font-size:13px; }
        .sac-box h3 { margin:0 0 12px; color:#ffcc00; font-size:16px; }
        .sac-box h4 { margin:16px 0 8px; color:#ffcc00; }
        .sac-box input, .sac-box select { width:100%; box-sizing:border-box; padding:11px; margin-bottom:8px; border-radius:10px; border:1px solid rgba(255,255,255,.15); background:#25272c; color:#fff; font-family:inherit; font-size:14px; }
        .sac-box button { padding:9px 14px; border-radius:10px; border:1px solid rgba(255,204,0,.5); background:rgba(255,204,0,.12); color:#fff; font-family:inherit; font-weight:700; cursor:pointer; }
        .sac-row { display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; }
        .sac-error { color:#ff7b7b; min-height:18px; margin:6px 0; }
        .sac-friend-search { margin-bottom:8px; position:relative; }
        .sac-friend-search input { margin-bottom:0 !important; }
        .sac-suggestions {
            display:none; margin-top:6px;
            background:#25272c; border:1px solid rgba(255,255,255,.15);
            border-radius:10px; overflow:hidden;
            max-height:180px; overflow-y:auto;
        }
        .sac-sugg-item {
            display:flex; justify-content:space-between; align-items:center;
            width:100%; padding:10px 12px; border:0;
            border-bottom:1px solid rgba(255,255,255,.06);
            background:transparent; color:#fff; cursor:pointer;
            text-align:right; font-family:inherit; font-size:13px;
        }
        .sac-sugg-item:hover { background:rgba(255,204,0,.12); }
        .sac-sugg-item.active { background:rgba(255,204,0,.2); }
        .sac-sugg-item:last-child { border-bottom:0; }
        .sac-sugg-name { font-weight:700; }
        .sac-sugg-hex { font-family:monospace; font-size:11px; color:#888; direction:ltr; }
        .sac-sugg-empty { padding:12px; text-align:center; color:#888; font-size:12px; }
    `;
    document.head.appendChild(st);
}

export function showAccountModal(subject = '', onClose = () => {}) {
    document.getElementById('subject-account-modal')?.remove();
    ensureStyles();

    const overlay = document.createElement('div');
    overlay.id = 'subject-account-modal';
    overlay.className = 'sac-overlay';
    const box = document.createElement('div');
    box.className = 'sac-box';
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const close = () => { overlay.remove(); onClose(); };
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

    const showError = msg => {
        const el = box.querySelector('.sac-error');
        if (el) el.textContent = msg;
    };

    function renderLogin(message = '') {
        let hex = '';
        try { hex = getStaticHexId() || ''; } catch (e) {}
        box.innerHTML = `
            <h3>🔑 تسجيل الدخول</h3>
            <input data-hex placeholder="HEX" value="${escapeHTML(hex)}">
            <input data-code type="password" placeholder="الكود السري">
            <div class="sac-error">${escapeHTML(message)}</div>
            <div class="sac-row"><button data-login>دخول</button><button data-close>إغلاق</button></div>`;
        box.querySelector('[data-close]').onclick = close;
        box.querySelector('[data-login]').onclick = async e => {
            e.target.disabled = true;
            try {
                await login(box.querySelector('[data-hex]').value, box.querySelector('[data-code]').value);
                await refresh('profile', subject ? { subject } : {});
            } catch (err) {
                e.target.disabled = false;
                showError(err.message);
            }
        };
    }

    function person(subjectKey, p, buttons) {
        const label = p.name ? `${p.name} (${p.hex})` : p.hex;
        const actions = buttons.map(([action, text]) =>
            `<button data-action="${action}" data-subject="${escapeHTML(subjectKey)}" data-hex="${escapeHTML(p.hex)}">${text}</button>`
        ).join(' ');
        return `<div class="sac-row"><span>${escapeHTML(label)}</span><span>${actions}</span></div>`;
    }

    function renderProfile(me) {
        const sections = me.subjects.map(s => {
            const title = s.subject === '__ALL__' ? 'جميع المواد' : s.subject;
            return `
            <h4>📚 ${escapeHTML(title)}</h4>
            <select data-privacy="${escapeHTML(s.subject)}">
                ${Object.entries(LEVEL_LABELS).map(([v, t]) =>
                    `<option value="${v}"${v === s.privacy ? ' selected' : ''}>${t}</option>`).join('')}
            </select>
            ${s.incoming.map(p => person(s.subject, p, [['addFriend', 'قبول'], ['removeFriend', 'رفض']])).join('')}
            ${s.friends.map(p => person(s.subject, p, [['removeFriend', 'حذف']])).join('')}
            ${s.outgoing.map(p => person(s.subject, p, [['removeFriend', 'إلغاء الطلب']])).join('')}
            <div class="sac-friend-search" data-subject="${escapeHTML(s.subject)}">
                <input data-friend-input placeholder="🔍 ابحث بالاسم الحقيقي..." autocomplete="off">
                <div class="sac-suggestions"></div>
            </div>`;
        }).join('');

        box.innerHTML = `
            <h3>⚙️ ${escapeHTML(me.name || me.hex)}</h3>
            ${sections || '<div>مفيش مواد متاحة لك</div>'}
            <div class="sac-error"></div>
            <div class="sac-row"><button data-logout>خروج</button><button data-close>تم</button></div>`;

        box.querySelector('[data-close]').onclick = close;
        box.querySelector('[data-logout]').onclick = async () => { await logout(); close(); };
        box.querySelectorAll('[data-privacy]').forEach(el => {
            el.onchange = () => refresh('setPrivacy', { subject: el.dataset.privacy, privacy: el.value });
        });
        box.querySelectorAll('[data-action]').forEach(el => {
            el.onclick = () => refresh(el.dataset.action, { subject: el.dataset.subject, hex: el.dataset.hex });
        });

        // ✅ بحث بالاسم + اقتراحات فورية + كيبورد
        box.querySelectorAll('.sac-friend-search').forEach(wrap => {
            const subjectKey = wrap.dataset.subject;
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
                sugg.querySelectorAll('.sac-sugg-item').forEach((el, i) => {
                    el.classList.toggle('active', i === activeIdx);
                });
            };

            const pickItem = (hex) => {
                hideSugg();
                input.value = '';
                lastQuery = '';
                refresh('addFriend', { subject: subjectKey, hex });
            };

            const doSearch = async () => {
                const raw = input.value.trim();
                if (raw.length < 2) { hideSugg(); return; }
                if (raw === lastQuery) return;
                lastQuery = raw;

                sugg.innerHTML = '<div class="sac-sugg-empty">⏳ جاري البحث...</div>';
                sugg.style.display = 'block';

                try {
                    const { students } = await api('searchStudents', { subject: subjectKey, query: raw });
                    if (input.value.trim() !== raw) return;

                    if (!students || !students.length) {
                        sugg.innerHTML = '<div class="sac-sugg-empty">لا توجد نتائج مطابقة</div>';
                        currentItems = [];
                        return;
                    }
                    currentItems = students;
                    activeIdx = -1;
                    sugg.innerHTML = students.map((st, i) =>
                        `<button type="button" class="sac-sugg-item" data-hex="${escapeHTML(st.hex)}" data-idx="${i}">
                            <span class="sac-sugg-name">${escapeHTML(st.name)}</span>
                            <span class="sac-sugg-hex">${escapeHTML(st.hex)}</span>
                        </button>`
                    ).join('');

                    sugg.querySelectorAll('.sac-sugg-item').forEach(btn => {
                        btn.onmousedown = (e) => e.preventDefault();
                        btn.onclick = () => pickItem(btn.dataset.hex);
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

            input.oninput = () => {
                clearTimeout(timer);
                timer = setTimeout(doSearch, 250);
            };
            input.onfocus = () => {
                if (input.value.trim().length >= 2) doSearch();
            };
            input.onblur = () => {
                setTimeout(hideSugg, 200);
            };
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
                    pickItem(currentItems[activeIdx].hex);
                } else if (e.key === 'Escape') {
                    hideSugg();
                }
            };
        });
    }

    async function refresh(action, data) {
        try {
            renderProfile(await api(action, data));
        } catch (err) {
            if (err.status === 401) return renderLogin(err.message);
            if (box.querySelector('.sac-error')) return showError(err.message);
            box.innerHTML = `<div class="sac-error">${escapeHTML(err.message)}</div><button data-close>إغلاق</button>`;
            box.querySelector('[data-close]').onclick = close;
        }
    }

    if (getToken()) {
        box.textContent = '⏳ جاري التحميل...';
        refresh('profile', subject ? { subject } : {});
    } else {
        renderLogin();
    }
}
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
    `;
    document.head.appendChild(st);
}

export function showAccountModal(onClose = () => {}) {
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
                await refresh('profile');
            } catch (err) {
                e.target.disabled = false;
                showError(err.message);
            }
        };
    }

    function person(subject, p, buttons) {
        const label = p.name ? `${p.name} (${p.hex})` : p.hex;
        const actions = buttons.map(([action, text]) =>
            `<button data-action="${action}" data-subject="${escapeHTML(subject)}" data-hex="${escapeHTML(p.hex)}">${text}</button>`).join(' ');
        return `<div class="sac-row"><span>${escapeHTML(label)}</span><span>${actions}</span></div>`;
    }

    function renderProfile(me) {
        const sections = me.subjects.map(s => `
            <h4>📚 ${escapeHTML(s.subject)}</h4>
            <select data-privacy="${escapeHTML(s.subject)}">
                ${Object.entries(LEVEL_LABELS).map(([v, t]) =>
                    `<option value="${v}"${v === s.privacy ? ' selected' : ''}>${t}</option>`).join('')}
            </select>
            ${s.incoming.map(p => person(s.subject, p, [['addFriend', 'قبول'], ['removeFriend', 'رفض']])).join('')}
            ${s.friends.map(p => person(s.subject, p, [['removeFriend', 'حذف']])).join('')}
            ${s.outgoing.map(p => person(s.subject, p, [['removeFriend', 'إلغاء الطلب']])).join('')}
            <div class="sac-row">
                <input data-friend="${escapeHTML(s.subject)}" placeholder="HEX صاحبك">
                <button data-add="${escapeHTML(s.subject)}">إضافة</button>
            </div>`).join('');

        box.innerHTML = `
            <h3>⚙️ ${escapeHTML(me.name || me.hex)}</h3>
            ${sections || '<div>مفيش مواد مسجلة لك</div>'}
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
        box.querySelectorAll('[data-add]').forEach(el => {
            el.onclick = () => {
                const input = [...box.querySelectorAll('[data-friend]')].find(i => i.dataset.friend === el.dataset.add);
                if (input.value.trim()) refresh('addFriend', { subject: el.dataset.add, hex: input.value });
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
        refresh('profile');
    } else {
        renderLogin();
    }
}
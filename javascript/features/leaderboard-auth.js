// ============================================
// leaderboard-auth.js
// مودالات المصادقة: إنشاء / تغيير / نسيت كلمة السر
// ✅ مستقل تماماً — يعتمد فقط على DOM + API + utils
// ============================================

import { escapeHTML } from '../core/utils.js';
import { api } from './subjects-scores.js';
import { showAccountModal } from './subjects-account.js';

const WHATSAPP_NUMBER = '201556081322';

// ── استيراد دوال الستايل من leaderboard-ui (لتجنب التكرار) ──
// ⚠️ لكن لتجنب circular dependency، نكرر الستايلات الأساسية هنا

function ensureAuthStyles() {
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
        .spm-overlay { position:fixed; inset:0; z-index:2147483647; background:rgba(0,0,0,0.78); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:18px; direction:rtl; font-family:'Segoe UI',Tahoma,sans-serif; overflow-y:auto; }
        .spm-box { width:100%; max-width:400px; display:flex; flex-direction:column; margin:auto; max-height:calc(100vh - 36px); max-height:calc(100dvh - 36px); overflow-y:auto; background:linear-gradient(165deg,#22252a 0%,#141518 100%); border:1px solid rgba(255,204,0,0.35); border-radius:22px; padding:20px 18px 16px; color:#fff; box-shadow:0 25px 70px rgba(0,0,0,0.85); }
        .spm-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid rgba(255,204,0,0.25); }
        .spm-header h3 { margin:0; font-size:16px; color:#ffcc00; font-weight:800; }
        .spm-close { background:rgba(255,255,255,0.06); border:0; color:#bbb; width:32px; height:32px; border-radius:50%; cursor:pointer; font-size:15px; display:inline-flex; align-items:center; justify-content:center; }
        .spm-close:hover { background:rgba(255,255,255,0.12); color:#fff; }
        .spm-back { width:100%; padding:12px; border-radius:12px; border:1px solid rgba(255,255,255,0.15); background:rgba(255,255,255,0.06); color:#ccc; font-weight:700; font-size:13px; cursor:pointer; font-family:inherit; margin-top:12px; transition:all 0.15s ease; }
        .spm-back:hover { background:rgba(255,255,255,0.12); color:#fff; }
        .spm-scope-hint { font-size:11px; color:#888; line-height:1.5; margin-bottom:10px; text-align:right; }
    `;
    document.head.appendChild(st);
}

// ── ✅ كلمة السر: بصمة SHA-256 على الجهاز ──────────────────────

export async function computeCodeHash(hex, code) {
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

export function getSiteLabelForWhatsApp() {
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
    ensureAuthStyles();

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
    let btnMode = 'send';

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

// ── ✅ زر: إنشاء كلمة سر لأول مرة ──

export function showCreatePasswordModal(prefillHex = '') {
    document.getElementById('create-password-modal')?.remove();
    document.getElementById('subject-account-modal')?.remove();
    ensureAuthStyles();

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

// ── ✅ زر: تغيير كلمة السر ──────────────────────────────────────

export function showChangePasswordModal(prefillHex = '') {
    document.getElementById('change-password-modal')?.remove();
    document.getElementById('subject-account-modal')?.remove();
    ensureAuthStyles();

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

// ── SQL escape (مستخدم في showCreatePasswordModal) ──

function escapeSqlString(v) {
    return String(v ?? '').replace(/'/g, "''");
}

// ── حقن أزرار (إنشاء / تغيير / نسيت) جوه مودال تسجيل الدخول ──

export function injectAuthButtonsIntoLoginModal() {
    if (typeof document === 'undefined') return;
    const modal = document.getElementById('subject-account-modal');
    if (!modal) return;

    const existing = modal.querySelector('.lb-login-extra-actions');
    if (!modal.querySelector('[data-login]')) { existing?.remove(); return; }
    if (existing) return;

    ensureAuthStyles();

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

let _accountModalWatchRaf = null;

export function watchAccountModalForAuthButtons() {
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
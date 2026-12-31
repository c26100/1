// ============================================
// ui-controls.js - أزرار التحكم والتفاعل
// ============================================

import { APP_TITLE, REPO_NAME, NAV_STATE } from '../core/config.js';
import { clearAppCaches, getStaticHexId, normalizeStaticHex, escapeHTML, getDeviceId } from '../core/utils.js';
import { goToWood, pushNavigationState, goToMapEnd } from '../core/navigation.js';
import { GROUP_ACCESS } from '../groups-data.js';
import { verifyOnline, isOnlineNow, onNetworkChange } from '../core/network.js';
import { PersonalRecord, LeaderboardCache, queueScoreUpload } from '../features/leaderboard-core.js';
import { loadLiveLeaderboard } from '../features/leaderboard-ui.js';
import { hasProfanity, isCurrentUserBanned } from '../core/moderation.js';
import { getLoginHex, getToken } from '../features/subjects-scores.js';
import { showAccountModal } from '../features/subjects-account.js';

const WHATSAPP_NUMBER = '201556081322'; // 01556081322

// ✅ نسخ نص للحافظة مع fallback
async function copyTextToClipboard(text) {
    const clean = String(text || '');
    if (!clean) return false;
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(clean);
            return true;
        }
    } catch (e) {}
    try {
        const ta = document.createElement('textarea');
        ta.value = clean;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, clean.length);
        const ok = document.execCommand('copy');
        ta.remove();
        return !!ok;
    } catch (e) {
        return false;
    }
}

// ✅ تحويل staticHex بشكل دائم إلى HEX الحساب المسجل
async function applyHexPermanently(newHexRaw, groupLetter) {
    const newHex = normalizeStaticHex(newHexRaw);
    if (!newHex || newHex.length < 8) {
        alert('⚠️ HEX غير صحيح');
        return;
    }

    const rawList = Array.isArray(GROUP_ACCESS[groupLetter]) ? GROUP_ACCESS[groupLetter] : [];
    const allowedList = rawList.filter(Boolean).map(normalizeStaticHex);
    const stillLocked = allowedList.length > 0 && allowedList.indexOf(newHex) === -1;

    if (stillLocked) {
        const ok = confirm(
            `✅ تم تسجيل الدخول بنجاح\n` +
            `لكن الـ HEX (${newHex}) لسه مش مسموح بيه في المجموعة ${groupLetter}.\n\n` +
            `هل تحفظه كـ HEX دائم برضه؟ (ممكن ترسله للمسؤول بعد كده)`
        );
        if (!ok) return;
    }

    try {
        localStorage.setItem('static_hex_id', newHex);
        // مهم جداً: مسح hex_lock_key القديم عشان syncHexOverride مايرجعش الـ HEX القديم
        localStorage.removeItem('hex_lock_key');
    } catch (e) {}

    try {
        const cloud = await import('../features/leaderboard-cloud.js');
        if (cloud && typeof cloud.syncHexOverride === 'function') {
            await cloud.syncHexOverride(newHex);
        }
    } catch (e) {
        console.warn('⚠️ تعذر مزامنة hexLock:', e);
    }

    alert(stillLocked
        ? `✅ تم حفظ الـ HEX (${newHex}) بشكل دائم.\nلسه محتاج تفعيل المجموعة ${groupLetter} من المسؤول على واتساب.`
        : `✅ تم تحويل الـ HEX إلى (${newHex}) وتفعيل المجموعة ${groupLetter}!\nهيتم إعادة تشغيل الصفحة الآن.`
    );

    window.location.reload();
}

// ✅ مودال المجموعة المقفلة — تصميم احترافي + زر واتساب + زر تسجيل الدخول
export function showLockedGroupModal(hex, groupLetter = '') {
    // ✅ تطبيع HEX (8 → 9 chars)
    const cleanHex = normalizeStaticHex(hex || '');

    const existing = document.getElementById('locked-group-modal');
    if (existing) existing.remove();

    const waText = groupLetter
        ? `(${groupLetter}) ${APP_TITLE}/${REPO_NAME}_${cleanHex}`
        : `${APP_TITLE}/${REPO_NAME}_${cleanHex}`;

    const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`;

    const overlay = document.createElement('div');
    overlay.id = 'locked-group-modal';
    overlay.style.cssText = [
        'position:fixed', 'inset:0', 'z-index:999999',
        'background:rgba(0,0,0,0.78)', 'backdrop-filter:blur(6px)',
        '-webkit-backdrop-filter:blur(6px)',
        'display:flex', 'align-items:center', 'justify-content:center',
        'padding:18px', 'direction:rtl',
        "font-family:'Segoe UI',Tahoma,sans-serif"
    ].join(';');

    const box = document.createElement('div');
    box.style.cssText = [
        'width:100%', 'max-width:400px',
        'background:linear-gradient(165deg,#22252a 0%,#141518 100%)',
        'border:1px solid rgba(255,204,0,0.35)',
        'border-radius:22px', 'padding:26px 22px 20px',
        'text-align:center', 'color:#fff',
        'box-shadow:0 25px 70px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.06)',
        'animation:lgmPop .22s cubic-bezier(.2,.9,.3,1.2)'
    ].join(';');

    // Animation keyframes
    if (!document.getElementById('lgm-style')) {
        const st = document.createElement('style');
        st.id = 'lgm-style';
        st.textContent = `
            @keyframes lgmPop {
                from { opacity: 0; transform: scale(.92) translateY(8px); }
                to   { opacity: 1; transform: scale(1) translateY(0); }
            }
            .lgm-wa-btn {
                transition: transform .15s ease, box-shadow .2s ease, filter .2s ease;
            }
            .lgm-wa-btn:hover {
                transform: translateY(-2px);
                box-shadow: 0 10px 26px rgba(37,211,102,0.45) !important;
                filter: brightness(1.05);
            }
            .lgm-wa-btn:active {
                transform: scale(.98);
            }
            .lgm-login-btn {
                transition: transform .15s ease, background .2s ease, border-color .2s ease;
            }
            .lgm-login-btn:hover {
                background: rgba(255,204,0,0.2) !important;
                border-color: #ffcc00 !important;
                transform: translateY(-1px);
            }
            .lgm-login-btn:active {
                transform: scale(.98);
            }
            .lgm-use-account-btn {
                transition: transform .15s ease, filter .2s ease;
            }
            .lgm-use-account-btn:hover {
                filter: brightness(1.05);
                transform: translateY(-1px);
            }
            .lgm-use-account-btn:active {
                transform: scale(.98);
            }
            .lgm-hex-box {
                cursor: pointer;
                transition: border-color .2s ease, background .2s ease;
            }
            .lgm-hex-box:hover {
                border-color: rgba(255,204,0,0.75);
                background: #1a1a1a;
            }
            .lgm-close-btn {
                transition: background .2s ease, color .2s ease;
            }
            .lgm-close-btn:hover {
                background: rgba(255,255,255,0.1);
                color: #fff;
            }
        `;
        document.head.appendChild(st);
    }

    let loginHex = '';
    try { loginHex = normalizeStaticHex(getLoginHex() || ''); } catch (e) {}

    const hasLoggedInHex = !!loginHex;
    const isSameHex = hasLoggedInHex && loginHex === cleanHex;

    let loginSectionHtml = '';
    if (hasLoggedInHex && !isSameHex) {
        loginSectionHtml = `
            <div style="
                background:rgba(255,255,255,0.04);
                border:1px solid rgba(255,255,255,0.1);
                border-radius:14px;padding:12px;margin-bottom:12px;
                text-align:right;
            ">
                <div style="font-size:12px;color:#9aa0a6;margin-bottom:6px;">
                    حسابك المسجل دخوله:
                    <b style="color:#ffcc00;direction:ltr;display:inline-block;">${escapeHTML(loginHex)}</b>
                </div>
                <button id="locked-use-account-btn" class="lgm-use-account-btn" type="button" style="
                    width:100%;padding:12px 14px;border-radius:11px;
                    border:1px solid rgba(37,211,102,0.6);
                    background:linear-gradient(135deg,#25D366 0%,#1ebe5d 100%);
                    color:#04260f;font-weight:800;font-size:13.5px;cursor:pointer;
                    font-family:inherit;margin-bottom:8px;
                ">✅ استخدام HEX الحساب (${escapeHTML(loginHex)}) كـ HEX دائم</button>
                <button id="locked-switch-account-btn" class="lgm-login-btn" type="button" style="
                    width:100%;padding:10px 12px;border-radius:11px;
                    border:1px solid rgba(255,204,0,0.45);
                    background:rgba(255,204,0,0.1);
                    color:#ffcc00;font-weight:700;font-size:12.5px;cursor:pointer;
                    font-family:inherit;
                ">🔑 تسجيل الدخول بحساب آخر</button>
            </div>
        `;
    } else if (isSameHex) {
        loginSectionHtml = `
            <div style="
                background:rgba(37,211,102,0.08);
                border:1px solid rgba(37,211,102,0.3);
                border-radius:14px;padding:11px 12px;margin-bottom:12px;
                text-align:right;
            ">
                <div style="font-size:12px;color:#a5d6a7;margin-bottom:8px;">
                    ✅ أنت مسجل دخول بالفعل بهذا الـ HEX
                </div>
                <button id="locked-switch-account-btn" class="lgm-login-btn" type="button" style="
                    width:100%;padding:10px 12px;border-radius:11px;
                    border:1px solid rgba(255,204,0,0.45);
                    background:rgba(255,204,0,0.1);
                    color:#ffcc00;font-weight:700;font-size:12.5px;cursor:pointer;
                    font-family:inherit;
                ">🔑 تسجيل الدخول بحساب آخر</button>
            </div>
        `;
    } else {
        loginSectionHtml = `
            <div style="
                background:rgba(255,255,255,0.04);
                border:1px solid rgba(255,255,255,0.1);
                border-radius:14px;padding:12px;margin-bottom:12px;
                text-align:right;
            ">
                <div style="font-size:12px;color:#9aa0a6;line-height:1.6;margin-bottom:8px;">
                    عندك حساب طالب (HEX + كود)؟<br>
                    سجل دخولك وهيتحول الـ HEX الدائم بتاعك لـ HEX الحساب تلقائياً.
                </div>
                <button id="locked-login-btn" class="lgm-login-btn" type="button" style="
                    width:100%;padding:12px 14px;border-radius:11px;
                    border:1px solid rgba(255,204,0,0.5);
                    background:rgba(255,204,0,0.12);
                    color:#ffcc00;font-weight:800;font-size:13.5px;cursor:pointer;
                    font-family:inherit;
                ">🔑 تسجيل الدخول (HEX + الكود)</button>
            </div>
        `;
    }

    box.innerHTML = `
        <div style="
            width:64px;height:64px;margin:0 auto 14px;
            border-radius:50%;
            background:radial-gradient(circle at 30% 30%, rgba(255,204,0,0.25), rgba(255,204,0,0.05));
            border:1px solid rgba(255,204,0,0.4);
            display:flex;align-items:center;justify-content:center;
            box-shadow:0 0 25px rgba(255,204,0,0.15);
        ">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#ffcc00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2.5"></rect>
                <path d="M8 11V7.5a4 4 0 0 1 8 0V11"></path>
            </svg>
        </div>

        <div style="font-size:19px;font-weight:800;color:#fff;margin-bottom:6px;">
            المجموعة ${groupLetter} مقفلة 🔒
        </div>
        <div style="font-size:13px;color:#9aa0a6;line-height:1.6;margin-bottom:14px;">
            ابعت رقم الـ HEX للمسؤول على واتساب لتفعيل المجموعة
        </div>

        <div style="font-size:11.5px;color:#777;text-align:right;margin:0 4px 6px;">
            رقمك (HEX ID) — اضغط عليه للنسخ
        </div>

        <div id="locked-hex-box" class="lgm-hex-box" role="button" tabindex="0" style="
            display:flex;align-items:center;justify-content:space-between;
            background:#0f1012;border:1px solid rgba(255,255,255,0.12);
            border-radius:14px;padding:13px 15px;margin-bottom:14px;
            gap:10px;
        ">
            <span id="locked-hex-value" style="
                font-family:'SF Mono',Consolas,monospace;
                font-size:21px;font-weight:800;letter-spacing:1.5px;
                color:#ffcc00;direction:ltr;user-select:all;flex:1;text-align:center;
            ">${escapeHTML(cleanHex)}</span>

            <span id="locked-copy-icon" style="
                display:inline-flex;align-items:center;justify-content:center;
                width:34px;height:34px;border-radius:9px;
                background:rgba(255,255,255,0.06);
                color:#aaa;flex-shrink:0;font-size:16px;
            ">📋</span>
        </div>

        ${loginSectionHtml}

        <a id="locked-wa-btn" class="lgm-wa-btn" href="${waUrl}" target="_blank" rel="noopener noreferrer" style="
            display:flex;align-items:center;justify-content:center;gap:10px;
            width:100%;box-sizing:border-box;
            padding:14px 18px;border-radius:14px;
            background:linear-gradient(135deg,#25D366 0%,#1ebe5d 100%);
            color:#04260f;font-weight:800;font-size:15.5px;
            text-decoration:none;
            box-shadow:0 6px 20px rgba(37,211,102,0.35);
            margin-bottom:10px;
        ">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#04260f" aria-hidden="true">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            <span>تواصل وتفعيل عبر واتساب</span>
        </a>

        <button id="locked-close-btn" class="lgm-close-btn" type="button" style="
            width:100%;padding:11px 16px;border-radius:12px;
            border:1px solid rgba(255,255,255,0.1);
            background:rgba(255,255,255,0.04);
            color:#bbb;font-weight:600;font-size:13.5px;cursor:pointer;
            font-family:inherit;
        ">إغلاق</button>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const hexBox = box.querySelector('#locked-hex-box');
    const copyIcon = box.querySelector('#locked-copy-icon');
    const closeBtn = box.querySelector('#locked-close-btn');

    const close = () => overlay.remove();

    if (hexBox) {
        const doCopy = async () => {
            const ok = await copyTextToClipboard(cleanHex);
            if (ok) {
                copyIcon.textContent = '✅';
                copyIcon.style.background = 'rgba(46,204,113,0.2)';
                copyIcon.style.color = '#2ecc71';
                setTimeout(() => {
                    copyIcon.textContent = '📋';
                    copyIcon.style.background = 'rgba(255,255,255,0.06)';
                    copyIcon.style.color = '#aaa';
                }, 1500);
            } else {
                copyIcon.textContent = '⚠️';
                setTimeout(() => {
                    copyIcon.textContent = '📋';
                }, 1500);
            }
        };
        hexBox.addEventListener('click', doCopy);
        hexBox.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doCopy(); }
        });
    }

    // ✅ زر تسجيل الدخول (نفس مودال الحساب اللي في لوحة الصدارة)
    const openLoginFlow = () => {
        showAccountModal('', () => {}, {
            forceLogin: true,
            prefillHex: getLoginHex() || cleanHex,
            onLoginSuccess: async (enteredHex) => {
                const am = document.getElementById('subject-account-modal');
                if (am) am.remove();
                await applyHexPermanently(enteredHex, groupLetter);
            }
        });
    };

    const loginBtn = box.querySelector('#locked-login-btn');
    if (loginBtn) loginBtn.addEventListener('click', openLoginFlow);

    const switchAccountBtn = box.querySelector('#locked-switch-account-btn');
    if (switchAccountBtn) switchAccountBtn.addEventListener('click', openLoginFlow);

    const useAccountBtn = box.querySelector('#locked-use-account-btn');
    if (useAccountBtn && hasLoggedInHex) {
        useAccountBtn.addEventListener('click', async () => {
            const ok = confirm(
                `هيتم تغيير الـ HEX الدائم من:\n${cleanHex}\n\nإلى HEX الحساب:\n${loginHex}\n\nهل تريد الاستمرار؟`
            );
            if (!ok) return;
            await applyHexPermanently(loginHex, groupLetter);
        });
    }

    if (closeBtn) closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const onKey = (e) => {
        if (e.key === 'Escape') {
            document.removeEventListener('keydown', onKey);
            close();
        }
    };
    document.addEventListener('keydown', onKey);
}

export function applyGroupLocks() {
    const currentHex = normalizeStaticHex(getStaticHexId());

    document.querySelectorAll('.group-btn').forEach(btn => {
        const group = btn.getAttribute('data-group');
        const rawList = Array.isArray(GROUP_ACCESS[group]) ? GROUP_ACCESS[group] : [];
        const allowedList = rawList.filter(Boolean).map(normalizeStaticHex);

        const isLocked = allowedList.length > 0 && allowedList.indexOf(currentHex) === -1;

        var _oldLock = btn.querySelector('.group-lock');
        if (_oldLock) _oldLock.remove();
        btn.classList.toggle('locked', isLocked);

        if (isLocked) {
            const lock = document.createElement('div');
            lock.className = 'group-lock';
            lock.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';
            btn.appendChild(lock);
        }
    });
}

export function setupGroupChangeButton() {
    const changeGroupBtn = document.getElementById('change-group-btn');
    if (changeGroupBtn) {
        changeGroupBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            const groupSelectionScreen = document.getElementById('group-selection-screen');
            if (groupSelectionScreen) {
                groupSelectionScreen.classList.remove('hidden');
                groupSelectionScreen.style.display = 'flex';
            }
            applyGroupLocks();
            goToWood();
            pushNavigationState(NAV_STATE.GROUP_SELECTION);
        });
    }
}

export function setupGroupSelectionButtons() {
    applyGroupLocks();

    document.querySelectorAll('.group-btn').forEach(btn => {
        if (btn.dataset.wired === '1') return;
        btn.dataset.wired = '1';

        btn.addEventListener('click', async function () {
            const group = this.getAttribute('data-group');
            const currentHex = normalizeStaticHex(getStaticHexId());
            const rawList = Array.isArray(GROUP_ACCESS[group]) ? GROUP_ACCESS[group] : [];
            const allowedList = rawList.filter(Boolean).map(normalizeStaticHex);

            if (allowedList.length > 0 && allowedList.indexOf(currentHex) === -1) {
                showLockedGroupModal(currentHex, group);
                return;
            }

            console.log('👆 تم اختيار المجموعة:', group);

            try {
                const mod = await import('../core/group-loader.js');
                let fastOk = false;
                if (typeof mod.initializeGroupFast === 'function') {
                    fastOk = await mod.initializeGroupFast(group);
                }
                if (!fastOk) {
                    await mod.initializeGroup(group);
                }
            } catch (err) {
                console.error('❌ فشل تحميل المجموعة:', err);
                alert('⚠️ تعذر تحميل المجموعة — حاول مرة تانية');
            }
        });
    });
}

async function openGameOnly(e) {
    if (e) e.stopPropagation();
    console.log('🎮 فتح اللعبة فقط بدون إعادة تحميل');
    try {
        const mod = await import('../features/preload-game.js');
        await mod.initPreloadSystem({ gameOnly: true });
    } catch (err) {
        console.error('❌ فشل فتح شاشة اللعبة:', err);
    }
}

export function setupPreloadButton() {
    const preloadBtn = document.getElementById('preload-btn');
    if (preloadBtn && preloadBtn.dataset.wired !== '1') {
        preloadBtn.dataset.wired = '1';
        preloadBtn.addEventListener('click', openGameOnly);
    }

    const gsGameBtn = document.getElementById('gs-game-btn');
    if (gsGameBtn && gsGameBtn.dataset.wired !== '1') {
        gsGameBtn.dataset.wired = '1';
        gsGameBtn.addEventListener('click', openGameOnly);
    }
}

export function setupResetButton() {
    const resetBtn = document.getElementById('reset-btn');
    if (resetBtn) {
        resetBtn.addEventListener('click', async function (e) {
            e.stopPropagation();
            const confirmReset = confirm('⚠️ سيتم حذف جميع الملفات المحمية (Cache) وإعادة ضبط الموقع. هل تريد الاستمرار؟');
            if (!confirmReset) return;

            console.log('🧹 بدء التنظيف الشامل...');
            const staticHexId = getStaticHexId();
            localStorage.clear();
            sessionStorage.clear();

            if (staticHexId) {
                localStorage.setItem('static_hex_id', staticHexId);
            }

            await clearAppCaches();
            console.log('📡 الـ SW مسح كاش التطبيق');

            alert('تم مسح الملفات بنجاح. سيتم إعادة تشغيل الموقع الآن.');
            window.location.href = window.location.origin + window.location.pathname + '?v=' + Date.now();
        });
    }
}

export function setupNameButton() {
    const handler = async () => {
        if (isCurrentUserBanned()) {
            alert('🚫 لا يمكنك تعديل الاسم.');
            return;
        }

        const current = localStorage.getItem('user_real_name') || '';
        const input = prompt('اكتب اسمك اللي هيظهر في لوحة الصدارة (حتى 30 حرف):', current);
        if (input === null) return;

        const clean = String(input).trim().slice(0, 30);
        if (!clean || clean === 'زائر') {
            alert('اكتب اسم صحيح.');
            return;
        }

        if (hasProfanity(clean)) {
            alert('⚠️ الاسم يحتوي على كلمات غير لائقة. اختر اسمًا آخر.');
            return;
        }

        localStorage.setItem('user_real_name', clean);

        const groupH1 = document.querySelector('#group-selection-screen h1');
        if (groupH1) {
            groupH1.innerHTML = `مرحباً بك يا <span style="color:#ffca28;">${escapeHTML(clean)}</span> إختر جروبك`;
        }
        const loadingH1 = document.querySelector('#loading-content h1');
        if (loadingH1) {
            loadingH1.innerHTML = `أهلاً بك يا <span style="color:#ffca28;">${escapeHTML(clean)}</span>`;
        }

        const score = PersonalRecord.get();
        const deviceId = getDeviceId();
        try {
            if (score > 0) {
                LeaderboardCache.updateLocalScore(clean, score, deviceId);
                queueScoreUpload(clean, score, deviceId);
            }
        } catch (e) {
            console.warn('⚠️ فشل تحديث الاسم في الكاش:', e);
        }

        const liveList = document.getElementById('liveLeaderboardList');
        const liveStatus = document.getElementById('liveLeaderboardStatus');
        if (liveList) {
            loadLiveLeaderboard(liveList, deviceId, liveStatus);
        }

        alert(`✅ تم حفظ الاسم: ${clean}`);
        window.dispatchEvent(new CustomEvent('cs26:nameChanged', { detail: { name: clean } }));
    };

    const btn1 = document.getElementById('edit-name-btn');
    const btn2 = document.getElementById('edit-name-btn-2');
    if (btn1) btn1.addEventListener('click', handler);
    if (btn2) btn2.addEventListener('click', handler);
}

export function setupMoveToggleButton() {
    const moveToggle = document.getElementById('move-toggle');
    if (moveToggle) {
        moveToggle.onclick = (e) => {
            e.preventDefault();
            const toggleContainer = document.getElementById('js-toggle-container');
            if (toggleContainer && toggleContainer.classList.contains('top')) {
                toggleContainer.classList.replace('top', 'bottom');
            } else if (toggleContainer) {
                toggleContainer.classList.replace('bottom', 'top');
            }
        };
    }
}

export function setupSearchIcon() {
    const searchIcon = document.getElementById('search-icon');
    if (searchIcon) {
        searchIcon.onclick = (e) => {
            e.preventDefault();
            goToWood();
        };
    }
}

export function setupBackButtonInSVG(getCurrentFolder, setCurrentFolder, updateWoodInterface) {
    const backButtonGroup = document.getElementById('back-button-group');
    if (backButtonGroup) {
        backButtonGroup.onclick = (e) => {
            e.stopPropagation();
            const folder = getCurrentFolder();

            if (folder !== "") {
                console.log('📂 زر SVG: العودة للمجلد الأب');
                const parts = folder.split('/');
                parts.pop();
                setCurrentFolder(parts.join(''));
                updateWoodInterface();
            } else {
                console.log('🗺️ زر SVG: الذهاب لنهاية الخريطة');
                goToMapEnd();
            }
        };
    }
}

let netButtonWired = false;

const NET_STATES = {
    online:   { icon: '🌐',    label: 'ON'  },
    offline:  { icon: '❌️🌐',  label: 'OFF' },
    checking: { icon: '⏳',    label: '...' }
};

export function setupNetCheckButton() {
    const btn = document.getElementById('net-check-btn');
    const rect = document.getElementById('net-check-rect');
    const icon = document.getElementById('net-check-icon');
    const label = document.getElementById('net-check-label');
    if (!btn || !rect || !label) return;

    const applyState = (state) => {
        const cfg = NET_STATES[state] || NET_STATES.offline;

        if (icon) icon.textContent = cfg.icon;
        label.textContent = cfg.label;
        label.style.fill = '#ffffff';

        if (state === 'checking') {
            rect.style.fill = '#ff9800';
            rect.style.stroke = '#ffffff';
            rect.style.strokeWidth = '2';
        } else if (state === 'online') {
            rect.style.fill = '#1b5e20';
            rect.style.stroke = '#a5d6a7';
            rect.style.strokeWidth = '2';
        } else {
            rect.style.fill = '#b71c1c';
            rect.style.stroke = '#ff8a80';
            rect.style.strokeWidth = '2';
        }
    };

    applyState(isOnlineNow() ? 'online' : 'offline');
    onNetworkChange((online) => applyState(online ? 'online' : 'offline'));

    if (netButtonWired) return;
    netButtonWired = true;

    btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        applyState('checking');
        const ok = await verifyOnline({ force: true });
        applyState(ok ? 'online' : 'offline');
    });
}

let fixedControlsHoverWired = false;

export function setupFixedControlsHover() {
    const layer = document.getElementById('fixed-controls-layer');
    if (!layer || fixedControlsHoverWired) return;
    fixedControlsHoverWired = true;

    const TARGET_CX = 512;
    const TARGET_CY = 122;
    const MAX_W = 800;
    const MAX_H = 200;
    const SCALE_THRESHOLD = 1.02;

    const buttons = Array.from(layer.children).filter(
        el => el.tagName === 'g' && el.classList.contains('fc-btn')
    );

    let active = null;

    const applyTransform = (btn) => {
        const visual = btn.querySelector('.fc-visual');
        if (!visual) return;
        let bbox;
        try { bbox = visual.getBBox(); } catch (e) { return; }
        if (!bbox || !bbox.width || !bbox.height) return;

        const cx = bbox.x + bbox.width / 2;
        const cy = bbox.y + bbox.height / 2;
        const scale = Math.min(MAX_W / bbox.width, MAX_H / bbox.height);

        if (scale <= SCALE_THRESHOLD) return;

        const dx = TARGET_CX - cx;
        const dy = TARGET_CY - cy;

        visual.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
    };

    const cleanup = () => {
        if (!active) return;
        const visual = active.querySelector('.fc-visual');
        if (visual) visual.style.transform = '';
        active.classList.remove('fc-active');
        active = null;
        layer.classList.remove('fc-hovering');
    };

    buttons.forEach(btn => {
        btn.addEventListener('mouseenter', () => {
            if (active === btn) return;
            if (active) cleanup();
            active = btn;
            layer.classList.add('fc-hovering');
            btn.classList.add('fc-active');
            applyTransform(btn);
        });
        btn.addEventListener('mouseleave', () => {
            if (active === btn) cleanup();
        });
        btn.addEventListener('click', () => {
            if (active === btn) cleanup();
        });
    });

    layer.addEventListener('mouseleave', () => {
        if (active) cleanup();
    });
}
// ============================================
// ui-controls.js - أزرار التحكم والتفاعل
// ============================================

import { NAV_STATE } from '../core/config.js';
import { clearAppCaches, getStaticHexId, escapeHTML, getDeviceId } from '../core/utils.js';
import { goToWood, pushNavigationState, goToMapEnd } from '../core/navigation.js';
import { GROUP_ACCESS } from '../groups-data.js';
import { verifyOnline, isOnlineNow, onNetworkChange } from '../core/network.js';
import { PersonalRecord, LeaderboardCache, queueScoreUpload } from '../features/leaderboard-core.js';
import { loadLiveLeaderboard } from '../features/leaderboard-ui.js';
import { hasProfanity, isCurrentUserBanned } from '../core/moderation.js';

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

// ✅ مودال المجموعة المقفلة + زر نسخ HEX
export function showLockedGroupModal(hex) {
    const cleanHex = String(hex || '').toUpperCase();

    const existing = document.getElementById('locked-group-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'locked-group-modal';
    overlay.style.cssText = [
        'position:fixed', 'inset:0', 'z-index:999999',
        'background:rgba(0,0,0,0.75)', 'display:flex',
        'align-items:center', 'justify-content:center',
        'padding:16px', 'direction:rtl',
        "font-family:'Segoe UI',Tahoma,sans-serif"
    ].join(';');

    const box = document.createElement('div');
    box.style.cssText = [
        'width:100%', 'max-width:420px', 'background:#222',
        'border:2px solid #ffcc00', 'border-radius:16px',
        'padding:20px', 'text-align:center', 'color:#fff',
        'box-shadow:0 15px 50px rgba(0,0,0,0.8)'
    ].join(';');

    box.innerHTML = `
        <div style="font-size:22px;font-weight:bold;color:#ffcc00;margin-bottom:12px;">
            🔒 هذه المجموعة مقفلة.
        </div>
        <div style="font-size:14px;color:#ccc;margin-bottom:8px;">
            رقمك (HEX ID):
        </div>
        <div id="locked-hex-value" style="
            font-family:monospace;font-size:20px;font-weight:bold;
            color:#ffcc00;background:#111;border:1px solid #444;
            border-radius:10px;padding:10px 14px;margin-bottom:16px;
            user-select:all;letter-spacing:1px;
        ">${escapeHTML(cleanHex)}</div>
        <div style="font-size:13px;color:#aaa;line-height:1.7;margin-bottom:18px;">
            تواصل مع المسؤول لتفعيل رقمك والدخول لهذه المجموعة.
        </div>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button id="locked-copy-hex-btn" type="button" style="
                flex:1;min-width:140px;padding:10px 16px;border-radius:10px;
                border:1px solid #ffcc00;background:rgba(255,204,0,0.15);
                color:#ffcc00;font-weight:bold;font-size:14px;cursor:pointer;
            ">📋 نسخ الرقم</button>
            <a id="locked-contact-btn"
   href="https://wa.me/201556081322?text=HEX%3A%20${encodeURIComponent(cleanHex)}"
   target="_blank" rel="noopener noreferrer"
   style="...">
   💬 واتساب المسؤول
</a>
            <button id="locked-close-btn" type="button" style="
                flex:1;min-width:100px;padding:10px 16px;border-radius:10px;
                border:1px solid #555;background:#333;
                color:#fff;font-weight:bold;font-size:14px;cursor:pointer;
            ">حسناً</button>
        </div>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const copyBtn = box.querySelector('#locked-copy-hex-btn');
    const closeBtn = box.querySelector('#locked-close-btn');

    const close = () => {
        overlay.remove();
    };

    if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
            if (copyBtn.disabled) return;
            copyBtn.disabled = true;
            const ok = await copyTextToClipboard(cleanHex);
            if (ok) {
                copyBtn.textContent = '✅ تم النسخ';
                copyBtn.style.borderColor = '#2ecc71';
                copyBtn.style.color = '#2ecc71';
                copyBtn.style.background = 'rgba(46,204,113,0.15)';
                setTimeout(() => {
                    copyBtn.textContent = '📋 نسخ الرقم';
                    copyBtn.style.borderColor = '#ffcc00';
                    copyBtn.style.color = '#ffcc00';
                    copyBtn.style.background = 'rgba(255,204,0,0.15)';
                    copyBtn.disabled = false;
                }, 1800);
            } else {
                copyBtn.textContent = '⚠️ تعذر النسخ';
                setTimeout(() => {
                    copyBtn.textContent = '📋 نسخ الرقم';
                    copyBtn.disabled = false;
                }, 1800);
            }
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
    const currentHex = getStaticHexId();

    document.querySelectorAll('.group-btn').forEach(btn => {
        const group = btn.getAttribute('data-group');
        const rawList = Array.isArray(GROUP_ACCESS[group]) ? GROUP_ACCESS[group] : [];
        const allowedList = rawList.filter(Boolean);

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
            const currentHex = getStaticHexId();
            const rawList = Array.isArray(GROUP_ACCESS[group]) ? GROUP_ACCESS[group] : [];
            const allowedList = rawList.filter(Boolean);

            if (allowedList.length > 0 && allowedList.indexOf(currentHex) === -1) {
                showLockedGroupModal(currentHex);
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

// ✅ دالة مشتركة لفتح شاشة اللعبة (بتشتغل من زر الخريطة وزر شاشة اختيار المجموعة)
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

// ============================================
// ✅ زر فحص النت
// ============================================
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

// ============================================
// 🆕 Fixed controls hover
// ============================================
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
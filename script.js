// ============================================
// script.js - نقطة الدخول الرئيسية (ES Module)
// ============================================

import './javascript/core/compat.js';
import { setupBackButton } from './javascript/core/navigation.js';
import { preventInteractionWhenHidden, initWoodUI, updateWelcomeMessages } from './javascript/ui/wood-interface.js';
import { initPDFViewer } from './javascript/ui/pdf-viewer.js';
import { initializeGroup } from './javascript/core/group-loader.js';
import { resetBrowserZoom, setupMouseWheelZoom, getStaticHexId, normalizeStaticHex } from './javascript/core/utils.js';
import { isCurrentUserBanned, showBanScreen } from './javascript/core/moderation.js';
import { GROUP_ACCESS } from './javascript/groups-data.js';
import { applyGroupLocks, showLockedGroupModal } from './javascript/ui/ui-controls.js';

function canAccessGroup(group) {
    if (!group) return false;
    const rawList = Array.isArray(GROUP_ACCESS[group]) ? GROUP_ACCESS[group] : [];
    const allowedList = rawList.filter(Boolean).map(normalizeStaticHex);
    if (allowedList.length === 0) return true;
    return allowedList.indexOf(normalizeStaticHex(getStaticHexId())) !== -1;
}

function kickOutToGroupSelection(showModal = true) {
    try { localStorage.removeItem('selectedGroup'); } catch (e) {}

    const groupSelectionScreen = document.getElementById('group-selection-screen');
    const scrollContainer = document.getElementById('scroll-container');
    const toggleContainer = document.getElementById('js-toggle-container');
    const mainSvg = document.getElementById('main-svg');

    if (scrollContainer) scrollContainer.style.display = 'none';
    if (toggleContainer) {
        toggleContainer.classList.add('fully-hidden');
        toggleContainer.style.display = 'none';
    }
    if (mainSvg) {
        mainSvg.classList.remove('loaded');
    }
    if (groupSelectionScreen) {
        groupSelectionScreen.classList.remove('hidden');
        groupSelectionScreen.style.display = 'flex';
    }

    try { applyGroupLocks(); } catch (e) {}
    ensureGroupButtonsWired();

    if (showModal) {
        try { showLockedGroupModal(getStaticHexId()); } catch (e) {}
    }
}

window.addEventListener('error', (e) => {
    console.error('🔴 Unhandled error:', e.error || e.message);
    try {
        if (typeof UserTracker !== 'undefined' && UserTracker && UserTracker.logActivity) {
            UserTracker.logActivity('JS Error', { message: String(e.message || '').slice(0, 200) });
        }
    } catch (_) {}
});

window.addEventListener('unhandledrejection', (e) => {
    console.error('🔴 Unhandled rejection:', e.reason);
    try {
        if (typeof UserTracker !== 'undefined' && UserTracker && UserTracker.logActivity) {
            var _reasonMsg = (e.reason && e.reason.message) ? e.reason.message : e.reason;
            UserTracker.logActivity('JS Rejection', { message: String(_reasonMsg || '').slice(0, 200) });
        }
    } catch (_) {}
});

const loadUpdater = () => import('./javascript/core/update-checker.js');
var _updateBtn = document.getElementById('update-btn');
if (_updateBtn) _updateBtn.addEventListener('click', () => {
    loadUpdater().then(({ checkForUpdates }) => checkForUpdates());
});
var _appBtn = document.getElementById('app-btn');
if (_appBtn) _appBtn.addEventListener('click', () => {
    loadUpdater().then(({ onAppButtonClick }) => onAppButtonClick());
});

function showToast(text, ms = 5000) {
    let el = document.getElementById('app-toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'app-toast';
        document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(showToast._t);
    if (ms) showToast._t = setTimeout(() => el.classList.remove('show'), ms);
}

function ensureGroupButtonsWired() {
    document.querySelectorAll('.group-btn').forEach(btn => {
        if (btn.dataset.wired === '1') return;
        btn.dataset.wired = '1';
        btn.addEventListener('click', async () => {
            const group = btn.getAttribute('data-group');
            if (!group) return;
            if (!canAccessGroup(group)) {
                showLockedGroupModal(getStaticHexId());
                return;
            }
            console.log('👆 اختيار مجموعة (fallback):', group);
            try {
                const m = await import('./javascript/core/group-loader.js');
                let fastOk = false;
                if (typeof m.initializeGroupFast === 'function') {
                    fastOk = await m.initializeGroupFast(group);
                }
                if (!fastOk) {
                    await m.initializeGroup(group);
                }
            } catch (err) {
                console.error('❌ initializeGroup:', err);
                showToast('⚠️ فشل تحميل المجموعة — حاول مرة تانية');
            }
        });
    });
}

async function autoLoadLastGroup() {
    const preloadDone = localStorage.getItem('preload_done');
    if (!preloadDone) {
        console.log('⏭️ أول زيارة - تخطي التحميل التلقائي');
        ensureGroupButtonsWired();
        return;
    }

    const savedGroup = localStorage.getItem('selectedGroup');
    if (!savedGroup || !/^[A-H]$/.test(savedGroup)) {
        console.log('📋 لا يوجد جروب محفوظ - عرض شاشة الاختيار');
        ensureGroupButtonsWired();
        return;
    }

    // ✅ فحص القفل قبل الدخول التلقائي
    if (!canAccessGroup(savedGroup)) {
        console.warn('🚫 المجموعة المحفوظة مقفلة لهذا الجهاز:', savedGroup);
        kickOutToGroupSelection(true);
        return;
    }

    console.log(`🚀 تحميل آخر جروب تلقائياً: ${savedGroup}`);
    const groupSelectionScreen = document.getElementById('group-selection-screen');
    if (groupSelectionScreen) groupSelectionScreen.style.display = 'none';

    try {
        const mod = await import('./javascript/core/group-loader.js');
        let fastOk = false;
        if (typeof mod.initializeGroupFast === 'function') {
            fastOk = await mod.initializeGroupFast(savedGroup);
        }
        if (!fastOk) {
            await mod.initializeGroup(savedGroup);
        }
    } catch (err) {
        console.error('❌ فشل التحميل التلقائي:', err);
        if (groupSelectionScreen) {
            groupSelectionScreen.classList.remove('hidden');
            groupSelectionScreen.style.display = 'flex';
        }
        ensureGroupButtonsWired();
        showToast('⚠️ تعذر تحميل المجموعة المحفوظة — اختر مجموعة يدوياً', 8000);
    }
}

function observeZIndexChanges() {
    let zoomTimeout;
    const shouldTriggerReset = (el) => {
        if (!el || !el.style) return false;
        const cs = window.getComputedStyle(el);
        return (
            cs.zIndex !== 'auto' && parseInt(cs.zIndex) >= 10 &&
            cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0'
        );
    };

    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            const target = mutation.target;
            if (mutation.type === 'attributes') {
                if (mutation.attributeName === 'style' || mutation.attributeName === 'class') {
                    if (shouldTriggerReset(target)) {
                        clearTimeout(zoomTimeout);
                        zoomTimeout = setTimeout(() => {
                            console.log('🧠 تغيير z-index / ظهور شاشة → Reset Zoom');
                            resetBrowserZoom();
                        }, 50);
                        break;
                    }
                }
            }
            if (mutation.type === 'childList') {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === 1 && shouldTriggerReset(node)) {
                        clearTimeout(zoomTimeout);
                        zoomTimeout = setTimeout(() => {
                            console.log('🧠 إضافة شاشة جديدة → Reset Zoom');
                            resetBrowserZoom();
                        }, 50);
                    }
                });
            }
        }
    });

    observer.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'], childList: true, subtree: true });
    console.log('✅ مراقبة z-index مفعّلة');
}

function schedulePeriodicSwUpdate() {
    if (!('serviceWorker' in navigator)) return;
    const tick = () => { navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {}); };
    setInterval(tick, 60 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}

document.addEventListener('DOMContentLoaded', async () => {
    window.__appBooted = true;

    getStaticHexId();
    // تعديل الأدمن على الـ hex: بعد ما الـ fingerprint يجهز، وقبل فحص الحظر عشان يشتغل للمحظور كمان
    setTimeout(() => {
        import('./javascript/features/leaderboard-cloud.js')
            .then(m => m.syncHexOverride())
            .catch(e => console.warn('⚠️ hex override:', e && e.message));
    }, 3000);
    if (isCurrentUserBanned()) {
        console.log('🚫 المستخدم محظور (فحص فوري)');
        showBanScreen();
        return;
    }

    setTimeout(() => {
        if (isCurrentUserBanned()) {
            console.log('🚫 المستخدم محظور (فحص بعد fingerprint)');
            showBanScreen();
        }
    }, 3000);

    console.log('✅ script.js تم تحميله بالكامل');
    try { setupMouseWheelZoom(); } catch (e) {}
    const hoverSwitch = document.getElementById('js-toggle');
    if (hoverSwitch) {
        const savedHoverState = localStorage.getItem('disable_hover');
        if (savedHoverState === 'true') {
            hoverSwitch.checked = false;
            document.body.classList.add('disable-hover');
        }
        hoverSwitch.addEventListener('change', (e) => {
            if (e.target.checked) {
                document.body.classList.remove('disable-hover');
                localStorage.setItem('disable_hover', 'false');
                console.log('✨ تم تفعيل الـ Hover');
            } else {
                document.body.classList.add('disable-hover');
                localStorage.setItem('disable_hover', 'true');
                console.log('🚫 تم إيقاف الـ Hover');
                import('./javascript/features/svg-processor.js')
                    .then(({ cleanupHover }) => { if (typeof cleanupHover === 'function') cleanupHover(); })
                    .catch(err => console.warn('cleanupHover import failed:', err));
            }
        });
    }

    const preloadDone = localStorage.getItem('preload_done');

    if (!preloadDone) {
        var _preloadScreen = document.getElementById('preload-screen');
        if (_preloadScreen) _preloadScreen.classList.remove('hidden');
        import('./javascript/features/preload-game.js')
            .then(({ initPreloadSystem }) => initPreloadSystem())
            .catch(err => console.error('❌ فشل تحميل شاشة الـ preload:', err));
    } else {
        try { setupBackButton(); } catch (e) {}
        try { preventInteractionWhenHidden(); } catch (e) {}
        try { initWoodUI(); } catch (e) { ensureGroupButtonsWired(); }
        try { initPDFViewer(); } catch (e) {}
        try { observeZIndexChanges(); } catch (e) {}
        try { updateWelcomeMessages(); } catch (e) {}

        loadUpdater().then(({ initUpdateButtons }) => initUpdateButtons()).catch(() => {});
        try { setupMouseWheelZoom(); } catch (e) {}

        await autoLoadLastGroup();

        document.addEventListener('contextmenu', (e) => {
            const target = e.target;
            if (target.tagName === 'image' || target.tagName === 'IMG' || target.tagName === 'svg' || target.tagName === 'rect' || target.closest('svg')) {
                e.preventDefault();
                return false;
            }
        });

        schedulePeriodicSwUpdate();

        try {
            const action = new URLSearchParams(location.search).get('action');
            if (action) {
                try {
                    const u = new URL(location.href);
                    u.searchParams.delete('action');
                    history.replaceState({}, '', u.pathname + (u.search || '') + u.hash);
                } catch (e) {}

                if (action === 'search') {
                    setTimeout(() => {
                        const input = document.getElementById('search-input');
                        const eye = document.getElementById('eye-toggle-standalone');
                        if (eye && !document.body.classList.contains('search-is-open')) {
                            eye.click();
                            setTimeout(() => { if (input) input.focus(); }, 200);
                        } else if (input) {
                            input.focus();
                        }
                    }, 800);
                } else if (action === 'update') {
                    setTimeout(() => {
                        const btn = document.getElementById('update-btn');
                        if (btn) btn.dispatchEvent(new Event('click'));
                    }, 1200);
                }
            }
        } catch (e) {}
    }
});
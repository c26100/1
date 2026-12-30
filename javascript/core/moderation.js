// ============================================
// moderation.js - فلترة الأسماء المحظورة وحظر المستخدمين
// ============================================
import { normalizeArabic, normalizeStaticHex } from './utils.js';

export const ALLOWLIST = [
    'ahmed', 'mohamed', 'mahmoud', 'omar', 'ali', 'george', 'sara', 'nour',
    'احمد', 'محمد', 'محمود', 'عمر', 'علي', 'جورج', 'ساره', 'نور',
];

export const PROFANITY_LIST = [
    'لفظ خارج', 'badword',
    'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy',
    'cock', 'whore', 'slut', 'fag', 'faggot', 'retard', 'nigger', 'nigga',
    'cunt', 'wanker', 'twat', 'bollocks',
    'شرموط', 'متناك', 'خول', 'عرص', 'معرص', 'منيوك', 'كسختك',
    'كسمك', 'ابن الكلب', 'ابن الوسخه', 'وسخ', 'زباله', 'قحبه',
    'كلب', 'حمار', 'غبي', 'تافه', 'يلعن', 'لعنه','احا', 'طيز','تيز','tez '
];

export const BANNED_HEX_IDS = [];
export const BANNED_DEVICE_IDS = [];

function squash(text) {
    return normalizeArabic(text).replace(/[\s\-_.,!?*0-9]/g, '');
}

const _normBad = PROFANITY_LIST.map(w => squash(w)).filter(Boolean);

// ✅ فحص word boundaries للكلمات الإنجليزية (يمنع "dictionary" → "dick")
function _matchesAsWord(haystack, word) {
    let idx = 0;
    while ((idx = haystack.indexOf(word, idx)) !== -1) {
        const before = idx === 0 ? '' : haystack[idx - 1];
        const after = idx + word.length >= haystack.length ? '' : haystack[idx + word.length];
        const beforeOk = before === '' || !/[a-z0-9]/.test(before);
        const afterOk = after === '' || !/[a-z0-9]/.test(after);
        if (beforeOk && afterOk) return true;
        idx += word.length;
    }
    return false;
}

export function hasProfanity(name) {
    if (!name) return false;
    const s = squash(name);
    if (!s) return false;

    for (let i = 0; i < _normBad.length; i++) {
        const w = _normBad[i];
        if (!w) continue;

        // كلمة إنجليزية (a-z فقط) → word boundaries
        if (/^[a-z]+$/.test(w)) {
            if (_matchesAsWord(s, w)) return true;
        } else {
            // عربي أو مختلط → substring match
            if (s.indexOf(w) !== -1) return true;
        }
    }
    return false;
}

export function isBannedHex(hex) {
    if (!hex) return false;
    const normalized = normalizeStaticHex(hex);
    return BANNED_HEX_IDS.some(b => normalizeStaticHex(b) === normalized);
}

export function isBannedDevice(deviceId) {
    if (!deviceId) return false;
    return BANNED_DEVICE_IDS.indexOf(String(deviceId)) !== -1;
}

export function getCurrentHex() {
    try { return normalizeStaticHex(localStorage.getItem('static_hex_id') || ''); }
    catch (e) { return ''; }
}

export function getCurrentDeviceId() {
    try { return localStorage.getItem('device_fingerprint') || ''; }
    catch (e) { return ''; }
}

export function isCurrentUserBanned() {
    return isBannedHex(getCurrentHex()) || isBannedDevice(getCurrentDeviceId());
}

export function getHexFallback(entry) {
    if (!entry) return 'UNKNOWN';
    if (entry.staticHex) return normalizeStaticHex(entry.staticHex);
    const dev = entry.device_id || entry.deviceId || entry.id || '';
    return dev ? String(dev).slice(0, 9).toUpperCase() : 'UNKNOWN';
}

export function filterLeaderboard(entries) {
    if (!Array.isArray(entries)) return entries;
    const result = [];

    for (const e of entries) {
        if (!e) continue;
        if (isBannedDevice(e.device_id) || isBannedHex(e.staticHex)) continue;

        // ✅ نسخة جديدة (immutable) بدل mutation
        const entry = { ...e };
        let rawName = (typeof entry.name === 'string') ? entry.name.trim() : '';
        let staticHex = normalizeStaticHex(entry.staticHex || '');

        if (!staticHex && /^[0-9a-f]{8}$/i.test(rawName)) {
            staticHex = normalizeStaticHex(rawName);
            rawName = '';
        }
        if (rawName === 'Unknown') rawName = '';

        entry.name = rawName;
        entry.staticHex = staticHex;

        if (entry.name && hasProfanity(entry.name)) {
            entry.name = '';
            entry.sanitized = true;
        }

        result.push(entry);
    }
    return result;
}

export function showBanScreen() {
    if (document.getElementById('ban-screen')) return;
    const div = document.createElement('div');
    div.id = 'ban-screen';
    div.style.cssText = [
        'position: fixed', 'top: 0', 'left: 0', 'right: 0', 'bottom: 0',
        'z-index: 999999', 'background: #000', 'color: #fff',
        'display: flex', 'align-items: center', 'justify-content: center',
        'text-align: center', 'padding: 30px',
        "font-family: 'Segoe UI', Tahoma, sans-serif", 'direction: rtl'
    ].join(';');
    div.innerHTML =
        '<div>' +
        '<div style="font-size:70px;margin-bottom:20px;">🚫</div>' +
        '<h1 style="color:#ff4d4d;margin:0 0 15px;">تم حظر الوصول</h1>' +
        '<p style="color:#aaa;max-width:420px;margin:0 auto;line-height:1.7;">' +
        'تم حظر جهازك من استخدام الموقع بسبب مخالفة قواعد الاستخدام.<br>' +
        'إذا كنت تعتقد أن هذا خطأ، تواصل مع المسؤول.' +
        '</p>' +
        '<p style="margin-top:25px;color:#666;font-size:13px;">' +
        'HEX: <span style="color:#ffcc00;">' + (getCurrentHex() || 'N/A') + '</span>' +
        '</p>' +
        '</div>';
    document.body.appendChild(div);
    document.body.style.overflow = 'hidden';
}
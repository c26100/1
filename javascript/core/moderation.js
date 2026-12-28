// ============================================
// moderation.js - فلترة الأسماء المحظورة وحظر المستخدمين
// ============================================
import { normalizeArabic } from './utils.js';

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

export const BANNED_HEX_IDS = [
    // '707AECFC',
];

export const BANNED_DEVICE_IDS = [
    // 'a1b2c3d4e5f6g7h8',
];

function squash(text) {
    return normalizeArabic(text).replace(/[\s\-_.,!?*0-9]/g, '');
}

const _normBad = PROFANITY_LIST
    .map(w => squash(w))
    .filter(Boolean);

export function hasProfanity(name) {
    if (!name) return false;
    const s = squash(name);
    if (!s) return false;
    for (let i = 0; i < _normBad.length; i++) {
        if (s.indexOf(_normBad[i]) !== -1) return true;
    }
    return false;
}

export function isBannedHex(hex) {
    if (!hex) return false;
    return BANNED_HEX_IDS.indexOf(String(hex).toUpperCase()) !== -1;
}

export function isBannedDevice(deviceId) {
    if (!deviceId) return false;
    return BANNED_DEVICE_IDS.indexOf(String(deviceId)) !== -1;
}

export function getCurrentHex() {
    try { return (localStorage.getItem('static_hex_id') || '').toUpperCase(); }
    catch (e) { return ''; }
}

export function getCurrentDeviceId() {
    try { return localStorage.getItem('device_fingerprint') || ''; }
    catch (e) { return ''; }
}

export function isCurrentUserBanned() {
    return isBannedHex(getCurrentHex()) || isBannedDevice(getCurrentDeviceId());
}

// ✅ HEX احتياطي للعرض لو الاسم مرفوض
export function getHexFallback(entry) {
    if (!entry) return 'UNKNOWN';
    if (entry.staticHex) return String(entry.staticHex).toUpperCase();
    const dev = entry.device_id || entry.deviceId || entry.id || '';
    return dev ? String(dev).slice(0, 8).toUpperCase() : 'UNKNOWN';
}

// ✅ بدل حذف اللاعب بسبب اسمه، نستبدل الاسم بالـ HEX
export function filterLeaderboard(entries) {
    if (!Array.isArray(entries)) return entries;
    const result = [];

    for (const e of entries) {
        if (!e) continue;

        // الحظر الكامل (Device / HEX) لسه بيشيل اللاعب بالكامل
        if (isBannedDevice(e.device_id) || isBannedHex(e.staticHex)) continue;

        let rawName = (typeof e.name === 'string') ? e.name.trim() : '';
        let staticHex = e.staticHex ? String(e.staticHex).toUpperCase() : '';

        // ✅ سجلات قديمة: الاسم كان HEX 8 حروف ومفيش staticHex
        if (!staticHex && /^[0-9A-F]{8}$/i.test(rawName)) {
            staticHex = rawName.toUpperCase();
            rawName = '';
        }
        if (rawName === 'Unknown') rawName = '';

        e.name = rawName;
        e.staticHex = staticHex;

        // الاسم غير اللائق → يتفضّى (الـ HEX يظهر لوحده)
        if (e.name && hasProfanity(e.name)) {
            e.name = '';
            e.sanitized = true;
        }

        result.push(e);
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
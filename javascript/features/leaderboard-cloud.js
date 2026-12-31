// ============================================
// leaderboard-cloud.js - Cloud Leaderboard (Firebase RTDB REST)
// ============================================
import { LEADERBOARD_DB_URL, firebaseConfig, RECAPTCHA_SITE_KEY } from '../core/config.js';
import { normalizeArabic, getStaticHexId, normalizeStaticHex } from '../core/utils.js';
import { filterLeaderboard } from '../core/moderation.js';

const TIMEOUT_MS = 5000;
const MAX_SCORES = 50;
const SCORE_KEY = 'leaderboard';
const MAX_SCORE_VALUE = 10000;
const MAX_NAME_LEN = 30;
const MAX_DEVICE_LEN = 64;

function isConfigured() {
    if (!LEADERBOARD_DB_URL) return false;
    return /^https?:\/\//.test(LEADERBOARD_DB_URL);
}

function normalizeBaseUrl() {
    return LEADERBOARD_DB_URL.replace(/\/+$/, '');
}

// ── App Check ─────────────────────────────────────────
const SDK_BASE = 'https://www.gstatic.com/firebasejs/12.4.0';
const TOKEN_TIMEOUT_MS = 8000;
let appCheckPromise = null;

function loadAppCheck() {
    if (!appCheckPromise) {
        appCheckPromise = Promise.all([
            import(`${SDK_BASE}/firebase-app.js`),
            import(`${SDK_BASE}/firebase-app-check.js`)
        ]).then(([appSdk, ac]) => {
            const app = appSdk.initializeApp(firebaseConfig, 'leaderboard');
            const instance = ac.initializeAppCheck(app, {
                provider: new ac.ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
                isTokenAutoRefreshEnabled: false
            });
            return () => ac.getToken(instance);
        }).catch(e => {
            appCheckPromise = null;
            throw e;
        });
    }
    return appCheckPromise;
}

async function getAppCheckToken() {
    if (!RECAPTCHA_SITE_KEY) return '';
    const token = loadAppCheck()
        .then(getToken => getToken())
        .then(r => r.token)
        .catch(e => {
            console.warn('⚠️ App Check فشل:', e && e.message);
            return '';
        });
    const timeout = new Promise(resolve => setTimeout(resolve, TOKEN_TIMEOUT_MS, ''));
    return Promise.race([token, timeout]);
}

async function fetchJson(url, opts) {
    let controller = null;
    let timer = null;

    const token = await getAppCheckToken();
    let target = url;
    if (token) {
        try {
            const u = new URL(url);
            u.searchParams.set('ac', token);
            target = u.toString();
        } catch (e) {
            target = `${url}?ac=${encodeURIComponent(token)}`;
        }
    }

    try {
        if (typeof AbortController !== 'undefined') {
            controller = new AbortController();
            timer = setTimeout(() => {
                try { controller.abort(); } catch (e) {}
            }, TIMEOUT_MS);
        }

        const finalOpts = Object.assign({}, opts || {});
        if (controller) finalOpts.signal = controller.signal;

        const res = await fetch(target, finalOpts);
        const responseText = await res.text();

        if (!res.ok) {
            console.error('Firebase Error Details:', {
                status: res.status, url: url,
                method: finalOpts.method || 'GET',
                response: responseText
            });
            throw new Error(`HTTP ${res.status}: ${responseText}`);
        }

        return responseText ? JSON.parse(responseText) : null;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

export function cloudConfigured() {
    return isConfigured();
}

function getDeviceTraits() {
    try {
        const w = (typeof screen !== 'undefined' && screen.width) ? Math.round(screen.width) : 0;
        const h = (typeof screen !== 'undefined' && screen.height) ? Math.round(screen.height) : 0;
        const screenStr = (w && h) ? `${Math.min(w, h)}x${Math.max(w, h)}` : '';
        const rawDpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? Number(window.devicePixelRatio) : 0;
        const dpr = rawDpr ? (Math.round(rawDpr * 100) / 100) : 0;
        const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
        let devType = 'Desktop';
        if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) devType = 'Tablet';
        else if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) devType = 'Mobile';
        return { screen: screenStr, dpr: dpr, devType: devType };
    } catch (e) {
        return { screen: '', dpr: 0, devType: '' };
    }
}

export function nameKey(name) {
    try {
        const n = normalizeArabic(String(name || '').trim());
        return n.replace(/\s+/g, ' ');
    } catch (e) {
        return String(name || '').trim().toLowerCase();
    }
}

export async function fetchCloudTop5() {
    if (!isConfigured()) return null;
    try {
        const url = `${normalizeBaseUrl()}/${SCORE_KEY}.json`;
        const data = await fetchJson(url);
        if (!data) return [];
        if (typeof data !== 'object') return [];

        const raw = Object.entries(data).map(([id, v]) => ({
            id: id,
            name: (v && typeof v.name === 'string') ? v.name.trim() : '',
            staticHex: normalizeStaticHex(v && v.staticHex ? String(v.staticHex) : ''),
            score: Number(v && v.score) || 0,
            device_id: (v && v.deviceId) || '',
            ts: (v && v.ts) || 0,
            screen: (v && v.screen) ? String(v.screen) : '',
            dpr: (v && v.dpr !== undefined && v.dpr !== null) ? String(v.dpr) : '',
            devType: (v && v.devType) ? String(v.devType) : ''
        }));

        const filtered = filterLeaderboard(raw);

        const groups = new Map();
        for (const e of filtered) {
            const nk = nameKey(e.name);
            const hexKey = normalizeStaticHex(e.staticHex);
            let key;
            if (nk) key = `name:${nk}`;
            else if (hexKey) key = `hex:${hexKey}`;
            else key = `id:${e.device_id || e.id}`;

            let g = groups.get(key);
            if (!g) {
                g = {
                    id: e.id,
                    name: e.name,
                    score: e.score,
                    device_id: e.device_id,
                    deviceIds: e.device_id ? [e.device_id] : [],
                    ts: e.ts,
                    screen: e.screen,
                    dpr: e.dpr,
                    devType: e.devType,
                    staticHex: hexKey || '',
                    sanitized: !!e.sanitized
                };
                groups.set(key, g);
            } else {
                if (e.device_id && g.deviceIds.indexOf(e.device_id) === -1) {
                    g.deviceIds.push(e.device_id);
                }
                if (hexKey && !g.staticHex) g.staticHex = hexKey;

                if (e.score > g.score) {
                    g.score = e.score;
                    g.id = e.id;
                    g.name = e.name;
                    g.device_id = e.device_id;
                    g.ts = e.ts;
                    g.screen = e.screen;
                    g.dpr = e.dpr;
                    g.devType = e.devType;
                    if (hexKey) g.staticHex = hexKey;
                    g.sanitized = !!e.sanitized;
                } else if (e.ts > g.ts) {
                    g.ts = e.ts;
                }
            }
        }

        const merged = Array.from(groups.values()).sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            return (a.ts || 0) - (b.ts || 0);
        });

        return merged.slice(0, MAX_SCORES);
    } catch (e) {
        console.warn('⚠️ cloud fetch فشل:', e && e.message);
        return null;
    }
}

export async function pushCloudScore(name, score, deviceId) {
    if (!isConfigured()) return false;
    const cleanName = String(name || '').trim().slice(0, MAX_NAME_LEN);
    const cleanScore = Math.max(0, Math.min(MAX_SCORE_VALUE, Math.floor(Number(score) || 0)));
    const cleanDevice = String(deviceId || '').slice(0, MAX_DEVICE_LEN);

    if (cleanScore < 0) return false;

    const traits = getDeviceTraits();

    let staticHex = '';
    try { staticHex = normalizeStaticHex(localStorage.getItem('static_hex_id') || ''); } catch (e) {}

    const effectiveName = cleanName || '';

    try {
        const url = `${normalizeBaseUrl()}/${SCORE_KEY}/${encodeURIComponent(cleanDevice)}.json`;
        await fetchJson(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: effectiveName,
                score: cleanScore,
                deviceId: cleanDevice,
                ts: Date.now(),
                screen: traits.screen,
                dpr: traits.dpr,
                devType: traits.devType,
                staticHex: staticHex
            })
        });
        return true;
    } catch (e) {
        console.warn('⚠️ cloud push فشل:', e && e.message);
        return false;
    }
}

export async function syncHexOverride(forcedHex = '') {
    if (!isConfigured()) return;
    try {
        const local = normalizeStaticHex(forcedHex || getStaticHexId());
        if (!local) return;

        let key = localStorage.getItem('hex_lock_key');

        if (forcedHex) {
            // إنشاء key جديد إجبارياً لأن قواعد Firebase تمنع التعديل على key موجود (!data.exists())
            const rnd = (typeof crypto !== 'undefined' && crypto.getRandomValues)
                ? Array.from(crypto.getRandomValues(new Uint8Array(12)),
                    b => b.toString(16).padStart(2, '0')).join('')
                : String(Date.now()) + Math.random().toString(16).slice(2);
            key = `${local}_${rnd}`;
            localStorage.setItem('hex_lock_key', key);
        } else if (!key) {
            const rnd = (typeof crypto !== 'undefined' && crypto.getRandomValues)
                ? Array.from(crypto.getRandomValues(new Uint8Array(12)),
                    b => b.toString(16).padStart(2, '0')).join('')
                : String(Date.now()) + Math.random().toString(16).slice(2);
            key = `${local}_${rnd}`;
            localStorage.setItem('hex_lock_key', key);
        }

        const url = `${normalizeBaseUrl()}/hexLock/${encodeURIComponent(key)}.json`;
        const saved = await fetchJson(url);
        if (saved === null) {
            await fetchJson(url, { method: 'PUT', body: JSON.stringify(local.toUpperCase()) });
            return;
        }

        const hex = normalizeStaticHex(String(saved));
        // إصلاح: normalizeStaticHex بيرجع Uppercase، فاستخدم /i
        if (!/^[0-9A-F]{9}$/i.test(hex) || hex === local) return;
        localStorage.setItem('static_hex_id', hex);
        location.reload();
    } catch (e) {
        console.warn('⚠️ hex lock فشل:', e && e.message);
    }
}
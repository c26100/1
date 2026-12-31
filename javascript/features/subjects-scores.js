// ============================================
// subjects-scores.js - الاتصال بسيرفر الدرجات
// ============================================
export const SUBJECTS_API_URL = 'https://subjects-api.george-reda-nazir-b.workers.dev/';
export const ALL_SUBJECTS_KEY = '__ALL__';
const TOKEN_KEY = 'subjects_token';
const LOGIN_HEX_KEY = 'subjects_login_hex';
const API_TIMEOUT_MS = 8000;

const num = v => (Number(v) > 0 ? Number(v) : 0);

export const SCORE_WEIGHTS = [
    { value: 10,  label: 'نشاط',      compute: s => num(s.activities) },
    { value: 20,  label: 'ميد 2',     compute: s => num(s.mid2) },
    { value: 30,  label: 'ميد 1',     compute: s => num(s.mid1) },
    { value: 50,  label: 'ميد 1+2',   compute: s => num(s.mid1) + num(s.mid2) },
    { value: 60,  label: 'أعمال سنة', compute: s => num(s.activities) + num(s.mid1) + num(s.mid2) },
    { value: 100, label: 'إجمالي',    compute: s => num(s.activities) + num(s.mid1) + num(s.mid2) + num(s.final) },
];

export function getWeightInfo(weight) {
    return SCORE_WEIGHTS.find(w => w.value === Number(weight)) || SCORE_WEIGHTS[SCORE_WEIGHTS.length - 1];
}

export function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
}

function setToken(t) {
    try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch (e) {}
}

export function getLoginHex() {
    try { return localStorage.getItem(LOGIN_HEX_KEY) || ''; } catch (e) { return ''; }
}

function setLoginHex(hex) {
    try {
        if (hex) localStorage.setItem(LOGIN_HEX_KEY, String(hex));
        else localStorage.removeItem(LOGIN_HEX_KEY);
    } catch (e) {}
}

export async function api(action, data = {}) {
    let res;
    let controller = null;
    let timer = null;
    if (typeof AbortController !== 'undefined') {
        controller = new AbortController();
        timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, API_TIMEOUT_MS);
    }

    try {
        res = await fetch(SUBJECTS_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...data, action, token: getToken() }),
            signal: controller ? controller.signal : undefined
        });
    } catch (e) {
        if (timer) clearTimeout(timer);
        if (e && e.name === 'AbortError') throw new Error('انتهت مهلة الاتصال بالسيرفر — جرب تاني');
        throw new Error('مفيش اتصال بالسيرفر');
    }
    if (timer) clearTimeout(timer);

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        if (res.status === 401 && action !== 'login') setToken('');
        throw Object.assign(new Error(json.error || 'خطأ في السيرفر'), { status: res.status });
    }
    return json;
}

export async function login(hex, code) {
    const { token } = await api('login', { hex, code });
    setToken(token);
    setLoginHex(hex);
}

export async function logout() {
    try { await api('logout'); } catch (e) {}
    setToken('');
    setLoginHex('');
}
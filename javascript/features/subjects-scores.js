// ============================================
// subjects-scores.js - الاتصال بسيرفر الدرجات (مفيش بيانات هنا)
// ============================================
// ✏️ حط هنا رابط الـ Worker
export const SUBJECTS_API_URL = 'https://subjects-api.george-reda-nazir-b.workers.dev/';

export const ALL_SUBJECTS_KEY = '__ALL__';
const TOKEN_KEY = 'subjects_token';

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

export async function api(action, data = {}) {
    let res;
    try {
        // POST دايماً عشان الـ Service Worker ما يخزنش الردود
        res = await fetch(SUBJECTS_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...data, action, token: getToken() })
        });
    } catch (e) {
        throw new Error('مفيش اتصال بالسيرفر');
    }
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
}

export async function logout() {
    try { await api('logout'); } catch (e) {}
    setToken('');
}

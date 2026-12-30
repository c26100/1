// ============================================
// subjects-scores.js - درجات المواد (يدوي فقط)
// ============================================
import { getStaticHexId, normalizeStaticHex } from '../core/utils.js';
// ═══════════════════════════════════════════════════════════
// ✏️ عدّل هنا فقط
// ─────────────────────────────────────────────────────────
// كل مادة 100 درجة:
//   • activities = نشاط / قبل النهائي (من 10)
//   • mid1       = ميد 1 / منتصف الفصل (من 30)
//   • mid2       = ميد 2 / الأسبوع 12 (من 20)
//   • final      = فاينل (من 40)   ← 0 لو لسه مش مسجّل
//
// allowedHexIds:
//   • null          → مفتوح للكل
//   • []            → مفتوح للكل
//   • ['EF8B0393']  → شخص واحد فقط
//   • ['EF8B0393','CA6FA0E6'] → أشخاص معينون
// ═══════════════════════════════════════════════════════════
export const SUBJECT_SCORES = {
    'English AC': {
        allowedHexIds: ['261008604','261008984','028FE38D6','F259F4D6A'],
        students: [
            { name: 'زينب ابراهيم محمد احمد',        hexId: '261008883', activities: 10, mid1: 27.5,  mid2: 19.5, final: 0 },
            { name: 'سارة خالد محمود احمد',           hexId: '261008884', activities: 10, mid1: 27,    mid2: 19.5, final: 0 },
            { name: 'نور منصور محمد عبد الحفيظ',      hexId: '261009122', activities: 10, mid1: 23.5,  mid2: 19.5, final: 0 },
            { name: 'فاطمة طارق سليمان حسن',          hexId: '261009121', activities: 7,  mid1: 27,    mid2: 18,   final: 0 },
            { name: 'غدير عادل سيد ابراهيم احمد',     hexId: '261009107', activities: 7,  mid1: 23,    mid2: 19,   final: 0 },
            { name: 'محمود مصطفي حسن محمود',          hexId: '261008542', activities: 8,  mid1: 15,    mid2: 16.5, final: 0 },
            { name: 'جورج رضا نظير بخيت',              hexId: '261008604', activities: 7,  mid1: 19.75, mid2: 11.5, final: 0 },
            { name: 'عبد الرحمن هيثم عبده حسن',        hexId: '261009119', activities: 7,  mid1: 17,    mid2: 11,   final: 0 },
            { name: 'كيرلس ميشيل سمير سليمان بياوي',   hexId: '261008787', activities: 8,  mid1: 15,    mid2: 11.5, final: 0 },
            { name: 'مريم محمد مصطفي عوض عثمان',       hexId: '261009083', activities: 7,  mid1: 10.5,  mid2: 17,   final: 0 },
            { name: 'محمد محي الدين عبد الحفيظ',       hexId: '261009104', activities: 9,  mid1: 12.75, mid2: 11,   final: 0 },
        ]
    },
    'Precalculus': {
        allowedHexIds: ['261008604','261008984','028FE38D6','F259F4D6A'],
        students: [
            { name: 'سارة خالد محمود احمد',           hexId: '261008984', activities: 10, mid1: 30, mid2: 17, final: 0 },
            { name: 'زينب ابراهيم محمد احمد',        hexId: '261008883', activities: 10, mid1: 30, mid2: 17, final: 0 },
            { name: 'جورج رضا نظير بخيت',              hexId: '261008604', activities: 10, mid1: 27, mid2: 18, final: 0 },
            { name: 'غدير عادل سيد ابراهيم احمد',     hexId: '261009107', activities: 10, mid1: 29, mid2: 11, final: 0 },
            { name: 'عبد الرحمن هيثم عبده حسن',        hexId: '261009119', activities: 9,  mid1: 12, mid2: 15, final: 0 },
            { name: 'نور منصور محمد عبد الحفيظ',      hexId: '261009122', activities: 9,  mid1: 20, mid2: 7,  final: 0 },
            { name: 'مريم محمد مصطفي عوض عثمان',       hexId: '261009083', activities: 9,  mid1: 18, mid2: 3,  final: 0 },
            { name: 'عبد الله اسامه هلالي ابراهيم محمد', hexId: '261009029', activities: 9,  mid1: 12, mid2: 4,  final: 0 },
            { name: 'محمد محي الدين عبد الحفيظ',       hexId: '261009104', activities: 9,  mid1: 14, mid2: 2,  final: 0 },
            { name: 'كيرلس ميشيل سمير سليمان بياوي',   hexId: '261008787', activities: 9,  mid1: 6,  mid2: 10, final: 0 },
        ]
    },
};

// ═══════════════════════════════════════════════════════════
// 🎯 خيارات المدى (الوزن) — ما الذي يُعرض في لوحة الصدارة؟
// ═══════════════════════════════════════════════════════════
export const SCORE_WEIGHTS = [
    { value: 10,  label: 'نشاط',       short: '10',  compute: s => num(s.activities) },
    { value: 20,  label: 'ميد 2',      short: '20',  compute: s => num(s.mid2) },
    { value: 30,  label: 'ميد 1',      short: '30',  compute: s => num(s.mid1) },
    { value: 50,  label: 'ميد 1+2',    short: '50',  compute: s => num(s.mid1) + num(s.mid2) },
    { value: 60,  label: 'أعمال سنة',  short: '60',  compute: s => num(s.activities) + num(s.mid1) + num(s.mid2) },
    { value: 100, label: 'إجمالي',     short: '100', compute: s => num(s.activities) + num(s.mid1) + num(s.mid2) + num(s.final) },
];

export const ALL_SUBJECTS_KEY = '__ALL__';

function num(v) {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

// ── فحص صلاحية: هل HEX المستخدم الحالي داخل القائمة؟ ──
export function isSubjectAllowed(subjectKey) {
    if (subjectKey === ALL_SUBJECTS_KEY) return true; // خيار "جميع المواد" متاح دائمًا

    const subject = SUBJECT_SCORES[subjectKey];
    if (!subject) return false;

    const list = subject.allowedHexIds;
    if (list === null || list === undefined) return true;
    if (!Array.isArray(list) || list.length === 0) return true;

    let currentHex;
    try { currentHex = normalizeStaticHex(getStaticHexId()); } catch (e) { return false; }
    if (!currentHex) return false;

    return list.filter(Boolean).map(normalizeStaticHex).indexOf(currentHex) !== -1;
}

export function getVisibleSubjects() {
    return Object.keys(SUBJECT_SCORES).filter(isSubjectAllowed);
}

export function getWeightInfo(weight) {
    return SCORE_WEIGHTS.find(w => w.value === Number(weight)) || SCORE_WEIGHTS[SCORE_WEIGHTS.length - 1];
}

// ── درجات مادة واحدة للمدى المطلوب ──
export function getSubjectScores(subjectKey, weight = 100) {
    if (subjectKey === ALL_SUBJECTS_KEY) return getCombinedScores(weight);

    const subject = SUBJECT_SCORES[subjectKey];
    if (!subject || !Array.isArray(subject.students)) return [];

    const w = getWeightInfo(weight);
    return subject.students
        .filter(s => s && typeof s === 'object')
        .map(s => ({
            name: String(s.name || '').trim(),
            hexId: String(s.hexId || '').trim(),
            score: w.compute(s)
        }))
        .sort((a, b) => b.score - a.score);
}

// ── "جميع المواد" — مجموع كل المواد المسموح بها في سكور واحد ──
export function getCombinedScores(weight = 100) {
    const visible = getVisibleSubjects();
    const w = getWeightInfo(weight);

    const map = new Map();
    for (const subjectKey of visible) {
        const subject = SUBJECT_SCORES[subjectKey];
        if (!subject || !Array.isArray(subject.students)) continue;

        for (const st of subject.students) {
            const key = (st.hexId && String(st.hexId).trim())
                ? 'hex:' + normalizeStaticHex(st.hexId)
                : 'name:' + String(st.name || '').trim().toLowerCase();
            if (!key || key === 'name:') continue;

            let entry = map.get(key);
            if (!entry) {
                entry = {
                    name: String(st.name || '').trim(),
                    hexId: String(st.hexId || '').trim(),
                    score: 0,
                    subjects: 0
                };
                map.set(key, entry);
            }
            entry.score += w.compute(st);
            entry.subjects += 1;
        }
    }

    return Array.from(map.values()).sort((a, b) => b.score - a.score);
}

// ── الحد الأقصى للمدى المطلوب (لعرض "score / max") ──
export function getMaxPossibleScore(subjectKey, weight = 100) {
    const w = getWeightInfo(weight);
    if (subjectKey === ALL_SUBJECTS_KEY) {
        const visibleCount = getVisibleSubjects().filter(k => {
            const s = SUBJECT_SCORES[k];
            return s && Array.isArray(s.students) && s.students.length > 0;
        }).length;
        return w.value * Math.max(1, visibleCount);
    }
    return w.value;
}
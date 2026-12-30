// ============================================
// subjects-scores.js - درجات المواد (يدوي فقط)
// ============================================
import { getStaticHexId, normalizeStaticHex } from '../core/utils.js';

// ═══════════════════════════════════════════════════════════
// ✏️ عدّل هنا فقط
// ─────────────────────────────────────────────────────────
// allowedHexIds:
//   - null          → مفتوح للكل
//   - []            → مفتوح للكل
//   - ['EF8B0393']  → شخص واحد فقط
//   - ['EF8B0393','CA6FA0E6','261008883'] → مجموعة أشخاص
export const SUBJECT_SCORES = {
     'Biochemistry': {
        allowedHexIds: ['261008604','261008984'],
        scores: [
            { name: 'سارة خالد محمود احمد', score: 57 },
            { name: 'زينب ابراهيم محمد احمد', score: 57 },
            { name: 'جورج رضا نظير بخيت', score: 55 },
            { name: 'غدير عادل سيد ابراهيم احمد', score: 50 },
            { name: 'عبد الرحمن هيثم عبده حسن', score: 36 },
            { name: 'نور منصور محمد عبد الحفيظ', score: 36 },
            { name: 'مريم محمد مصطفى عوض عثمان', score: 30 },
            { name: 'عبد الله اسامه هلالي ابراهيم محمد', score: 25 },
            { name: 'محمد محي الدين عبد الحفيظ احمد', score: 25 },
            { name: 'كيرلس ميشيل سمير سليمان بياوي', score: 25 },
        ]},
'English': {
        allowedHexIds: ['261008604','261008984'],
        scores: [
            { name: 'زينب ابراهيم محمد احمد', score: 57.00 },
            { name: 'سارة خالد محمود احمد', score: 56.50 },
            { name: 'نور منصور محمد عبد الحفيظ', score: 53.00 },
            { name: 'فاطمة طارق سليمان حسن', score: 52.00 },
            { name: 'غدير عادل سيد ابراهيم احمد', score: 49.00 },
            { name: 'محمود مصطفى حسن محمود', score: 39.50 },
            { name: 'جورج رضا نظير بخيت', score: 38.25 },
            { name: 'عبد الرحمن هيثم عبده حسن', score: 35.00 },
            { name: 'كيرلس ميشيل سمير سليمان بياوي', score: 34.50 },
            { name: 'مريم محمد مصطفى عوض عثمان', score: 34.50 },
            { name: 'محمد محي الدين عبد الحفيظ احمد', score: 32.75 },
        ]
    },
    'Introduction to Computing': {
        allowedHexIds: [],   // الكل
        scores: []
    },
    'Business': {
        allowedHexIds: ['CA6FA0E6', '261008883'],   // شخصين
        scores: []
    },
};

// ── فحص صلاحية: هل HEX المستخدم الحالي داخل القائمة؟ ──
export function isSubjectAllowed(subjectKey) {
    const subject = SUBJECT_SCORES[subjectKey];
    if (!subject) return false;

    const list = subject.allowedHexIds;
    if (list === null || list === undefined) return true;
    if (!Array.isArray(list) || list.length === 0) return true;

    let currentHex;
    try { currentHex = normalizeStaticHex(getStaticHexId()); } catch (e) { return false; }
    if (!currentHex) return false;

    const normalizedList = list
        .filter(Boolean)
        .map(normalizeStaticHex);

    return normalizedList.indexOf(currentHex) !== -1;
}

export function getVisibleSubjects() {
    return Object.keys(SUBJECT_SCORES).filter(isSubjectAllowed);
}

export function getSubjectScores(subjectKey) {
    const subject = SUBJECT_SCORES[subjectKey];
    if (!subject || !Array.isArray(subject.scores)) return [];
    return subject.scores
        .filter(s => s && typeof s === 'object')
        .map(s => ({
            name: String(s.name || '').trim(),
            score: Math.max(0, Number(s.score) || 0)
        }))
        .sort((a, b) => b.score - a.score);
}
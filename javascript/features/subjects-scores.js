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
//
// ملاحظات:
//   • HEX ممكن يكون 8 أو 9 خانات (بيتطبع تلقائياً)
//   • حروف كبيرة أو صغيرة — مش مهمة
//   • لو حابب تسمح برقم جامعي زي "261008883" اكتبه زي ما هو
//     (7-9 أرقام) في القائمة وهيتعامل معاه كـ HEX تلقائياً
// ═══════════════════════════════════════════════════════════
export const SUBJECT_SCORES = {
    'Precalculus': {
        allowedHexIds: null,   // الكل
        scores: [
            { name: 'أحمد محمد', score: 98 },
            { name: 'سارة علي', score: 95 },
            { name: 'محمد عمر', score: 92 },
        ]
    },
    'Biochemistry': {
        allowedHexIds: ['EF8B0393'],   // شخص واحد فقط
        scores: [
            { name: 'محمد', score: 88 },
            { name: 'خالد', score: 85 },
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
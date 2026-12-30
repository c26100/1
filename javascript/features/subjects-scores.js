// ============================================
// subjects-scores.js - درجات المواد (يدوي فقط)
// ============================================
import { GROUP_ACCESS } from '../groups-data.js';
import { getStaticHexId, normalizeStaticHex } from '../core/utils.js';
allowedGroups:
['F']
export const SUBJECT_SCORES = {
    'Precalculus': {
        allowedGroups: null,
        scores: [
            { name: 'أحمد محمد', score: 98 },
            { name: 'سارة علي', score: 95 },
            { name: 'محمد عمر', score: 92 },
        ]
    },
    'Biochemistry': {
        allowedGroups: ['F'],
        scores: [
            { name: 'محمد', score: 88 },
            { name: 'خالد', score: 85 },
        ]
    },
    'Introduction to Computing': {
        allowedGroups: ['F'],
        scores: []
    },
    'Business': {
        allowedGroups: ['F'],
        scores: []
    },
};

// ── منطق الصلاحيات: يشوف المواد المسموح له فقط ──
function getUserAllowedGroups() {
    const hex = normalizeStaticHex(getStaticHexId());
    const allowed = [];
    for (const group in GROUP_ACCESS) {
        const list = GROUP_ACCESS[group];
        if (!Array.isArray(list) || list.length === 0) {
            allowed.push(group);
        } else if (list.map(normalizeStaticHex).includes(hex)) {
            allowed.push(group);
        }
    }
    return allowed;
}

export function isSubjectAllowed(subjectKey) {
    const subject = SUBJECT_SCORES[subjectKey];
    if (!subject) return false;
    const g = subject.allowedGroups;
    if (g === null || g === undefined || g === 'all') return true;
    if (!Array.isArray(g) || g.length === 0) return true;

    const userGroups = getUserAllowedGroups();
    return g.some(group => userGroups.includes(group));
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
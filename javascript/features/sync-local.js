// ====================================
// sync-local.js - تنزيل الملف على الجهاز وفتحه بتطبيق PDF (تطبيق الـ APK فقط)
// ====================================
import { RAW_CONTENT_BASE } from '../core/config.js';
import { globalFileTree } from '../core/state.js';

const LOCAL_ROOT = 'CS26';
const DIRECTORY = 'EXTERNAL';
const INDEX_KEY = 'cs26_local_files';

export function isNativeApp() {
    try {
        const cap = window.Capacitor;
        if (!cap) return false;
        if (typeof cap.isNativePlatform === 'function') return !!cap.isNativePlatform();
        return typeof cap.getPlatform === 'function' && cap.getPlatform() !== 'web';
    } catch (e) {
        return false;
    }
}

export function getPlugin(name) {
    try {
        const cap = window.Capacitor;
        if (!cap) return null;
        return (cap.Plugins && cap.Plugins[name]) || (typeof cap.registerPlugin === 'function' ? cap.registerPlugin(name) : null);
    } catch (e) {
        return null;
    }
}

export function normalizeRepoPath(path) {
    let p = String(path || '').trim().replace(/^(\.?\/)+/, '');
    try { p = decodeURIComponent(p); } catch (e) {}
    return p;
}

const remoteUrl = (repoPath) => RAW_CONTENT_BASE + repoPath.split('/').map(encodeURIComponent).join('/');

function readIndex() {
    try { return JSON.parse(localStorage.getItem(INDEX_KEY)) || {}; } catch (e) { return {}; }
}

function writeIndex(index) {
    try { localStorage.setItem(INDEX_KEY, JSON.stringify(index)); } catch (e) {}
}

function treeSha(repoPath) {
    const entry = globalFileTree.find(e => e.type === 'blob' && e.path === repoPath);
    return entry ? entry.sha : null;
}

// ── كشف 404 من رسائل الأخطاء (native + fetch) ─────────
function isNotFoundError(err) {
    if (!err) return false;
    if (err.notFound) return true;
    if (err.status === 404) return true;
    const msg = String(err.message || err || '');
    return /\b404\b/.test(msg) || /not\s*found/i.test(msg);
}

// ── تنزيل الملف: downloadFile أولاً، ثم fetch + base64 كـ fallback ──
async function downloadToDevice(Filesystem, url, relPath) {
    // 1) جرّب downloadFile الأصلي
    try {
        await Filesystem.downloadFile({ url, path: relPath, directory: DIRECTORY, recursive: true });
        return;
    } catch (e) {
        console.warn('⚠️ downloadFile فشل — هجرب fetch + base64:', e);
        // لو الخطأ واضح إنه 404، حوّله على طول
        if (isNotFoundError(e)) {
            const nf = new Error('NOT_FOUND');
            nf.notFound = true;
            nf.status = 404;
            throw nf;
        }
    }

    // 2) fallback: fetch + base64
    let response;
    try {
        response = await fetch(url, { cache: 'no-store' });
    } catch (netErr) {
        const e = new Error('NETWORK_ERROR');
        e.networkError = true;
        throw e;
    }

    if (response.status === 404) {
        const nf = new Error('NOT_FOUND');
        nf.notFound = true;
        nf.status = 404;
        throw nf;
    }
    if (!response.ok) {
        const err = new Error(`HTTP ${response.status}`);
        err.status = response.status;
        throw err;
    }

    const blob = await response.blob();
    const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error || new Error('فشل قراءة الملف'));
        reader.onload = () => {
            const s = String(reader.result);
            resolve(s.slice(s.indexOf(',') + 1));
        };
        reader.readAsDataURL(blob);
    });
    await Filesystem.writeFile({ path: relPath, data, directory: DIRECTORY, recursive: true });
}

async function ensureLocalCopy(Filesystem, repoPath) {
    const relPath = `${LOCAL_ROOT}/${repoPath}`;
    const sha = treeSha(repoPath);
    const index = readIndex();

    let present = false;
    try {
        await Filesystem.stat({ path: relPath, directory: DIRECTORY });
        present = true;
    } catch (e) {}

    const upToDate = present && !!index[repoPath] && (!sha || index[repoPath] === sha);
    if (!upToDate) {
        await downloadToDevice(Filesystem, remoteUrl(repoPath), relPath);
        index[repoPath] = sha || 'unknown';
        writeIndex(index);
        try {
            window.dispatchEvent(new CustomEvent('cs26:localFilesChanged', { detail: { path: repoPath } }));
        } catch (e) {}
    }
    const { uri } = await Filesystem.getUri({ path: relPath, directory: DIRECTORY });
    return { uri, fromCache: upToDate };
}

const errorCode = (e) => (e && (e.code || e.errorCode)) || ((String((e && e.message) || e).match(/OS-PLUG-FLVW-\d+/) || [])[0] || '');

async function openLocalFile(uri) {
    const plain = uri.replace(/^file:\/\//, '');
    let lastError = null;

    const FileViewer = getPlugin('FileViewer');
    if (FileViewer) {
        for (const path of [plain, uri]) {
            try {
                await FileViewer.openDocumentFromLocalPath({ path });
                return { ok: true };
            } catch (e) {
                lastError = e;
                if (errorCode(e) === 'OS-PLUG-FLVW-0010') {
                    return { ok: false, message: 'مفيش تطبيق على الجهاز يفتح الملف ده. نزّل قارئ PDF وجرب تاني.' };
                }
            }
        }
    }

    const Share = getPlugin('Share');
    if (Share) {
        try {
            await Share.share({ title: plain.split('/').pop(), url: uri, dialogTitle: 'افتح الملف بـ...' });
            return { ok: true };
        } catch (e) {
            if (/cancel/i.test(String((e && e.message) || e))) return { ok: true };
            lastError = lastError || e;
        }
    }

    console.error('❌ فتح الملف:', lastError);
    return { ok: false, message: 'الملف اتحفظ على الجهاز بس معرفتش أفتحه تلقائيًا. دوّر عليه في تطبيق الملفات (Android/data ← CS26).' };
}

export async function pruneUnusedFiles() {
    const Filesystem = getPlugin('Filesystem');
    if (!Filesystem) return;

    if (!globalFileTree || globalFileTree.length === 0) return;

    const index = readIndex();
    const repoPaths = new Set(globalFileTree.map(f => f.path));
    let changed = false;

    for (const path of Object.keys(index)) {
        if (!repoPaths.has(path)) {
            const relPath = `${LOCAL_ROOT}/${path}`;
            try {
                await Filesystem.deleteFile({ path: relPath, directory: DIRECTORY });
                console.log(`🗑️ تم مسح ملف قديم من الجهاز: ${path}`);
            } catch (e) {}
            delete index[path];
            changed = true;
        }
    }
    if (changed) writeIndex(index);
}

export async function syncAndOpenFile(path) {
    if (!isNativeApp()) return { ok: false, message: 'الميزة دي متاحة في تطبيق الأندرويد بس.' };

    const Filesystem = getPlugin('Filesystem');
    if (!Filesystem) return { ok: false, message: 'بلجن الملفات مش موجود في التطبيق.' };

    const repoPath = normalizeRepoPath(path);
    if (!repoPath || repoPath.split('/').includes('..')) return { ok: false, message: 'مسار الملف غير صحيح.' };

    let uri;
    try {
        ({ uri } = await ensureLocalCopy(Filesystem, repoPath));
    } catch (e) {
        console.error('❌ تنزيل الملف:', e);

        // ✅ 404: الملف مش موجود في الريبو
        if (isNotFoundError(e)) {
            return { ok: false, notFound: true, message: 'الملف ده مش موجود في الريبو.' };
        }

        // ✅ فشل شبكة
        if (e && e.networkError) {
            return { ok: false, networkError: true, message: 'تعذر الاتصال بالإنترنت — تأكد من الشبكة وحاول تاني.' };
        }

        // أي خطأ تاني
        return { ok: false, message: 'تعذر تنزيل الملف — حاول تاني.' };
    }
    return openLocalFile(uri);
}
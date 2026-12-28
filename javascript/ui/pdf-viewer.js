// ============================================
// pdf-viewer.js - معاينة PDF وفتحه بطرق متعددة
// ============================================
console.log('%c[pdf-viewer] v2.4 — 404-aware + progress + WhatsApp for missing files', 'color:#0f0;font-weight:bold');

import { NAV_STATE } from '../core/config.js';
import { pushNavigationState, popNavigationState, getCurrentNavigationState, registerBackLayer } from '../core/navigation.js';
import { resetBrowserZoom, resetBrowserZoomForOpen, restoreZoomAfterReturn, getThumbUrl, resetSvgZoom, rawFileUrl, isShown, escapeHTML } from '../core/utils.js';
import { isNativeApp, syncAndOpenFile } from '../features/sync-local.js';

export let currentPreviewItem = null;

const PDFJS_VERSION = '3.11.174';
const PDFJS_BASES = [
    `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/`,
    `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/`
];
const PDFJS_CMAPS = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/cmaps/`;
const PDFJS_LOAD_TIMEOUT_MS = 8000;
let pdfJsPromise = null;
let currentLoadingTask = null;
let currentFetchController = null;

const WHATSAPP_NUMBER = '201556081322';

const isBrowserImage = (path) => /\.(png|jpe?g|webp|gif)$/i.test(path);
const isPdfPath = (path) => /\.pdf(?:[?#].*)?$/i.test(String(path || '').trim());

function loadScriptWithTimeout(src, timeoutMs) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.crossOrigin = 'anonymous';
        let done = false;
        const finish = (ok, err) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (ok) resolve();
            else { script.remove(); reject(err || new Error('PDF.js غير محمل')); }
        };
        const timer = setTimeout(() => finish(false, new Error('PDF.js timeout')), timeoutMs);
        script.onload = () => finish(true);
        script.onerror = () => finish(false, new Error('PDF.js غير محمل'));
        document.head.appendChild(script);
    });
}

export function ensurePdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!pdfJsPromise) {
        pdfJsPromise = (async () => {
            let lastErr = null;
            for (const base of PDFJS_BASES) {
                try {
                    await loadScriptWithTimeout(base + 'pdf.min.js', PDFJS_LOAD_TIMEOUT_MS);
                    if (window.pdfjsLib) {
                        window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
                        return window.pdfjsLib;
                    }
                } catch (e) {
                    lastErr = e;
                    console.warn('⚠️ محاولة تحميل PDF.js فشلت من:', base, e.message);
                }
            }
            throw lastErr || new Error('PDF.js غير محمل');
        })().catch(err => {
            pdfJsPromise = null;
            throw err;
        });
    }
    return pdfJsPromise;
}

function abortCurrentLoading() {
    if (currentFetchController) {
        try { currentFetchController.abort(); } catch (e) {}
        currentFetchController = null;
    }
    if (!currentLoadingTask) return;
    try { currentLoadingTask.destroy(); } catch (e) {}
    currentLoadingTask = null;
}

function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return mb.toFixed(2) + ' MB';
    const kb = bytes / 1024;
    if (kb >= 1) return Math.round(kb) + ' KB';
    return bytes + ' B';
}

async function fetchWithProgress(url, onProgress, signal) {
    const response = await fetch(url, { cache: 'no-store', signal });
    if (!response.ok) {
        const err = new Error(`HTTP ${response.status}`);
        err.status = response.status;
        err.notFound = response.status === 404;
        throw err;
    }

    const cl = response.headers.get('Content-Length');
    const total = cl ? parseInt(cl, 10) : 0;

    if (!response.body || !response.body.getReader) {
        const blob = await response.blob();
        if (onProgress) onProgress({ loaded: blob.size, total: blob.size, done: true });
        return blob;
    }

    const reader = response.body.getReader();
    const chunks = [];
    let loaded = 0;
    let lastEmit = 0;

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;

        const now = Date.now();
        if (onProgress && (now - lastEmit > 80)) {
            lastEmit = now;
            onProgress({ loaded, total, done: false });
        }
    }

    const blob = new Blob(chunks);
    if (onProgress) onProgress({ loaded: blob.size, total: total || blob.size, done: true });
    return blob;
}

async function loadPdfDocument(url, onProgress) {
    const pdfjs = await ensurePdfJs();

    if (currentFetchController) {
        try { currentFetchController.abort(); } catch (e) {}
    }
    currentFetchController = new AbortController();

    const blob = await fetchWithProgress(url, onProgress, currentFetchController.signal);
    const arrayBuffer = await blob.arrayBuffer();

    const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(arrayBuffer),
        cMapUrl: PDFJS_CMAPS, cMapPacked: true,
        disableRange: true, disableStream: true, disableAutoFetch: true
    });
    currentLoadingTask = loadingTask;
    try { return await loadingTask.promise; }
    finally {
        if (currentLoadingTask === loadingTask) currentLoadingTask = null;
        currentFetchController = null;
    }
}

function loadImage(url) {
    return new Promise(resolve => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
    });
}

const previewErrorMessage = (error) =>
    error && error.name === 'MissingPDFException' ? '❌ الملف غير موجود' : '❌ فشل التحميل';

const NO_PREVIEW_TEXT = '📎 لا توجد معاينة لهذا النوع من الملفات';

let previewToken = 0;
let methodToken = 0;

// ✅ ضمان وجود الـ stylesheet المشترك (ufmPop + ufm-wa-btn + ufm-close-btn)
function ensureUfmStyle() {
    if (document.getElementById('ufm-style')) return;
    const st = document.createElement('style');
    st.id = 'ufm-style';
    st.textContent = `
        @keyframes ufmPop {
            from { opacity: 0; transform: scale(.92) translateY(8px); }
            to   { opacity: 1; transform: scale(1) translateY(0); }
        }
        .ufm-wa-btn { transition: transform .15s ease, box-shadow .2s ease, filter .2s ease; }
        .ufm-wa-btn:hover { transform: translateY(-2px); box-shadow: 0 10px 26px rgba(37,211,102,0.45) !important; filter: brightness(1.05); }
        .ufm-wa-btn:active { transform: scale(.98); }
        .ufm-close-btn { transition: background .2s ease, color .2s ease; }
        .ufm-close-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }
    `;
    document.head.appendChild(st);
}

// ✅ مودال للملفات غير المحددة (المستطيلات من نوع "o")
export function showUnknownFileModal() {
    const existing = document.getElementById('unknown-file-modal');
    if (existing) existing.remove();

    const waText = 'مرحباً، بخصوص ملف غير محدد في خريطة CS26:\nمعرفش أنهي ملف أشرح في اليوم ده لو أنت تعرف أبعثلي علي الواتس.';
    const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`;

    ensureUfmStyle();

    const overlay = document.createElement('div');
    overlay.id = 'unknown-file-modal';
    overlay.style.cssText = [
        'position:fixed', 'inset:0', 'z-index:999999',
        'background:rgba(0,0,0,0.78)', 'backdrop-filter:blur(6px)',
        '-webkit-backdrop-filter:blur(6px)',
        'display:flex', 'align-items:center', 'justify-content:center',
        'padding:18px', 'direction:rtl',
        "font-family:'Segoe UI',Tahoma,sans-serif"
    ].join(';');

    const box = document.createElement('div');
    box.style.cssText = [
        'width:100%', 'max-width:400px',
        'background:linear-gradient(165deg,#22252a 0%,#141518 100%)',
        'border:1px solid rgba(255,204,0,0.35)',
        'border-radius:22px', 'padding:26px 22px 20px',
        'text-align:center', 'color:#fff',
        'box-shadow:0 25px 70px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.06)',
        'animation:ufmPop .22s cubic-bezier(.2,.9,.3,1.2)'
    ].join(';');

    box.innerHTML = `
        <div style="
            width:64px;height:64px;margin:0 auto 14px;
            border-radius:50%;
            background:radial-gradient(circle at 30% 30%, rgba(255,204,0,0.25), rgba(255,204,0,0.05));
            border:1px solid rgba(255,204,0,0.4);
            display:flex;align-items:center;justify-content:center;
            box-shadow:0 0 25px rgba(255,204,0,0.15);
        ">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#ffcc00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="12" y1="18" x2="12" y2="12"></line>
                <line x1="9" y1="15" x2="15" y2="15"></line>
            </svg>
        </div>
        <div style="font-size:19px;font-weight:800;color:#fff;margin-bottom:8px;">الملف ده لسه مش محدد 📄</div>
        <div style="font-size:13.5px;color:#9aa0a6;line-height:1.7;margin-bottom:20px;">
            معرفش أنهي ملف أشرح في اليوم ده.<br>
            لو أنت تعرف الملف أو المحاضرة، ابعتلي على الواتس عشان أضيفه.
        </div>
        <a id="ufm-wa-btn" class="ufm-wa-btn" href="${waUrl}" target="_blank" rel="noopener noreferrer" style="
            display:flex;align-items:center;justify-content:center;gap:10px;
            width:100%;box-sizing:border-box;padding:14px 18px;border-radius:14px;
            background:linear-gradient(135deg,#25D366 0%,#1ebe5d 100%);
            color:#04260f;font-weight:800;font-size:15.5px;text-decoration:none;
            box-shadow:0 6px 20px rgba(37,211,102,0.35);margin-bottom:10px;
        ">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#04260f" aria-hidden="true">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            <span>ابعتلي على واتساب</span>
        </a>
        <button id="ufm-close-btn" class="ufm-close-btn" type="button" style="
            width:100%;padding:11px 16px;border-radius:12px;
            border:1px solid rgba(255,255,255,0.1);
            background:rgba(255,255,255,0.04);
            color:#bbb;font-weight:600;font-size:13.5px;cursor:pointer;
            font-family:inherit;
        ">إغلاق</button>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const closeBtn = box.querySelector('#ufm-close-btn');
    const close = () => overlay.remove();
    if (closeBtn) closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const onKey = (e) => {
        if (e.key === 'Escape') {
            document.removeEventListener('keydown', onKey);
            close();
        }
    };
    document.addEventListener('keydown', onKey);
}

// ✅ مودال جديد: الملف مش موجود (404) — مع زر واتساب لإرسال الملف
export function showFileNotFoundModal(filePath) {
    const existing = document.getElementById('file-not-found-modal');
    if (existing) existing.remove();

    const fileName = String(filePath || '').split('/').pop() || 'الملف';
    const repoPath = String(filePath || '').replace(/^\/+/, '');

    const waText = `مرحباً،\n\nالملف "${fileName}" على خريطة CS26 مش موجود في الريبو (رابط قديم أو الملف اتحذف).\n\nالمسار: ${repoPath}\n\nلو أنت عندك الملف ده، ممكن تبعتهولي؟`;
    const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`;

    ensureUfmStyle();

    const overlay = document.createElement('div');
    overlay.id = 'file-not-found-modal';
    overlay.style.cssText = [
        'position:fixed', 'inset:0', 'z-index:999999',
        'background:rgba(0,0,0,0.78)', 'backdrop-filter:blur(6px)',
        '-webkit-backdrop-filter:blur(6px)',
        'display:flex', 'align-items:center', 'justify-content:center',
        'padding:18px', 'direction:rtl',
        "font-family:'Segoe UI',Tahoma,sans-serif"
    ].join(';');

    const box = document.createElement('div');
    box.style.cssText = [
        'width:100%', 'max-width:400px',
        'background:linear-gradient(165deg,#22252a 0%,#141518 100%)',
        'border:1px solid rgba(255,87,87,0.35)',
        'border-radius:22px', 'padding:26px 22px 20px',
        'text-align:center', 'color:#fff',
        'box-shadow:0 25px 70px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.06)',
        'animation:ufmPop .22s cubic-bezier(.2,.9,.3,1.2)'
    ].join(';');

    box.innerHTML = `
        <div style="
            width:64px;height:64px;margin:0 auto 14px;
            border-radius:50%;
            background:radial-gradient(circle at 30% 30%, rgba(255,87,87,0.25), rgba(255,87,87,0.05));
            border:1px solid rgba(255,87,87,0.4);
            display:flex;align-items:center;justify-content:center;
            box-shadow:0 0 25px rgba(255,87,87,0.15);
        ">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#ff5757" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="11" cy="11" r="7"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                <line x1="8" y1="11" x2="14" y2="11"></line>
            </svg>
        </div>
        <div style="font-size:19px;font-weight:800;color:#fff;margin-bottom:8px;">الملف ده مش موجود 🔍</div>
        <div style="font-size:13.5px;color:#9aa0a6;line-height:1.7;margin-bottom:20px;">
            الملف ده مش موجود في الريبو<br>
            (رابط قديم أو الملف اتحذف).<br><br>
            <span style="font-size:11.5px;color:#777;direction:ltr;display:inline-block;word-break:break-all;padding:0 10px;">${escapeHTML(repoPath)}</span><br><br>
            لو أنت عندك الملف ده، ممكن تبعتهولي على الواتس.
        </div>
        <a id="fuf-wa-btn" class="ufm-wa-btn" href="${waUrl}" target="_blank" rel="noopener noreferrer" style="
            display:flex;align-items:center;justify-content:center;gap:10px;
            width:100%;box-sizing:border-box;padding:14px 18px;border-radius:14px;
            background:linear-gradient(135deg,#25D366 0%,#1ebe5d 100%);
            color:#04260f;font-weight:800;font-size:15.5px;text-decoration:none;
            box-shadow:0 6px 20px rgba(37,211,102,0.35);margin-bottom:10px;
        ">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#04260f" aria-hidden="true">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            <span>ابعتهولي على واتساب</span>
        </a>
        <button id="fuf-close-btn" class="ufm-close-btn" type="button" style="
            width:100%;padding:11px 16px;border-radius:12px;
            border:1px solid rgba(255,255,255,0.1);
            background:rgba(255,255,255,0.04);
            color:#bbb;font-weight:600;font-size:13.5px;cursor:pointer;
            font-family:inherit;
        ">إغلاق</button>
    `;

    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const closeBtn = box.querySelector('#fuf-close-btn');
    const close = () => overlay.remove();
    if (closeBtn) closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    const onKey = (e) => {
        if (e.key === 'Escape') {
            document.removeEventListener('keydown', onKey);
            close();
        }
    };
    document.addEventListener('keydown', onKey);
}

export async function showPDFPreview(item) {
    if (!item || !item.path) return;
    if (isNativeApp()) { openOnDevice(item); return; }

    resetBrowserZoom();
    resetSvgZoom();

    const popup = document.getElementById('pdf-preview-popup');
    const canvas = document.getElementById('preview-canvas');
    const loading = document.getElementById('preview-loading');
    const filenameEl = document.getElementById('preview-filename');
    if (!popup || !canvas) return;

    currentPreviewItem = item;
    const fileName = item.path.split('/').pop();
    const url = rawFileUrl(item.path);

    popup.classList.remove('hidden');
    popup.style.display = 'flex';

    if (filenameEl) filenameEl.textContent = fileName.length > 30 ? fileName.substring(0, 27) + '...' : fileName;
    if (loading) {
        loading.classList.remove('hidden');
        loading.style.display = 'block';
        loading.textContent = 'جاري تحضير المعاينة...';
    }
    canvas.style.display = 'none';
    const oldImg = popup.querySelector('img[alt^="معاينة"]');
    if (oldImg) oldImg.remove();

    const topNav = getCurrentNavigationState();
    if (!topNav || topNav.state !== NAV_STATE.PDF_VIEW) {
        pushNavigationState(NAV_STATE.PDF_VIEW, { path: item.path, isPreview: true });
    }

    const token = ++previewToken;
    let pdf = null;

    try {
        let imgData = null;

        if (isBrowserImage(item.path)) {
            const rawImg = await loadImage(url);
            if (rawImg) imgData = url;
        }

        if (!imgData) {
            const thumbUrl = getThumbUrl(item.path);
            const thumbImg = thumbUrl ? await loadImage(thumbUrl) : null;
            if (thumbImg) imgData = thumbImg.src;
        }

        if (!imgData) {
            if (!isPdfPath(item.path)) {
                if (loading) loading.textContent = NO_PREVIEW_TEXT;
                return;
            }
            pdf = await loadPdfDocument(url, ({ loaded, total, done }) => {
                if (!loading) return;
                if (done) {
                    loading.textContent = `✅ اكتمل التحميل (${formatBytes(loaded)}) — جاري المعالجة...`;
                } else if (total > 0) {
                    const pct = Math.round((loaded / total) * 100);
                    loading.textContent = `⏳ جاري التحميل... ${formatBytes(loaded)} / ${formatBytes(total)} (${pct}%)`;
                } else {
                    loading.textContent = `⏳ جاري التحميل... ${formatBytes(loaded)}`;
                }
            });
            if (!pdf) return;
            const page = await pdf.getPage(1);
            const viewport = page.getViewport({ scale: 2.0 });
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
            context.fillStyle = 'white';
            context.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: context, viewport, enableWebGL: false, renderInteractiveForms: false }).promise;
            imgData = canvas.toDataURL('image/png', 1.0);
        }

        if (token !== previewToken) return;

        const previewImg = document.createElement('img');
        previewImg.crossOrigin = 'anonymous';
        previewImg.src = imgData;
        previewImg.style.cssText =
            'width:100%;height:100%;display:block;object-fit:contain;' +
            'object-position:center;box-shadow:0 4px 8px rgba(0,0,0,0.2);' +
            'border-radius:4px;background:#000;';
        previewImg.alt = `معاينة ${fileName}`;
        canvas.parentNode.appendChild(previewImg);

        if (loading) { loading.classList.add('hidden'); loading.style.display = 'none'; }

    } catch (error) {
        if (token !== previewToken) return;
        if (error && /destroyed|cancell?ed/i.test(String(error.message || error.name))) return;

        // ✅ 404: الملف مش موجود → اقفل المعاينة + مودال واتساب
        if (error && error.notFound) {
            closePDFPreview();
            showFileNotFoundModal(item.path);
            return;
        }

        console.error('❌ خطأ في المعاينة:', error);
        if (loading) loading.textContent = previewErrorMessage(error);
        const errorMsg = document.createElement('div');
        errorMsg.className = 'preview-error-msg';
        errorMsg.style.cssText = 'color:#ff4d4d;padding:20px;text-align:center;';
        errorMsg.textContent = 'تعذر تحميل المعاينة.';
        canvas.parentNode.appendChild(errorMsg);
        if (loading) loading.classList.add('hidden');
    } finally {
        if (pdf && typeof pdf.destroy === 'function') try { pdf.destroy(); } catch (e) {}
    }
}

export function closePDFPreview() {
    previewToken++;
    abortCurrentLoading();
    const popup = document.getElementById('pdf-preview-popup');
    const canvas = document.getElementById('preview-canvas');
    if (popup) { popup.classList.add('hidden'); popup.style.display = 'none'; }
    if (canvas) {
        const context = canvas.getContext('2d');
        context.clearRect(0, 0, canvas.width, canvas.height);
        const parent = canvas.parentNode;
        var _oldImg = parent.querySelector('img[alt^="معاينة"]');
        if (_oldImg) _oldImg.remove();
        var _oldErr = parent.querySelector('.preview-error-msg');
        if (_oldErr) _oldErr.remove();
    }
    currentPreviewItem = null;
    const topAfter = getCurrentNavigationState();
    if (topAfter && topAfter.state === NAV_STATE.PDF_VIEW) popNavigationState();
}

export function showOpenOptions(item) {
    if (!item || !item.path) return;

    resetBrowserZoom();
    resetSvgZoom();

    const popup = document.getElementById('open-method-popup');
    const canvas = document.getElementById('method-preview-canvas');
    const loading = document.getElementById('method-loading');
    const filenameEl = document.getElementById('method-filename');

    currentPreviewItem = item;
    const fileName = item.path.split('/').pop();
    const url = rawFileUrl(item.path);

    popup.classList.remove('hidden');
    popup.style.display = 'flex';

    if (filenameEl) filenameEl.textContent = fileName.length > 40 ? fileName.substring(0, 37) + '...' : fileName;
    if (loading) {
        loading.classList.remove('hidden');
        loading.style.display = 'block';
        loading.textContent = '⏳ جاري التحميل...';
    }
    if (canvas) canvas.style.display = 'none';

    if (canvas) {
        const token = ++methodToken;
        (async () => {
            let pdf = null;
            try {
                const thumbUrl = getThumbUrl(item.path);
                const thumbImg = thumbUrl ? await loadImage(thumbUrl) : null;

                if (thumbImg) {
                    if (token !== methodToken) return;
                    canvas.width = thumbImg.naturalWidth;
                    canvas.height = thumbImg.naturalHeight;
                    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(thumbImg, 0, 0);
                } else if (isBrowserImage(item.path)) {
                    const rawImg = await loadImage(url);
                    if (!rawImg) { if (loading) loading.textContent = NO_PREVIEW_TEXT; return; }
                    if (token !== methodToken) return;
                    const maxDim = 1600;
                    let w = rawImg.naturalWidth, h = rawImg.naturalHeight;
                    if (w > maxDim || h > maxDim) {
                        const scale = maxDim / Math.max(w, h);
                        w = Math.round(w * scale);
                        h = Math.round(h * scale);
                    }
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(rawImg, 0, 0, w, h);
                } else {
                    if (!isPdfPath(item.path)) {
                        if (loading) loading.textContent = NO_PREVIEW_TEXT;
                        return;
                    }
                    pdf = await loadPdfDocument(url, ({ loaded, total, done }) => {
                        if (!loading) return;
                        if (done) {
                            loading.textContent = `✅ اكتمل التحميل (${formatBytes(loaded)}) — جاري المعالجة...`;
                        } else if (total > 0) {
                            const pct = Math.round((loaded / total) * 100);
                            loading.textContent = `⏳ جاري التحميل... ${formatBytes(loaded)} / ${formatBytes(total)} (${pct}%)`;
                        } else {
                            loading.textContent = `⏳ جاري التحميل... ${formatBytes(loaded)}`;
                        }
                    });
                    if (!pdf) return;
                    const page = await pdf.getPage(1);
                    if (token !== methodToken) return;
                    const viewport = page.getViewport({ scale: 1.5 });
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
                    context.fillStyle = 'white';
                    context.fillRect(0, 0, canvas.width, canvas.height);
                    await page.render({ canvasContext: context, viewport }).promise;
                }

                if (token !== methodToken) return;
                if (loading) { loading.classList.add('hidden'); loading.style.display = 'none'; }
                canvas.style.display = 'block';
            } catch (error) {
                if (token !== methodToken) return;
                if (error && /destroyed|cancell?ed/i.test(String(error.message || error.name))) return;

                // ✅ 404: الملف مش موجود → اقفل البوب أب + مودال واتساب
                if (error && error.notFound) {
                    closeOpenOptions();
                    currentPreviewItem = null;
                    showFileNotFoundModal(item.path);
                    return;
                }

                console.error('❌ خطأ في المعاينة المصغرة:', error);
                if (loading) loading.textContent = previewErrorMessage(error);
            } finally {
                if (pdf && typeof pdf.destroy === 'function') try { pdf.destroy(); } catch (e) {}
            }
        })();
    }
}

export function closeOpenOptions() {
    methodToken++;
    abortCurrentLoading();
    const popup = document.getElementById('open-method-popup');
    if (popup) { popup.classList.add('hidden'); popup.style.display = 'none'; }
}

export function openWithDrive(item) {
    if (!item) return;
    resetBrowserZoom(); resetSvgZoom();
    const url = rawFileUrl(item.path);
    const driveUrl = `https://drive.google.com/viewerng/viewer?embedded=true&url=${encodeURIComponent(url)}`;
    window.open(driveUrl, '_blank', 'noopener,noreferrer');
    if (typeof trackSvgOpen === 'function') trackSvgOpen(item.path);
    closeOpenOptions();
}

export function openWithBrowser(item) {
    if (!item) return;
    resetBrowserZoom(); resetSvgZoom();
    const url = rawFileUrl(item.path);
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    if (typeof trackSvgOpen === 'function') trackSvgOpen(item.path);
    closeOpenOptions();
}

let toastEl = null, toastTimer = null;
function hideToast() { clearTimeout(toastTimer); if (toastEl) toastEl.classList.remove('show'); }
function showToast(text, ms = 3000) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.id = 'app-toast'; document.body.appendChild(toastEl); }
    clearTimeout(toastTimer);
    toastEl.textContent = text;
    toastEl.classList.add('show');
    if (ms) toastTimer = setTimeout(hideToast, ms);
}

let deviceOpenBusy = false;
export async function openOnDevice(item) {
    if (!item || !item.path || deviceOpenBusy) return;
    deviceOpenBusy = true;
    resetSvgZoom();
    showToast('⏳ جاري فتح الملف...', 0);
    try {
        const result = await syncAndOpenFile(item.path);
        if (result.ok) {
            hideToast();
            restoreZoomAfterReturn();
            if (typeof trackSvgOpen === 'function') trackSvgOpen(item.path);
        } else if (result.notFound) {
            // ✅ 404 → مودال واتساب
            hideToast();
            showFileNotFoundModal(item.path);
        } else {
            showToast(result.message || 'تعذر فتح الملف', 6000);
        }
    } catch (err) {
        console.error('❌ openOnDevice:', err);
        showToast('تعذر فتح الملف على الجهاز', 6000);
    } finally {
        deviceOpenBusy = false;
    }
}

export function smartOpen(item) {
    if (!item || !item.path) return;
    if (isNativeApp()) { openOnDevice(item); return; }
    if (isBrowserImage(item.path)) { openWithBrowser(item); return; }
    showOpenOptions(item);
}

export function initPDFViewer() {
    const closePreviewBtn = document.getElementById('preview-close-btn');
    const openFromPreviewBtn = document.getElementById('preview-open-btn');
    const previewPopup = document.getElementById('pdf-preview-popup');
    if (closePreviewBtn) closePreviewBtn.addEventListener('click', (e) => { e.stopPropagation(); closePDFPreview(); });
    if (openFromPreviewBtn) openFromPreviewBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (currentPreviewItem) {
            const item = currentPreviewItem;
            closePDFPreview();
            if (isNativeApp()) {
                openOnDevice(item);
            } else if (isBrowserImage(item.path)) {
                openWithBrowser(item);
            } else {
                setTimeout(() => showOpenOptions(item), 50);
            }
        }
    });
    if (previewPopup) previewPopup.addEventListener('click', (e) => { if (e.target === previewPopup) closePDFPreview(); });

    const methodPopup = document.getElementById('open-method-popup');
    const methodCloseBtn = document.getElementById('method-close-btn');
    const browserBtn = document.getElementById('open-browser-btn');
    const driveBtn = document.getElementById('open-drive-btn');
    if (methodCloseBtn) methodCloseBtn.addEventListener('click', (e) => { e.stopPropagation(); closeOpenOptions(); currentPreviewItem = null; });
    if (methodPopup) methodPopup.addEventListener('click', (e) => { if (e.target === methodPopup) { closeOpenOptions(); currentPreviewItem = null; } });
    if (browserBtn) browserBtn.addEventListener('click', (e) => { e.stopPropagation(); if (currentPreviewItem) openWithBrowser(currentPreviewItem); });
    if (driveBtn) driveBtn.addEventListener('click', (e) => { e.stopPropagation(); if (currentPreviewItem) openWithDrive(currentPreviewItem); });
}

registerBackLayer({
    id: 'open-method-popup', priority: 90, popup: true,
    isOpen: () => isShown(document.getElementById('open-method-popup')),
    close() { closeOpenOptions(); currentPreviewItem = null; }
});

registerBackLayer({
    id: 'pdf-preview-popup', priority: 80, popup: true,
    isOpen: () => isShown(document.getElementById('pdf-preview-popup')),
    close: () => closePDFPreview()
});
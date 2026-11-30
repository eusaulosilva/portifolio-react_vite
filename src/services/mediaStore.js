import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore/lite';
import { getFirebaseDb, isFirebaseConfigured } from './firebase';

export const MEDIA_REF_PREFIX = 'fs-media://';
const MEDIA_COLLECTION = 'portfolio_media';
const IDB_NAME = 'portfolio_media_cache_v1';
const IDB_STORE = 'images';

// Cache em memória (acesso síncrono instantâneo) + promessas em voo para evitar fetches duplicados
const memoryCache = new Map();
const inFlightRequests = new Map();

let idbPromise = null;

function openMediaDb() {
    if (typeof window === 'undefined' || !window.indexedDB) {
        return Promise.resolve(null);
    }
    if (!idbPromise) {
        idbPromise = new Promise((resolve) => {
            try {
                const request = window.indexedDB.open(IDB_NAME, 1);
                request.onupgradeneeded = () => {
                    const db = request.result;
                    if (!db.objectStoreNames.contains(IDB_STORE)) {
                        db.createObjectStore(IDB_STORE);
                    }
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => resolve(null);
            } catch {
                resolve(null);
            }
        });
    }
    return idbPromise;
}

async function readIdbCache(mediaId) {
    const db = await openMediaDb();
    if (!db) return null;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(mediaId);
            req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
            req.onerror = () => resolve(null);
        } catch {
            resolve(null);
        }
    });
}

async function writeIdbCache(mediaId, dataUrl) {
    const db = await openMediaDb();
    if (!db) return;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(dataUrl, mediaId);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        } catch {
            resolve();
        }
    });
}

async function deleteIdbCache(mediaId) {
    const db = await openMediaDb();
    if (!db) return;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).delete(mediaId);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        } catch {
            resolve();
        }
    });
}

export function isFirestoreMediaRef(value) {
    return typeof value === 'string' && value.startsWith(MEDIA_REF_PREFIX);
}

export function extractMediaId(ref) {
    if (!isFirestoreMediaRef(ref)) return null;
    return ref.slice(MEDIA_REF_PREFIX.length).trim() || null;
}

export function buildMediaRef(mediaId) {
    return `${MEDIA_REF_PREFIX}${mediaId}`;
}

export function getCachedMediaSync(ref) {
    const mediaId = extractMediaId(ref);
    if (!mediaId) return null;
    return memoryCache.get(mediaId) || null;
}

/**
 * Redimensiona e comprime imagem para WebP HD (até 1200x675) garantindo
 * que sempre caiba com folga no documento dedicado de 1 MB do Firestore.
 */
export function compressProjectImageToWebP(
    file,
    { maxWidth = 1200, maxHeight = 675, maxChars = 620000 } = {}
) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith('image/')) {
            reject(new Error('Selecione um arquivo de imagem válido (PNG, JPG ou WebP).'));
            return;
        }

        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Imagem corrompida ou formato não suportado.'));
            img.onload = () => {
                const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
                let targetW = Math.max(1, Math.round(img.width * ratio));
                let targetH = Math.max(1, Math.round(img.height * ratio));

                const renderCanvas = (w, h, quality) => {
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return null;
                    ctx.drawImage(img, 0, 0, w, h);
                    return canvas.toDataURL('image/webp', quality);
                };

                const qualities = [0.84, 0.76, 0.68, 0.58];
                let dataUrl = null;
                for (const quality of qualities) {
                    dataUrl = renderCanvas(targetW, targetH, quality);
                    if (dataUrl && dataUrl.length <= maxChars) break;
                }

                // Se ainda ficar acima do limite (imagem ultra detalhada), reduz um pouco as dimensões
                if (dataUrl && dataUrl.length > maxChars) {
                    targetW = Math.round(targetW * 0.72);
                    targetH = Math.round(targetH * 0.72);
                    dataUrl = renderCanvas(targetW, targetH, 0.68);
                }

                if (!dataUrl || dataUrl.length > 880000) {
                    reject(
                        new Error(
                            'A imagem ficou muito grande mesmo após compressão. Tente uma imagem menor.'
                        )
                    );
                    return;
                }

                const approxBytes = Math.round((dataUrl.length * 3) / 4);
                resolve({
                    dataUrl,
                    width: targetW,
                    height: targetH,
                    sizeKB: Math.max(1, Math.round(approxBytes / 1024)),
                    mimeType: 'image/webp',
                });
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

function makeMediaId(label) {
    const slug = (label || 'capa')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24);
    const rand = Math.random().toString(36).slice(2, 6);
    return `${slug || 'img'}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Lê um Blob de imagem (como WebP já otimizado) mantendo a qualidade original
 * quando ele já cabe com folga no documento dedicado do Firestore.
 */
function readOptimizedWebPBlob(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Não foi possível ler a imagem local.'));
        reader.onload = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            if (!dataUrl || dataUrl.length > 620000) {
                resolve(null);
                return;
            }
            const img = new Image();
            img.onerror = () => resolve(null);
            img.onload = () => {
                resolve({
                    dataUrl,
                    width: img.naturalWidth || img.width,
                    height: img.naturalHeight || img.height,
                    sizeKB: Math.max(1, Math.round(blob.size / 1024)),
                    mimeType: blob.type || 'image/webp',
                });
            };
            img.src = dataUrl;
        };
        reader.readAsDataURL(blob);
    });
}

/**
 * Comprime e salva a imagem em um documento dedicado em `portfolio_media/{mediaId}`
 * no Firestore, retornando a referência leve `fs-media://<mediaId>`.
 */
export async function uploadProjectImageToFirestore(
    file,
    { label = '', mediaId: customMediaId = '' } = {}
) {
    const db = getFirebaseDb();
    if (!db) {
        throw new Error('Firebase não está configurado neste ambiente.');
    }

    let prepared = null;
    if (file?.type === 'image/webp' && file.size <= 450 * 1024) {
        prepared = await readOptimizedWebPBlob(file);
    }
    if (!prepared) {
        prepared = await compressProjectImageToWebP(file);
    }

    const mediaId = customMediaId || makeMediaId(label || file.name);
    const ref = doc(db, MEDIA_COLLECTION, mediaId);

    await setDoc(ref, {
        dataUrl: prepared.dataUrl,
        mimeType: prepared.mimeType,
        width: prepared.width,
        height: prepared.height,
        sizeKB: prepared.sizeKB,
        label: label || file.name || mediaId,
        createdAt: new Date().toISOString(),
    });

    memoryCache.set(mediaId, prepared.dataUrl);
    await writeIdbCache(mediaId, prepared.dataUrl);

    return {
        mediaRef: buildMediaRef(mediaId),
        mediaId,
        ...prepared,
    };
}

/**
 * Busca uma imagem local/bundled por URL e envia para `portfolio_media/{mediaId}` no Firestore.
 */
export async function uploadImageUrlToFirestore(imageUrl, { label = '', mediaId = '' } = {}) {
    if (!imageUrl) {
        throw new Error('URL da imagem local não encontrada.');
    }

    const response = await fetch(imageUrl);
    if (!response.ok) {
        throw new Error(`Não foi possível carregar a imagem "${label || imageUrl}".`);
    }

    const blob = await response.blob();
    const mimeType = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/webp';
    const file = new File([blob], `${mediaId || 'capa'}.webp`, { type: mimeType });

    return uploadProjectImageToFirestore(file, {
        label: label || mediaId,
        mediaId,
    });
}

/**
 * Resolve uma referência `fs-media://<mediaId>` usando:
 * 1) Memória (0ms) -> 2) IndexedDB (0 leituras no Firestore) -> 3) Firestore `portfolio_media`.
 */
export async function resolveFirestoreMediaUrl(ref) {
    const mediaId = extractMediaId(ref);
    if (!mediaId) return '';

    if (memoryCache.has(mediaId)) {
        return memoryCache.get(mediaId);
    }

    if (inFlightRequests.has(mediaId)) {
        return inFlightRequests.get(mediaId);
    }

    const task = (async () => {
        const cached = await readIdbCache(mediaId);
        if (cached) {
            memoryCache.set(mediaId, cached);
            return cached;
        }

        if (!isFirebaseConfigured) return '';
        const db = getFirebaseDb();
        if (!db) return '';

        try {
            const snap = await getDoc(doc(db, MEDIA_COLLECTION, mediaId));
            if (!snap.exists()) return '';
            const dataUrl = snap.data()?.dataUrl || '';
            if (dataUrl) {
                memoryCache.set(mediaId, dataUrl);
                await writeIdbCache(mediaId, dataUrl);
            }
            return dataUrl;
        } catch {
            return '';
        }
    })().finally(() => {
        inFlightRequests.delete(mediaId);
    });

    inFlightRequests.set(mediaId, task);
    return task;
}

/**
 * Remove uma imagem da coleção `portfolio_media` quando uma capa é substituída ou o projeto apagado.
 */
export async function deleteFirestoreMedia(ref) {
    const mediaId = extractMediaId(ref);
    if (!mediaId) return;

    memoryCache.delete(mediaId);
    await deleteIdbCache(mediaId);

    const db = getFirebaseDb();
    if (!db) return;

    try {
        await deleteDoc(doc(db, MEDIA_COLLECTION, mediaId));
    } catch {
        // Ignora caso o documento já tenha sido removido ou sem permissão em limpeza secundária
    }
}

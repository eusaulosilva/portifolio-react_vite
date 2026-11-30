import { useEffect, useState } from 'react';
import {
    getCachedMediaSync,
    isFirestoreMediaRef,
    resolveFirestoreMediaUrl,
} from '../services/mediaStore';

export function useMediaSrc(rawSrc) {
    const isMediaRef = isFirestoreMediaRef(rawSrc);
    const syncCached = isMediaRef ? getCachedMediaSync(rawSrc) : null;

    const [resolved, setResolved] = useState(() => ({
        key: isMediaRef && !syncCached ? null : rawSrc,
        url: isMediaRef ? syncCached || '' : rawSrc || '',
    }));

    useEffect(() => {
        if (!isMediaRef || syncCached) return undefined;

        let cancelled = false;
        resolveFirestoreMediaUrl(rawSrc).then((url) => {
            if (!cancelled) {
                setResolved({ key: rawSrc, url: url || '' });
            }
        });

        return () => {
            cancelled = true;
        };
    }, [rawSrc, isMediaRef, syncCached]);

    if (!isMediaRef) {
        return { src: rawSrc || '', loading: false };
    }

    if (syncCached) {
        return { src: syncCached, loading: false };
    }

    if (resolved.key === rawSrc) {
        return { src: resolved.url, loading: false };
    }

    return { src: '', loading: true };
}

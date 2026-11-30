import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isFirebaseConfigured } from '../services/firebase';
import { isFirestoreMediaRef, uploadImageUrlToFirestore } from '../services/mediaStore';
import {
    fetchPortfolioFromFirestore,
    formatFirestoreError,
    getDefaultPortfolioContent,
    LOCAL_PROJECT_IMAGES,
    normalizePortfolioContent,
    readCachedPortfolioContent,
    savePortfolioToFirestore,
} from '../services/portfolioStore';

const PortfolioDataContext = createContext(null);

function getInitialContent() {
    const cached = readCachedPortfolioContent();
    if (cached) return cached;
    return normalizePortfolioContent(getDefaultPortfolioContent());
}

export function PortfolioDataProvider({ children }) {
    const [content, setContent] = useState(getInitialContent);
    const [remoteStatus, setRemoteStatus] = useState({
        configured: isFirebaseConfigured,
        loading: isFirebaseConfigured,
        existsInCloud: false,
        saving: false,
        error: null,
        lastSyncedAt: null,
    });

    const refreshFromCloud = useCallback(async () => {
        if (!isFirebaseConfigured) {
            setRemoteStatus((prev) => ({
                ...prev,
                configured: false,
                loading: false,
            }));
            return null;
        }

        setRemoteStatus((prev) => ({ ...prev, loading: true, error: null }));
        try {
            const result = await fetchPortfolioFromFirestore();
            if (result.exists && result.data) {
                setContent(result.data);
                setRemoteStatus({
                    configured: true,
                    loading: false,
                    existsInCloud: true,
                    saving: false,
                    error: null,
                    lastSyncedAt: result.data.updatedAt || new Date().toISOString(),
                });
                return result.data;
            }

            setRemoteStatus({
                configured: true,
                loading: false,
                existsInCloud: false,
                saving: false,
                error: null,
                lastSyncedAt: null,
            });
            return null;
        } catch (err) {
            setRemoteStatus((prev) => ({
                ...prev,
                configured: true,
                loading: false,
                error: formatFirestoreError(err),
            }));
            return null;
        }
    }, []);

    useEffect(() => {
        refreshFromCloud();
    }, [refreshFromCloud]);

    const saveContent = useCallback(
        async (updaterOrData) => {
            const nextRaw =
                typeof updaterOrData === 'function' ? updaterOrData(content) : updaterOrData;
            const optimistic = normalizePortfolioContent(nextRaw);

            setContent(optimistic);
            setRemoteStatus((prev) => ({ ...prev, saving: true, error: null }));

            try {
                const persisted = await savePortfolioToFirestore(optimistic);
                setContent(persisted);
                setRemoteStatus((prev) => ({
                    ...prev,
                    configured: true,
                    existsInCloud: true,
                    saving: false,
                    error: null,
                    lastSyncedAt: persisted.updatedAt || new Date().toISOString(),
                }));
                return { ok: true, data: persisted };
            } catch (err) {
                const message = formatFirestoreError(err);
                setRemoteStatus((prev) => ({
                    ...prev,
                    saving: false,
                    error: message,
                }));
                return { ok: false, error: message };
            }
        },
        [content]
    );

    const uploadLocalImagesForProjects = useCallback(async (projectsList, onProgress) => {
        const nextProjects = [];
        const targets = projectsList.filter((project) => {
            if (isFirestoreMediaRef(project.img)) return false;
            const localSrc = LOCAL_PROJECT_IMAGES[project.imgKey || project.id] || project.img;
            return Boolean(localSrc);
        });

        let completed = 0;
        for (const project of projectsList) {
            if (isFirestoreMediaRef(project.img)) {
                nextProjects.push(project);
                continue;
            }

            const localSrc = LOCAL_PROJECT_IMAGES[project.imgKey || project.id] || project.img;
            if (!localSrc) {
                nextProjects.push(project);
                continue;
            }

            completed += 1;
            onProgress?.({
                current: completed,
                total: targets.length,
                title: project.title || project.id,
            });

            const uploaded = await uploadImageUrlToFirestore(localSrc, {
                mediaId: `proj-${project.id}`,
                label: project.title || project.id,
            });

            nextProjects.push({
                ...project,
                img: uploaded.mediaRef,
            });
        }

        return { nextProjects, uploadedCount: completed };
    }, []);

    const migrateLocalImagesToCloud = useCallback(
        async (onProgress) => {
            setRemoteStatus((prev) => ({ ...prev, saving: true, error: null }));
            try {
                const { nextProjects, uploadedCount } = await uploadLocalImagesForProjects(
                    content.projects || [],
                    onProgress
                );

                if (uploadedCount === 0) {
                    setRemoteStatus((prev) => ({ ...prev, saving: false }));
                    return { ok: true, uploadedCount: 0 };
                }

                const result = await saveContent((prev) => ({
                    ...prev,
                    projects: nextProjects,
                }));

                return { ...result, uploadedCount };
            } catch (err) {
                const message = formatFirestoreError(err);
                setRemoteStatus((prev) => ({
                    ...prev,
                    saving: false,
                    error: message,
                }));
                return { ok: false, uploadedCount: 0, error: message };
            }
        },
        [content.projects, saveContent, uploadLocalImagesForProjects]
    );

    const seedDefaultsToCloud = useCallback(
        async (onProgress) => {
            setRemoteStatus((prev) => ({ ...prev, saving: true, error: null }));
            try {
                const defaults = normalizePortfolioContent(getDefaultPortfolioContent());
                const { nextProjects, uploadedCount } = await uploadLocalImagesForProjects(
                    defaults.projects || [],
                    onProgress
                );
                const result = await saveContent({
                    ...defaults,
                    projects: nextProjects,
                });
                return { ...result, uploadedCount };
            } catch (err) {
                const message = formatFirestoreError(err);
                setRemoteStatus((prev) => ({
                    ...prev,
                    saving: false,
                    error: message,
                }));
                return { ok: false, uploadedCount: 0, error: message };
            }
        },
        [saveContent, uploadLocalImagesForProjects]
    );

    const value = useMemo(
        () => ({
            content,
            remoteStatus,
            refreshFromCloud,
            saveContent,
            seedDefaultsToCloud,
            migrateLocalImagesToCloud,
        }),
        [
            content,
            remoteStatus,
            refreshFromCloud,
            saveContent,
            seedDefaultsToCloud,
            migrateLocalImagesToCloud,
        ]
    );

    return (
        <PortfolioDataContext.Provider value={value}>
            {children}
        </PortfolioDataContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePortfolioData() {
    const ctx = useContext(PortfolioDataContext);
    if (!ctx) {
        throw new Error('usePortfolioData deve ser usado dentro de PortfolioDataProvider.');
    }
    return ctx;
}

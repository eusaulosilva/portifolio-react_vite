import { useMemo, useRef, useState } from 'react';
import { DEFAULT_PROJECT_CATEGORIES } from '../../../data/resume';
import { useMediaSrc } from '../../../hooks/useMediaSrc';
import {
    deleteFirestoreMedia,
    isFirestoreMediaRef,
    uploadProjectImageToFirestore,
} from '../../../services/mediaStore';
import {
    formatFirestoreError,
    LOCAL_PROJECT_IMAGES,
} from '../../../services/portfolioStore';
import {
    EditIcon,
    ExternalLinkIcon,
    GripVerticalIcon,
    PlusIcon,
    SearchIcon,
    TrashIcon,
    UploadIcon,
} from '../../ui/Icons';
import AdminDrawer from '../AdminDrawer';
import TagInput from '../TagInput';

function slugifyId(prefix, text) {
    const clean = (text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 26);
    return `${clean || prefix}-${Date.now().toString(36).slice(-4)}`;
}

function ProjectThumb({ src, title }) {
    const { src: resolvedSrc } = useMediaSrc(src);
    return (
        <div className="studio-project-thumb">
            {resolvedSrc ? (
                <img src={resolvedSrc} alt={title} />
            ) : (
                <span>{(title || 'PR').slice(0, 2).toUpperCase()}</span>
            )}
        </div>
    );
}

function ProjectFormPreview({ src, fallbackKey, meta }) {
    const { src: resolvedSrc, loading } = useMediaSrc(src);
    const displaySrc = resolvedSrc || (fallbackKey ? LOCAL_PROJECT_IMAGES[fallbackKey] : '');
    if (!displaySrc && !loading) return null;

    return (
        <div className="studio-media-preview-wrap">
            <div className="studio-media-preview">
                {loading ? (
                    <div className="studio-media-loading">Carregando imagem...</div>
                ) : (
                    <img src={displaySrc} alt="Prévia da capa do projeto" />
                )}
            </div>
            {isFirestoreMediaRef(src) && (
                <span className="studio-media-pill">
                    Salva no Firestore
                    {meta ? ` · ${meta.sizeKB} KB · ${meta.width}×${meta.height}` : ''}
                </span>
            )}
        </div>
    );
}

const EMPTY_PROJECT = {
    id: '',
    title: '',
    resumeTitle: '',
    category: 'Geral',
    description: '',
    resumeDescription: '',
    techs: [],
    link: '',
    demo: '',
    img: '',
    originalImg: '',
    imgKey: '',
    recursiveDemo: false,
    selectedProfileIds: ['dev'],
};

export default function ProjectsEditor({
    content,
    saving,
    onSave,
    autoCreate = false,
    pendingLocalImagesCount = 0,
    mediaMigration = null,
    onMigrateImages,
}) {
    const items = useMemo(() => content.projects || [], [content.projects]);
    const focusProfiles = useMemo(
        () => (content.resumeProfiles || []).filter((p) => p.id !== 'geral'),
        [content.resumeProfiles]
    );

    const availableCategories = useMemo(
        () =>
            Array.from(
                new Set([
                    ...DEFAULT_PROJECT_CATEGORIES,
                    ...(content.customProjectCategories || []),
                    ...items.map((p) => p.category).filter(Boolean),
                ])
            ),
        [content.customProjectCategories, items]
    );

    const filterCategories = useMemo(
        () => ['Todos', ...Array.from(new Set(items.map((p) => p.category).filter(Boolean)))],
        [items]
    );

    const [search, setSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState('Todos');
    const [newCategoryInput, setNewCategoryInput] = useState('');
    const [editingId, setEditingId] = useState(() => (autoCreate ? '__new__' : null));
    const [form, setForm] = useState(EMPTY_PROJECT);
    const [imgBusy, setImgBusy] = useState(false);
    const [imgError, setImgError] = useState('');
    const [imgMeta, setImgMeta] = useState(null);
    const [isDraggingFile, setIsDraggingFile] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [dragIndex, setDragIndex] = useState(null);
    const [dragOverIndex, setDragOverIndex] = useState(null);

    const stagedMediaRef = useRef(null);

    const isFiltered = search.trim() !== '' || activeCategory !== 'Todos';

    const visibleItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter((item) => {
            if (activeCategory !== 'Todos' && item.category !== activeCategory) return false;
            if (!q) return true;
            return (
                item.title.toLowerCase().includes(q) ||
                (item.description || '').toLowerCase().includes(q) ||
                (item.techs || []).some((t) => t.toLowerCase().includes(q))
            );
        });
    }, [items, activeCategory, search]);

    const cleanupStagedMedia = async () => {
        if (stagedMediaRef.current) {
            const toDelete = stagedMediaRef.current;
            stagedMediaRef.current = null;
            await deleteFirestoreMedia(toDelete);
        }
    };

    const handleAddCustomCategory = async () => {
        const label = newCategoryInput.trim();
        if (!label) return;
        await onSave(
            (prev) => ({
                ...prev,
                customProjectCategories: Array.from(
                    new Set([...(prev.customProjectCategories || DEFAULT_PROJECT_CATEGORIES), label])
                ),
            }),
            `Categoria "${label}" adicionada.`
        );
        setForm((prev) => ({ ...prev, category: label }));
        setNewCategoryInput('');
    };

    const startCreate = async () => {
        await cleanupStagedMedia();
        setEditingId('__new__');
        setForm(EMPTY_PROJECT);
        setImgError('');
        setImgMeta(null);
        setConfirmDeleteId(null);
    };

    const startEdit = async (item) => {
        await cleanupStagedMedia();
        setEditingId(item.id);
        setImgError('');
        setImgMeta(null);
        setConfirmDeleteId(null);

        const isPersistedImg =
            typeof item.img === 'string' &&
            (isFirestoreMediaRef(item.img) ||
                item.img.startsWith('http://') ||
                item.img.startsWith('https://') ||
                item.img.startsWith('data:image/'));

        const persistedVal = isPersistedImg ? item.img : '';
        const activeProfiles = focusProfiles
            .filter((p) => (p.projectIds || []).includes(item.id))
            .map((p) => p.id);

        setForm({
            id: item.id,
            title: item.title || '',
            resumeTitle: item.resumeTitle || '',
            category: item.category || 'Geral',
            description: item.description || '',
            resumeDescription: item.resumeDescription || '',
            techs: [...(item.techs || [])],
            link: item.link || '',
            demo: item.demo || '',
            img: persistedVal,
            originalImg: persistedVal,
            imgKey: item.imgKey || (LOCAL_PROJECT_IMAGES[item.id] ? item.id : ''),
            recursiveDemo: Boolean(item.recursiveDemo),
            selectedProfileIds: activeProfiles,
        });
    };

    const cancelEdit = async () => {
        await cleanupStagedMedia();
        setEditingId(null);
        setForm(EMPTY_PROJECT);
        setImgError('');
        setImgMeta(null);
    };

    const processImageFile = async (file) => {
        if (!file) return;
        setImgBusy(true);
        setImgError('');
        try {
            const uploaded = await uploadProjectImageToFirestore(file, {
                label: form.title || file.name,
            });

            if (stagedMediaRef.current && stagedMediaRef.current !== uploaded.mediaRef) {
                deleteFirestoreMedia(stagedMediaRef.current);
            }
            stagedMediaRef.current = uploaded.mediaRef;

            setForm((prev) => ({ ...prev, img: uploaded.mediaRef }));
            setImgMeta({
                sizeKB: uploaded.sizeKB,
                width: uploaded.width,
                height: uploaded.height,
            });
        } catch (err) {
            setImgError(formatFirestoreError(err));
        } finally {
            setImgBusy(false);
        }
    };

    const handleImageUpload = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        await processImageFile(file);
    };

    const handleFileDrop = async (event) => {
        event.preventDefault();
        setIsDraggingFile(false);
        if (imgBusy) return;
        const file = event.dataTransfer.files?.[0];
        await processImageFile(file);
    };

    const handleClearImage = async () => {
        await cleanupStagedMedia();
        setForm((prev) => ({ ...prev, img: '' }));
        setImgMeta(null);
        setImgError('');
    };

    const toggleFormProfile = (profileId) => {
        setForm((prev) => ({
            ...prev,
            selectedProfileIds: prev.selectedProfileIds.includes(profileId)
                ? prev.selectedProfileIds.filter((id) => id !== profileId)
                : [...prev.selectedProfileIds, profileId],
        }));
    };

    const handleQuickToggleFocus = async (projectId, profileId) => {
        await onSave((prev) => ({
            ...prev,
            resumeProfiles: (prev.resumeProfiles || []).map((prof) => {
                if (prof.id !== profileId) return prof;
                const currentIds = prof.projectIds || [];
                const nextIds = currentIds.includes(projectId)
                    ? currentIds.filter((id) => id !== projectId)
                    : [...currentIds, projectId];
                return { ...prof, projectIds: nextIds };
            }),
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        const id = editingId === '__new__' ? slugifyId('proj', form.title) : form.id;
        const nextImgValue = form.img.trim();
        const previousImgValue = form.originalImg;
        const category = form.category.trim() || 'Geral';

        const nextItem = {
            id,
            title: form.title.trim(),
            resumeTitle: form.resumeTitle.trim() || form.title.trim(),
            category,
            description: form.description.trim(),
            resumeDescription: form.resumeDescription.trim() || form.description.trim(),
            techs: form.techs,
            link: form.link.trim() || undefined,
            demo: form.demo.trim() || undefined,
            recursiveDemo: form.recursiveDemo || undefined,
            img: nextImgValue || LOCAL_PROJECT_IMAGES[form.imgKey] || '',
            imgKey: form.imgKey || undefined,
        };

        const res = await onSave((prev) => {
            const nextProjects =
                editingId === '__new__'
                    ? [nextItem, ...(prev.projects || [])]
                    : (prev.projects || []).map((p) => (p.id === id ? nextItem : p));

            const nextCategories = Array.from(
                new Set([
                    ...(prev.customProjectCategories || DEFAULT_PROJECT_CATEGORIES),
                    category,
                ])
            );

            const nextProfiles = (prev.resumeProfiles || []).map((prof) => {
                if (prof.id === 'geral') return prof;
                const shouldInclude = form.selectedProfileIds.includes(prof.id);
                const has = (prof.projectIds || []).includes(id);
                const ids = shouldInclude
                    ? has
                        ? prof.projectIds
                        : [...(prof.projectIds || []), id]
                    : (prof.projectIds || []).filter((pid) => pid !== id);
                return { ...prof, projectIds: ids };
            });

            return {
                ...prev,
                customProjectCategories: nextCategories,
                projects: nextProjects,
                resumeProfiles: nextProfiles,
            };
        });

        if (res?.ok) {
            stagedMediaRef.current = null;
            if (
                previousImgValue &&
                previousImgValue !== nextImgValue &&
                isFirestoreMediaRef(previousImgValue)
            ) {
                deleteFirestoreMedia(previousImgValue);
            }
            setEditingId(null);
            setForm(EMPTY_PROJECT);
            setImgMeta(null);
            setImgError('');
        }
    };

    const handleDelete = async (item) => {
        const res = await onSave((prev) => ({
            ...prev,
            projects: (prev.projects || []).filter((p) => p.id !== item.id),
            resumeProfiles: (prev.resumeProfiles || []).map((prof) => ({
                ...prof,
                projectIds: (prof.projectIds || []).filter((pid) => pid !== item.id),
            })),
        }));

        if (res?.ok && isFirestoreMediaRef(item.img)) {
            deleteFirestoreMedia(item.img);
        }

        setConfirmDeleteId(null);
        if (editingId === item.id) {
            await cancelEdit();
        }
    };

    const handleReorder = async (fromIndex, toIndex) => {
        if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
        const next = [...items];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        await onSave((prev) => ({ ...prev, projects: next }), 'Ordem dos projetos atualizada.');
    };

    return (
        <div className="studio-page">
            <div className="studio-page-head">
                <div>
                    <h2>Projetos</h2>
                    <p>
                        Reordene arrastando ou usando ↑ / ↓, filtre por categoria e alterne em
                        quais focos do currículo cada projeto aparece.
                    </p>
                </div>
                <div className="studio-quick-actions">
                    {pendingLocalImagesCount > 0 && onMigrateImages && (
                        <button
                            type="button"
                            className="studio-btn-secondary"
                            onClick={onMigrateImages}
                            disabled={saving || Boolean(mediaMigration)}
                            title="Enviar todas as capas locais dos projetos para o Firestore"
                        >
                            <UploadIcon size={14} />
                            <span>
                                {mediaMigration
                                    ? `Subindo ${mediaMigration.current}/${mediaMigration.total}...`
                                    : `Subir capas (${pendingLocalImagesCount})`}
                            </span>
                        </button>
                    )}
                    <button type="button" className="studio-btn-primary" onClick={startCreate}>
                        <PlusIcon size={15} />
                        <span>Novo Projeto</span>
                    </button>
                </div>
            </div>

            <div className="studio-toolbar">
                <div className="studio-search-box">
                    <SearchIcon size={14} />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nome, descrição ou tecnologia..."
                        aria-label="Buscar projetos"
                    />
                </div>

                <div className="studio-filter-pills" role="group" aria-label="Filtrar categoria">
                    {filterCategories.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            className={`studio-filter-pill ${activeCategory === cat ? 'active' : ''}`}
                            onClick={() => setActiveCategory(cat)}
                        >
                            {cat}
                        </button>
                    ))}
                </div>
            </div>

            <div className="studio-list">
                {visibleItems.length === 0 ? (
                    <div className="studio-empty">
                        <p>Nenhum projeto encontrado para esse filtro.</p>
                    </div>
                ) : (
                    visibleItems.map((item) => {
                        const realIdx = items.findIndex((p) => p.id === item.id);

                        return (
                            <article
                                key={item.id}
                                className={`studio-row-card studio-project-row ${
                                    dragOverIndex === realIdx ? 'is-drag-over' : ''
                                } ${dragIndex === realIdx ? 'is-dragging' : ''}`}
                                draggable={!isFiltered && !saving}
                                onDragStart={() => setDragIndex(realIdx)}
                                onDragOver={(e) => {
                                    if (isFiltered) return;
                                    e.preventDefault();
                                    setDragOverIndex(realIdx);
                                }}
                                onDragLeave={() => {
                                    if (dragOverIndex === realIdx) setDragOverIndex(null);
                                }}
                                onDrop={() => {
                                    if (!isFiltered) handleReorder(dragIndex, realIdx);
                                    setDragIndex(null);
                                    setDragOverIndex(null);
                                }}
                                onDragEnd={() => {
                                    setDragIndex(null);
                                    setDragOverIndex(null);
                                }}
                            >
                                {!isFiltered && (
                                    <span
                                        className="studio-drag-handle"
                                        title="Arraste para reordenar"
                                        aria-hidden="true"
                                    >
                                        <GripVerticalIcon size={15} />
                                    </span>
                                )}

                                <ProjectThumb src={item.img} title={item.title} />

                                <div className="studio-row-body">
                                    <div className="studio-row-title-line">
                                        <button
                                            type="button"
                                            className="studio-row-title-btn"
                                            onClick={() => startEdit(item)}
                                        >
                                            {item.title}
                                        </button>
                                        <span className="studio-chip">{item.category}</span>
                                        {isFirestoreMediaRef(item.img) && (
                                            <span className="studio-chip is-subtle">
                                                Capa no banco
                                            </span>
                                        )}
                                    </div>
                                    <p className="studio-row-desc">{item.description}</p>
                                    <div className="studio-row-meta-bar">
                                        <div className="studio-inline-tags">
                                            {(item.techs || []).map((tech) => (
                                                <span key={tech} className="studio-mini-tag">
                                                    {tech}
                                                </span>
                                            ))}
                                        </div>

                                        <div
                                            className="studio-focus-toggles"
                                            aria-label="Incluir nas categorias do currículo"
                                        >
                                            {focusProfiles.map((prof) => {
                                                const active = Boolean(
                                                    (prof.projectIds || []).includes(item.id)
                                                );
                                                return (
                                                    <button
                                                        key={prof.id}
                                                        type="button"
                                                        className={`studio-toggle-pill ${active ? 'is-on' : ''}`}
                                                        onClick={() =>
                                                            handleQuickToggleFocus(item.id, prof.id)
                                                        }
                                                        disabled={saving}
                                                        title={`Alternar em /cv/${prof.slug}`}
                                                    >
                                                        /{prof.slug}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>

                                <div className="studio-row-actions">
                                    {!isFiltered && items.length > 1 && (
                                        <div
                                            className="studio-reorder-pair"
                                            role="group"
                                            aria-label={`Reordenar ${item.title}`}
                                        >
                                            <button
                                                type="button"
                                                className="studio-icon-btn studio-reorder-btn"
                                                disabled={saving || realIdx === 0}
                                                onClick={() => handleReorder(realIdx, realIdx - 1)}
                                                title="Mover para cima"
                                                aria-label={`Mover ${item.title} para cima`}
                                            >
                                                ↑
                                            </button>
                                            <button
                                                type="button"
                                                className="studio-icon-btn studio-reorder-btn"
                                                disabled={saving || realIdx === items.length - 1}
                                                onClick={() => handleReorder(realIdx, realIdx + 1)}
                                                title="Mover para baixo"
                                                aria-label={`Mover ${item.title} para baixo`}
                                            >
                                                ↓
                                            </button>
                                        </div>
                                    )}
                                    {item.demo && (
                                        <a
                                            href={item.demo}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="studio-icon-btn"
                                            title="Abrir demo"
                                            aria-label={`Abrir demo de ${item.title}`}
                                        >
                                            <ExternalLinkIcon size={14} />
                                        </a>
                                    )}
                                    <button
                                        type="button"
                                        className="studio-icon-btn"
                                        onClick={() => startEdit(item)}
                                        title="Editar"
                                        aria-label={`Editar ${item.title}`}
                                    >
                                        <EditIcon size={14} />
                                    </button>
                                    {confirmDeleteId === item.id ? (
                                        <div className="studio-confirm-pair">
                                            <button
                                                type="button"
                                                className="studio-btn-danger-xs"
                                                disabled={saving}
                                                onClick={() => handleDelete(item)}
                                            >
                                                Apagar
                                            </button>
                                            <button
                                                type="button"
                                                className="studio-btn-ghost-xs"
                                                onClick={() => setConfirmDeleteId(null)}
                                            >
                                                Não
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            className="studio-icon-btn is-danger"
                                            onClick={() => setConfirmDeleteId(item.id)}
                                            title="Apagar"
                                            aria-label={`Apagar ${item.title}`}
                                        >
                                            <TrashIcon size={14} />
                                        </button>
                                    )}
                                </div>
                            </article>
                        );
                    })
                )}
            </div>

            <AdminDrawer
                isOpen={Boolean(editingId)}
                title={
                    editingId === '__new__' ? 'Novo projeto' : `Editar: ${form.title || 'Projeto'}`
                }
                subtitle="Salvo no Firestore (capa dedicada em portfolio_media)."
                onClose={cancelEdit}
                formId="studio-project-form"
                submitLabel="Salvar projeto"
                saving={saving}
                submitDisabled={imgBusy}
            >
                <form id="studio-project-form" className="studio-drawer-form" onSubmit={handleSubmit}>
                    <div className="studio-field">
                        <label htmlFor="proj-title">Título no Portfólio</label>
                        <input
                            id="proj-title"
                            type="text"
                            required
                            placeholder="Ex: Job Finder"
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        />
                    </div>

                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="proj-resume-title">Título no Currículo PDF</label>
                            <input
                                id="proj-resume-title"
                                type="text"
                                placeholder="Opcional (usa o título acima)"
                                value={form.resumeTitle}
                                onChange={(e) =>
                                    setForm((f) => ({ ...f, resumeTitle: e.target.value }))
                                }
                            />
                        </div>
                        <div className="studio-field">
                            <label htmlFor="proj-cat">Categoria</label>
                            <select
                                id="proj-cat"
                                value={form.category}
                                onChange={(e) =>
                                    setForm((f) => ({ ...f, category: e.target.value }))
                                }
                            >
                                {availableCategories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="studio-inline-row">
                        <div className="studio-field studio-field-grow">
                            <label htmlFor="proj-new-cat">Cadastrar nova categoria de projeto</label>
                            <input
                                id="proj-new-cat"
                                type="text"
                                placeholder="Ex: IA / Agentes, Cloud, ERP..."
                                value={newCategoryInput}
                                onChange={(e) => setNewCategoryInput(e.target.value)}
                            />
                        </div>
                        <button
                            type="button"
                            className="studio-btn-secondary"
                            disabled={!newCategoryInput.trim() || saving}
                            onClick={handleAddCustomCategory}
                        >
                            + Adicionar
                        </button>
                    </div>

                    <div className="studio-field">
                        <label htmlFor="proj-techs">Tecnologias (Enter ou vírgula)</label>
                        <TagInput
                            id="proj-techs"
                            values={form.techs}
                            onChange={(nextTechs) => setForm((f) => ({ ...f, techs: nextTechs }))}
                            placeholder="React, Node.js, PostgreSQL..."
                        />
                    </div>

                    <div className="studio-field">
                        <label htmlFor="proj-desc">Descrição no Portfólio</label>
                        <textarea
                            id="proj-desc"
                            rows={3}
                            required
                            value={form.description}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, description: e.target.value }))
                            }
                        />
                    </div>

                    <div className="studio-field">
                        <label htmlFor="proj-resume-desc">Descrição curta no PDF (opcional)</label>
                        <textarea
                            id="proj-resume-desc"
                            rows={2}
                            placeholder="Deixe em branco para usar a descrição acima"
                            value={form.resumeDescription}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, resumeDescription: e.target.value }))
                            }
                        />
                    </div>

                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="proj-link">Repositório GitHub</label>
                            <input
                                id="proj-link"
                                type="url"
                                placeholder="https://github.com/..."
                                value={form.link}
                                onChange={(e) => setForm((f) => ({ ...f, link: e.target.value }))}
                            />
                        </div>
                        <div className="studio-field">
                            <label htmlFor="proj-demo">URL da Demo</label>
                            <input
                                id="proj-demo"
                                type="url"
                                placeholder="https://..."
                                value={form.demo}
                                onChange={(e) => setForm((f) => ({ ...f, demo: e.target.value }))}
                            />
                        </div>
                    </div>

                    <div className="studio-field">
                        <label htmlFor="proj-img-url">Capa do Projeto</label>
                        <div
                            className={`studio-dropzone ${isDraggingFile ? 'is-dragging' : ''} ${imgBusy ? 'is-busy' : ''}`}
                            onDragOver={(e) => {
                                e.preventDefault();
                                setIsDraggingFile(true);
                            }}
                            onDragLeave={() => setIsDraggingFile(false)}
                            onDrop={handleFileDrop}
                        >
                            <label className="studio-btn-secondary studio-file-btn">
                                <UploadIcon size={14} />
                                <span>
                                    {imgBusy
                                        ? 'Otimizando e enviando...'
                                        : 'Subir imagem (WebP HD)'}
                                </span>
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageUpload}
                                    disabled={imgBusy}
                                    hidden
                                />
                            </label>
                            <span className="studio-dropzone-hint">
                                ou arraste PNG, JPG ou WebP aqui
                            </span>
                        </div>

                        <div className="studio-url-row">
                            <input
                                id="proj-img-url"
                                type="text"
                                placeholder="Ou cole uma URL externa (https://...)"
                                value={form.img}
                                onChange={(e) => {
                                    setForm((f) => ({ ...f, img: e.target.value }));
                                    setImgMeta(null);
                                }}
                                disabled={imgBusy}
                            />
                            {form.img && (
                                <button
                                    type="button"
                                    className="studio-btn-ghost-xs"
                                    onClick={handleClearImage}
                                    disabled={imgBusy}
                                >
                                    {form.imgKey ? 'Restaurar padrão' : 'Remover'}
                                </button>
                            )}
                        </div>

                        {imgError && <p className="studio-field-error">{imgError}</p>}

                        <ProjectFormPreview
                            src={form.img.trim()}
                            fallbackKey={form.imgKey}
                            meta={imgMeta}
                        />
                    </div>

                    <div className="studio-field">
                        <span className="studio-label-muted">
                            Incluir nas categorias do currículo (/cv sempre inclui todos)
                        </span>
                        <div className="studio-check-group">
                            {focusProfiles.map((prof) => (
                                <label key={prof.id} className="studio-checkbox">
                                    <input
                                        type="checkbox"
                                        checked={form.selectedProfileIds.includes(prof.id)}
                                        onChange={() => toggleFormProfile(prof.id)}
                                    />
                                    <span>{prof.label}</span>
                                </label>
                            ))}
                        </div>
                    </div>
                </form>
            </AdminDrawer>
        </div>
    );
}

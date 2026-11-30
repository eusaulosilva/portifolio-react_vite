import { useMemo, useState } from 'react';
import { buildCourseMeta } from '../../../services/portfolioStore';
import {
    EditIcon,
    ExternalLinkIcon,
    GripVerticalIcon,
    PlusIcon,
    SearchIcon,
    TrashIcon,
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

const EMPTY_COURSE = {
    id: '',
    title: '',
    provider: '',
    statusType: 'concluido',
    workload: '',
    startDate: '',
    expectedEndDate: '',
    progress: '',
    completionDate: '',
    certificateUrl: '',
    tags: [],
    selectedProfileIds: ['dev'],
};

export function CoursesEditor({ content, saving, onSave, autoCreate = false }) {
    const items = useMemo(() => content.courses || [], [content.courses]);
    const focusProfiles = useMemo(
        () => (content.resumeProfiles || []).filter((p) => p.id !== 'geral'),
        [content.resumeProfiles]
    );

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('todos');
    const [editingId, setEditingId] = useState(() => (autoCreate ? '__new__' : null));
    const [form, setForm] = useState(EMPTY_COURSE);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [dragIndex, setDragIndex] = useState(null);
    const [dragOverIndex, setDragOverIndex] = useState(null);

    const isFiltered = search.trim() !== '' || statusFilter !== 'todos';

    const visibleItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter((item) => {
            if (statusFilter !== 'todos' && item.statusType !== statusFilter) return false;
            if (!q) return true;
            return (
                item.title.toLowerCase().includes(q) ||
                (item.provider || '').toLowerCase().includes(q) ||
                (item.tags || []).some((t) => t.toLowerCase().includes(q))
            );
        });
    }, [items, search, statusFilter]);

    const startCreate = () => {
        setEditingId('__new__');
        setForm(EMPTY_COURSE);
        setConfirmDeleteId(null);
    };

    const startEdit = (item) => {
        setEditingId(item.id);
        setConfirmDeleteId(null);
        const activeProfiles = focusProfiles
            .filter((p) => (p.courseIds || []).includes(item.id))
            .map((p) => p.id);

        setForm({
            id: item.id,
            title: item.title || '',
            provider: item.provider || '',
            statusType: item.statusType || (item.inProgress ? 'em_andamento' : 'concluido'),
            workload: item.workload || '',
            startDate: item.startDate || '',
            expectedEndDate: item.expectedEndDate || '',
            progress: item.progress || '',
            completionDate: item.completionDate || '',
            certificateUrl: item.certificateUrl || '',
            tags: [...(item.tags || [])],
            selectedProfileIds: activeProfiles,
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm(EMPTY_COURSE);
    };

    const toggleFormProfile = (profileId) => {
        setForm((prev) => ({
            ...prev,
            selectedProfileIds: prev.selectedProfileIds.includes(profileId)
                ? prev.selectedProfileIds.filter((id) => id !== profileId)
                : [...prev.selectedProfileIds, profileId],
        }));
    };

    const handleQuickToggleFocus = async (courseId, profileId) => {
        await onSave((prev) => ({
            ...prev,
            resumeProfiles: (prev.resumeProfiles || []).map((prof) => {
                if (prof.id !== profileId) return prof;
                const currentIds = prof.courseIds || [];
                const nextIds = currentIds.includes(courseId)
                    ? currentIds.filter((id) => id !== courseId)
                    : [...currentIds, courseId];
                return { ...prof, courseIds: nextIds };
            }),
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        const id = editingId === '__new__' ? slugifyId('curso', form.title) : form.id;
        const isInProgress = form.statusType === 'em_andamento';

        const draftCourse = {
            id,
            title: form.title.trim(),
            provider: form.provider.trim(),
            statusType: form.statusType,
            inProgress: isInProgress,
            workload: form.workload.trim(),
            startDate: isInProgress ? form.startDate.trim() : '',
            expectedEndDate: isInProgress ? form.expectedEndDate.trim() : '',
            progress: isInProgress ? form.progress.trim() : '',
            completionDate: !isInProgress ? form.completionDate.trim() : '',
            certificateUrl: !isInProgress ? form.certificateUrl.trim() : '',
            status: isInProgress
                ? 'Em andamento'
                : form.completionDate.trim()
                  ? `Concluído em ${form.completionDate.trim()}`
                  : 'Concluído',
            tags: form.tags.map((t) => t.toLowerCase()),
        };

        const meta = buildCourseMeta(draftCourse);
        const nextItem = {
            ...draftCourse,
            meta,
            text: `${draftCourse.title} - ${meta}.`,
        };

        const res = await onSave((prev) => {
            const nextCourses =
                editingId === '__new__'
                    ? [nextItem, ...(prev.courses || [])]
                    : (prev.courses || []).map((c) => (c.id === id ? nextItem : c));

            const nextProfiles = (prev.resumeProfiles || []).map((prof) => {
                if (prof.id === 'geral') return prof;
                const shouldInclude = form.selectedProfileIds.includes(prof.id);
                const has = (prof.courseIds || []).includes(id);
                const ids = shouldInclude
                    ? has
                        ? prof.courseIds
                        : [...(prof.courseIds || []), id]
                    : (prof.courseIds || []).filter((cid) => cid !== id);
                return { ...prof, courseIds: ids };
            });

            return {
                ...prev,
                courses: nextCourses,
                resumeProfiles: nextProfiles,
            };
        });

        if (res?.ok) cancelEdit();
    };

    const handleDelete = async (id) => {
        await onSave((prev) => ({
            ...prev,
            courses: (prev.courses || []).filter((item) => item.id !== id),
            resumeProfiles: (prev.resumeProfiles || []).map((prof) => ({
                ...prof,
                courseIds: (prof.courseIds || []).filter((cid) => cid !== id),
            })),
        }));
        setConfirmDeleteId(null);
        if (editingId === id) cancelEdit();
    };

    const handleReorder = async (fromIndex, toIndex) => {
        if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
        const next = [...items];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        await onSave((prev) => ({ ...prev, courses: next }), 'Ordem dos cursos atualizada.');
    };

    const liveMetaPreview = buildCourseMeta({
        ...form,
        inProgress: form.statusType === 'em_andamento',
    });

    return (
        <div className="studio-page">
            <div className="studio-page-head">
                <div>
                    <h2>Cursos Especializados</h2>
                    <p>
                        Cadastre cursos <strong>Em andamento</strong> ou <strong>Concluídos</strong>{' '}
                        com campos específicos e escolha em quais categorias do currículo eles
                        entram.
                    </p>
                </div>
                <button type="button" className="studio-btn-primary" onClick={startCreate}>
                    <PlusIcon size={15} />
                    <span>Novo Curso</span>
                </button>
            </div>

            <div className="studio-toolbar">
                <div className="studio-search-box">
                    <SearchIcon size={14} />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar curso, instituição ou tag..."
                        aria-label="Buscar cursos"
                    />
                </div>

                <div className="studio-filter-pills" role="group" aria-label="Filtrar por status">
                    {[
                        { id: 'todos', label: 'Todos' },
                        { id: 'em_andamento', label: 'Em andamento' },
                        { id: 'concluido', label: 'Concluídos' },
                    ].map((opt) => (
                        <button
                            key={opt.id}
                            type="button"
                            className={`studio-filter-pill ${statusFilter === opt.id ? 'active' : ''}`}
                            onClick={() => setStatusFilter(opt.id)}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="studio-list">
                {visibleItems.length === 0 ? (
                    <div className="studio-empty">
                        <p>Nenhum curso encontrado para esse filtro.</p>
                    </div>
                ) : (
                    visibleItems.map((item) => {
                        const realIdx = items.findIndex((c) => c.id === item.id);
                        const isInProgress = item.statusType === 'em_andamento';

                        return (
                            <article
                                key={item.id}
                                className={`studio-row-card ${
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
                                    <span className="studio-drag-handle" aria-hidden="true">
                                        <GripVerticalIcon size={15} />
                                    </span>
                                )}

                                <div className="studio-row-body">
                                    <div className="studio-row-title-line">
                                        <button
                                            type="button"
                                            className="studio-row-title-btn"
                                            onClick={() => startEdit(item)}
                                        >
                                            {item.title}
                                        </button>
                                        <span
                                            className={`studio-chip ${isInProgress ? 'is-accent' : 'is-success'}`}
                                        >
                                            {isInProgress ? 'Em andamento' : 'Concluído'}
                                        </span>
                                        {!isInProgress && item.certificateUrl && (
                                            <a
                                                href={item.certificateUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="studio-cert-badge"
                                            >
                                                <span>Certificado</span>
                                                <ExternalLinkIcon size={11} />
                                            </a>
                                        )}
                                    </div>

                                    <p className="studio-row-sub">{item.meta}</p>

                                    <div className="studio-focus-toggles">
                                        {focusProfiles.map((prof) => {
                                            const active = Boolean(
                                                (prof.courseIds || []).includes(item.id)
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
                                    <button
                                        type="button"
                                        className="studio-icon-btn"
                                        onClick={() => startEdit(item)}
                                        title="Editar"
                                    >
                                        <EditIcon size={14} />
                                    </button>
                                    {confirmDeleteId === item.id ? (
                                        <div className="studio-confirm-pair">
                                            <button
                                                type="button"
                                                className="studio-btn-danger-xs"
                                                disabled={saving}
                                                onClick={() => handleDelete(item.id)}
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
                title={editingId === '__new__' ? 'Novo curso' : 'Editar curso'}
                subtitle="Os campos mudam automaticamente conforme o status selecionado."
                onClose={cancelEdit}
                formId="studio-course-form"
                submitLabel="Salvar curso"
                saving={saving}
            >
                <form id="studio-course-form" className="studio-drawer-form" onSubmit={handleSubmit}>
                    <div className="studio-field">
                        <label htmlFor="course-title">Nome do curso</label>
                        <input
                            id="course-title"
                            type="text"
                            required
                            placeholder="Ex: React do Zero à Maestria"
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        />
                    </div>

                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="course-provider">Instituição / Plataforma</label>
                            <input
                                id="course-provider"
                                type="text"
                                required
                                placeholder="Udemy, Alura, Coursera..."
                                value={form.provider}
                                onChange={(e) =>
                                    setForm((f) => ({ ...f, provider: e.target.value }))
                                }
                            />
                        </div>

                        <div className="studio-field">
                            <label htmlFor="course-status-select">Status do curso</label>
                            <select
                                id="course-status-select"
                                value={form.statusType}
                                onChange={(e) =>
                                    setForm((f) => ({ ...f, statusType: e.target.value }))
                                }
                            >
                                <option value="em_andamento">Em andamento</option>
                                <option value="concluido">Concluído</option>
                            </select>
                        </div>
                    </div>

                    {form.statusType === 'em_andamento' ? (
                        <div className="studio-conditional-box">
                            <span className="studio-conditional-label">
                                Detalhes do curso em andamento
                            </span>
                            <div className="studio-field-row">
                                <div className="studio-field">
                                    <label htmlFor="course-start">Data de início</label>
                                    <input
                                        id="course-start"
                                        type="text"
                                        placeholder="Ex: 01/2026"
                                        value={form.startDate}
                                        onChange={(e) =>
                                            setForm((f) => ({ ...f, startDate: e.target.value }))
                                        }
                                    />
                                </div>
                                <div className="studio-field">
                                    <label htmlFor="course-expected">Previsão de conclusão</label>
                                    <input
                                        id="course-expected"
                                        type="text"
                                        placeholder="Ex: 08/2026"
                                        value={form.expectedEndDate}
                                        onChange={(e) =>
                                            setForm((f) => ({
                                                ...f,
                                                expectedEndDate: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                            </div>
                            <div className="studio-field-row">
                                <div className="studio-field">
                                    <label htmlFor="course-progress">Progresso atual</label>
                                    <input
                                        id="course-progress"
                                        type="text"
                                        placeholder="Ex: 65% ou Módulo 8/12"
                                        value={form.progress}
                                        onChange={(e) =>
                                            setForm((f) => ({ ...f, progress: e.target.value }))
                                        }
                                    />
                                </div>
                                <div className="studio-field">
                                    <label htmlFor="course-workload-ip">
                                        Carga horária (opcional)
                                    </label>
                                    <input
                                        id="course-workload-ip"
                                        type="text"
                                        placeholder="Ex: 32h"
                                        value={form.workload}
                                        onChange={(e) =>
                                            setForm((f) => ({ ...f, workload: e.target.value }))
                                        }
                                    />
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="studio-conditional-box">
                            <span className="studio-conditional-label">
                                Detalhes do curso concluído
                            </span>
                            <div className="studio-field-row">
                                <div className="studio-field">
                                    <label htmlFor="course-completion">Data de conclusão</label>
                                    <input
                                        id="course-completion"
                                        type="text"
                                        placeholder="Ex: 02/2026"
                                        value={form.completionDate}
                                        onChange={(e) =>
                                            setForm((f) => ({
                                                ...f,
                                                completionDate: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                                <div className="studio-field">
                                    <label htmlFor="course-workload">Carga horária</label>
                                    <input
                                        id="course-workload"
                                        type="text"
                                        placeholder="Ex: 24,5h"
                                        value={form.workload}
                                        onChange={(e) =>
                                            setForm((f) => ({ ...f, workload: e.target.value }))
                                        }
                                    />
                                </div>
                            </div>
                            <div className="studio-field">
                                <label htmlFor="course-cert">
                                    Link do certificado (opcional)
                                </label>
                                <input
                                    id="course-cert"
                                    type="url"
                                    placeholder="https://udemy.com/certificate/..."
                                    value={form.certificateUrl}
                                    onChange={(e) =>
                                        setForm((f) => ({ ...f, certificateUrl: e.target.value }))
                                    }
                                />
                            </div>
                        </div>
                    )}

                    {liveMetaPreview && (
                        <div className="studio-preview-strip">
                            <span>Exibição no currículo:</span>
                            <strong>{liveMetaPreview}</strong>
                        </div>
                    )}

                    <div className="studio-field">
                        <label htmlFor="course-tags">Tags (Enter ou vírgula)</label>
                        <TagInput
                            id="course-tags"
                            values={form.tags}
                            onChange={(nextTags) => setForm((f) => ({ ...f, tags: nextTags }))}
                            placeholder="dados, frontend, automacao..."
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

const EMPTY_INFO = { id: '', label: '', value: '' };

export function AdditionalInfoEditor({ content, saving, onSave, autoCreate = false }) {
    const items = content.additionalInfo || [];
    const [editingId, setEditingId] = useState(() => (autoCreate ? '__new__' : null));
    const [form, setForm] = useState(EMPTY_INFO);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [dragIndex, setDragIndex] = useState(null);
    const [dragOverIndex, setDragOverIndex] = useState(null);

    const startCreate = () => {
        setEditingId('__new__');
        setForm(EMPTY_INFO);
        setConfirmDeleteId(null);
    };

    const startEdit = (item) => {
        setEditingId(item.id);
        setConfirmDeleteId(null);
        setForm({
            id: item.id,
            label: item.label || '',
            value: item.value || '',
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm(EMPTY_INFO);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        const nextItem = {
            id: editingId === '__new__' ? slugifyId('info', form.label) : form.id,
            label: form.label.trim(),
            value: form.value.trim(),
        };

        const res = await onSave((prev) => ({
            ...prev,
            additionalInfo:
                editingId === '__new__'
                    ? [...(prev.additionalInfo || []), nextItem]
                    : (prev.additionalInfo || []).map((item) =>
                          item.id === nextItem.id ? nextItem : item
                      ),
        }));

        if (res?.ok) cancelEdit();
    };

    const handleDelete = async (id) => {
        await onSave((prev) => ({
            ...prev,
            additionalInfo: (prev.additionalInfo || []).filter((item) => item.id !== id),
        }));
        setConfirmDeleteId(null);
        if (editingId === id) cancelEdit();
    };

    const handleReorder = async (fromIndex, toIndex) => {
        if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
        const next = [...items];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        await onSave((prev) => ({ ...prev, additionalInfo: next }), 'Ordem atualizada.');
    };

    return (
        <div className="studio-page">
            <div className="studio-page-head">
                <div>
                    <h2>Informações Adicionais</h2>
                    <p>Idiomas, trabalho voluntário, monitorias e destaques complementares.</p>
                </div>
                <button type="button" className="studio-btn-primary" onClick={startCreate}>
                    <PlusIcon size={15} />
                    <span>Nova Informação</span>
                </button>
            </div>

            <div className="studio-list">
                {items.map((item, idx) => (
                    <article
                        key={item.id}
                        className={`studio-row-card ${dragOverIndex === idx ? 'is-drag-over' : ''} ${
                            dragIndex === idx ? 'is-dragging' : ''
                        }`}
                        draggable={!saving}
                        onDragStart={() => setDragIndex(idx)}
                        onDragOver={(e) => {
                            e.preventDefault();
                            setDragOverIndex(idx);
                        }}
                        onDragLeave={() => {
                            if (dragOverIndex === idx) setDragOverIndex(null);
                        }}
                        onDrop={() => {
                            handleReorder(dragIndex, idx);
                            setDragIndex(null);
                            setDragOverIndex(null);
                        }}
                        onDragEnd={() => {
                            setDragIndex(null);
                            setDragOverIndex(null);
                        }}
                    >
                        <span className="studio-drag-handle" aria-hidden="true">
                            <GripVerticalIcon size={15} />
                        </span>

                        <div className="studio-row-body">
                            <button
                                type="button"
                                className="studio-row-title-btn"
                                onClick={() => startEdit(item)}
                            >
                                {item.label}
                            </button>
                            <p className="studio-row-desc">{item.value}</p>
                        </div>

                        <div className="studio-row-actions">
                            {items.length > 1 && (
                                <div
                                    className="studio-reorder-pair"
                                    role="group"
                                    aria-label={`Reordenar ${item.label}`}
                                >
                                    <button
                                        type="button"
                                        className="studio-icon-btn studio-reorder-btn"
                                        disabled={saving || idx === 0}
                                        onClick={() => handleReorder(idx, idx - 1)}
                                        title="Mover para cima"
                                        aria-label={`Mover ${item.label} para cima`}
                                    >
                                        ↑
                                    </button>
                                    <button
                                        type="button"
                                        className="studio-icon-btn studio-reorder-btn"
                                        disabled={saving || idx === items.length - 1}
                                        onClick={() => handleReorder(idx, idx + 1)}
                                        title="Mover para baixo"
                                        aria-label={`Mover ${item.label} para baixo`}
                                    >
                                        ↓
                                    </button>
                                </div>
                            )}
                            <button
                                type="button"
                                className="studio-icon-btn"
                                onClick={() => startEdit(item)}
                                title="Editar"
                            >
                                <EditIcon size={14} />
                            </button>
                            {confirmDeleteId === item.id ? (
                                <div className="studio-confirm-pair">
                                    <button
                                        type="button"
                                        className="studio-btn-danger-xs"
                                        disabled={saving}
                                        onClick={() => handleDelete(item.id)}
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
                                >
                                    <TrashIcon size={14} />
                                </button>
                            )}
                        </div>
                    </article>
                ))}
            </div>

            <AdminDrawer
                isOpen={Boolean(editingId)}
                title={editingId === '__new__' ? 'Nova informação' : 'Editar informação'}
                subtitle="Exibida no site e no bloco inferior do currículo PDF."
                onClose={cancelEdit}
                formId="studio-info-form"
                submitLabel="Salvar"
                saving={saving}
            >
                <form id="studio-info-form" className="studio-drawer-form" onSubmit={handleSubmit}>
                    <div className="studio-field">
                        <label htmlFor="info-label">Rótulo</label>
                        <input
                            id="info-label"
                            type="text"
                            required
                            placeholder="Ex: Idiomas, Voluntariado, Monitoria"
                            value={form.label}
                            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                        />
                    </div>
                    <div className="studio-field">
                        <label htmlFor="info-value">Descrição</label>
                        <textarea
                            id="info-value"
                            rows={3}
                            required
                            value={form.value}
                            onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
                        />
                    </div>
                </form>
            </AdminDrawer>
        </div>
    );
}

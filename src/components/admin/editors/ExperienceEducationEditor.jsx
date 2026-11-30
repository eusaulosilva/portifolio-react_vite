import { useState } from 'react';
import { EditIcon, GripVerticalIcon, PlusIcon, TrashIcon } from '../../ui/Icons';
import AdminDrawer from '../AdminDrawer';

function slugifyId(prefix, text) {
    const clean = (text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 28);
    return `${clean || prefix}-${Date.now().toString(36).slice(-4)}`;
}

function linesToArray(text) {
    return (text || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
}

const EMPTY_EXP = {
    id: '',
    title: '',
    institution: '',
    date: '',
    current: false,
    highlightsText: '',
    devHighlightsText: '',
    dadosHighlightsText: '',
};

export function ExperienceEditor({ content, saving, onSave, autoCreate = false }) {
    const items = content.experiences || [];
    const [editingId, setEditingId] = useState(() => (autoCreate ? '__new__' : null));
    const [form, setForm] = useState(EMPTY_EXP);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [dragIndex, setDragIndex] = useState(null);
    const [dragOverIndex, setDragOverIndex] = useState(null);

    const startCreate = () => {
        setEditingId('__new__');
        setForm(EMPTY_EXP);
        setConfirmDeleteId(null);
    };

    const startEdit = (item) => {
        setEditingId(item.id);
        setConfirmDeleteId(null);
        setForm({
            id: item.id,
            title: item.title || '',
            institution: item.institution || '',
            date: item.date || '',
            current: Boolean(item.current),
            highlightsText: (item.highlights || []).join('\n'),
            devHighlightsText: (item.highlightsByProfile?.dev || []).join('\n'),
            dadosHighlightsText: (item.highlightsByProfile?.dados || []).join('\n'),
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm(EMPTY_EXP);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        const baseHighlights = linesToArray(form.highlightsText);
        const devHighlights = linesToArray(form.devHighlightsText);
        const dadosHighlights = linesToArray(form.dadosHighlightsText);

        const nextItem = {
            id: editingId === '__new__' ? slugifyId('exp', form.title) : form.id,
            title: form.title.trim(),
            institution: form.institution.trim(),
            date: form.date.trim(),
            current: Boolean(form.current),
            highlights: baseHighlights,
            highlightsByProfile: {
                geral: baseHighlights,
                dev: devHighlights.length > 0 ? devHighlights : baseHighlights,
                dados: dadosHighlights.length > 0 ? dadosHighlights : baseHighlights,
            },
        };

        const res = await onSave((prev) => ({
            ...prev,
            experiences:
                editingId === '__new__'
                    ? [nextItem, ...(prev.experiences || [])]
                    : (prev.experiences || []).map((item) =>
                          item.id === nextItem.id ? nextItem : item
                      ),
        }));

        if (res?.ok) cancelEdit();
    };

    const handleDelete = async (id) => {
        await onSave((prev) => ({
            ...prev,
            experiences: (prev.experiences || []).filter((item) => item.id !== id),
        }));
        setConfirmDeleteId(null);
        if (editingId === id) cancelEdit();
    };

    const handleReorder = async (fromIndex, toIndex) => {
        if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
        const next = [...items];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        await onSave((prev) => ({ ...prev, experiences: next }), 'Ordem das experiências salva.');
    };

    return (
        <div className="studio-page">
            <div className="studio-page-head">
                <div>
                    <h2>Experiências Profissionais</h2>
                    <p>
                        Arraste para reordenar ou clique em qualquer experiência para editar seus
                        tópicos (padrão, Dev e Dados).
                    </p>
                </div>
                <button type="button" className="studio-btn-primary" onClick={startCreate}>
                    <PlusIcon size={15} />
                    <span>Nova Experiência</span>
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
                            <div className="studio-row-title-line">
                                <button
                                    type="button"
                                    className="studio-row-title-btn"
                                    onClick={() => startEdit(item)}
                                >
                                    {item.title}
                                </button>
                                <span className={`studio-chip ${item.current ? 'is-accent' : ''}`}>
                                    {item.date}
                                </span>
                            </div>
                            <p className="studio-row-sub">{item.institution}</p>
                            <ul className="studio-row-bullets">
                                {(item.highlights || []).map((bullet, bIdx) => (
                                    <li key={`${item.id}-b-${bIdx}`}>{bullet}</li>
                                ))}
                            </ul>
                        </div>

                        <div className="studio-row-actions">
                            {items.length > 1 && (
                                <div
                                    className="studio-reorder-pair"
                                    role="group"
                                    aria-label={`Reordenar ${item.title}`}
                                >
                                    <button
                                        type="button"
                                        className="studio-icon-btn studio-reorder-btn"
                                        disabled={saving || idx === 0}
                                        onClick={() => handleReorder(idx, idx - 1)}
                                        title="Mover para cima"
                                        aria-label={`Mover ${item.title} para cima`}
                                    >
                                        ↑
                                    </button>
                                    <button
                                        type="button"
                                        className="studio-icon-btn studio-reorder-btn"
                                        disabled={saving || idx === items.length - 1}
                                        onClick={() => handleReorder(idx, idx + 1)}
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
                                    aria-label={`Apagar ${item.title}`}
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
                title={editingId === '__new__' ? 'Nova experiência' : 'Editar experiência'}
                subtitle="Exibida na timeline do portfólio e em todas as versões do currículo."
                onClose={cancelEdit}
                formId="studio-exp-form"
                submitLabel="Salvar experiência"
                saving={saving}
            >
                <form id="studio-exp-form" className="studio-drawer-form" onSubmit={handleSubmit}>
                    <div className="studio-field">
                        <label htmlFor="exp-title">Cargo</label>
                        <input
                            id="exp-title"
                            type="text"
                            required
                            placeholder="Ex: Desenvolvedor Full Stack"
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        />
                    </div>

                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="exp-inst">Empresa / Instituição</label>
                            <input
                                id="exp-inst"
                                type="text"
                                required
                                value={form.institution}
                                onChange={(e) =>
                                    setForm((f) => ({ ...f, institution: e.target.value }))
                                }
                            />
                        </div>
                        <div className="studio-field">
                            <label htmlFor="exp-date">Período</label>
                            <input
                                id="exp-date"
                                type="text"
                                required
                                placeholder="Ex: Abr 2026 - Atual"
                                value={form.date}
                                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                            />
                        </div>
                    </div>

                    <label className="studio-checkbox">
                        <input
                            type="checkbox"
                            checked={form.current}
                            onChange={(e) => setForm((f) => ({ ...f, current: e.target.checked }))}
                        />
                        <span>Cargo atual</span>
                    </label>

                    <div className="studio-field">
                        <label htmlFor="exp-bullets">
                            Tópicos padrão (1 por linha — Site e /cv)
                        </label>
                        <textarea
                            id="exp-bullets"
                            rows={4}
                            required
                            value={form.highlightsText}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, highlightsText: e.target.value }))
                            }
                        />
                    </div>

                    <div className="studio-field">
                        <label htmlFor="exp-bullets-dev">
                            Tópicos para foco /cv/dev (opcional)
                        </label>
                        <textarea
                            id="exp-bullets-dev"
                            rows={3}
                            placeholder="Deixe vazio para usar os tópicos padrão"
                            value={form.devHighlightsText}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, devHighlightsText: e.target.value }))
                            }
                        />
                    </div>

                    <div className="studio-field">
                        <label htmlFor="exp-bullets-dados">
                            Tópicos para foco /cv/dados (opcional)
                        </label>
                        <textarea
                            id="exp-bullets-dados"
                            rows={3}
                            placeholder="Deixe vazio para usar os tópicos padrão"
                            value={form.dadosHighlightsText}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, dadosHighlightsText: e.target.value }))
                            }
                        />
                    </div>
                </form>
            </AdminDrawer>
        </div>
    );
}

const EMPTY_EDU = {
    id: '',
    title: '',
    institution: '',
    date: '',
    current: false,
    description: '',
};

export function EducationEditor({ content, saving, onSave, autoCreate = false }) {
    const items = content.education || [];
    const [editingId, setEditingId] = useState(() => (autoCreate ? '__new__' : null));
    const [form, setForm] = useState(EMPTY_EDU);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [dragIndex, setDragIndex] = useState(null);
    const [dragOverIndex, setDragOverIndex] = useState(null);

    const startCreate = () => {
        setEditingId('__new__');
        setForm(EMPTY_EDU);
        setConfirmDeleteId(null);
    };

    const startEdit = (item) => {
        setEditingId(item.id);
        setConfirmDeleteId(null);
        setForm({
            id: item.id,
            title: item.title || '',
            institution: item.institution || '',
            date: item.date || '',
            current: Boolean(item.current),
            description: item.description || '',
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm(EMPTY_EDU);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        const nextItem = {
            id: editingId === '__new__' ? slugifyId('edu', form.title) : form.id,
            title: form.title.trim(),
            institution: form.institution.trim(),
            date: form.date.trim(),
            current: Boolean(form.current),
            description: form.description.trim(),
        };

        const res = await onSave((prev) => ({
            ...prev,
            education:
                editingId === '__new__'
                    ? [nextItem, ...(prev.education || [])]
                    : (prev.education || []).map((item) =>
                          item.id === nextItem.id ? nextItem : item
                      ),
        }));

        if (res?.ok) cancelEdit();
    };

    const handleDelete = async (id) => {
        await onSave((prev) => ({
            ...prev,
            education: (prev.education || []).filter((item) => item.id !== id),
        }));
        setConfirmDeleteId(null);
        if (editingId === id) cancelEdit();
    };

    const handleReorder = async (fromIndex, toIndex) => {
        if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
        const next = [...items];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        await onSave((prev) => ({ ...prev, education: next }), 'Ordem da formação atualizada.');
    };

    return (
        <div className="studio-page">
            <div className="studio-page-head">
                <div>
                    <h2>Formação Acadêmica</h2>
                    <p>Graduações, especializações e pós-graduações exibidas no site e PDF.</p>
                </div>
                <button type="button" className="studio-btn-primary" onClick={startCreate}>
                    <PlusIcon size={15} />
                    <span>Nova Formação</span>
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
                            <div className="studio-row-title-line">
                                <button
                                    type="button"
                                    className="studio-row-title-btn"
                                    onClick={() => startEdit(item)}
                                >
                                    {item.title}
                                </button>
                                <span className={`studio-chip ${item.current ? 'is-accent' : ''}`}>
                                    {item.date}
                                </span>
                            </div>
                            <p className="studio-row-sub">{item.institution}</p>
                            {item.description && (
                                <p className="studio-row-desc">{item.description}</p>
                            )}
                        </div>

                        <div className="studio-row-actions">
                            {items.length > 1 && (
                                <div
                                    className="studio-reorder-pair"
                                    role="group"
                                    aria-label={`Reordenar ${item.title}`}
                                >
                                    <button
                                        type="button"
                                        className="studio-icon-btn studio-reorder-btn"
                                        disabled={saving || idx === 0}
                                        onClick={() => handleReorder(idx, idx - 1)}
                                        title="Mover para cima"
                                        aria-label={`Mover ${item.title} para cima`}
                                    >
                                        ↑
                                    </button>
                                    <button
                                        type="button"
                                        className="studio-icon-btn studio-reorder-btn"
                                        disabled={saving || idx === items.length - 1}
                                        onClick={() => handleReorder(idx, idx + 1)}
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
                ))}
            </div>

            <AdminDrawer
                isOpen={Boolean(editingId)}
                title={editingId === '__new__' ? 'Nova formação' : 'Editar formação'}
                subtitle="Atualiza a timeline do portfólio e o currículo PDF."
                onClose={cancelEdit}
                formId="studio-edu-form"
                submitLabel="Salvar formação"
                saving={saving}
            >
                <form id="studio-edu-form" className="studio-drawer-form" onSubmit={handleSubmit}>
                    <div className="studio-field">
                        <label htmlFor="edu-title">Curso / Título</label>
                        <input
                            id="edu-title"
                            type="text"
                            required
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        />
                    </div>
                    <div className="studio-field">
                        <label htmlFor="edu-inst">Instituição</label>
                        <input
                            id="edu-inst"
                            type="text"
                            required
                            value={form.institution}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, institution: e.target.value }))
                            }
                        />
                    </div>
                    <div className="studio-field">
                        <label htmlFor="edu-date">Conclusão / Período</label>
                        <input
                            id="edu-date"
                            type="text"
                            required
                            placeholder="Ex: Conclusão em Jun 2027"
                            value={form.date}
                            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                        />
                    </div>
                    <label className="studio-checkbox">
                        <input
                            type="checkbox"
                            checked={form.current}
                            onChange={(e) => setForm((f) => ({ ...f, current: e.target.checked }))}
                        />
                        <span>Em andamento</span>
                    </label>
                    <div className="studio-field">
                        <label htmlFor="edu-desc">Descrição (site)</label>
                        <textarea
                            id="edu-desc"
                            rows={3}
                            value={form.description}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, description: e.target.value }))
                            }
                        />
                    </div>
                </form>
            </AdminDrawer>
        </div>
    );
}

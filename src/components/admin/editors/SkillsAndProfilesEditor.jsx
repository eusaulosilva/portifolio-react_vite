import { useMemo, useState } from 'react';
import { SkillItem } from '../../ui';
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

const CUSTOM_ICONS = [
    { value: 'powerbi', label: 'Power BI (SVG próprio)' },
    { value: 'streamlit', label: 'Streamlit (SVG próprio)' },
    { value: 'excel', label: 'Excel & VBA (SVG próprio)' },
    { value: 'api', label: 'APIs RESTful (SVG próprio)' },
];

const EMPTY_SKILL = {
    originalName: '',
    name: '',
    category: 'Desenvolvimento',
    icon: 'react',
    customIcon: false,
};

function slugifyProfile(text) {
    return (text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 22);
}

export function SkillsEditor({ content, saving, onSave, autoCreate = false }) {
    const skills = useMemo(() => content.skills || [], [content.skills]);
    const categories = useMemo(
        () =>
            content.skillCategories || [
                'Desenvolvimento',
                'Backend & Outras',
                'Dados & Ferramentas',
            ],
        [content.skillCategories]
    );
    const filterCategories = useMemo(() => ['Todas', ...categories], [categories]);

    const [search, setSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState('Todas');
    const [editingKey, setEditingKey] = useState(() => (autoCreate ? '__new__' : null));
    const [form, setForm] = useState(EMPTY_SKILL);
    const [confirmDeleteName, setConfirmDeleteName] = useState(null);
    const [dragIndex, setDragIndex] = useState(null);
    const [dragOverIndex, setDragOverIndex] = useState(null);

    const isFiltered = search.trim() !== '' || activeCategory !== 'Todas';

    const visibleSkills = useMemo(() => {
        const q = search.trim().toLowerCase();
        return skills.filter((s) => {
            if (activeCategory !== 'Todas' && s.category !== activeCategory) return false;
            if (!q) return true;
            return (
                s.name.toLowerCase().includes(q) ||
                (s.category || '').toLowerCase().includes(q) ||
                (s.icon || '').toLowerCase().includes(q)
            );
        });
    }, [skills, activeCategory, search]);

    const startCreate = (defaultCat) => {
        setEditingKey('__new__');
        setConfirmDeleteName(null);
        setForm({
            ...EMPTY_SKILL,
            category:
                defaultCat ||
                (activeCategory !== 'Todas' ? activeCategory : categories[0]) ||
                'Desenvolvimento',
        });
    };

    const startEdit = (skill) => {
        setEditingKey(skill.name);
        setConfirmDeleteName(null);
        setForm({
            originalName: skill.name,
            name: skill.name,
            category: skill.category,
            icon: skill.icon || '',
            customIcon: Boolean(skill.customIcon),
        });
    };

    const cancelEdit = () => {
        setEditingKey(null);
        setForm(EMPTY_SKILL);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        const trimmedName = form.name.trim();
        const trimmedCategory = form.category.trim() || 'Desenvolvimento';
        if (!trimmedName) return;

        const nextSkill = {
            name: trimmedName,
            icon: form.icon.trim().toLowerCase() || trimmedName.toLowerCase(),
            category: trimmedCategory,
            customIcon: Boolean(form.customIcon),
        };

        const res = await onSave((prev) => {
            const prevSkills = prev.skills || [];
            const existsSameName = prevSkills.some(
                (s) => s.name.toLowerCase() === trimmedName.toLowerCase()
            );
            const nextSkills =
                editingKey === '__new__'
                    ? existsSameName
                        ? prevSkills.map((s) =>
                              s.name.toLowerCase() === trimmedName.toLowerCase() ? nextSkill : s
                          )
                        : [...prevSkills, nextSkill]
                    : prevSkills.map((s) => (s.name === form.originalName ? nextSkill : s));

            const nextCats = Array.from(
                new Set([...(prev.skillCategories || []), trimmedCategory])
            );

            return {
                ...prev,
                skillCategories: nextCats,
                skills: nextSkills,
            };
        });

        if (res?.ok) cancelEdit();
    };

    const handleDelete = async (name) => {
        await onSave((prev) => ({
            ...prev,
            skills: (prev.skills || []).filter((s) => s.name !== name),
        }));
        setConfirmDeleteName(null);
        if (editingKey === name) cancelEdit();
    };

    const handleReorder = async (fromIndex, toIndex) => {
        if (fromIndex === null || toIndex === null || fromIndex === toIndex) return;
        const next = [...skills];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        await onSave((prev) => ({ ...prev, skills: next }), 'Ordem das skills atualizada.');
    };

    return (
        <div className="studio-page">
            <div className="studio-page-head">
                <div>
                    <h2>Skills &amp; Competências Técnicas</h2>
                    <p>
                        Organizadas por categoria no site e sincronizadas automaticamente no
                        currículo geral (<code>/cv</code>).
                    </p>
                </div>
                <button type="button" className="studio-btn-primary" onClick={() => startCreate()}>
                    <PlusIcon size={15} />
                    <span>Nova Skill</span>
                </button>
            </div>

            <div className="studio-toolbar">
                <div className="studio-search-box">
                    <SearchIcon size={14} />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar tecnologia ou categoria..."
                        aria-label="Buscar tecnologias"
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
                {visibleSkills.length === 0 ? (
                    <div className="studio-empty">
                        <p>Nenhuma skill encontrada para esse filtro.</p>
                    </div>
                ) : (
                    visibleSkills.map((skill) => {
                        const realIdx = skills.findIndex((s) => s.name === skill.name);
                        return (
                            <article
                                key={skill.name}
                                className={`studio-row-card studio-skill-row ${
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

                                <div className="studio-skill-icon-box" aria-hidden="true">
                                    <SkillItem
                                        name={skill.name}
                                        icon={skill.icon}
                                        customIcon={skill.customIcon}
                                    />
                                </div>

                                <div className="studio-row-body">
                                    <div className="studio-row-title-line">
                                        <button
                                            type="button"
                                            className="studio-row-title-btn"
                                            onClick={() => startEdit(skill)}
                                        >
                                            {skill.name}
                                        </button>
                                        <span className="studio-chip">{skill.category}</span>
                                    </div>
                                    <p className="studio-row-sub">
                                        Ícone: <code>{skill.icon}</code>
                                        {skill.customIcon ? ' · SVG interno' : ' · skillicons.dev'}
                                    </p>
                                </div>

                                <div className="studio-row-actions">
                                    {!isFiltered && skills.length > 1 && (
                                        <div
                                            className="studio-reorder-pair"
                                            role="group"
                                            aria-label={`Reordenar ${skill.name}`}
                                        >
                                            <button
                                                type="button"
                                                className="studio-icon-btn studio-reorder-btn"
                                                disabled={saving || realIdx === 0}
                                                onClick={() => handleReorder(realIdx, realIdx - 1)}
                                                title="Mover para cima"
                                                aria-label={`Mover ${skill.name} para cima`}
                                            >
                                                ↑
                                            </button>
                                            <button
                                                type="button"
                                                className="studio-icon-btn studio-reorder-btn"
                                                disabled={saving || realIdx === skills.length - 1}
                                                onClick={() => handleReorder(realIdx, realIdx + 1)}
                                                title="Mover para baixo"
                                                aria-label={`Mover ${skill.name} para baixo`}
                                            >
                                                ↓
                                            </button>
                                        </div>
                                    )}
                                    <button
                                        type="button"
                                        className="studio-icon-btn"
                                        onClick={() => startEdit(skill)}
                                        title={`Editar ${skill.name}`}
                                        aria-label={`Editar ${skill.name}`}
                                    >
                                        <EditIcon size={14} />
                                    </button>
                                    {confirmDeleteName === skill.name ? (
                                        <div className="studio-confirm-pair">
                                            <button
                                                type="button"
                                                className="studio-btn-danger-xs"
                                                disabled={saving}
                                                onClick={() => handleDelete(skill.name)}
                                            >
                                                Apagar
                                            </button>
                                            <button
                                                type="button"
                                                className="studio-btn-ghost-xs"
                                                onClick={() => setConfirmDeleteName(null)}
                                            >
                                                Não
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            className="studio-icon-btn is-danger"
                                            onClick={() => setConfirmDeleteName(skill.name)}
                                            title={`Apagar ${skill.name}`}
                                            aria-label={`Apagar ${skill.name}`}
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
                isOpen={Boolean(editingKey)}
                title={editingKey === '__new__' ? 'Nova skill' : `Editar: ${form.name}`}
                subtitle="Usa ícones do skillicons.dev ou ícones SVG próprios."
                onClose={cancelEdit}
                formId="studio-skill-form"
                submitLabel="Salvar skill"
                saving={saving}
            >
                <form id="studio-skill-form" className="studio-drawer-form" onSubmit={handleSubmit}>
                    <div className="studio-field">
                        <label htmlFor="skill-name">Nome exibido</label>
                        <input
                            id="skill-name"
                            type="text"
                            required
                            placeholder="Ex: Docker, Next.js, AWS"
                            value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        />
                    </div>

                    <div className="studio-field">
                        <label htmlFor="skill-cat">Categoria (escolha ou crie uma nova)</label>
                        <input
                            id="skill-cat"
                            type="text"
                            list="studio-skill-categories"
                            required
                            value={form.category}
                            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                        />
                        <datalist id="studio-skill-categories">
                            {categories.map((cat) => (
                                <option key={cat} value={cat} />
                            ))}
                        </datalist>
                    </div>

                    <label className="studio-checkbox">
                        <input
                            type="checkbox"
                            checked={form.customIcon}
                            onChange={(e) =>
                                setForm((f) => ({
                                    ...f,
                                    customIcon: e.target.checked,
                                    icon: e.target.checked ? 'powerbi' : 'react',
                                }))
                            }
                        />
                        <span>Usar ícone SVG interno do site</span>
                    </label>

                    <div className="studio-field">
                        {form.customIcon ? (
                            <>
                                <label htmlFor="skill-custom-icon">Ícone interno</label>
                                <select
                                    id="skill-custom-icon"
                                    value={form.icon}
                                    onChange={(e) =>
                                        setForm((f) => ({ ...f, icon: e.target.value }))
                                    }
                                >
                                    {CUSTOM_ICONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </>
                        ) : (
                            <>
                                <label htmlFor="skill-icon">
                                    Slug do ícone (skillicons.dev — ex: react, docker, aws)
                                </label>
                                <input
                                    id="skill-icon"
                                    type="text"
                                    required
                                    placeholder="Ex: docker"
                                    value={form.icon}
                                    onChange={(e) =>
                                        setForm((f) => ({ ...f, icon: e.target.value }))
                                    }
                                />
                            </>
                        )}
                    </div>

                    <div className="studio-field">
                        <span className="studio-label-muted">Prévia ao vivo</span>
                        <div className="studio-skill-preview">
                            <SkillItem
                                key={`${form.icon}-${form.customIcon}`}
                                name={form.name || 'Exemplo'}
                                icon={form.icon || 'code'}
                                customIcon={form.customIcon}
                            />
                        </div>
                    </div>
                </form>
            </AdminDrawer>
        </div>
    );
}

const EMPTY_PROFILE_FORM = {
    id: '',
    label: '',
    slug: '',
    role: '',
    summaryHint: '',
    projectsHeading: 'Projetos em Destaque',
    projectIds: [],
    courseIds: [],
    skillGroups: [
        { label: 'Principais', items: [] },
        { label: 'Ferramentas & Apoio', items: [] },
    ],
};

export function ResumeProfilesEditor({ content, saving, onSave, autoCreate = false }) {
    const profiles = content.resumeProfiles || [];
    const projects = content.projects || [];
    const courses = content.courses || [];

    const [editingId, setEditingId] = useState(() => (autoCreate ? '__new__' : null));
    const [form, setForm] = useState(EMPTY_PROFILE_FORM);
    const [slugTouched, setSlugTouched] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);

    const startCreate = () => {
        setEditingId('__new__');
        setSlugTouched(false);
        setConfirmDeleteId(null);
        setForm({
            ...EMPTY_PROFILE_FORM,
            projectIds: projects.slice(0, 3).map((p) => p.id),
            courseIds: courses.slice(0, 2).map((c) => c.id),
            skillGroups: [
                { label: 'Competências Principais', items: [] },
                { label: 'Ferramentas & Tecnologias', items: [] },
            ],
        });
    };

    const startEdit = (prof) => {
        setEditingId(prof.id);
        setSlugTouched(true);
        setConfirmDeleteId(null);
        setForm({
            id: prof.id,
            label: prof.label || '',
            slug: prof.slug || prof.id,
            role: prof.role || '',
            summaryHint: prof.summaryHint || '',
            projectsHeading: prof.projectsHeading || 'Projetos em Destaque',
            projectIds: [...(prof.projectIds || [])],
            courseIds: [...(prof.courseIds || [])],
            skillGroups: (prof.skillGroups || []).map((g) => ({
                label: g.label || '',
                items: [...(g.items || [])],
            })),
        });
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm(EMPTY_PROFILE_FORM);
    };

    const updateGroup = (idx, field, value) => {
        setForm((prev) => ({
            ...prev,
            skillGroups: prev.skillGroups.map((g, i) =>
                i === idx ? { ...g, [field]: value } : g
            ),
        }));
    };

    const addGroup = () => {
        setForm((prev) => ({
            ...prev,
            skillGroups: [...prev.skillGroups, { label: '', items: [] }],
        }));
    };

    const removeGroup = (idx) => {
        setForm((prev) => ({
            ...prev,
            skillGroups: prev.skillGroups.filter((_, i) => i !== idx),
        }));
    };

    const toggleListId = (field, itemId) => {
        setForm((prev) => ({
            ...prev,
            [field]: prev[field].includes(itemId)
                ? prev[field].filter((id) => id !== itemId)
                : [...prev[field], itemId],
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        const isCreating = editingId === '__new__';
        const isGeral = form.id === 'geral';

        const cleanSlug = isGeral
            ? 'geral'
            : slugifyProfile(form.slug || form.label) || `cat${Date.now().toString(36).slice(-4)}`;
        const id = isCreating ? cleanSlug : form.id;

        const cleanGroups = form.skillGroups
            .map((g) => ({
                label: g.label.trim(),
                items: (g.items || []).filter(Boolean),
            }))
            .filter((g) => g.label && g.items.length > 0);

        const nextProfile = {
            id,
            slug: cleanSlug,
            label: form.label.trim(),
            role: form.role.trim(),
            summaryHint: form.summaryHint.trim(),
            projectsHeading: form.projectsHeading.trim() || 'Projetos em Destaque',
            sectionOrder: ['experience', 'education', 'skills', 'projects', 'bottom'],
            projectIds: form.projectIds,
            courseIds: form.courseIds,
            skillGroups: cleanGroups,
        };

        const res = await onSave(
            (prev) => {
                const list = prev.resumeProfiles || [];
                const exists = list.some((p) => p.id === id);
                return {
                    ...prev,
                    resumeProfiles:
                        isCreating && !exists
                            ? [...list, nextProfile]
                            : list.map((p) => (p.id === id ? { ...p, ...nextProfile } : p)),
                };
            },
            isCreating
                ? `Categoria "${nextProfile.label}" criada em /cv/${cleanSlug}.`
                : 'Categoria atualizada.'
        );

        if (res?.ok) cancelEdit();
    };

    const handleDelete = async (id) => {
        if (id === 'geral') return;
        await onSave(
            (prev) => ({
                ...prev,
                resumeProfiles: (prev.resumeProfiles || []).filter((p) => p.id !== id),
            }),
            'Categoria removida.'
        );
        setConfirmDeleteId(null);
        if (editingId === id) cancelEdit();
    };

    const isEditingGeral = form.id === 'geral';

    return (
        <div className="studio-page">
            <div className="studio-page-head">
                <div>
                    <h2>Categorias &amp; Focos do Currículo ({profiles.length})</h2>
                    <p>
                        Focos essenciais ativos com rotas diretas em{' '}
                        <code>/cv/&lt;categoria&gt;</code>. Crie novas categorias manualmente quando
                        precisar.
                    </p>
                </div>
                <button type="button" className="studio-btn-primary" onClick={startCreate}>
                    <PlusIcon size={15} />
                    <span>Nova Categoria</span>
                </button>
            </div>

            <div className="studio-list">
                {profiles.map((prof) => {
                    const isGeral = prof.id === 'geral';
                    const routePath = isGeral ? '/cv' : `/cv/${prof.slug}`;

                    return (
                        <article key={prof.id} className="studio-row-card">
                            <div className="studio-row-body">
                                <div className="studio-row-title-line">
                                    <button
                                        type="button"
                                        className="studio-row-title-btn"
                                        onClick={() => startEdit(prof)}
                                    >
                                        {prof.label}
                                    </button>
                                    <code>{routePath}</code>
                                    {isGeral && (
                                        <span className="studio-chip is-accent">Completo</span>
                                    )}
                                </div>
                                <p className="studio-row-sub">{prof.role}</p>
                                {prof.summaryHint && (
                                    <p className="studio-row-desc">{prof.summaryHint}</p>
                                )}
                                <div className="studio-inline-tags">
                                    <span className="studio-mini-tag">
                                        {prof.projectIds?.length || 0} projetos
                                    </span>
                                    <span className="studio-mini-tag">
                                        {prof.courseIds?.length || 0} cursos
                                    </span>
                                    <span className="studio-mini-tag">
                                        {prof.skillGroups?.length || 0} grupos de skills
                                    </span>
                                </div>
                            </div>

                            <div className="studio-row-actions">
                                <a
                                    href={routePath}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="studio-icon-btn"
                                    title={`Abrir ${routePath}`}
                                    aria-label={`Abrir ${routePath}`}
                                >
                                    <ExternalLinkIcon size={14} />
                                </a>
                                <button
                                    type="button"
                                    className="studio-icon-btn"
                                    onClick={() => startEdit(prof)}
                                    title="Editar categoria"
                                >
                                    <EditIcon size={14} />
                                </button>
                                {!isGeral &&
                                    (confirmDeleteId === prof.id ? (
                                        <div className="studio-confirm-pair">
                                            <button
                                                type="button"
                                                className="studio-btn-danger-xs"
                                                disabled={saving}
                                                onClick={() => handleDelete(prof.id)}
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
                                            onClick={() => setConfirmDeleteId(prof.id)}
                                            title="Apagar categoria"
                                        >
                                            <TrashIcon size={14} />
                                        </button>
                                    ))}
                            </div>
                        </article>
                    );
                })}
            </div>

            <AdminDrawer
                isOpen={Boolean(editingId)}
                title={
                    editingId === '__new__'
                        ? 'Nova categoria de currículo'
                        : `Editar categoria: ${form.label}`
                }
                subtitle={
                    isEditingGeral
                        ? 'O foco Geral (/cv) sincroniza automaticamente todos os itens do site.'
                        : `Rota pública: /cv/${slugifyProfile(form.slug || form.label) || 'categoria'}`
                }
                onClose={cancelEdit}
                formId="studio-profile-cat-form"
                submitLabel="Salvar categoria"
                saving={saving}
            >
                <form
                    id="studio-profile-cat-form"
                    className="studio-drawer-form"
                    onSubmit={handleSubmit}
                >
                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="cat-label">Nome da categoria</label>
                            <input
                                id="cat-label"
                                type="text"
                                required
                                placeholder="Ex: Front-end, Automação, TI"
                                value={form.label}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setForm((f) => ({
                                        ...f,
                                        label: val,
                                        slug:
                                            editingId === '__new__' && !slugTouched
                                                ? slugifyProfile(val)
                                                : f.slug,
                                    }));
                                }}
                            />
                        </div>

                        <div className="studio-field">
                            <label htmlFor="cat-slug">Slug da URL (/cv/...)</label>
                            <input
                                id="cat-slug"
                                type="text"
                                required
                                disabled={isEditingGeral}
                                placeholder="Ex: automacao"
                                value={form.slug}
                                onChange={(e) => {
                                    setSlugTouched(true);
                                    setForm((f) => ({
                                        ...f,
                                        slug: slugifyProfile(e.target.value),
                                    }));
                                }}
                            />
                        </div>
                    </div>

                    <div className="studio-field">
                        <label htmlFor="cat-role">Cargo exibido no topo do currículo</label>
                        <input
                            id="cat-role"
                            type="text"
                            required
                            placeholder="Ex: Especialista em Automação de Processos"
                            value={form.role}
                            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                        />
                    </div>

                    <div className="studio-field">
                        <label htmlFor="cat-hint">Descrição curta (no montador /cv/criar)</label>
                        <input
                            id="cat-hint"
                            type="text"
                            value={form.summaryHint}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, summaryHint: e.target.value }))
                            }
                        />
                    </div>

                    {isEditingGeral ? (
                        <p className="studio-note">
                            A categoria <strong>Geral (/cv)</strong> herda automaticamente todas as
                            skills, projetos e cursos cadastrados no painel.
                        </p>
                    ) : (
                        <>
                            <div className="studio-field">
                                <div className="studio-panel-head">
                                    <span className="studio-label-muted">
                                        Grupos de competências técnicas
                                    </span>
                                    <button
                                        type="button"
                                        className="studio-btn-ghost-xs"
                                        onClick={addGroup}
                                    >
                                        + Grupo
                                    </button>
                                </div>
                                <div className="studio-stack-sm">
                                    {form.skillGroups.map((group, idx) => (
                                        <div key={`grp-${idx}`} className="studio-subbox">
                                            <div className="studio-inline-row">
                                                <div className="studio-field studio-field-grow">
                                                    <label htmlFor={`cg-lbl-${idx}`}>
                                                        Nome do grupo
                                                    </label>
                                                    <input
                                                        id={`cg-lbl-${idx}`}
                                                        type="text"
                                                        placeholder="Ex: BI & Dados"
                                                        value={group.label}
                                                        onChange={(e) =>
                                                            updateGroup(
                                                                idx,
                                                                'label',
                                                                e.target.value
                                                            )
                                                        }
                                                    />
                                                </div>
                                                {form.skillGroups.length > 1 && (
                                                    <button
                                                        type="button"
                                                        className="studio-icon-btn is-danger"
                                                        onClick={() => removeGroup(idx)}
                                                        title="Remover grupo"
                                                    >
                                                        <TrashIcon size={14} />
                                                    </button>
                                                )}
                                            </div>
                                            <div className="studio-field">
                                                <label htmlFor={`cg-items-${idx}`}>
                                                    Tecnologias (Enter ou vírgula)
                                                </label>
                                                <TagInput
                                                    id={`cg-items-${idx}`}
                                                    values={group.items || []}
                                                    onChange={(nextItems) =>
                                                        updateGroup(idx, 'items', nextItems)
                                                    }
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="studio-field">
                                <span className="studio-label-muted">
                                    Projetos pré-selecionados ({form.projectIds.length})
                                </span>
                                <div className="studio-check-group">
                                    {projects.map((p) => (
                                        <label key={p.id} className="studio-checkbox">
                                            <input
                                                type="checkbox"
                                                checked={form.projectIds.includes(p.id)}
                                                onChange={() => toggleListId('projectIds', p.id)}
                                            />
                                            <span>{p.title}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div className="studio-field">
                                <span className="studio-label-muted">
                                    Cursos pré-selecionados ({form.courseIds.length})
                                </span>
                                <div className="studio-check-group">
                                    {courses.map((c) => (
                                        <label key={c.id} className="studio-checkbox">
                                            <input
                                                type="checkbox"
                                                checked={form.courseIds.includes(c.id)}
                                                onChange={() => toggleListId('courseIds', c.id)}
                                            />
                                            <span>
                                                {c.title.replace(/\s*\([^)]*\)/g, '').trim()}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}
                </form>
            </AdminDrawer>
        </div>
    );
}

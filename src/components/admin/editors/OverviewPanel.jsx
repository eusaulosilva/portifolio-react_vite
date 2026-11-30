import { useState } from 'react';
import {
    BookOpenIcon,
    BriefcaseIcon,
    CheckIcon,
    CodeIcon,
    CopyIcon,
    DocumentIcon,
    DownloadIcon,
    ExternalLinkIcon,
    FolderIcon,
    PlusIcon,
    RefreshIcon,
    UploadIcon,
} from '../../ui/Icons';

function formatSyncTime(isoString) {
    if (!isoString) return 'Ainda não sincronizado';
    try {
        const date = new Date(isoString);
        return new Intl.DateTimeFormat('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        }).format(date);
    } catch {
        return 'Sincronizado';
    }
}

export default function OverviewPanel({
    content,
    remoteStatus,
    pendingLocalImagesCount = 0,
    mediaMigration = null,
    onMigrateImages,
    onNavigate,
    onQuickCreate,
    onOpenBuilder,
    onRefresh,
    onExportJson,
    onImportJson,
}) {
    const [copiedSlug, setCopiedSlug] = useState(null);

    const origin =
        typeof window !== 'undefined' && window.location.origin
            ? window.location.origin
            : (content.profile.siteUrl || '').replace(/\/$/, '');

    const cvRoutes = (content.resumeProfiles || []).map((prof) => {
        const path = prof.id === 'geral' ? '/cv' : `/cv/${prof.slug}`;
        return {
            id: prof.id,
            label: prof.label,
            role: prof.role,
            path,
            fullUrl: `${origin}${path}`,
            projectsCount: prof.projectIds?.length || 0,
            coursesCount: prof.courseIds?.length || 0,
        };
    });

    const handleCopy = async (route) => {
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(route.fullUrl);
            }
            setCopiedSlug(route.id);
            setTimeout(() => setCopiedSlug(null), 1800);
        } catch {
            setCopiedSlug(null);
        }
    };

    const metrics = [
        {
            id: 'projects',
            label: 'Projetos',
            value: content.projects.length,
            sub: `${content.projectCategories.length - 1} categorias`,
            icon: FolderIcon,
        },
        {
            id: 'experiences',
            label: 'Experiências',
            value: content.experiences.length,
            sub: `${content.education.length} formações`,
            icon: BriefcaseIcon,
        },
        {
            id: 'courses',
            label: 'Cursos',
            value: content.courses.length,
            sub: `${content.courses.filter((c) => c.inProgress).length} em andamento`,
            icon: BookOpenIcon,
        },
        {
            id: 'skills',
            label: 'Skills',
            value: content.skills.length,
            sub: `${content.skillCategories.length} grupos`,
            icon: CodeIcon,
        },
    ];

    return (
        <div className="studio-page">
            <div className="studio-page-head">
                <div>
                    <h2>Visão Geral</h2>
                    <p>Resumo do conteúdo publicado no site e atalhos para edição rápida.</p>
                </div>
                <div className="studio-quick-actions">
                    <button
                        type="button"
                        className="studio-btn-secondary"
                        onClick={() => onQuickCreate('projects')}
                    >
                        <PlusIcon size={14} />
                        <span>Projeto</span>
                    </button>
                    <button
                        type="button"
                        className="studio-btn-secondary"
                        onClick={() => onQuickCreate('experiences')}
                    >
                        <PlusIcon size={14} />
                        <span>Experiência</span>
                    </button>
                    <button
                        type="button"
                        className="studio-btn-secondary"
                        onClick={() => onQuickCreate('courses')}
                    >
                        <PlusIcon size={14} />
                        <span>Curso</span>
                    </button>
                    <button
                        type="button"
                        className="studio-btn-secondary"
                        onClick={() => onQuickCreate('profiles')}
                    >
                        <PlusIcon size={14} />
                        <span>Categoria</span>
                    </button>
                    <button
                        type="button"
                        className="studio-btn-primary"
                        onClick={onOpenBuilder}
                    >
                        <DocumentIcon size={14} />
                        <span>Montar CV</span>
                    </button>
                </div>
            </div>

            <div className="studio-metrics-grid">
                {metrics.map((metric) => {
                    const IconComp = metric.icon;
                    return (
                        <button
                            key={metric.id}
                            type="button"
                            className="studio-metric-card"
                            onClick={() => onNavigate(metric.id)}
                        >
                            <div className="studio-metric-top">
                                <span className="studio-metric-label">{metric.label}</span>
                                <span className="studio-metric-icon">
                                    <IconComp size={15} />
                                </span>
                            </div>
                            <strong className="studio-metric-value">{metric.value}</strong>
                            <span className="studio-metric-sub">{metric.sub}</span>
                        </button>
                    );
                })}
            </div>

            <div className="studio-overview-grid">
                <section className="studio-panel">
                    <div className="studio-panel-head">
                        <div>
                            <h3>Links Diretos do Currículo</h3>
                            <p>Rotas públicas sem editor prontas para enviar a recrutadores.</p>
                        </div>
                        <button
                            type="button"
                            className="studio-btn-ghost"
                            onClick={() => onNavigate('profiles')}
                        >
                            Editar focos
                        </button>
                    </div>

                    <div className="studio-route-list">
                        {cvRoutes.map((route) => (
                            <div key={route.id} className="studio-route-row">
                                <div className="studio-route-info">
                                    <div className="studio-route-title-line">
                                        <code>{route.path}</code>
                                        <span className="studio-muted-dot">·</span>
                                        <span>{route.role}</span>
                                    </div>
                                    <span className="studio-route-meta">
                                        {route.projectsCount} projetos · {route.coursesCount} cursos
                                    </span>
                                </div>

                                <div className="studio-route-actions">
                                    <button
                                        type="button"
                                        className={`studio-btn-subtle ${copiedSlug === route.id ? 'is-success' : ''}`}
                                        onClick={() => handleCopy(route)}
                                    >
                                        {copiedSlug === route.id ? (
                                            <CheckIcon size={13} />
                                        ) : (
                                            <CopyIcon size={13} />
                                        )}
                                        <span>{copiedSlug === route.id ? 'Copiado' : 'Copiar'}</span>
                                    </button>
                                    <a
                                        href={route.path}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="studio-icon-btn"
                                        title={`Abrir ${route.path}`}
                                        aria-label={`Abrir ${route.path}`}
                                    >
                                        <ExternalLinkIcon size={14} />
                                    </a>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="studio-panel">
                    <div className="studio-panel-head">
                        <div>
                            <h3>Banco de Dados &amp; Backup</h3>
                            <p>Sincronização em nuvem via Firebase Firestore.</p>
                        </div>
                    </div>

                    <dl className="studio-kv-list">
                        <div>
                            <dt>Status</dt>
                            <dd>
                                <span
                                    className={`studio-status-pill ${remoteStatus.existsInCloud ? 'is-online' : 'is-pending'}`}
                                >
                                    <span className="studio-status-dot" />
                                    {remoteStatus.existsInCloud
                                        ? 'Conectado ao Firestore'
                                        : 'Aguardando 1º envio'}
                                </span>
                            </dd>
                        </div>
                        <div>
                            <dt>Última atualização</dt>
                            <dd>{formatSyncTime(remoteStatus.lastSyncedAt || content.updatedAt)}</dd>
                        </div>
                        <div>
                            <dt>Coleções</dt>
                            <dd>
                                <code>portfolio/content</code> · <code>portfolio_media</code>
                            </dd>
                        </div>
                        <div>
                            <dt>Capas no banco</dt>
                            <dd>
                                <span
                                    className={`studio-status-pill ${pendingLocalImagesCount === 0 ? 'is-online' : 'is-pending'}`}
                                >
                                    <span className="studio-status-dot" />
                                    {Math.max(
                                        0,
                                        content.projects.length - pendingLocalImagesCount
                                    )}
                                    /{content.projects.length} salvas no Firestore
                                </span>
                            </dd>
                        </div>
                    </dl>

                    <div className="studio-panel-actions">
                        {pendingLocalImagesCount > 0 && onMigrateImages && (
                            <button
                                type="button"
                                className="studio-btn-primary"
                                onClick={onMigrateImages}
                                disabled={remoteStatus.saving || Boolean(mediaMigration)}
                            >
                                <UploadIcon size={14} />
                                <span>
                                    {mediaMigration
                                        ? `Enviando ${mediaMigration.current}/${mediaMigration.total}...`
                                        : `Subir imagens (${pendingLocalImagesCount})`}
                                </span>
                            </button>
                        )}
                        <button
                            type="button"
                            className="studio-btn-secondary"
                            onClick={onRefresh}
                            disabled={remoteStatus.loading}
                        >
                            <RefreshIcon size={14} />
                            <span>Recarregar</span>
                        </button>
                        <button
                            type="button"
                            className="studio-btn-secondary"
                            onClick={onExportJson}
                        >
                            <DownloadIcon size={14} />
                            <span>Exportar JSON</span>
                        </button>
                        <label className="studio-btn-secondary studio-file-btn">
                            <UploadIcon size={14} />
                            <span>Importar JSON</span>
                            <input
                                type="file"
                                accept="application/json"
                                onChange={onImportJson}
                                hidden
                            />
                        </label>
                    </div>
                </section>
            </div>
        </div>
    );
}

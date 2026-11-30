import { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/admin.css';
import { usePortfolioData } from '../../context/PortfolioDataContext';
import { isFirestoreMediaRef } from '../../services/mediaStore';
import { LOCAL_PROJECT_IMAGES } from '../../services/portfolioStore';
import {
    AwardIcon,
    BookOpenIcon,
    BriefcaseIcon,
    CheckIcon,
    CodeIcon,
    DocumentIcon,
    ExternalLinkIcon,
    FolderIcon,
    GraduationCapIcon,
    LayoutGridIcon,
    LogoutIcon,
    SlidersIcon,
    UploadIcon,
    UserIcon,
} from '../ui/Icons';
import { AdditionalInfoEditor, CoursesEditor } from './editors/CoursesAndInfoEditor';
import { EducationEditor, ExperienceEditor } from './editors/ExperienceEducationEditor';
import OverviewPanel from './editors/OverviewPanel';
import ProfileEditor from './editors/ProfileEditor';
import ProjectsEditor from './editors/ProjectsEditor';
import { ResumeProfilesEditor, SkillsEditor } from './editors/SkillsAndProfilesEditor';

export default function AdminDashboard({
    user,
    onLogout,
    onOpenBuilder,
    onBackToPortfolio,
}) {
    const {
        content,
        remoteStatus,
        refreshFromCloud,
        saveContent,
        seedDefaultsToCloud,
        migrateLocalImagesToCloud,
    } = usePortfolioData();

    const [activeTab, setActiveTab] = useState('overview');
    const [createSignal, setCreateSignal] = useState({ tab: null, nonce: 0 });
    const [mediaMigration, setMediaMigration] = useState(null);
    const [toast, setToast] = useState(null);
    const toastTimerRef = useRef(null);
    const mainScrollRef = useRef(null);
    const mobileNavRef = useRef(null);

    const pendingLocalImagesCount = useMemo(
        () =>
            (content.projects || []).filter((project) => {
                if (isFirestoreMediaRef(project.img)) return false;
                return Boolean(LOCAL_PROJECT_IMAGES[project.imgKey || project.id] || project.img);
            }).length,
        [content.projects]
    );

    const showToast = (message, type = 'success') => {
        setToast({ message, type });
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToast(null), 3200);
    };

    useEffect(() => {
        return () => {
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        };
    }, []);

    useEffect(() => {
        mainScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
        const activeTabEl = mobileNavRef.current?.querySelector('.studio-mobile-tab.active');
        activeTabEl?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }, [activeTab]);

    const handleSave = async (updaterOrData, customMessage) => {
        const result = await saveContent(updaterOrData);
        if (result.ok) {
            showToast(customMessage || 'Alterações salvas no Firebase.', 'success');
        } else {
            showToast(result.error || 'Erro ao salvar no Firebase.', 'error');
        }
        return result;
    };

    const handleSeed = async () => {
        setMediaMigration({ current: 0, total: pendingLocalImagesCount, title: '' });
        try {
            const result = await seedDefaultsToCloud((progress) => setMediaMigration(progress));
            if (result.ok) {
                showToast(
                    result.uploadedCount > 0
                        ? `Banco inicializado e ${result.uploadedCount} imagens enviadas ao Firestore.`
                        : 'Banco inicializado no Firestore com sucesso.',
                    'success'
                );
            } else {
                showToast(result.error || 'Erro ao enviar dados iniciais.', 'error');
            }
        } finally {
            setMediaMigration(null);
        }
    };

    const handleMigrateImages = async () => {
        if (mediaMigration || pendingLocalImagesCount === 0) return;
        setMediaMigration({ current: 0, total: pendingLocalImagesCount, title: '' });
        try {
            const result = await migrateLocalImagesToCloud((progress) =>
                setMediaMigration(progress)
            );
            if (result.ok) {
                showToast(
                    result.uploadedCount > 0
                        ? `${result.uploadedCount} imagens enviadas para portfolio_media e vinculadas aos projetos!`
                        : 'Todas as imagens já estão salvas no Firestore.',
                    'success'
                );
            } else {
                showToast(result.error || 'Erro ao enviar imagens para o Firestore.', 'error');
            }
        } finally {
            setMediaMigration(null);
        }
    };

    const handleRefresh = async () => {
        const data = await refreshFromCloud();
        if (data) {
            showToast('Dados atualizados do Firestore.', 'success');
        } else if (remoteStatus.error) {
            showToast(remoteStatus.error, 'error');
        } else {
            showToast('Nenhum documento salvo na nuvem ainda.', 'info');
        }
    };

    const handleExportJson = () => {
        const blob = new Blob([JSON.stringify(content, null, 2)], {
            type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
        showToast('Backup JSON exportado.', 'success');
    };

    const handleImportJson = async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
                throw new Error('Arquivo JSON inválido.');
            }
            await handleSave(parsed, 'Backup JSON importado e salvo no Firebase.');
        } catch (err) {
            showToast(err?.message || 'Não foi possível importar o arquivo JSON.', 'error');
        } finally {
            event.target.value = '';
        }
    };

    const handleSelectTab = (tabId) => {
        setCreateSignal({ tab: null, nonce: 0 });
        setActiveTab(tabId);
    };

    const handleQuickCreate = (tabId) => {
        setActiveTab(tabId);
        setCreateSignal((prev) => ({ tab: tabId, nonce: prev.nonce + 1 }));
    };

    const navGroups = [
        {
            label: null,
            items: [
                { id: 'overview', label: 'Visão Geral', icon: LayoutGridIcon, count: null },
            ],
        },
        {
            label: 'Conteúdo',
            items: [
                { id: 'projects', label: 'Projetos', icon: FolderIcon, count: content.projects.length },
                { id: 'experiences', label: 'Experiências', icon: BriefcaseIcon, count: content.experiences.length },
                { id: 'education', label: 'Formação', icon: GraduationCapIcon, count: content.education.length },
                { id: 'courses', label: 'Cursos', icon: BookOpenIcon, count: content.courses.length },
                { id: 'skills', label: 'Skills', icon: CodeIcon, count: content.skills.length },
                { id: 'additionalInfo', label: 'Infos Extras', icon: AwardIcon, count: content.additionalInfo.length },
            ],
        },
        {
            label: 'Configuração',
            items: [
                { id: 'profile', label: 'Perfil & Sobre', icon: UserIcon, count: null },
                { id: 'profiles', label: 'Categorias CV', icon: SlidersIcon, count: content.resumeProfiles.length },
            ],
        },
    ];

    const allNavItems = navGroups.flatMap((g) => g.items);
    const activeNavMeta = allNavItems.find((item) => item.id === activeTab) || allNavItems[0];
    const syncKey = content.updatedAt || 'local';
    const userEmail = user?.email || 'Administrador';
    const userInitial = (content.profile.name || userEmail).slice(0, 1).toUpperCase();

    const getSignalFor = (tabId) => (createSignal.tab === tabId ? createSignal.nonce : 0);

    const renderActiveEditor = () => {
        switch (activeTab) {
            case 'overview':
                return (
                    <OverviewPanel
                        content={content}
                        remoteStatus={remoteStatus}
                        pendingLocalImagesCount={pendingLocalImagesCount}
                        mediaMigration={mediaMigration}
                        onMigrateImages={handleMigrateImages}
                        onNavigate={handleSelectTab}
                        onQuickCreate={handleQuickCreate}
                        onOpenBuilder={onOpenBuilder}
                        onRefresh={handleRefresh}
                        onExportJson={handleExportJson}
                        onImportJson={handleImportJson}
                    />
                );
            case 'profile':
                return (
                    <ProfileEditor
                        key={`profile-${syncKey}`}
                        content={content}
                        saving={remoteStatus.saving}
                        onSave={handleSave}
                    />
                );
            case 'experiences': {
                const nonce = getSignalFor('experiences');
                return (
                    <ExperienceEditor
                        key={`experiences-${nonce}`}
                        content={content}
                        saving={remoteStatus.saving}
                        onSave={handleSave}
                        autoCreate={nonce > 0}
                    />
                );
            }
            case 'education': {
                const nonce = getSignalFor('education');
                return (
                    <EducationEditor
                        key={`education-${nonce}`}
                        content={content}
                        saving={remoteStatus.saving}
                        onSave={handleSave}
                        autoCreate={nonce > 0}
                    />
                );
            }
            case 'courses': {
                const nonce = getSignalFor('courses');
                return (
                    <CoursesEditor
                        key={`courses-${nonce}`}
                        content={content}
                        saving={remoteStatus.saving}
                        onSave={handleSave}
                        autoCreate={nonce > 0}
                    />
                );
            }
            case 'projects': {
                const nonce = getSignalFor('projects');
                return (
                    <ProjectsEditor
                        key={`projects-${nonce}`}
                        content={content}
                        saving={remoteStatus.saving}
                        onSave={handleSave}
                        autoCreate={nonce > 0}
                        pendingLocalImagesCount={pendingLocalImagesCount}
                        mediaMigration={mediaMigration}
                        onMigrateImages={handleMigrateImages}
                    />
                );
            }
            case 'skills': {
                const nonce = getSignalFor('skills');
                return (
                    <SkillsEditor
                        key={`skills-${nonce}`}
                        content={content}
                        saving={remoteStatus.saving}
                        onSave={handleSave}
                        autoCreate={nonce > 0}
                    />
                );
            }
            case 'additionalInfo': {
                const nonce = getSignalFor('additionalInfo');
                return (
                    <AdditionalInfoEditor
                        key={`additionalInfo-${nonce}`}
                        content={content}
                        saving={remoteStatus.saving}
                        onSave={handleSave}
                        autoCreate={nonce > 0}
                    />
                );
            }
            case 'profiles': {
                const nonce = getSignalFor('profiles');
                return (
                    <ResumeProfilesEditor
                        key={`profiles-${nonce}`}
                        content={content}
                        saving={remoteStatus.saving}
                        onSave={handleSave}
                        autoCreate={nonce > 0}
                    />
                );
            }
            default:
                return null;
        }
    };

    return (
        <div className="studio-page-root" aria-label="Painel Administrativo">
            <div className="studio-shell">
                <aside className="studio-sidebar">
                    <div className="studio-sidebar-head">
                        <span className="studio-brand-wordmark">
                            {content.profile.brand || 'Saulo'}
                            <span>{content.profile.brandAccent ?? ' Silva'}</span>
                            <em>Studio</em>
                        </span>
                    </div>

                    <nav className="studio-nav" aria-label="Navegação do painel">
                        {navGroups.map((group, gIdx) => (
                            <div key={group.label || `group-${gIdx}`} className="studio-nav-group">
                                {group.label && (
                                    <span className="studio-nav-heading">{group.label}</span>
                                )}
                                {group.items.map((item) => {
                                    const IconComp = item.icon;
                                    const isActive = activeTab === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            className={`studio-nav-item ${isActive ? 'active' : ''}`}
                                            onClick={() => handleSelectTab(item.id)}
                                            aria-current={isActive ? 'page' : undefined}
                                        >
                                            <span className="studio-nav-item-left">
                                                <IconComp size={15} />
                                                <span>{item.label}</span>
                                            </span>
                                            {item.count !== null && (
                                                <span className="studio-nav-count">
                                                    {item.count}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </nav>

                    <div className="studio-sidebar-user">
                        <span className="studio-user-avatar" aria-hidden="true">
                            {userInitial}
                        </span>
                        <div className="studio-user-meta">
                            <strong>{content.profile.name}</strong>
                            <span title={userEmail}>{userEmail}</span>
                        </div>
                        <button
                            type="button"
                            className="studio-icon-btn is-danger"
                            onClick={onLogout}
                            title="Sair da conta"
                            aria-label="Sair da conta"
                        >
                            <LogoutIcon size={15} />
                        </button>
                    </div>
                </aside>

                <div className="studio-content-column">
                    <header className="studio-topbar">
                        <div className="studio-topbar-head">
                            <div className="studio-breadcrumb">
                                <span className="studio-breadcrumb-root">Studio</span>
                                <span className="studio-breadcrumb-sep">/</span>
                                <span className="studio-breadcrumb-current">
                                    {activeNavMeta.label}
                                </span>
                                <span
                                    className={`studio-mobile-status-dot ${
                                        remoteStatus.saving
                                            ? 'is-saving'
                                            : remoteStatus.existsInCloud
                                              ? 'is-online'
                                              : 'is-pending'
                                    }`}
                                    title={
                                        remoteStatus.saving
                                            ? 'Salvando...'
                                            : remoteStatus.existsInCloud
                                              ? 'Firestore online'
                                              : 'Local'
                                    }
                                    aria-label={
                                        remoteStatus.saving
                                            ? 'Salvando no Firestore'
                                            : remoteStatus.existsInCloud
                                              ? 'Firestore online'
                                              : 'Modo local'
                                    }
                                />
                            </div>

                            <button
                                type="button"
                                className="studio-icon-btn is-danger studio-mobile-logout"
                                onClick={onLogout}
                                title="Sair da conta"
                                aria-label="Sair da conta"
                            >
                                <LogoutIcon size={16} />
                            </button>
                        </div>

                        <div className="studio-topbar-right">
                            <span
                                className={`studio-sync-indicator ${
                                    remoteStatus.saving
                                        ? 'is-saving'
                                        : remoteStatus.existsInCloud
                                          ? 'is-online'
                                          : 'is-pending'
                                }`}
                            >
                                <span className="studio-status-dot" />
                                {remoteStatus.saving
                                    ? 'Salvando...'
                                    : remoteStatus.existsInCloud
                                      ? 'Firestore online'
                                      : 'Local'}
                            </span>

                            <a
                                href="/cv"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="studio-btn-secondary"
                                title="Abrir visualização pública do currículo (/cv) em nova aba"
                            >
                                <DocumentIcon size={14} />
                                <span>Ver CV</span>
                                <ExternalLinkIcon size={12} />
                            </a>

                            <button
                                type="button"
                                className="studio-btn-secondary"
                                onClick={onOpenBuilder}
                            >
                                <SlidersIcon size={14} />
                                <span>Montar CV</span>
                            </button>

                            <button
                                type="button"
                                className="studio-btn-ghost studio-topbar-site-btn"
                                onClick={onBackToPortfolio}
                            >
                                <span>Ver site</span>
                                <ExternalLinkIcon size={13} />
                            </button>
                        </div>
                    </header>

                    <nav
                        ref={mobileNavRef}
                        className="studio-mobile-nav"
                        aria-label="Seções do painel"
                    >
                        {allNavItems.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className={`studio-mobile-tab ${activeTab === item.id ? 'active' : ''}`}
                                onClick={() => handleSelectTab(item.id)}
                            >
                                <span>{item.label}</span>
                                {item.count !== null && <em>{item.count}</em>}
                            </button>
                        ))}
                    </nav>

                    <main ref={mainScrollRef} className="studio-main">
                        {!remoteStatus.loading && !remoteStatus.existsInCloud && (
                            <div className="studio-seed-bar">
                                <div>
                                    <strong>Banco Firestore ainda sem registro inicial</strong>
                                    <p>
                                        Envie os dados atuais do site e todas as capas de projetos
                                        para o Firebase para ativar a edição em nuvem.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    className="studio-btn-primary"
                                    onClick={handleSeed}
                                    disabled={remoteStatus.saving || Boolean(mediaMigration)}
                                >
                                    <CheckIcon size={14} />
                                    <span>
                                        {mediaMigration
                                            ? `Enviando ${mediaMigration.current}/${mediaMigration.total}...`
                                            : remoteStatus.saving
                                              ? 'Enviando...'
                                              : 'Inicializar no Firebase'}
                                    </span>
                                </button>
                            </div>
                        )}

                        {!remoteStatus.loading &&
                            remoteStatus.existsInCloud &&
                            pendingLocalImagesCount > 0 && (
                                <div className="studio-seed-bar">
                                    <div>
                                        <strong>
                                            {pendingLocalImagesCount}{' '}
                                            {pendingLocalImagesCount === 1
                                                ? 'capa de projeto ainda está apenas local'
                                                : 'capas de projetos ainda estão apenas locais'}
                                        </strong>
                                        <p>
                                            Envie todas as imagens dos projetos para a coleção{' '}
                                            <code>portfolio_media</code> no Firestore em 1 clique.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        className="studio-btn-primary"
                                        onClick={handleMigrateImages}
                                        disabled={remoteStatus.saving || Boolean(mediaMigration)}
                                    >
                                        <UploadIcon size={14} />
                                        <span>
                                            {mediaMigration
                                                ? `Subindo ${mediaMigration.current}/${mediaMigration.total}...`
                                                : `Subir imagens para o banco (${pendingLocalImagesCount})`}
                                        </span>
                                    </button>
                                </div>
                            )}

                        {remoteStatus.error && (
                            <div className="studio-alert is-error" role="alert">
                                {remoteStatus.error}
                            </div>
                        )}

                        {renderActiveEditor()}
                    </main>
                </div>

                {toast && (
                    <div
                        className={`studio-toast is-${toast.type}`}
                        role="status"
                        aria-live="polite"
                    >
                        <span className="studio-toast-dot" />
                        <span>{toast.message}</span>
                    </div>
                )}
            </div>
        </div>
    );
}

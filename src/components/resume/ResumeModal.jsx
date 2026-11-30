import { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/resume-modal.css';
import { usePortfolioData } from '../../context/PortfolioDataContext';
import { buildPublicResumePath, decodeShortResumeId } from '../../utils/resumeCodec';
import { exportResumeElementToPdf, printResumeElementAsPdf } from '../../utils/resumePdf';
import {
    CheckIcon,
    ChevronDownIcon,
    CloseIcon,
    CopyIcon,
    DatabaseIcon,
    DownloadIcon,
    ExternalLinkIcon,
    LogoutIcon,
    PrinterIcon,
} from '../ui/Icons';
import ResumeCoursePicker from './ResumeCoursePicker';
import ResumeDocument from './ResumeDocument';
import ResumeProjectPicker from './ResumeProjectPicker';

const ZOOM_OPTIONS = [
    { id: 'fit', label: 'Ajustar' },
    { id: 0.75, label: '75%' },
    { id: 0.9, label: '90%' },
    { id: 1, label: '100%' },
];

function resolveInitialConfig(routeProfileId, versionSlug, { projects, courses, profiles }) {
    const allProjectIds = projects.map((project) => project.id);
    const allCourseIds = courses.map((course) => course.id);
    const defaultProfile = profiles[0];

    if (versionSlug) {
        const decoded = decodeShortResumeId(versionSlug, { projects, courses });
        if (decoded) {
            const matched =
                profiles.find((p) => p.id === decoded.profileId || p.slug === decoded.profileId) ||
                defaultProfile;
            return {
                ...decoded,
                profileId: matched.id,
            };
        }
    }

    const search = typeof window !== 'undefined' ? window.location.search : '';
    const params = new URLSearchParams(search);

    const profileKey = routeProfileId || params.get('foco') || defaultProfile.id;
    const matchedProfile =
        profiles.find((p) => p.id === profileKey || p.slug === profileKey) || defaultProfile;

    let projectIds = matchedProfile.projectIds;
    if (params.has('projetos')) {
        const raw = params.get('projetos') || '';
        projectIds =
            raw === 'nenhum' || raw === ''
                ? []
                : raw
                      .split(',')
                      .map((s) => s.trim())
                      .filter((id) => allProjectIds.includes(id));
    }

    let courseIds = matchedProfile.courseIds;
    if (params.has('cursos')) {
        const raw = params.get('cursos') || '';
        courseIds =
            raw === 'nenhum' || raw === ''
                ? []
                : raw
                      .split(',')
                      .map((s) => s.trim())
                      .filter((id) => allCourseIds.includes(id));
    }

    const themeParam = params.get('cor');
    const theme = themeParam === 'classico' || themeParam === 'classic' ? 'classic' : 'purple';

    const densityParam = params.get('densidade');
    const density =
        densityParam === 'compacto' || densityParam === 'compact' ? 'compact' : 'comfortable';

    const showAdditionalInfo = params.get('info') !== '0';

    return {
        profileId: matchedProfile.id,
        projectIds,
        courseIds,
        theme,
        density,
        showAdditionalInfo,
    };
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    document.body.removeChild(input);
}

export default function ResumeModal({
    isOpen,
    standalone = true,
    mode = 'viewer',
    routeProfileId = null,
    versionSlug = null,
    onOpenAdmin,
    onLogout,
    onClose,
}) {
    const { content } = usePortfolioData();
    const profileData = content.profile;
    const projectsData = content.projects;
    const coursesData = content.courses;
    const resumeProfiles = content.resumeProfiles;
    const defaultProfile = resumeProfiles[0];

    const allProjectIds = useMemo(
        () => projectsData.map((project) => project.id),
        [projectsData]
    );
    const allCourseIds = useMemo(
        () => coursesData.map((course) => course.id),
        [coursesData]
    );

    const isViewerMode = mode === 'viewer';
    const resolvedRouteConfig = useMemo(
        () =>
            resolveInitialConfig(routeProfileId, versionSlug, {
                projects: projectsData,
                courses: coursesData,
                profiles: resumeProfiles,
            }),
        [routeProfileId, versionSlug, projectsData, coursesData, resumeProfiles]
    );

    const [draftProfileId, setDraftProfileId] = useState(resolvedRouteConfig.profileId);
    const [draftProjectIds, setDraftProjectIds] = useState(resolvedRouteConfig.projectIds);
    const [draftCourseIds, setDraftCourseIds] = useState(resolvedRouteConfig.courseIds);
    const [draftTheme, setDraftTheme] = useState(resolvedRouteConfig.theme);
    const [draftDensity, setDraftDensity] = useState(resolvedRouteConfig.density);
    const [draftShowAdditionalInfo, setDraftShowAdditionalInfo] = useState(
        resolvedRouteConfig.showAdditionalInfo
    );
    const [zoomMode, setZoomMode] = useState('fit');
    const [isMobileOptionsOpen, setIsMobileOptionsOpen] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);
    const [pdfAction, setPdfAction] = useState(null); // null | 'download' | 'print'
    const [exportError, setExportError] = useState('');
    const isGeneratingPdf = pdfAction !== null;

    // No modo público (viewer), acompanha automaticamente atualizações vindas do Firestore
    const activeProfileId = isViewerMode ? resolvedRouteConfig.profileId : draftProfileId;
    const selectedProjectIds = useMemo(() => {
        const ids = isViewerMode ? resolvedRouteConfig.projectIds : draftProjectIds;
        return ids.filter((id) => allProjectIds.includes(id));
    }, [isViewerMode, resolvedRouteConfig.projectIds, draftProjectIds, allProjectIds]);
    const selectedCourseIds = useMemo(() => {
        const ids = isViewerMode ? resolvedRouteConfig.courseIds : draftCourseIds;
        return ids.filter((id) => allCourseIds.includes(id));
    }, [isViewerMode, resolvedRouteConfig.courseIds, draftCourseIds, allCourseIds]);
    const theme = isViewerMode ? resolvedRouteConfig.theme : draftTheme;
    const density = isViewerMode ? resolvedRouteConfig.density : draftDensity;
    const showAdditionalInfo = isViewerMode
        ? resolvedRouteConfig.showAdditionalInfo
        : draftShowAdditionalInfo;

    const [previewMetrics, setPreviewMetrics] = useState({
        containerWidth: 0,
        paperWidth: 0,
        paperHeight: 0,
    });

    const previewBodyRef = useRef(null);
    const paperMeasureRef = useRef(null);
    const copyTimerRef = useRef(null);

    const activeProfile = useMemo(
        () => resumeProfiles.find((p) => p.id === activeProfileId) || defaultProfile,
        [resumeProfiles, activeProfileId, defaultProfile]
    );

    const selectedProjects = useMemo(() => {
        const map = new Map(projectsData.map((project) => [project.id, project]));
        return selectedProjectIds.map((id) => map.get(id)).filter(Boolean);
    }, [projectsData, selectedProjectIds]);

    const selectedCourses = useMemo(() => {
        const map = new Map(coursesData.map((course) => [course.id, course]));
        return selectedCourseIds.map((id) => map.get(id)).filter(Boolean);
    }, [coursesData, selectedCourseIds]);

    const currentConfig = useMemo(
        () => ({
            profileId: activeProfile.id,
            projectIds: selectedProjectIds,
            courseIds: selectedCourseIds,
            theme,
            density,
            showAdditionalInfo,
        }),
        [
            activeProfile.id,
            selectedProjectIds,
            selectedCourseIds,
            theme,
            density,
            showAdditionalInfo,
        ]
    );

    const publicShareInfo = useMemo(() => {
        const origin =
            typeof window !== 'undefined' && window.location.origin
                ? window.location.origin
                : profileData.siteUrl.replace(/\/$/, '');
        const relativePath = buildPublicResumePath(currentConfig, {
            projects: projectsData,
            courses: coursesData,
            profiles: resumeProfiles,
        });
        return {
            relativePath,
            fullUrl: `${origin}${relativePath}`,
        };
    }, [currentConfig, profileData.siteUrl, projectsData, coursesData, resumeProfiles]);

    useEffect(() => {
        return () => {
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        };
    }, []);

    // Escala visual da folha A4 fixa (210mm x 297mm) para caber proporcionalmente na tela
    useEffect(() => {
        if (!isOpen) return;

        const updateMeasurements = () => {
            const containerEl = previewBodyRef.current;
            const paperEl = paperMeasureRef.current;
            if (!containerEl || !paperEl) return;

            const style = window.getComputedStyle(containerEl);
            const padX =
                parseFloat(style.paddingLeft || '0') + parseFloat(style.paddingRight || '0');
            const containerWidth = Math.max(0, containerEl.clientWidth - padX);
            const paperWidth = paperEl.offsetWidth;
            const paperHeight = paperEl.offsetHeight;

            setPreviewMetrics({
                containerWidth,
                paperWidth,
                paperHeight,
            });
        };

        updateMeasurements();

        const observer =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(updateMeasurements)
                : null;

        if (observer && previewBodyRef.current) {
            observer.observe(previewBodyRef.current);
        }
        if (observer && paperMeasureRef.current) {
            observer.observe(paperMeasureRef.current);
        }

        window.addEventListener('resize', updateMeasurements);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', updateMeasurements);
        };
    }, [
        isOpen,
        isViewerMode,
        selectedProjectIds,
        selectedCourseIds,
        density,
        showAdditionalInfo,
        activeProfileId,
    ]);

    if (!isOpen) return null;

    const handleSelectProfile = (profile) => {
        setDraftProfileId(profile.id);
        setDraftProjectIds(profile.projectIds);
        setDraftCourseIds(profile.courseIds);
    };

    const toggleProject = (projectId) => {
        setDraftProjectIds((prev) =>
            prev.includes(projectId)
                ? prev.filter((id) => id !== projectId)
                : [...prev, projectId]
        );
    };

    const toggleCourse = (courseId) => {
        setDraftCourseIds((prev) =>
            prev.includes(courseId)
                ? prev.filter((id) => id !== courseId)
                : [...prev, courseId]
        );
    };

    const moveProject = (projectId, direction) => {
        setDraftProjectIds((prev) => {
            const idx = prev.indexOf(projectId);
            const target = idx + direction;
            if (idx === -1 || target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            [next[idx], next[target]] = [next[target], next[idx]];
            return next;
        });
    };

    const moveCourse = (courseId, direction) => {
        setDraftCourseIds((prev) => {
            const idx = prev.indexOf(courseId);
            const target = idx + direction;
            if (idx === -1 || target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            [next[idx], next[target]] = [next[target], next[idx]];
            return next;
        });
    };

    const handleCopyLink = async () => {
        try {
            await copyTextToClipboard(publicShareInfo.fullUrl);
            setCopiedLink(true);
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopiedLink(false), 2200);
        } catch {
            setCopiedLink(false);
        }
    };

    const buildPdfFileName = () => {
        const cleanSegment = (text) =>
            (text || '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9\s-]/g, ' ')
                .trim()
                .replace(/\s+/g, '-')
                .replace(/-+/g, '-');

        const safeName = cleanSegment(profileData.fullName) || 'Curriculo';
        const suffix =
            activeProfile.id !== 'geral'
                ? `-${cleanSegment(activeProfile.label || activeProfile.slug || activeProfile.id)}`
                : '';
        return `Curriculo-${safeName}${suffix}.pdf`;
    };

    // Botão principal: baixa o arquivo .pdf diretamente (engine única)
    const handleDirectDownloadPdf = async () => {
        const rootEl = paperMeasureRef.current?.querySelector('.resume-sheets-root');
        if (!rootEl || isGeneratingPdf) return;

        setPdfAction('download');
        setExportError('');
        try {
            await exportResumeElementToPdf(rootEl, buildPdfFileName(), profileData.fullName);
        } catch (err) {
            setExportError(
                err?.message || 'Não foi possível gerar o PDF. Tente novamente em instantes.'
            );
        } finally {
            setPdfAction(null);
        }
    };

    // Botão secundário: imprime exatamente o mesmo PDF gerado via blob + iframe
    const handlePrintPdf = async () => {
        const rootEl = paperMeasureRef.current?.querySelector('.resume-sheets-root');
        if (!rootEl || isGeneratingPdf) return;

        setPdfAction('print');
        setExportError('');
        try {
            await printResumeElementAsPdf(rootEl, buildPdfFileName(), profileData.fullName);
        } catch (err) {
            setExportError(
                err?.message || 'Não foi possível preparar a impressão do PDF. Tente baixar o PDF.'
            );
        } finally {
            setPdfAction(null);
        }
    };

    const fitScale =
        previewMetrics.containerWidth > 0 && previewMetrics.paperWidth > 0
            ? Math.min(1, Math.max(0.32, previewMetrics.containerWidth / previewMetrics.paperWidth))
            : 1;

    const activeScale = zoomMode === 'fit' ? fitScale : zoomMode;
    const isScaled = activeScale < 0.995;

    const stageStyle =
        isScaled && previewMetrics.paperWidth > 0 && previewMetrics.paperHeight > 0
            ? {
                  width: `${Math.round(previewMetrics.paperWidth * activeScale)}px`,
                  height: `${Math.round(previewMetrics.paperHeight * activeScale)}px`,
              }
            : undefined;

    const scaleStyle = isScaled
        ? {
              transform: `scale(${activeScale})`,
              transformOrigin: 'top left',
          }
        : undefined;

    const previewDocument = (
        <div className="resume-modal-body" ref={previewBodyRef}>
            {exportError && (
                <div className="resume-export-error no-print" role="alert">
                    {exportError}
                </div>
            )}
            <div className="resume-paper-stage" style={stageStyle}>
                <div
                    className="resume-paper-scale"
                    ref={paperMeasureRef}
                    style={scaleStyle}
                >
                    <ResumeDocument
                        selectedProjects={selectedProjects}
                        selectedCourses={selectedCourses}
                        profile={activeProfile}
                        theme={theme}
                        density={density}
                        showAdditionalInfo={showAdditionalInfo}
                    />
                </div>
            </div>
        </div>
    );

    const zoomBar = (
        <div className="resume-zoom-controls" role="group" aria-label="Zoom da folha A4">
            {ZOOM_OPTIONS.map((option) => (
                <button
                    key={String(option.id)}
                    type="button"
                    className={`resume-zoom-btn ${zoomMode === option.id ? 'active' : ''}`}
                    onClick={() => setZoomMode(option.id)}
                    aria-pressed={zoomMode === option.id}
                >
                    {option.label}
                </button>
            ))}
            <span className="resume-zoom-readout" aria-live="polite">
                {Math.round(activeScale * 100)}%
            </span>
        </div>
    );

    return (
        <div
            className={`resume-page-wrapper ${standalone ? 'is-standalone' : ''} ${
                isViewerMode ? 'is-viewer-mode' : 'is-builder-mode'
            }`}
        >
            <div
                className={`resume-modal-shell ${isViewerMode ? 'is-viewer-mode' : ''} ${
                    standalone ? 'is-standalone-shell' : ''
                }`}
            >
                {isViewerMode ? (
                    /* Rotas públicas diretas (/cv, /cv/dados, /cv/dev, /cv/<categoria>, /cv/:id) — sem edição nem atalhos ocultos */
                    <div className="resume-preview-pane resume-viewer-pane">
                        <header className="resume-viewer-topbar no-print">
                            <div className="resume-modal-toolbar-info resume-viewer-title">
                                <h1 id="resume-modal-title">{profileData.fullName}</h1>
                                <span className="resume-modal-hint">{activeProfile.role}</span>
                            </div>

                            <div className="resume-viewer-zoom">{zoomBar}</div>

                            <div className="resume-viewer-actions">
                                <button
                                    type="button"
                                    className="resume-btn-print resume-viewer-print-btn"
                                    onClick={handleDirectDownloadPdf}
                                    disabled={isGeneratingPdf}
                                    aria-busy={pdfAction === 'download'}
                                >
                                    <DownloadIcon size={15} />
                                    <span>
                                        {pdfAction === 'download'
                                            ? 'Gerando PDF...'
                                            : 'Baixar PDF'}
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    className="resume-btn-secondary-action"
                                    onClick={handlePrintPdf}
                                    disabled={isGeneratingPdf}
                                    aria-busy={pdfAction === 'print'}
                                    title="Imprimir exatamente o mesmo PDF gerado"
                                >
                                    <PrinterIcon size={14} />
                                    <span>
                                        {pdfAction === 'print' ? 'Preparando...' : 'Imprimir'}
                                    </span>
                                </button>

                                {onOpenAdmin && (
                                    <button
                                        type="button"
                                        className="resume-btn-secondary-action"
                                        onClick={onOpenAdmin}
                                        title="Abrir Painel Admin (/admin)"
                                    >
                                        <DatabaseIcon size={14} />
                                        <span>Admin</span>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    className="resume-btn-portfolio"
                                    onClick={onClose}
                                >
                                    <span>Portfólio</span>
                                    <ExternalLinkIcon size={13} />
                                </button>
                            </div>
                        </header>

                        {previewDocument}
                    </div>
                ) : (
                    /* Página privada autenticada do montador (/cv/criar) */
                    <>
                        <aside className="resume-sidebar no-print">
                            <div className="resume-modal-toolbar-info">
                                <h1 id="resume-modal-title">Montar Currículo</h1>
                                <span className="resume-modal-hint">
                                    /cv/criar • Folha A4 fixa
                                </span>
                            </div>

                            <div className="resume-sidebar-close-wrap">
                                <button
                                    type="button"
                                    className="resume-btn-close"
                                    onClick={onClose}
                                    aria-label="Voltar ao portfólio"
                                >
                                    <CloseIcon size={19} />
                                </button>
                            </div>

                            <button
                                type="button"
                                className={`resume-mobile-options-toggle ${isMobileOptionsOpen ? 'is-open' : ''}`}
                                onClick={() => setIsMobileOptionsOpen((prev) => !prev)}
                                aria-expanded={isMobileOptionsOpen}
                                aria-controls="resume-sidebar-controls"
                            >
                                <span className="resume-mobile-toggle-text">
                                    <strong>Personalizar</strong>
                                    <span>
                                        {activeProfile.label} •{' '}
                                        {density === 'compact' ? 'Compacto' : 'Padrão'} •{' '}
                                        {selectedProjects.length}p · {selectedCourses.length}c
                                    </span>
                                </span>
                                <ChevronDownIcon size={17} className="resume-mobile-toggle-icon" />
                            </button>

                            <div
                                id="resume-sidebar-controls"
                                className={`resume-sidebar-body ${isMobileOptionsOpen ? 'is-mobile-open' : ''}`}
                            >
                                {/* 1. Categorias / Focos do currículo (suporta todas as categorias cadastradas) */}
                                <div className="resume-control-group">
                                    <span className="resume-picker-label">
                                        Categoria / Foco da vaga
                                    </span>
                                    <div
                                        className="resume-focus-grid"
                                        role="group"
                                        aria-label="Escolher categoria do currículo"
                                    >
                                        {resumeProfiles.map((profile) => (
                                            <button
                                                key={profile.id}
                                                type="button"
                                                className={`resume-focus-pill ${activeProfileId === profile.id ? 'active' : ''}`}
                                                onClick={() => handleSelectProfile(profile)}
                                                aria-pressed={activeProfileId === profile.id}
                                            >
                                                {profile.label}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="resume-profile-hint">
                                        {activeProfile.summaryHint}
                                    </p>
                                </div>

                                {/* 2. Modo A4 */}
                                <div className="resume-setting-row">
                                    <span className="resume-picker-label">Modo A4</span>
                                    <div
                                        className="resume-segmented resume-segmented-compact"
                                        role="group"
                                        aria-label="Modo de densidade do currículo"
                                    >
                                        <button
                                            type="button"
                                            className={`resume-seg-btn ${density === 'comfortable' ? 'active' : ''}`}
                                            onClick={() => setDraftDensity('comfortable')}
                                            aria-pressed={density === 'comfortable'}
                                        >
                                            Padrão
                                        </button>
                                        <button
                                            type="button"
                                            className={`resume-seg-btn ${density === 'compact' ? 'active' : ''}`}
                                            onClick={() => setDraftDensity('compact')}
                                            aria-pressed={density === 'compact'}
                                        >
                                            Compacto
                                        </button>
                                    </div>
                                </div>

                                {/* 3. Cor */}
                                <div className="resume-setting-row">
                                    <span className="resume-picker-label">Cor</span>
                                    <div
                                        className="resume-segmented resume-segmented-compact"
                                        role="group"
                                        aria-label="Cor de destaque do currículo"
                                    >
                                        <button
                                            type="button"
                                            className={`resume-seg-btn ${theme === 'purple' ? 'active' : ''}`}
                                            onClick={() => setDraftTheme('purple')}
                                            aria-pressed={theme === 'purple'}
                                        >
                                            Roxo
                                        </button>
                                        <button
                                            type="button"
                                            className={`resume-seg-btn ${theme === 'classic' ? 'active' : ''}`}
                                            onClick={() => setDraftTheme('classic')}
                                            aria-pressed={theme === 'classic'}
                                        >
                                            Clássico
                                        </button>
                                    </div>
                                </div>

                                {/* 4. Projetos */}
                                <div className="resume-control-divider" aria-hidden="true" />
                                <ResumeProjectPicker
                                    projects={projectsData}
                                    selectedIds={selectedProjectIds}
                                    defaultIds={activeProfile.projectIds}
                                    allIds={allProjectIds}
                                    onSelectIds={setDraftProjectIds}
                                    onToggleProject={toggleProject}
                                    onMoveProject={moveProject}
                                />

                                {/* 5. Cursos */}
                                <div className="resume-control-divider" aria-hidden="true" />
                                <ResumeCoursePicker
                                    courses={coursesData}
                                    selectedIds={selectedCourseIds}
                                    defaultIds={activeProfile.courseIds}
                                    allIds={allCourseIds}
                                    onSelectIds={setDraftCourseIds}
                                    onToggleCourse={toggleCourse}
                                    onMoveCourse={moveCourse}
                                />

                                {/* 6. Extra */}
                                <div className="resume-control-divider" aria-hidden="true" />
                                <div className="resume-control-group">
                                    <span className="resume-picker-label">Extra</span>
                                    <div className="resume-option-toggles">
                                        <button
                                            type="button"
                                            className={`resume-picker-chip ${showAdditionalInfo ? 'selected' : ''}`}
                                            onClick={() =>
                                                setDraftShowAdditionalInfo((prev) => !prev)
                                            }
                                            aria-pressed={showAdditionalInfo}
                                        >
                                            <span className="resume-chip-check" aria-hidden="true">
                                                {showAdditionalInfo && <CheckIcon size={11} />}
                                            </span>
                                            <span className="resume-chip-info">
                                                <span className="resume-chip-title">
                                                    Informações Adicionais
                                                </span>
                                            </span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="resume-sidebar-footer">
                                <div className="resume-footer-actions">
                                    <div className="resume-export-pair">
                                        <button
                                            type="button"
                                            className="resume-btn-print"
                                            onClick={handleDirectDownloadPdf}
                                            disabled={isGeneratingPdf}
                                            aria-busy={pdfAction === 'download'}
                                        >
                                            <DownloadIcon size={15} />
                                            <span>
                                                {pdfAction === 'download'
                                                    ? 'Gerando PDF...'
                                                    : 'Baixar PDF'}
                                            </span>
                                        </button>

                                        <button
                                            type="button"
                                            className="resume-btn-secondary-action"
                                            onClick={handlePrintPdf}
                                            disabled={isGeneratingPdf}
                                            aria-busy={pdfAction === 'print'}
                                            title="Imprimir exatamente o mesmo PDF gerado"
                                        >
                                            <PrinterIcon size={14} />
                                            <span>
                                                {pdfAction === 'print'
                                                    ? 'Preparando...'
                                                    : 'Imprimir'}
                                            </span>
                                        </button>
                                    </div>

                                    <div className="resume-share-row">
                                        <button
                                            type="button"
                                            className={`resume-btn-copy ${copiedLink ? 'is-copied' : ''}`}
                                            onClick={handleCopyLink}
                                            aria-label="Copiar link direto do currículo"
                                            title={`Copiar ${publicShareInfo.relativePath}`}
                                        >
                                            {copiedLink ? (
                                                <CheckIcon size={15} />
                                            ) : (
                                                <CopyIcon size={15} />
                                            )}
                                            <span className="resume-btn-copy-label">
                                                {copiedLink
                                                    ? 'Link copiado!'
                                                    : `Copiar ${publicShareInfo.relativePath}`}
                                            </span>
                                        </button>

                                        <a
                                            href={publicShareInfo.relativePath}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="resume-btn-open-public"
                                            aria-label="Abrir arquivo direto em nova aba"
                                            title={`Abrir ${publicShareInfo.relativePath} em nova aba`}
                                        >
                                            <ExternalLinkIcon size={14} />
                                        </a>
                                    </div>
                                </div>

                                <p className="resume-sidebar-note">
                                    Link direto ({publicShareInfo.relativePath}) abre só o arquivo
                                    A4 pronto.
                                </p>
                            </div>
                        </aside>

                        <div className="resume-preview-pane">
                            <div className="resume-preview-bar no-print">
                                <div className="resume-preview-bar-left">
                                    <span className="resume-preview-status">
                                        {activeProfile.label} •{' '}
                                        {density === 'compact' ? 'Compacto' : 'Padrão'} •{' '}
                                        {theme === 'purple' ? 'Roxo' : 'Clássico'}
                                    </span>

                                    {onOpenAdmin && (
                                        <button
                                            type="button"
                                            className="resume-btn-admin-nav"
                                            onClick={onOpenAdmin}
                                            title="Abrir página do Painel Admin (/admin)"
                                        >
                                            <DatabaseIcon size={13} />
                                            <span>Painel Admin</span>
                                        </button>
                                    )}

                                    {onLogout && (
                                        <button
                                            type="button"
                                            className="resume-btn-admin-nav resume-btn-admin-logout"
                                            onClick={onLogout}
                                            title="Encerrar sessão"
                                        >
                                            <LogoutIcon size={13} />
                                            <span>Sair</span>
                                        </button>
                                    )}
                                </div>

                                {zoomBar}
                            </div>

                            {previewDocument}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePortfolioData } from '../../context/PortfolioDataContext';
import { resumeSkillGroups } from '../../data';
import {
    ExternalLinkIcon,
    GitHubIcon,
    GlobeIcon,
    LinkedInIcon,
    MailIcon,
    MapPinIcon,
    PhoneIcon,
} from '../ui/Icons';

const AUTOFIT_CLASSES = ['', 'is-autofit-1', 'is-autofit-2', 'is-autofit-3'];

function ProjectCardBlock({ project }) {
    return (
        <div className="resume-project-item">
            <div className="resume-project-head">
                <div className="resume-project-title-wrap">
                    <h3>{project.resumeTitle || project.title}</h3>
                    <span className="resume-project-techs">
                        {project.techs.join(' · ')}
                    </span>
                </div>

                {(project.demo || project.link) && (
                    <div className="resume-project-links">
                        {project.demo && (
                            <a
                                href={project.demo}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="resume-project-link"
                            >
                                <span>Demo</span>
                                <ExternalLinkIcon size={10} />
                            </a>
                        )}
                        {project.demo && project.link && (
                            <span className="resume-project-link-sep" aria-hidden="true">
                                ·
                            </span>
                        )}
                        {project.link && (
                            <a
                                href={project.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="resume-project-link"
                            >
                                <span>Código</span>
                                <ExternalLinkIcon size={10} />
                            </a>
                        )}
                    </div>
                )}
            </div>
            <p className="resume-project-desc">
                {project.resumeDescription || project.description}
            </p>
        </div>
    );
}

/**
 * A prévia pode estar reduzida via `transform: scale()` (zoom "Ajustar" no celular/telas menores).
 * getBoundingClientRect() devolve medidas já escalonadas, enquanto a régua A4 usa offsetHeight
 * (sem escala). Este fator converte tudo de volta para a escala real da folha A4.
 */
function getLayoutScale(container) {
    const visualWidth = container.getBoundingClientRect().width;
    const layoutWidth = container.offsetWidth;
    if (!visualWidth || !layoutWidth) return 1;
    const scale = visualWidth / layoutWidth;
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

function measureBlockMetrics(container) {
    const scale = getLayoutScale(container);
    return Array.from(container.children).map((el) => {
        const style = window.getComputedStyle(el);
        const marginTop = parseFloat(style.marginTop || '0');
        const marginBottom = parseFloat(style.marginBottom || '0');
        const visualHeight = el.getBoundingClientRect().height;
        const height = visualHeight ? visualHeight / scale : el.offsetHeight;
        return { marginTop, marginBottom, height };
    });
}

function measureGroupHeight(metrics, indices, isAtPageTop) {
    let total = 0;
    indices.forEach((idx, pos) => {
        const m = metrics[idx];
        if (!m) return;
        const effectiveTop = isAtPageTop && pos === 0 ? 0 : m.marginTop;
        total += effectiveTop + m.height + m.marginBottom;
    });
    return total;
}

/**
 * Paginação inteligente orientada a seção (com fallback por item individual):
 * - Mantém toda seção/bloco inteiro na mesma página sempre que couber em uma única folha.
 * - Se não couber no espaço restante da página atual mas couber inteiro em uma folha nova,
 *   move o bloco inteiro (incluindo o título) para a página seguinte — sem títulos órfãos nem quebras no meio.
 * - Apenas se uma seção sozinha ultrapassar uma folha inteira, quebra entre itens atômicos.
 */
function paginateSmart(container, blocks, maxPageHeight) {
    const metrics = measureBlockMetrics(container);
    const safeMaxHeight = Math.max(220, maxPageHeight - 8);

    // Agrupa blocos contíguos pertencentes à mesma seção lógica
    const sectionGroups = [];
    blocks.forEach((block, index) => {
        const lastGroup = sectionGroups[sectionGroups.length - 1];
        if (lastGroup && lastGroup.sectionKey === block.sectionKey) {
            lastGroup.indices.push(index);
        } else {
            sectionGroups.push({ sectionKey: block.sectionKey, indices: [index] });
        }
    });

    const pages = [];
    let currentPage = [];
    let currentHeight = 0;

    sectionGroups.forEach((group) => {
        const isAtTop = currentPage.length === 0;
        const heightInCurrent = measureGroupHeight(metrics, group.indices, isAtTop);

        // 1. Cabe inteiro na página atual
        if (currentHeight + heightInCurrent <= safeMaxHeight) {
            currentPage.push(...group.indices);
            currentHeight += heightInCurrent;
            return;
        }

        const heightFresh = measureGroupHeight(metrics, group.indices, true);

        // 2. Não coube no espaço restante, mas cabe inteiro em uma página nova -> move seção inteira
        if (!isAtTop && heightFresh <= safeMaxHeight) {
            pages.push(currentPage);
            currentPage = [...group.indices];
            currentHeight = heightFresh;
            return;
        }

        // 3. Seção sozinha maior que uma página inteira -> quebra apenas entre itens atômicos
        const firstTwoIndices = group.indices.slice(0, Math.min(2, group.indices.length));
        const firstTwoHeight = measureGroupHeight(metrics, firstTwoIndices, false);
        if (!isAtTop && currentHeight + firstTwoHeight > safeMaxHeight) {
            pages.push(currentPage);
            currentPage = [];
            currentHeight = 0;
        }

        group.indices.forEach((idx) => {
            const m = metrics[idx];
            if (!m) return;
            const effectiveTop = currentPage.length === 0 ? 0 : m.marginTop;
            const needed = effectiveTop + m.height + m.marginBottom;

            if (currentPage.length > 0 && currentHeight + needed > safeMaxHeight) {
                pages.push(currentPage);
                currentPage = [idx];
                currentHeight = m.height + m.marginBottom;
            } else {
                currentPage.push(idx);
                currentHeight += needed;
            }
        });
    });

    if (currentPage.length > 0) {
        pages.push(currentPage);
    }

    return pages;
}

function areAllBlocksOfSectionOnPage(pages, blocks, sectionKey, pageIndex) {
    const targetIndices = [];
    blocks.forEach((b, idx) => {
        if (b.sectionKey === sectionKey) targetIndices.push(idx);
    });
    if (targetIndices.length === 0) return true;
    const pageSet = new Set(pages[pageIndex] || []);
    return targetIndices.every((idx) => pageSet.has(idx));
}

function hasAnySplitSection(pages, blocks) {
    const sectionPages = new Map();
    pages.forEach((pageIndices, pIdx) => {
        pageIndices.forEach((bIdx) => {
            const key = blocks[bIdx]?.sectionKey;
            if (!key) return;
            if (!sectionPages.has(key)) sectionPages.set(key, new Set());
            sectionPages.get(key).add(pIdx);
        });
    });
    for (const set of sectionPages.values()) {
        if (set.size > 1) return true;
    }
    return false;
}

function groupPageBlocksBySection(pageIndices, blocks) {
    const groups = [];
    pageIndices.forEach((blockIdx, posInPage) => {
        const block = blocks[blockIdx];
        if (!block) return;
        const last = groups[groups.length - 1];
        if (last && last.sectionKey === block.sectionKey) {
            last.items.push({ block, blockIdx, posInPage });
        } else {
            groups.push({
                sectionKey: block.sectionKey,
                items: [{ block, blockIdx, posInPage }],
            });
        }
    });
    return groups;
}

export default function ResumeDocument({
    selectedProjects,
    selectedCourses = [],
    profile: profileProp,
    theme = 'purple',
    density = 'comfortable',
    showAdditionalInfo = true,
}) {
    const { content } = usePortfolioData();
    const profileData = content.profile;
    const socialLinks = content.socialLinks;
    const experienceData = content.experiences;
    const educationData = content.education;
    const additionalInfoData = content.additionalInfo;
    const profile = profileProp || content.resumeProfiles[0];

    const linkedin = socialLinks.find((item) => item.id === 'linkedin');
    const github = socialLinks.find((item) => item.id === 'github');

    const isCompact = density === 'compact';
    // Regra dos 4+ projetos: 1 a 3 = 1 coluna; 4 a 8+ = grid de 2 colunas
    const useTwoColProjects = selectedProjects.length >= 4;

    const skillGroups = profile.skillGroups || resumeSkillGroups;

    const orderedExperiences = useMemo(() => {
        const expOrder = profile.experienceOrder || [];
        return [...experienceData]
            .sort((a, b) => {
                const idxA = expOrder.indexOf(a.id);
                const idxB = expOrder.indexOf(b.id);
                return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
            })
            .map((exp) => ({
                ...exp,
                activeHighlights: exp.highlightsByProfile?.[profile.id] || exp.highlights,
            }));
    }, [profile, experienceData]);

    const orderedEducation = useMemo(() => {
        const order = profile.educationOrder || [];
        return [...educationData].sort((a, b) => {
            const idxA = order.indexOf(a.id);
            const idxB = order.indexOf(b.id);
            return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
        });
    }, [profile, educationData]);

    // Blocos organizados por seção lógica (título sempre acoplado ao 1º item e agrupado na paginação)
    const blocks = useMemo(() => {
        const list = [];

        // 1. Cabeçalho editorial fixo A4
        list.push({
            id: 'header',
            kind: 'header',
            sectionKey: 'header',
            node: (
                <>
                    <header className="resume-doc-header">
                        <div className="resume-doc-identity">
                            <h1 className="resume-doc-name">{profileData.fullName}</h1>
                            <p className="resume-doc-role">{profile.role || profileData.role}</p>
                        </div>

                        <ul className="resume-doc-contacts">
                            {profileData.location && (
                                <li>
                                    <MapPinIcon size={12} />
                                    <span>{profileData.location}</span>
                                </li>
                            )}
                            {profileData.phone && (
                                <li>
                                    <PhoneIcon size={12} />
                                    <a href={`tel:${profileData.phoneHref}`}>
                                        {profileData.phone}
                                    </a>
                                </li>
                            )}
                            <li>
                                <MailIcon size={12} />
                                <a href={`mailto:${profileData.resumeEmail}`}>
                                    {profileData.resumeEmail}
                                </a>
                            </li>
                            <li>
                                <GlobeIcon size={12} />
                                <a
                                    href={profileData.siteUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    {profileData.siteDisplay}
                                </a>
                            </li>
                            {linkedin && (
                                <li>
                                    <LinkedInIcon size={12} />
                                    <a
                                        href={linkedin.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        {linkedin.href.replace(/^https?:\/\/(www\.)?/, '')}
                                    </a>
                                </li>
                            )}
                            {github && (
                                <li>
                                    <GitHubIcon size={12} />
                                    <a
                                        href={github.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        {github.display}
                                    </a>
                                </li>
                            )}
                        </ul>
                    </header>
                    <div className="resume-header-divider" aria-hidden="true" />
                </>
            ),
        });

        const addExperienceBlocks = () => {
            orderedExperiences.forEach((exp, idx) => {
                const entryNode = (
                    <div className="resume-entry">
                        <div className="resume-entry-top">
                            <div className="resume-entry-main">
                                <h3>{exp.title}</h3>
                                <span className="resume-entry-company">{exp.institution}</span>
                            </div>
                            <span
                                className={`resume-entry-date ${exp.current ? 'is-current' : ''}`}
                            >
                                {exp.date.replace(' - ', ' – ')}
                            </span>
                        </div>
                        <ul className="resume-bullets">
                            {exp.activeHighlights.map((bullet) => (
                                <li key={bullet}>{bullet}</li>
                            ))}
                        </ul>
                    </div>
                );

                list.push({
                    id: `exp-${exp.id}`,
                    kind: idx === 0 ? 'section-start' : 'exp-item',
                    sectionKey: 'experience',
                    node:
                        idx === 0 ? (
                            <div className="resume-flow-section-start">
                                <h2 className="resume-section-heading">Experiência Profissional</h2>
                                {entryNode}
                            </div>
                        ) : (
                            <div className="resume-flow-exp-item">{entryNode}</div>
                        ),
                });
            });
        };

        const addEducationBlocks = () => {
            orderedEducation.forEach((edu, idx) => {
                const eduNode = (
                    <div className="resume-entry">
                        <div className="resume-entry-top">
                            <h3>{edu.title}</h3>
                            <span
                                className={`resume-entry-date ${edu.current ? 'is-current' : ''}`}
                            >
                                {edu.date}
                            </span>
                        </div>
                        <p className="resume-entry-org">{edu.institution}</p>
                    </div>
                );

                list.push({
                    id: `edu-${edu.id}`,
                    kind: idx === 0 ? 'section-start' : 'edu-item',
                    sectionKey: 'education',
                    node:
                        idx === 0 ? (
                            <div className="resume-flow-section-start">
                                <h2 className="resume-section-heading">Formação Acadêmica</h2>
                                {eduNode}
                            </div>
                        ) : (
                            <div className="resume-flow-edu-item">{eduNode}</div>
                        ),
                });
            });
        };

        const addSkillsBlocks = () => {
            skillGroups.forEach((group, idx) => {
                const isLast = idx === skillGroups.length - 1;
                const rowNode = (
                    <div className={`resume-skill-row ${isLast ? 'is-last-skill' : ''}`}>
                        <span className="resume-skill-cat">{group.label}</span>
                        <span className="resume-skill-values">
                            {group.items.join('  •  ')}
                        </span>
                    </div>
                );

                list.push({
                    id: `skill-${group.label}`,
                    kind: idx === 0 ? 'section-start' : 'skill-item',
                    sectionKey: 'skills',
                    node:
                        idx === 0 ? (
                            <div className="resume-flow-section-start">
                                <h2 className="resume-section-heading">Competências Técnicas</h2>
                                {rowNode}
                            </div>
                        ) : (
                            rowNode
                        ),
                });
            });
        };

        const addProjectsBlocks = () => {
            if (selectedProjects.length === 0) return;

            const projectRows = [];
            if (useTwoColProjects) {
                for (let i = 0; i < selectedProjects.length; i += 2) {
                    projectRows.push(selectedProjects.slice(i, i + 2));
                }
            } else {
                selectedProjects.forEach((p) => projectRows.push([p]));
            }

            const headingLabel = profile.projectsHeading || 'Projetos em Destaque';

            projectRows.forEach((row, idx) => {
                const rowNode = (
                    <div
                        className={`resume-projects-row ${useTwoColProjects ? 'is-two-col' : ''}`}
                    >
                        {row.map((project) => (
                            <ProjectCardBlock key={project.id} project={project} />
                        ))}
                    </div>
                );

                list.push({
                    id: `proj-row-${row.map((p) => p.id).join('-')}`,
                    kind: idx === 0 ? 'section-start' : 'proj-item',
                    sectionKey: 'projects',
                    node:
                        idx === 0 ? (
                            <div className="resume-flow-section-start">
                                <h2 className="resume-section-heading">{headingLabel}</h2>
                                {rowNode}
                            </div>
                        ) : (
                            <div className="resume-flow-proj-item">{rowNode}</div>
                        ),
                });
            });
        };

        const addBottomBlocks = () => {
            const hasCourses = selectedCourses.length > 0;
            if (!hasCourses && !showAdditionalInfo) return;

            if (hasCourses && showAdditionalInfo) {
                const rowCount = Math.max(selectedCourses.length, additionalInfoData.length);
                for (let idx = 0; idx < rowCount; idx += 1) {
                    const curso = selectedCourses[idx] || null;
                    const info = additionalInfoData[idx] || null;

                    list.push({
                        id: `bottom-pair-${idx}`,
                        kind: idx === 0 ? 'section-start' : 'bottom-pair-item',
                        sectionKey: 'bottom',
                        node: (
                            <div className="resume-bottom-pair-row">
                                <div className="resume-bottom-pair-col">
                                    {idx === 0 && (
                                        <h2 className="resume-section-heading">Cursos</h2>
                                    )}
                                    {curso && (
                                        <div className="resume-course-single-item">
                                            <strong>{curso.title}</strong>
                                            <span className="resume-course-meta-line">
                                                <span>{curso.meta}</span>
                                                {curso.statusType === 'concluido' &&
                                                    curso.certificateUrl && (
                                                        <>
                                                            <span aria-hidden="true"> · </span>
                                                            <a
                                                                href={curso.certificateUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="resume-course-cert-link"
                                                            >
                                                                Certificado ↗
                                                            </a>
                                                        </>
                                                    )}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="resume-bottom-pair-col">
                                    {idx === 0 && (
                                        <h2 className="resume-section-heading">
                                            Informações Adicionais
                                        </h2>
                                    )}
                                    {info && (
                                        <ul className="resume-bullets resume-additional-list">
                                            <li>
                                                <strong>{info.label}:</strong> {info.value}
                                            </li>
                                        </ul>
                                    )}
                                </div>
                            </div>
                        ),
                    });
                }
                return;
            }

            if (hasCourses) {
                selectedCourses.forEach((curso, idx) => {
                    const itemNode = (
                        <div className="resume-course-single-item">
                            <strong>{curso.title}</strong>
                            <span className="resume-course-meta-line">
                                <span>{curso.meta}</span>
                                {curso.statusType === 'concluido' && curso.certificateUrl && (
                                    <>
                                        <span aria-hidden="true"> · </span>
                                        <a
                                            href={curso.certificateUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="resume-course-cert-link"
                                        >
                                            Certificado ↗
                                        </a>
                                    </>
                                )}
                            </span>
                        </div>
                    );
                    list.push({
                        id: `course-${curso.id}`,
                        kind: idx === 0 ? 'section-start' : 'course-item',
                        sectionKey: 'bottom',
                        node:
                            idx === 0 ? (
                                <div className="resume-flow-section-start">
                                    <h2 className="resume-section-heading">Cursos</h2>
                                    {itemNode}
                                </div>
                            ) : (
                                itemNode
                            ),
                    });
                });
            }

            if (showAdditionalInfo) {
                additionalInfoData.forEach((info, idx) => {
                    const itemNode = (
                        <ul className="resume-bullets resume-additional-list">
                            <li>
                                <strong>{info.label}:</strong> {info.value}
                            </li>
                        </ul>
                    );
                    list.push({
                        id: `info-${info.id}`,
                        kind: idx === 0 ? 'section-start' : 'info-item',
                        sectionKey: 'bottom',
                        node:
                            idx === 0 ? (
                                <div className="resume-flow-section-start">
                                    <h2 className="resume-section-heading">
                                        Informações Adicionais
                                    </h2>
                                    {itemNode}
                                </div>
                            ) : (
                                itemNode
                            ),
                    });
                });
            }
        };

        const sectionOrder = profile.sectionOrder || [
            'experience',
            'education',
            'skills',
            'projects',
            'bottom',
        ];

        sectionOrder.forEach((sectionKey) => {
            switch (sectionKey) {
                case 'experience':
                    addExperienceBlocks();
                    break;
                case 'education':
                    addEducationBlocks();
                    break;
                case 'skills':
                    addSkillsBlocks();
                    break;
                case 'projects':
                    addProjectsBlocks();
                    break;
                case 'bottom':
                    addBottomBlocks();
                    break;
                default:
                    break;
            }
        });

        return list;
    }, [
        profile,
        profileData,
        additionalInfoData,
        linkedin,
        github,
        orderedExperiences,
        orderedEducation,
        skillGroups,
        selectedProjects,
        useTwoColProjects,
        selectedCourses,
        showAdditionalInfo,
    ]);

    const measureRootRef = useRef(null);
    const measureContainerRef = useRef(null);
    const rulerRef = useRef(null);
    const [layoutResult, setLayoutResult] = useState({ pageSplits: null, autoFitTier: 0 });

    const computeSmartLayout = () => {
        const measureRoot = measureRootRef.current;
        const container = measureContainerRef.current;
        const ruler = rulerRef.current;
        if (!measureRoot || !container || !ruler) return;
        if (container.children.length !== blocks.length) return;

        const tiersToTry = isCompact ? [0, 3] : [0, 1, 2, 3];
        const projectsShouldFitOnPage1 =
            selectedProjects.length > 0 && selectedProjects.length <= 8;

        const evaluateTier = (tier) => {
            AUTOFIT_CLASSES.forEach((cls) => {
                if (cls) {
                    measureRoot.classList.remove(cls);
                    container.classList.remove(cls);
                }
            });
            const cls = AUTOFIT_CLASSES[tier];
            if (cls) {
                measureRoot.classList.add(cls);
                container.classList.add(cls);
            }

            const maxPageHeight = ruler.offsetHeight;
            if (!maxPageHeight || maxPageHeight < 200) {
                return null;
            }

            const pages = paginateSmart(container, blocks, maxPageHeight);
            const projectsOnPage1 = areAllBlocksOfSectionOnPage(pages, blocks, 'projects', 0);
            const splitDetected = hasAnySplitSection(pages, blocks);
            return { tier, pages, projectsOnPage1, splitDetected };
        };

        const results = tiersToTry.map(evaluateTier).filter(Boolean);

        // Limpa classes temporárias do medidor oculto
        AUTOFIT_CLASSES.forEach((cls) => {
            if (cls) {
                measureRoot.classList.remove(cls);
                container.classList.remove(cls);
            }
        });

        if (results.length === 0) return;

        const base = results[0];
        let chosen = base;

        if (base.pages.length === 1) {
            // Todo o currículo já cabe perfeitamente em 1 folha no espaçamento padrão
            chosen = base;
        } else if (projectsShouldFitOnPage1 && !base.projectsOnPage1) {
            // Auto-adapta espaçamento para comportar até 8 projetos juntos na Página 1 sem empurrar o último card
            const firstWithAllProjectsOnPage1 = results.find((r) => r.projectsOnPage1);
            if (firstWithAllProjectsOnPage1) {
                chosen = firstWithAllProjectsOnPage1;
            } else {
                const noSplit = results.find((r) => !r.splitDetected);
                chosen = noSplit || results[results.length - 1];
            }
        } else if (base.splitDetected) {
            // Se alguma seção acabou dividida, tenta o menor ajuste que mantenha blocos íntegros
            const noSplit = results.find((r) => !r.splitDetected);
            if (noSplit) {
                chosen = noSplit;
            }
        } else if (!isCompact && selectedProjects.length <= 4) {
            // Em currículos mais enxutos (até 4 projetos), se um ajuste leve (tier 1) encaixa tudo em 1 folha sem apertar, usa
            const gentleSinglePage = results.find((r) => r.tier <= 1 && r.pages.length === 1);
            if (gentleSinglePage) {
                chosen = gentleSinglePage;
            }
        }

        const nextKey = `${chosen.tier}::${chosen.pages.map((p) => p.join(',')).join('|')}`;
        setLayoutResult((prev) => {
            const prevKey = prev.pageSplits
                ? `${prev.autoFitTier}::${prev.pageSplits.map((p) => p.join(',')).join('|')}`
                : '';
            return prevKey === nextKey
                ? prev
                : { pageSplits: chosen.pages, autoFitTier: chosen.tier };
        });
    };

    useLayoutEffect(() => {
        computeSmartLayout();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [blocks, isCompact, theme]);

    useEffect(() => {
        let active = true;
        if (document.fonts?.ready) {
            document.fonts.ready.then(() => {
                if (active) computeSmartLayout();
            });
        }

        const handleResize = () => computeSmartLayout();
        window.addEventListener('resize', handleResize);
        return () => {
            active = false;
            window.removeEventListener('resize', handleResize);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [blocks, isCompact, theme]);

    const resolvedPages = useMemo(() => {
        const { pageSplits } = layoutResult;
        if (!pageSplits) {
            return [blocks.map((_, i) => i)];
        }
        const valid = pageSplits.every((page) =>
            page.every((idx) => idx >= 0 && idx < blocks.length)
        );
        const total = pageSplits.reduce((sum, p) => sum + p.length, 0);
        if (!valid || total !== blocks.length) {
            return [blocks.map((_, i) => i)];
        }
        return pageSplits;
    }, [layoutResult, blocks]);

    const autoFitClass = AUTOFIT_CLASSES[layoutResult.autoFitTier] || '';
    const baseSheetClasses = [
        isCompact ? 'is-compact' : '',
        theme === 'classic' ? 'theme-classic' : '',
    ]
        .filter(Boolean)
        .join(' ');
    const sheetClasses = [baseSheetClasses, autoFitClass].filter(Boolean).join(' ');

    return (
        <div
            className={`resume-sheets-root ${sheetClasses}`}
            aria-label={`Currículo de ${profileData.fullName}`}
        >
            {/* Medidor oculto na escala fixa A4 (210mm) para auto-adaptação sem flicker */}
            <div
                className={`resume-measure-sandbox no-print ${baseSheetClasses}`}
                ref={measureRootRef}
                aria-hidden="true"
            >
                <div className="resume-a4-ruler" ref={rulerRef} />
                <div
                    className={`resume-paper resume-measure-paper ${baseSheetClasses}`}
                    ref={measureContainerRef}
                >
                    {blocks.map((block) => (
                        <div key={block.id} className={`resume-block resume-block-${block.kind}`}>
                            {block.node}
                        </div>
                    ))}
                </div>
            </div>

            {/* Folhas A4 com paginação inteligente por bloco/seção */}
            <div className="resume-sheets-stack">
                {resolvedPages.map((pageIndices, pageIdx) => {
                    const sectionGroups = groupPageBlocksBySection(pageIndices, blocks);
                    return (
                        <article
                            key={`sheet-${pageIdx}`}
                            className={`resume-paper resume-sheet ${sheetClasses}`}
                        >
                            <div className="resume-paper-content">
                                {sectionGroups.map((group) => {
                                    const keepSectionTogether =
                                        group.sectionKey === 'header' ||
                                        group.sectionKey === 'education' ||
                                        group.sectionKey === 'skills' ||
                                        (group.sectionKey === 'bottom' &&
                                            group.items.length <= 6) ||
                                        (group.sectionKey === 'experience' &&
                                            group.items.length <= 2);

                                    return (
                                        <section
                                            key={`${pageIdx}-${group.sectionKey}`}
                                            className={`resume-doc-section resume-section-${group.sectionKey} ${keepSectionTogether ? 'is-keep-together' : ''}`}
                                        >
                                            {group.items.map(({ block, posInPage }) => {
                                                const isDocFirst =
                                                    pageIdx === 0 && posInPage === 0;
                                                return (
                                                    <div
                                                        key={block.id}
                                                        className={`resume-block resume-block-${block.kind} ${posInPage === 0 ? 'is-sheet-first' : ''} ${isDocFirst ? 'is-doc-first' : ''}`}
                                                    >
                                                        {block.node}
                                                    </div>
                                                );
                                            })}
                                        </section>
                                    );
                                })}
                            </div>

                            {/* Rodapé da prévia em cada folha A4 (na impressão o @page assume) */}
                            <footer className="resume-paper-footer">
                                <span>{profileData.fullName}</span>
                                <span>{profileData.siteDisplay}</span>
                            </footer>
                        </article>
                    );
                })}
            </div>
        </div>
    );
}

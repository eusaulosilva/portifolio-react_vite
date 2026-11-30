import { doc, getDoc, setDoc } from 'firebase/firestore/lite';
import {
    aboutHighlights as defaultAboutHighlights,
    additionalInfoData as defaultAdditionalInfo,
    coursesData as defaultCourses,
    educationData as defaultEducation,
    experienceData as defaultExperiences,
    profileData as defaultProfile,
    projectsData as defaultProjects,
    resumeProfiles as defaultResumeProfiles,
    skillCategories as defaultSkillCategories,
    skillsData as defaultSkills,
    socialLinks as defaultSocialLinks,
} from '../data';
import { DEFAULT_PROJECT_CATEGORIES } from '../data/resume';
import { getFirebaseDb, isFirebaseConfigured } from './firebase';
import { isFirestoreMediaRef } from './mediaStore';

const COLLECTION_NAME = 'portfolio';
const DOCUMENT_ID = 'content';
const LOCAL_CACHE_KEY = 'portfolio_firestore_cache_v6';
const PROFILES_SCHEMA_VERSION = 3;
const LEGACY_EXTRA_PROFILE_IDS = new Set([
    'frontend',
    'backend',
    'automacao',
    'ti',
    'administrativo',
]);

export const LOCAL_PROJECT_IMAGES = Object.fromEntries(
    defaultProjects.map((project) => [project.id, project.img])
);

export function buildCourseMeta(course) {
    const statusType =
        course.statusType || (course.inProgress ? 'em_andamento' : 'concluido');

    if (statusType === 'em_andamento') {
        const parts = [
            course.provider,
            course.workload,
            'Em andamento',
            course.startDate ? `Início ${course.startDate}` : '',
            course.expectedEndDate ? `Prev. ${course.expectedEndDate}` : '',
            course.progress || '',
        ].filter(Boolean);
        return parts.join(' • ');
    }

    const completionLabel = course.completionDate
        ? `Concluído em ${course.completionDate}`
        : course.status && !course.status.toLowerCase().includes('andamento')
          ? course.status
          : 'Concluído';

    return [course.provider, course.workload, completionLabel].filter(Boolean).join(' • ');
}

export function getDefaultPortfolioContent() {
    return {
        profilesSchemaVersion: PROFILES_SCHEMA_VERSION,
        profile: {
            ...defaultProfile,
        },
        socialLinks: defaultSocialLinks.map((item) => ({ ...item })),
        aboutHighlights: defaultAboutHighlights.map((item) => ({ ...item })),
        experiences: defaultExperiences.map((exp) => ({
            ...exp,
            highlights: [...(exp.highlights || [])],
            highlightsByProfile: exp.highlightsByProfile
                ? Object.fromEntries(
                      Object.entries(exp.highlightsByProfile).map(([k, v]) => [k, [...(v || [])]])
                  )
                : undefined,
        })),
        education: defaultEducation.map((edu) => ({ ...edu })),
        courses: defaultCourses.map((course) => ({
            ...course,
            tags: [...(course.tags || [])],
        })),
        additionalInfo: defaultAdditionalInfo.map((info) => ({ ...info })),
        skillCategories: [...defaultSkillCategories],
        skills: defaultSkills.map((skill) => ({ ...skill })),
        customProjectCategories: [...DEFAULT_PROJECT_CATEGORIES],
        projects: defaultProjects.map((project) => ({
            ...project,
            imgKey: project.id,
            techs: [...(project.techs || [])],
        })),
        resumeProfiles: defaultResumeProfiles.map((profile) => ({
            ...profile,
            sectionOrder: [...(profile.sectionOrder || [])],
            experienceOrder: [...(profile.experienceOrder || [])],
            educationOrder: [...(profile.educationOrder || [])],
            skillGroups: (profile.skillGroups || []).map((group) => ({
                ...group,
                items: [...(group.items || [])],
            })),
            projectIds: [...(profile.projectIds || [])],
            courseIds: [...(profile.courseIds || [])],
        })),
        updatedAt: null,
    };
}

function buildGeralSkillGroups(skills, skillCategories) {
    const categories = Array.from(
        new Set([...skillCategories, ...skills.map((s) => s.category).filter(Boolean)])
    );
    return categories
        .map((category) => ({
            label: category === 'Backend & Outras' ? 'Back-end & Outras' : category,
            items: skills.filter((s) => s.category === category).map((s) => s.name),
        }))
        .filter((group) => group.items.length > 0);
}

function isPersistedImageValue(value) {
    return (
        isFirestoreMediaRef(value) ||
        value.startsWith('http://') ||
        value.startsWith('https://') ||
        value.startsWith('data:image/')
    );
}

function hydrateProjectImage(project) {
    const rawImg = typeof project.img === 'string' ? project.img.trim() : '';
    if (isPersistedImageValue(rawImg)) {
        return rawImg;
    }

    const fallbackKey = project.imgKey || project.id;
    return LOCAL_PROJECT_IMAGES[fallbackKey] || rawImg || '';
}

function inferCourseCompletionDate(course) {
    if (course.completionDate) return course.completionDate;
    const match = (course.status || '').match(/(\d{2}\/\d{4}|\d{4})/);
    return match ? match[1] : '';
}

export function normalizePortfolioContent(raw) {
    const defaults = getDefaultPortfolioContent();
    if (!raw || typeof raw !== 'object') {
        return normalizePortfolioContent(defaults);
    }

    // Preserva parágrafos originais e negritos do "Sobre mim" (restaurando caso o Firestore tenha a versão antiga sem marcação **...** ou achatada)
    const isLegacyDefaultWithoutFormatting = (text) => {
        const compact = String(text || '')
            .replace(/\s+/g, ' ')
            .trim();
        return (
            !String(text || '').includes('**') &&
            compact.startsWith('Sou bacharel em Ciência da Computação pelo UDF') &&
            compact.includes('Campus Party')
        );
    };

    let rawAboutText = defaults.profile.aboutText;
    if (typeof raw.profile?.aboutText === 'string' && raw.profile.aboutText.trim()) {
        const trimmedAbout = raw.profile.aboutText.trim();
        rawAboutText = isLegacyDefaultWithoutFormatting(trimmedAbout)
            ? defaults.profile.aboutText
            : trimmedAbout;
    } else if (
        Array.isArray(raw.profile?.aboutParagraphs) &&
        raw.profile.aboutParagraphs.length > 0
    ) {
        const joinedParagraphs = raw.profile.aboutParagraphs
            .map((p) => String(p).trim())
            .filter(Boolean)
            .join('\n\n');
        rawAboutText = isLegacyDefaultWithoutFormatting(joinedParagraphs)
            ? defaults.profile.aboutText
            : joinedParagraphs;
    }

    const fixLegacyBrand = (value) =>
        typeof value === 'string'
            ? value.replace(/da\.dev/gi, 'da Silva').replace(/Saulo\.dev/gi, 'Saulo Silva')
            : value;

    const mergedProfile = {
        ...defaults.profile,
        ...(raw.profile || {}),
        aboutText: rawAboutText,
    };

    const profile = {
        ...mergedProfile,
        name: fixLegacyBrand(mergedProfile.name),
        fullName: fixLegacyBrand(mergedProfile.fullName),
        description: fixLegacyBrand(mergedProfile.description),
        brandAccent:
            mergedProfile.brandAccent === '.dev' ? ' Silva' : mergedProfile.brandAccent,
    };

    const socialLinks = Array.isArray(raw.socialLinks)
        ? raw.socialLinks.map((item) => ({ ...item }))
        : defaults.socialLinks;

    const aboutHighlights = Array.isArray(raw.aboutHighlights)
        ? raw.aboutHighlights.map((item) => ({ ...item }))
        : defaults.aboutHighlights;

    const experiences = Array.isArray(raw.experiences)
        ? raw.experiences.map((exp) => {
              const baseHighlights = Array.isArray(exp.highlights) ? exp.highlights : [];
              const existingMap = exp.highlightsByProfile || {};
              return {
                  ...exp,
                  current: Boolean(exp.current),
                  highlights: baseHighlights,
                  highlightsByProfile: {
                      ...existingMap,
                      geral:
                          Array.isArray(existingMap.geral) && existingMap.geral.length > 0
                              ? existingMap.geral
                              : baseHighlights,
                      dev:
                          Array.isArray(existingMap.dev) && existingMap.dev.length > 0
                              ? existingMap.dev
                              : baseHighlights,
                      dados:
                          Array.isArray(existingMap.dados) && existingMap.dados.length > 0
                              ? existingMap.dados
                              : baseHighlights,
                  },
              };
          })
        : defaults.experiences;

    const education = Array.isArray(raw.education)
        ? raw.education.map((edu) => ({ ...edu, current: Boolean(edu.current) }))
        : defaults.education;

    const courses = Array.isArray(raw.courses)
        ? raw.courses.map((course) => {
              const statusType =
                  course.statusType === 'em_andamento' || course.statusType === 'concluido'
                      ? course.statusType
                      : course.inProgress ||
                          (course.status || '').toLowerCase().includes('andamento')
                        ? 'em_andamento'
                        : 'concluido';

              const normalized = {
                  ...course,
                  statusType,
                  inProgress: statusType === 'em_andamento',
                  workload: course.workload || '',
                  startDate: course.startDate || '',
                  expectedEndDate: course.expectedEndDate || '',
                  progress: course.progress || '',
                  completionDate:
                      statusType === 'concluido' ? inferCourseCompletionDate(course) : '',
                  certificateUrl: course.certificateUrl || '',
                  status:
                      statusType === 'em_andamento'
                          ? 'Em andamento'
                          : inferCourseCompletionDate(course)
                            ? `Concluído em ${inferCourseCompletionDate(course)}`
                            : 'Concluído',
                  tags: Array.isArray(course.tags) ? course.tags : [],
              };

              const meta = buildCourseMeta(normalized);
              return {
                  ...normalized,
                  meta,
                  text: `${normalized.title} - ${meta}.`,
              };
          })
        : defaults.courses;

    const additionalInfo = Array.isArray(raw.additionalInfo)
        ? raw.additionalInfo.map((info) => ({ ...info }))
        : defaults.additionalInfo;

    const skills = Array.isArray(raw.skills)
        ? raw.skills.map((skill) => ({
              ...skill,
              customIcon: Boolean(skill.customIcon),
          }))
        : defaults.skills;

    const baseSkillCategories =
        Array.isArray(raw.skillCategories) && raw.skillCategories.length > 0
            ? raw.skillCategories
            : defaults.skillCategories;

    const skillCategories = Array.from(
        new Set([...baseSkillCategories, ...skills.map((s) => s.category).filter(Boolean)])
    );

    const projects = Array.isArray(raw.projects)
        ? raw.projects.map((project) => ({
              ...project,
              techs: Array.isArray(project.techs) ? project.techs : [],
              img: hydrateProjectImage(project),
          }))
        : defaults.projects.map((project) => ({
              ...project,
              img: hydrateProjectImage(project),
          }));

    const customProjectCategories = Array.from(
        new Set([
            ...(Array.isArray(raw.customProjectCategories)
                ? raw.customProjectCategories
                : DEFAULT_PROJECT_CATEGORIES),
            ...projects.map((p) => p.category).filter(Boolean),
        ])
    );

    const projectCategories = [
        'Todos',
        ...Array.from(new Set(projects.map((p) => p.category).filter(Boolean))),
    ];

    const allProjectIds = projects.map((p) => p.id);
    const allCourseIds = courses.map((c) => c.id);
    const allExpIds = experiences.map((e) => e.id);
    const allEduIds = education.map((e) => e.id);

    // Mantém os 3 focos essenciais e qualquer categoria criada manualmente pelo usuário
    const storedProfiles =
        Array.isArray(raw.resumeProfiles) && raw.resumeProfiles.length > 0
            ? raw.resumeProfiles
            : defaults.resumeProfiles;

    const mergedRawProfiles =
        raw.profilesSchemaVersion === 2
            ? storedProfiles.filter((p) => !LEGACY_EXTRA_PROFILE_IDS.has(p.id))
            : [...storedProfiles];

    if (!mergedRawProfiles.some((p) => p.id === 'geral')) {
        mergedRawProfiles.unshift(defaults.resumeProfiles[0]);
    }

    const resumeProfiles = mergedRawProfiles.map((prof) => {
        const defaultMatch = defaults.resumeProfiles.find((d) => d.id === prof.id);
        const isGeral = prof.id === 'geral';

        const validProjectIds = isGeral
            ? allProjectIds
            : (prof.projectIds || defaultMatch?.projectIds || []).filter((id) =>
                  allProjectIds.includes(id)
              );

        const validCourseIds = isGeral
            ? allCourseIds
            : (prof.courseIds || defaultMatch?.courseIds || []).filter((id) =>
                  allCourseIds.includes(id)
              );

        return {
            sectionOrder: ['experience', 'education', 'skills', 'projects', 'bottom'],
            projectsHeading: 'Projetos em Destaque',
            ...(defaultMatch || {}),
            ...prof,
            slug: (prof.slug || prof.id).toLowerCase(),
            experienceOrder: allExpIds,
            educationOrder: allEduIds,
            skillGroups: isGeral
                ? buildGeralSkillGroups(skills, skillCategories)
                : Array.isArray(prof.skillGroups) && prof.skillGroups.length > 0
                  ? prof.skillGroups
                  : defaultMatch?.skillGroups || buildGeralSkillGroups(skills, skillCategories),
            projectIds: validProjectIds,
            courseIds: validCourseIds,
        };
    });

    return {
        profilesSchemaVersion: PROFILES_SCHEMA_VERSION,
        profile,
        socialLinks,
        aboutHighlights,
        experiences,
        education,
        courses,
        additionalInfo,
        skillCategories,
        skills,
        customProjectCategories,
        projects,
        projectCategories,
        resumeProfiles,
        updatedAt: raw.updatedAt || null,
    };
}

function sanitizeForFirestore(data) {
    const cleanProjects = (data.projects || []).map((project) => {
        const rawImg = typeof project.img === 'string' ? project.img.trim() : '';
        const keepImg = isPersistedImageValue(rawImg);

        const entry = {
            id: project.id,
            title: project.title || '',
            resumeTitle: project.resumeTitle || project.title || '',
            category: project.category || 'Geral',
            description: project.description || '',
            resumeDescription: project.resumeDescription || project.description || '',
            techs: Array.isArray(project.techs) ? project.techs : [],
            img: keepImg ? rawImg : '',
        };

        if (project.imgKey || LOCAL_PROJECT_IMAGES[project.id]) {
            entry.imgKey = project.imgKey || project.id;
        }
        if (project.link) entry.link = project.link;
        if (project.demo) entry.demo = project.demo;
        if (project.recursiveDemo) entry.recursiveDemo = true;

        return entry;
    });

    return JSON.parse(
        JSON.stringify({
            profilesSchemaVersion: PROFILES_SCHEMA_VERSION,
            profile: data.profile,
            socialLinks: data.socialLinks,
            aboutHighlights: data.aboutHighlights,
            experiences: data.experiences,
            education: data.education,
            courses: data.courses,
            additionalInfo: data.additionalInfo,
            skillCategories: data.skillCategories,
            skills: data.skills,
            customProjectCategories: data.customProjectCategories || DEFAULT_PROJECT_CATEGORIES,
            projects: cleanProjects,
            resumeProfiles: data.resumeProfiles,
            updatedAt: new Date().toISOString(),
        })
    );
}

export function readCachedPortfolioContent() {
    if (typeof window === 'undefined') return null;
    try {
        const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
        if (!raw) return null;
        return normalizePortfolioContent(JSON.parse(raw));
    } catch {
        return null;
    }
}

export function writeCachedPortfolioContent(content) {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(sanitizeForFirestore(content)));
    } catch {
        // Ignora quota exceeded em navegação privada
    }
}

export async function fetchPortfolioFromFirestore() {
    if (!isFirebaseConfigured) {
        return { exists: false, data: null, configured: false };
    }

    const db = getFirebaseDb();
    if (!db) {
        return { exists: false, data: null, configured: false };
    }

    const ref = doc(db, COLLECTION_NAME, DOCUMENT_ID);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
        return { exists: false, data: null, configured: true };
    }

    const normalized = normalizePortfolioContent(snap.data());
    writeCachedPortfolioContent(normalized);
    return { exists: true, data: normalized, configured: true };
}

export async function savePortfolioToFirestore(nextContent) {
    const db = getFirebaseDb();
    if (!db) {
        throw new Error(
            'Firebase não está configurado. Preencha as variáveis VITE_FIREBASE_* no .env.'
        );
    }

    const payload = sanitizeForFirestore(nextContent);
    const ref = doc(db, COLLECTION_NAME, DOCUMENT_ID);
    await setDoc(ref, payload);

    const normalized = normalizePortfolioContent(payload);
    writeCachedPortfolioContent(normalized);
    return normalized;
}

export function formatFirestoreError(error) {
    const code = error?.code || '';
    if (code === 'permission-denied') {
        return 'Permissão negada no Firestore. Verifique se as regras (firestore.rules) permitem seu e-mail em /portfolio e /portfolio_media.';
    }
    if (code === 'unavailable') {
        return 'Firestore indisponível no momento. Verifique sua conexão e tente novamente.';
    }
    if (code === 'invalid-argument') {
        return 'Os dados excedem o limite permitido pelo Firestore.';
    }
    return error?.message || 'Não foi possível salvar no Firestore.';
}

import {
    coursesData as defaultCoursesData,
    projectsData as defaultProjectsData,
    resumeProfiles as defaultResumeProfiles,
} from '../data';

const PROFILE_TO_CODE = {
    geral: 'g',
    dev: 'v',
    dados: 'd',
};

const CODE_TO_PROFILE = {
    g: 'geral',
    v: 'dev',
    d: 'dados',
};

function arraysEqualExact(a, b) {
    return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function isPresetUnchanged(config, profile) {
    return (
        config.theme === 'purple' &&
        config.density === 'comfortable' &&
        config.showAdditionalInfo !== false &&
        arraysEqualExact(config.projectIds, profile.projectIds) &&
        arraysEqualExact(config.courseIds, profile.courseIds)
    );
}

export function isEncodedResumeSlug(slug) {
    const normalized = (slug || '').trim().toLowerCase();
    return (
        normalized.startsWith('v-') ||
        normalized.startsWith('v2-') ||
        normalized.startsWith('v3-')
    );
}

/**
 * Codifica qualquer configuração personalizada em um ID curto universal.
 * Mantém 100% compatibilidade com links legados v- / v2- e suporta categorias customizadas em v3-.
 */
export function encodeShortResumeId(
    config,
    { projects = defaultProjectsData, courses = defaultCoursesData } = {}
) {
    let flags = 0;
    if (config.theme === 'classic') flags |= 1;
    if (config.density === 'compact') flags |= 2;
    if (config.showAdditionalInfo === false) flags |= 8;
    const flagsHex = flags.toString(16);

    let projMask = 0n;
    projects.forEach((project, idx) => {
        if (config.projectIds.includes(project.id)) {
            projMask |= 1n << BigInt(idx);
        }
    });

    const projHex = projMask.toString(16).padStart(2, '0');
    const courseTokens = config.courseIds
        .map((id) => courses.findIndex((c) => c.id === id))
        .filter((idx) => idx >= 0 && idx < 35)
        .map((idx) => idx.toString(36))
        .join('');

    const shortCode = PROFILE_TO_CODE[config.profileId];
    if (!shortCode) {
        const safeSlug = String(config.profileId || 'geral')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '');
        return `v3-${safeSlug}-${flagsHex}-${projHex}-${courseTokens || 'z'}`;
    }

    const needsWideMask = projects.length > 8 || projMask > 0xffn;
    if (needsWideMask) {
        return `v2-${shortCode}${flagsHex}-${projHex}-${courseTokens || 'z'}`;
    }

    return `v-${shortCode}${flagsHex}${projHex}${courseTokens || 'n'}`;
}

export function decodeShortResumeId(
    slug,
    { projects = defaultProjectsData, courses = defaultCoursesData } = {}
) {
    const normalized = (slug || '').trim().toLowerCase();

    // Formato v3 (suporta qualquer categoria/foco customizado criado no admin)
    if (normalized.startsWith('v3-')) {
        const parts = normalized.slice(3).split('-');
        if (parts.length < 4) return null;
        const [profileSlug, flagsHex, projHex, coursesPart] = parts;
        const flags = parseInt(flagsHex, 16);
        if (!profileSlug || Number.isNaN(flags)) return null;

        let projMask;
        try {
            projMask = BigInt(`0x${projHex}`);
        } catch {
            return null;
        }

        const projectIds = projects
            .filter((_, idx) => (projMask & (1n << BigInt(idx))) !== 0n)
            .map((p) => p.id);

        const courseIds =
            coursesPart === 'z'
                ? []
                : Array.from(coursesPart)
                      .map((ch) => parseInt(ch, 36))
                      .filter((idx) => !Number.isNaN(idx) && idx >= 0 && idx < courses.length)
                      .map((idx) => courses[idx].id);

        return {
            profileId: profileSlug,
            theme: (flags & 1) !== 0 ? 'classic' : 'purple',
            density: (flags & 2) !== 0 ? 'compact' : 'comfortable',
            showAdditionalInfo: (flags & 8) === 0,
            projectIds,
            courseIds,
        };
    }

    // Formato v2 (mais de 8 projetos e até 35 cursos)
    if (normalized.startsWith('v2-')) {
        const parts = normalized.slice(3).split('-');
        if (parts.length < 3) return null;
        const [meta, projHex, coursesPart] = parts;
        if (!meta || meta.length < 2) return null;

        const profileId = CODE_TO_PROFILE[meta[0]];
        if (!profileId) return null;

        const flags = parseInt(meta[1], 16);
        if (Number.isNaN(flags)) return null;

        let projMask;
        try {
            projMask = BigInt(`0x${projHex}`);
        } catch {
            return null;
        }

        const projectIds = projects
            .filter((_, idx) => (projMask & (1n << BigInt(idx))) !== 0n)
            .map((p) => p.id);

        const courseIds =
            coursesPart === 'z'
                ? []
                : Array.from(coursesPart)
                      .map((ch) => parseInt(ch, 36))
                      .filter((idx) => !Number.isNaN(idx) && idx >= 0 && idx < courses.length)
                      .map((idx) => courses[idx].id);

        return {
            profileId,
            theme: (flags & 1) !== 0 ? 'classic' : 'purple',
            density: (flags & 2) !== 0 ? 'compact' : 'comfortable',
            showAdditionalInfo: (flags & 8) === 0,
            projectIds,
            courseIds,
        };
    }

    // Formato legado v-
    if (!normalized.startsWith('v-')) return null;

    const payload = normalized.slice(2);
    if (payload.length < 5) return null;

    const profileId = CODE_TO_PROFILE[payload[0]];
    if (!profileId) return null;

    const flags = parseInt(payload[1], 16);
    const projMask = parseInt(payload.slice(2, 4), 16);
    if (Number.isNaN(flags) || Number.isNaN(projMask)) return null;

    const projectIds = projects
        .filter((_, idx) => idx < 8 && (projMask & (1 << idx)) !== 0)
        .map((p) => p.id);

    const coursesPart = payload.slice(4);
    const courseIds =
        coursesPart === 'n'
            ? []
            : Array.from(coursesPart)
                  .map((ch) => parseInt(ch, 36))
                  .filter((idx) => !Number.isNaN(idx) && idx >= 0 && idx < courses.length)
                  .map((idx) => courses[idx].id);

    return {
        profileId,
        theme: (flags & 1) !== 0 ? 'classic' : 'purple',
        density: (flags & 2) !== 0 ? 'compact' : 'comfortable',
        showAdditionalInfo: (flags & 8) === 0,
        projectIds,
        courseIds,
    };
}

export function buildPublicResumePath(
    config,
    {
        projects = defaultProjectsData,
        courses = defaultCoursesData,
        profiles = defaultResumeProfiles,
    } = {}
) {
    const profile =
        profiles.find((p) => p.id === config.profileId || p.slug === config.profileId) ||
        profiles[0];

    if (isPresetUnchanged(config, profile)) {
        return profile.id === 'geral' ? '/cv' : `/cv/${profile.slug}`;
    }

    return `/cv/${encodeShortResumeId(config, { projects, courses })}`;
}

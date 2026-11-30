import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { BackToTop, Footer, Navbar } from './components/layout';
import { usePortfolioData } from './context/PortfolioDataContext';
import { About, Contact, Home, Projects, Resume, Skills } from './sections';
import { isAuthorizedAdmin, isFirebaseConfigured } from './services/firebase';
import {
    getCvRouteInfo,
    getSectionFromPath,
    isAdminPath,
    isStandaloneRoute,
    scrollToSection,
} from './utils/scroll';

const ResumeModal = lazy(() => import('./components/resume/ResumeModal'));
const AdminAuthGate = lazy(() => import('./components/admin/AdminAuthGate'));
const AdminDashboard = lazy(() => import('./components/admin/AdminDashboard'));

function resolveRouteView(pathname) {
    if (isAdminPath(pathname)) {
        return { type: 'admin', routeProfileId: null, versionSlug: null };
    }

    const cvRoute = getCvRouteInfo(pathname);
    if (cvRoute) {
        return {
            type: cvRoute.mode === 'builder' ? 'cv-builder' : 'cv-viewer',
            routeProfileId: cvRoute.profileId,
            versionSlug: cvRoute.versionSlug,
        };
    }

    return { type: 'portfolio', routeProfileId: null, versionSlug: null };
}

function getInitialRouteView() {
    if (typeof window === 'undefined') {
        return { type: 'portfolio', routeProfileId: null, versionSlug: null };
    }
    return resolveRouteView(window.location.pathname);
}

function App() {
    const { content } = usePortfolioData();
    const profileData = content.profile;
    const socialLinks = content.socialLinks;
    const skillsData = content.skills;

    const [routeView, setRouteView] = useState(getInitialRouteView);
    const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
    const previousPortfolioPathRef = useRef('/');

    useEffect(() => {
        if (!isFirebaseConfigured) return undefined;
        let active = true;
        let unsubscribe = null;

        import('./services/firebaseAuth')
            .then(({ subscribeToAuth }) => {
                if (!active) return;
                unsubscribe = subscribeToAuth((user) => {
                    if (active) {
                        setIsAdminAuthenticated(Boolean(user && isAuthorizedAdmin(user)));
                    }
                });
            })
            .catch(() => {
                if (active) setIsAdminAuthenticated(false);
            });

        return () => {
            active = false;
            unsubscribe?.();
        };
    }, []);

    const isDedicatedPage = routeView.type !== 'portfolio';

    useEffect(() => {
        document.body.classList.toggle('is-standalone-page', isDedicatedPage);
        return () => document.body.classList.remove('is-standalone-page');
    }, [isDedicatedPage]);

    const personStructuredData = useMemo(
        () => ({
            '@context': 'https://schema.org',
            '@type': 'Person',
            name: profileData.fullName,
            alternateName: profileData.name,
            url: profileData.siteUrl,
            jobTitle: profileData.role,
            email: `mailto:${profileData.email}`,
            address: {
                '@type': 'PostalAddress',
                addressLocality: 'Brasília',
                addressRegion: 'DF',
                addressCountry: 'BR',
            },
            sameAs: socialLinks
                .filter((item) => item.id === 'linkedin' || item.id === 'github')
                .map((item) => item.href),
            knowsAbout: skillsData.map((item) => item.name),
        }),
        [profileData, socialLinks, skillsData]
    );

    const navigateToAdmin = useCallback(() => {
        if (!isStandaloneRoute(window.location.pathname)) {
            previousPortfolioPathRef.current = window.location.pathname || '/';
        }
        if (window.location.pathname !== '/admin') {
            window.history.pushState({ view: 'admin' }, '', '/admin');
        }
        setRouteView({ type: 'admin', routeProfileId: null, versionSlug: null });
    }, []);

    const navigateToBuilder = useCallback(() => {
        if (!isStandaloneRoute(window.location.pathname)) {
            previousPortfolioPathRef.current = window.location.pathname || '/';
        }
        if (window.location.pathname !== '/cv/criar') {
            window.history.pushState({ view: 'cv-criar' }, '', '/cv/criar');
        }
        setRouteView({ type: 'cv-builder', routeProfileId: null, versionSlug: null });
    }, []);

    const navigateToPublicResume = useCallback(() => {
        if (!isStandaloneRoute(window.location.pathname)) {
            previousPortfolioPathRef.current = window.location.pathname || '/';
        }
        if (window.location.pathname !== '/cv') {
            window.history.pushState({ view: 'cv' }, '', '/cv');
        }
        setRouteView({ type: 'cv-viewer', routeProfileId: 'geral', versionSlug: null });
    }, []);

    const navigateToPortfolio = useCallback(() => {
        const targetPath = isStandaloneRoute(previousPortfolioPathRef.current)
            ? '/'
            : previousPortfolioPathRef.current;
        if (window.location.pathname !== targetPath) {
            window.history.pushState({ view: 'portfolio' }, '', targetPath);
        }
        setRouteView({ type: 'portfolio', routeProfileId: null, versionSlug: null });
    }, []);

    useEffect(() => {
        const syncFromLocation = (fromPopState = false) => {
            const nextView = resolveRouteView(window.location.pathname);
            if (nextView.type !== 'portfolio') {
                setRouteView(nextView);
                return;
            }

            if (fromPopState) {
                setRouteView(nextView);
            }

            if (window.location.hash) {
                const hashSection = window.location.hash.slice(1);
                scrollToSection(hashSection, null, {
                    updateHistory: true,
                    replace: true,
                });
                return;
            }

            const sectionId = getSectionFromPath(window.location.pathname);
            if (sectionId && (sectionId !== 'inicio' || fromPopState)) {
                scrollToSection(sectionId, null, { updateHistory: false });
            }
        };

        if (!isStandaloneRoute(window.location.pathname)) {
            syncFromLocation(false);
        }

        const handlePopState = () => syncFromLocation(true);
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    const handleSkipToContent = (event) => {
        scrollToSection('conteudo-principal', event);
        document.getElementById('conteudo-principal')?.focus();
    };

    const isPrivateArea = routeView.type === 'admin' || routeView.type === 'cv-builder';

    const pageTitle = (() => {
        if (routeView.type === 'admin') return `Painel Admin | ${profileData.name}`;
        if (routeView.type === 'cv-builder') return `Criar Currículo | ${profileData.name}`;
        if (routeView.type === 'cv-viewer') {
            const matchedProfile = (content.resumeProfiles || []).find(
                (p) =>
                    p.id === routeView.routeProfileId || p.slug === routeView.routeProfileId
            );
            if (matchedProfile && matchedProfile.id !== 'geral') {
                return `Currículo (${matchedProfile.label}) | ${profileData.name}`;
            }
            return `Currículo | ${profileData.name}`;
        }
        return `${profileData.name} | ${profileData.role}`;
    })();

    const resumeViewKey = `${routeView.type}-${routeView.routeProfileId || routeView.versionSlug || 'geral'}`;

    const helmetNode = (
        <Helmet>
            <html lang="pt-BR" />
            <title>{pageTitle}</title>
            {isPrivateArea && <meta name="robots" content="noindex, nofollow" />}
            <meta name="description" content={profileData.description} />
            <link rel="canonical" href={profileData.siteUrl} />

            <meta property="og:locale" content="pt_BR" />
            <meta property="og:title" content={`${profileData.name} | Portfólio Profissional`} />
            <meta property="og:description" content={profileData.description} />
            <meta property="og:type" content="website" />
            <meta property="og:url" content={profileData.siteUrl} />
            <meta property="og:image" content={profileData.ogImage} />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta
                property="og:image:alt"
                content={`${profileData.name} — ${profileData.role}`}
            />

            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={`${profileData.name} | ${profileData.role}`} />
            <meta name="twitter:description" content={profileData.description} />
            <meta name="twitter:image" content={profileData.ogImage} />
            <meta
                name="twitter:image:alt"
                content={`${profileData.name} — ${profileData.role}`}
            />

            <script type="application/ld+json">{JSON.stringify(personStructuredData)}</script>
        </Helmet>
    );

    // 1. Página dedicada exclusiva do Painel Admin (/admin e /login) — 100% desacoplada do currículo e do portfólio
    if (routeView.type === 'admin') {
        return (
            <>
                {helmetNode}
                <Suspense fallback={null}>
                    <AdminAuthGate
                        targetLabel="Acesso ao Painel Admin"
                        onBackToPortfolio={navigateToPortfolio}
                    >
                        {({ user, onLogout }) => (
                            <AdminDashboard
                                user={user}
                                onLogout={onLogout}
                                onOpenBuilder={navigateToBuilder}
                                onBackToPortfolio={navigateToPortfolio}
                            />
                        )}
                    </AdminAuthGate>
                </Suspense>
            </>
        );
    }

    // 2. Página dedicada e protegida do Montador de Currículo (/cv/criar)
    if (routeView.type === 'cv-builder') {
        return (
            <>
                {helmetNode}
                <Suspense fallback={null}>
                    <AdminAuthGate
                        targetLabel="Montar Currículo • Login"
                        onBackToPortfolio={navigateToPortfolio}
                    >
                        {({ onLogout }) => (
                            <ResumeModal
                                key={resumeViewKey}
                                isOpen
                                standalone
                                mode="builder"
                                routeProfileId={routeView.routeProfileId}
                                versionSlug={routeView.versionSlug}
                                onOpenAdmin={navigateToAdmin}
                                onLogout={onLogout}
                                onClose={navigateToPortfolio}
                            />
                        )}
                    </AdminAuthGate>
                </Suspense>
            </>
        );
    }

    // 3. Página dedicada pública de visualização direta do currículo (/cv, /cv/dados, /cv/dev, /cv/<categoria>, /cv/:id)
    if (routeView.type === 'cv-viewer') {
        return (
            <>
                {helmetNode}
                <Suspense fallback={null}>
                    <ResumeModal
                        key={resumeViewKey}
                        isOpen
                        standalone
                        mode="viewer"
                        routeProfileId={routeView.routeProfileId}
                        versionSlug={routeView.versionSlug}
                        onOpenAdmin={isAdminAuthenticated ? navigateToAdmin : undefined}
                        onClose={navigateToPortfolio}
                    />
                </Suspense>
            </>
        );
    }

    // 4. Portfólio público principal
    return (
        <div className="App">
            {helmetNode}

            <a className="skip-link" href="/" onClick={handleSkipToContent}>
                Pular para o conteúdo principal
            </a>

            <Navbar
                isAdminAuthenticated={isAdminAuthenticated}
                onOpenAdmin={navigateToAdmin}
            />

            <main id="conteudo-principal" tabIndex={-1}>
                <Home onOpenResume={navigateToPublicResume} />
                <About />
                <Skills />
                <Projects />
                <Resume onOpenResume={navigateToPublicResume} />
                <Contact />
            </main>

            <Footer
                isAdminAuthenticated={isAdminAuthenticated}
                onOpenAdmin={navigateToAdmin}
            />
            <BackToTop />
        </div>
    );
}

export default App;

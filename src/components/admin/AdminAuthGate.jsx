import { useEffect, useState } from 'react';
import '../../styles/admin.css';
import { usePortfolioData } from '../../context/PortfolioDataContext';
import { ADMIN_EMAIL, isAuthorizedAdmin, isFirebaseConfigured } from '../../services/firebase';
import {
    formatAuthError,
    loginWithEmail,
    loginWithGoogle,
    logoutAdmin,
    subscribeToAuth,
} from '../../services/firebaseAuth';
import { ExternalLinkIcon, GoogleIcon, LogoutIcon } from '../ui/Icons';

export default function AdminAuthGate({
    targetLabel = 'Acesso ao Studio',
    onBackToPortfolio,
    children,
}) {
    const { content } = usePortfolioData();
    const brand = content.profile.brand || 'Saulo';
    const brandAccent = content.profile.brandAccent ?? ' Silva';

    const [user, setUser] = useState(null);
    const [checking, setChecking] = useState(isFirebaseConfigured);
    const [email, setEmail] = useState(ADMIN_EMAIL || '');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!isFirebaseConfigured) {
            setChecking(false);
            return undefined;
        }
        const unsubscribe = subscribeToAuth((nextUser) => {
            setUser(nextUser);
            setChecking(false);
        });
        return () => unsubscribe();
    }, []);

    const handleEmailLogin = async (event) => {
        event.preventDefault();
        if (!email.trim() || !password) {
            setError('Informe seu e-mail e sua senha.');
            return;
        }
        setSubmitting(true);
        setError('');
        try {
            await loginWithEmail(email, password);
            setPassword('');
        } catch (err) {
            setError(formatAuthError(err));
        } finally {
            setSubmitting(false);
        }
    };

    const handleGoogleLogin = async () => {
        setSubmitting(true);
        setError('');
        try {
            await loginWithGoogle();
        } catch (err) {
            setError(formatAuthError(err));
        } finally {
            setSubmitting(false);
        }
    };

    const handleLogout = async () => {
        setError('');
        await logoutAdmin();
    };

    if (user && isAuthorizedAdmin(user)) {
        return children({ user, onLogout: handleLogout });
    }

    const renderBody = () => {
        if (!isFirebaseConfigured) {
            return (
                <div className="studio-auth-card">
                    <div className="studio-auth-top">
                        <span className="studio-brand-wordmark">
                            {brand}
                            <span>{brandAccent}</span>
                            <em>Studio</em>
                        </span>
                    </div>

                    <h1 className="studio-auth-title">Configuração pendente</h1>
                    <p className="studio-auth-subtitle">
                        Adicione as variáveis <code>VITE_FIREBASE_*</code> no arquivo{' '}
                        <code>.env</code> (baseado em <code>.env.example</code>) para habilitar a
                        autenticação e o banco Firestore.
                    </p>

                    <button
                        type="button"
                        className="studio-btn-secondary studio-btn-full"
                        onClick={onBackToPortfolio}
                    >
                        <ExternalLinkIcon size={14} />
                        <span>Voltar ao portfólio</span>
                    </button>
                </div>
            );
        }

        if (checking) {
            return (
                <div className="studio-auth-card studio-auth-loading">
                    <div className="studio-spinner" aria-hidden="true" />
                    <p>Verificando sessão autenticada...</p>
                </div>
            );
        }

        if (user && !isAuthorizedAdmin(user)) {
            return (
                <div className="studio-auth-card">
                    <div className="studio-auth-top">
                        <span className="studio-brand-wordmark">
                            {brand}
                            <span>{brandAccent}</span>
                            <em>Studio</em>
                        </span>
                    </div>

                    <h1 className="studio-auth-title">Conta sem permissão</h1>
                    <p className="studio-auth-subtitle">
                        O e-mail <strong>{user.email}</strong> não está autorizado como
                        administrador deste portfólio.
                    </p>

                    <div className="studio-auth-row">
                        <button
                            type="button"
                            className="studio-btn-primary"
                            onClick={handleLogout}
                        >
                            <LogoutIcon size={15} />
                            <span>Trocar conta</span>
                        </button>
                        <button
                            type="button"
                            className="studio-btn-secondary"
                            onClick={onBackToPortfolio}
                        >
                            Voltar ao site
                        </button>
                    </div>
                </div>
            );
        }

        return (
            <div className="studio-auth-card">
                <div className="studio-auth-top">
                    <span className="studio-brand-wordmark">
                        {brand}
                        <span>{brandAccent}</span>
                        <em>Studio</em>
                    </span>
                </div>

                <h1 className="studio-auth-title">{targetLabel}</h1>
                <p className="studio-auth-subtitle">
                    Área exclusiva autenticada para gerenciar dados do site, categorias e
                    currículos.
                </p>

                <form className="studio-auth-form" onSubmit={handleEmailLogin}>
                    <div className="studio-field">
                        <label htmlFor="admin-email">E-mail</label>
                        <input
                            id="admin-email"
                            type="email"
                            autoComplete="username"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="seuemail@gmail.com"
                            disabled={submitting}
                        />
                    </div>

                    <div className="studio-field">
                        <label htmlFor="admin-password">Senha</label>
                        <div className="studio-password-wrap">
                            <input
                                id="admin-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                disabled={submitting}
                            />
                            <button
                                type="button"
                                className="studio-password-toggle"
                                onClick={() => setShowPassword((prev) => !prev)}
                                tabIndex={-1}
                            >
                                {showPassword ? 'Ocultar' : 'Mostrar'}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="studio-alert is-error" role="alert">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="studio-btn-primary studio-btn-full"
                        disabled={submitting}
                    >
                        {submitting ? 'Entrando...' : 'Entrar'}
                    </button>
                </form>

                <div className="studio-auth-divider" aria-hidden="true">
                    <span>ou</span>
                </div>

                <button
                    type="button"
                    className="studio-btn-google studio-btn-full"
                    onClick={handleGoogleLogin}
                    disabled={submitting}
                >
                    <GoogleIcon size={16} />
                    <span>Continuar com Google</span>
                </button>

                <button
                    type="button"
                    className="studio-auth-back"
                    onClick={onBackToPortfolio}
                >
                    Voltar ao portfólio público
                </button>
            </div>
        );
    };

    return (
        <main className="studio-page-root studio-auth-page" aria-label={targetLabel}>
            {renderBody()}
        </main>
    );
}

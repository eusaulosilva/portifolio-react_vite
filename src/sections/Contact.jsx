import { useEffect, useRef, useState } from 'react';
import { Reveal } from '../components/ui';
import {
    CheckIcon,
    CopyIcon,
    MailIcon,
    MapPinIcon,
    RefreshIcon,
    SendIcon,
    SocialIcon,
} from '../components/ui/Icons';
import { usePortfolioData } from '../context/PortfolioDataContext';

const DEFAULT_API_CONTACT_URL = 'https://api.eusaulosilva.com.br/api/enviar-email';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INITIAL_FORM = {
    nome: '',
    email: '',
    assunto: '',
    mensagem: '',
};

function resolveContactEndpoint(configuredUrl) {
    return (configuredUrl || DEFAULT_API_CONTACT_URL).trim() || DEFAULT_API_CONTACT_URL;
}

function buildMailtoFallback(targetEmail, payload) {
    const subject = payload.assunto || 'Contato via Portfólio';
    const bodyLines = [
        payload.nome ? `Nome: ${payload.nome}` : '',
        payload.email ? `E-mail: ${payload.email}` : '',
        '',
        payload.mensagem || '',
    ].filter((line, idx) => idx === 2 || Boolean(line));

    const params = new URLSearchParams({
        subject,
        body: bodyLines.join('\n'),
    });
    return `mailto:${targetEmail}?${params.toString().replace(/\+/g, '%20')}`;
}

export default function Contact() {
    const { content } = usePortfolioData();
    const profileData = content.profile;
    const socialLinks = content.socialLinks;
    const [formData, setFormData] = useState(INITIAL_FORM);
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState({ message: '', type: '', showFallback: false });
    const [copied, setCopied] = useState(false);

    const statusTimerRef = useRef(null);
    const copyTimerRef = useRef(null);

    const targetEmail = profileData.email || 'contato@eusaulosilva.com.br';
    const directSocials = socialLinks.filter(
        (item) => item.id === 'linkedin' || item.id === 'github'
    );

    useEffect(() => {
        return () => {
            if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        };
    }, []);

    const handleInputChange = (e) => {
        const { id, value } = e.target;
        setFormData((prev) => ({ ...prev, [id]: value }));
    };

    const scheduleStatusClear = (delayMs = 15000) => {
        if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
        statusTimerRef.current = setTimeout(() => {
            setStatus({ message: '', type: '', showFallback: false });
        }, delayMs);
    };

    const handleCopyEmail = async () => {
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(targetEmail);
            } else {
                const tempInput = document.createElement('input');
                tempInput.value = targetEmail;
                document.body.appendChild(tempInput);
                tempInput.select();
                document.execCommand('copy');
                document.body.removeChild(tempInput);
            }
            setCopied(true);
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
        } catch {
            setCopied(false);
        }
    };

    const submitContactMessage = async () => {
        const trimmedPayload = {
            nome: formData.nome.trim(),
            email: formData.email.trim(),
            assunto: formData.assunto.trim(),
            mensagem: formData.mensagem.trim(),
        };

        if (
            !trimmedPayload.nome ||
            !trimmedPayload.email ||
            !trimmedPayload.assunto ||
            !trimmedPayload.mensagem
        ) {
            setStatus({
                message: 'Por favor, preencha todos os campos antes de enviar.',
                type: 'error',
                showFallback: false,
            });
            scheduleStatusClear();
            return;
        }

        if (!EMAIL_PATTERN.test(trimmedPayload.email)) {
            setStatus({
                message: 'Informe um endereço de e-mail válido para que eu possa responder.',
                type: 'error',
                showFallback: false,
            });
            scheduleStatusClear();
            return;
        }

        setLoading(true);
        setStatus({ message: '', type: '', showFallback: false });
        if (statusTimerRef.current) clearTimeout(statusTimerRef.current);

        const endpoint = resolveContactEndpoint(profileData.apiContactUrl);
        const controller = new AbortController();
        const requestTimeout = setTimeout(() => controller.abort(), 25000);

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify(trimmedPayload),
                signal: controller.signal,
            });

            let result = null;
            try {
                result = await response.json();
            } catch {
                result = null;
            }

            const hasValidJson = Boolean(result && typeof result === 'object');
            const apiMessage = hasValidJson ? result.message || result.error || '' : '';
            const isConfirmedSuccess =
                response.ok &&
                hasValidJson &&
                (result.success === true || Boolean(result.message));

            if (isConfirmedSuccess) {
                setStatus({
                    message:
                        apiMessage || 'Mensagem enviada com sucesso! Retornarei em breve.',
                    type: 'success',
                    showFallback: false,
                });
                setFormData(INITIAL_FORM);
                scheduleStatusClear(12000);
            } else {
                const isServerFailure = !hasValidJson || response.status >= 500;
                setStatus({
                    message:
                        apiMessage ||
                        'Não foi possível confirmar o envio da mensagem. Tente novamente ou envie pelo seu app de e-mail.',
                    type: 'error',
                    showFallback: isServerFailure,
                });
                scheduleStatusClear(25000);
            }
        } catch (err) {
            const isTimeout = err?.name === 'AbortError';
            setStatus({
                message: isTimeout
                    ? 'O servidor de e-mail demorou para responder. Você pode tentar novamente ou enviar direto pelo seu app de e-mail.'
                    : 'Não foi possível conectar ao servidor de e-mail. Você pode tentar novamente ou enviar direto pelo seu app de e-mail.',
                type: 'error',
                showFallback: true,
            });
            scheduleStatusClear(30000);
        } finally {
            clearTimeout(requestTimeout);
            setLoading(false);
        }
    };

    const handleEmailSend = (e) => {
        e.preventDefault();
        if (loading) return;
        submitContactMessage();
    };

    const mailtoFallbackHref = buildMailtoFallback(targetEmail, {
        nome: formData.nome.trim(),
        email: formData.email.trim(),
        assunto: formData.assunto.trim(),
        mensagem: formData.mensagem.trim(),
    });

    return (
        <section id="contato" className="container-fluid">
            <div className="contato-section">
                <Reveal>
                    <div className="header">
                        <span className="section-kicker">05 / Contato</span>
                        <h2>Vamos conversar</h2>
                    </div>
                </Reveal>

                <div className="contact-layout">
                    <Reveal delay={80}>
                        <div className="contact-info-column">
                            <h3 className="contact-intro-title">
                                Tem um projeto ou oportunidade em mente?
                            </h3>
                            <p className="contact-intro-text">
                                Fique à vontade para enviar uma mensagem pelo formulário ou falar
                                diretamente pelos canais abaixo. Retorno o mais rápido possível.
                            </p>

                            <div className="contact-channels">
                                <div className="card-contato-direto">
                                    <div className="conteudo-direto">
                                        <div className="conteudo-direto-esquerda">
                                            <span className="contact-icon-wrap">
                                                <MailIcon size={18} className="icone-contato" />
                                            </span>
                                            <div className="info-direto">
                                                <p className="label-direto">E-mail direto</p>
                                                <a
                                                    href={`mailto:${targetEmail}`}
                                                    className="link-direto"
                                                >
                                                    {targetEmail}
                                                </a>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            className={`btn-copiar-email ${copied ? 'copied' : ''}`}
                                            onClick={handleCopyEmail}
                                            aria-label="Copiar endereço de e-mail"
                                        >
                                            {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                                            <span>{copied ? 'Copiado!' : 'Copiar'}</span>
                                        </button>
                                    </div>
                                </div>

                                {profileData.location && (
                                    <div className="card-contato-direto">
                                        <div className="conteudo-direto-esquerda">
                                            <span className="contact-icon-wrap">
                                                <MapPinIcon size={18} className="icone-contato" />
                                            </span>
                                            <div className="info-direto">
                                                <p className="label-direto">Localização</p>
                                                <span className="link-direto-static">
                                                    {profileData.location}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="contact-social-row">
                                {directSocials.map((social) => (
                                    <a
                                        key={social.id}
                                        href={social.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="contact-social-pill"
                                    >
                                        <SocialIcon id={social.id} size={16} />
                                        <span>{social.label}</span>
                                    </a>
                                ))}
                            </div>
                        </div>
                    </Reveal>

                    <Reveal delay={140} className="contact-form-reveal">
                        <div className="container-contato">
                            <form className="formulario-contato" onSubmit={handleEmailSend}>
                                <div className="form-row-two">
                                    <div className="form-field">
                                        <label htmlFor="nome">Nome</label>
                                        <input
                                            type="text"
                                            id="nome"
                                            name="nome"
                                            autoComplete="name"
                                            required
                                            maxLength={120}
                                            disabled={loading}
                                            value={formData.nome}
                                            onChange={handleInputChange}
                                            placeholder="Seu nome"
                                        />
                                    </div>
                                    <div className="form-field">
                                        <label htmlFor="email">E-mail</label>
                                        <input
                                            type="email"
                                            id="email"
                                            name="email"
                                            autoComplete="email"
                                            required
                                            maxLength={160}
                                            disabled={loading}
                                            value={formData.email}
                                            onChange={handleInputChange}
                                            placeholder="exemplo@email.com"
                                        />
                                    </div>
                                </div>

                                <div className="form-field">
                                    <label htmlFor="assunto">Assunto</label>
                                    <input
                                        type="text"
                                        id="assunto"
                                        name="assunto"
                                        required
                                        maxLength={160}
                                        disabled={loading}
                                        value={formData.assunto}
                                        onChange={handleInputChange}
                                        placeholder="No que posso ajudar?"
                                    />
                                </div>

                                <div className="form-field">
                                    <div className="form-field-head">
                                        <label htmlFor="mensagem">Mensagem</label>
                                        <span className="form-char-count">
                                            {formData.mensagem.length}/2000
                                        </span>
                                    </div>
                                    <textarea
                                        id="mensagem"
                                        name="mensagem"
                                        rows="5"
                                        required
                                        maxLength={2000}
                                        disabled={loading}
                                        value={formData.mensagem}
                                        onChange={handleInputChange}
                                        placeholder="Escreva sua mensagem aqui..."
                                    />
                                </div>

                                <button
                                    type="submit"
                                    className="btn-enviar"
                                    disabled={loading}
                                    aria-busy={loading}
                                >
                                    <SendIcon size={16} className="btn-enviar-icone" />
                                    <span>{loading ? 'Enviando mensagem...' : 'Enviar Mensagem'}</span>
                                </button>

                                {status.message && (
                                    <div
                                        className={`status-message ${status.type}`}
                                        role="status"
                                        aria-live="polite"
                                    >
                                        <p>{status.message}</p>
                                        {status.showFallback && (
                                            <div className="status-fallback-actions">
                                                <button
                                                    type="button"
                                                    className="status-fallback-btn"
                                                    onClick={submitContactMessage}
                                                    disabled={loading}
                                                >
                                                    <RefreshIcon size={13} />
                                                    <span>Tentar novamente</span>
                                                </button>
                                                <a
                                                    href={mailtoFallbackHref}
                                                    className="status-fallback-btn is-primary"
                                                >
                                                    <MailIcon size={13} />
                                                    <span>Enviar pelo app de e-mail</span>
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </form>
                        </div>
                    </Reveal>
                </div>
            </div>
        </section>
    );
}

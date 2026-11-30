import { useEffect, useState } from 'react';
import { CheckIcon, PlusIcon, TrashIcon } from '../../ui/Icons';

const HIGHLIGHT_ICONS = [
    { value: 'graduation', label: 'Graduação' },
    { value: 'database', label: 'Dados / Banco' },
    { value: 'code', label: 'Código / Full Stack' },
];

function normalizeAboutInput(text) {
    return (text || '')
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

export default function ProfileEditor({ content, saving, onSave }) {
    const [profile, setProfile] = useState(() => ({
        ...content.profile,
        aboutText: normalizeAboutInput(content.profile?.aboutText),
    }));
    const [socialLinks, setSocialLinks] = useState(content.socialLinks);
    const [aboutHighlights, setAboutHighlights] = useState(content.aboutHighlights);
    const [dirty, setDirty] = useState(false);

    useEffect(() => {
        if (!dirty) return undefined;
        const handleBeforeUnload = (event) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [dirty]);

    const updateField = (key, value) => {
        setProfile((prev) => ({ ...prev, [key]: value }));
        setDirty(true);
    };

    const updateSocial = (index, field, value) => {
        setSocialLinks((prev) =>
            prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
        );
        setDirty(true);
    };

    const updateHighlight = (index, field, value) => {
        setAboutHighlights((prev) =>
            prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
        );
        setDirty(true);
    };

    const addHighlight = () => {
        setAboutHighlights((prev) => [
            ...prev,
            {
                id: `destaque-${Date.now().toString(36)}`,
                icon: 'code',
                title: '',
                subtitle: '',
            },
        ]);
        setDirty(true);
    };

    const removeHighlight = (index) => {
        setAboutHighlights((prev) => prev.filter((_, i) => i !== index));
        setDirty(true);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        const cleanedAbout = normalizeAboutInput(profile.aboutText);

        const cleanedHighlights = aboutHighlights
            .map((h) => ({
                ...h,
                title: (h.title || '').trim(),
                subtitle: (h.subtitle || '').trim(),
            }))
            .filter((h) => h.title);

        const trimmedName = (profile.name || '').trim();
        const spaceIdx = trimmedName.indexOf(' ');
        const syncedBrand = spaceIdx > 0 ? trimmedName.slice(0, spaceIdx) : trimmedName || 'Saulo';
        const syncedAccent = spaceIdx > 0 ? trimmedName.slice(spaceIdx) : '';

        const res = await onSave((prev) => ({
            ...prev,
            profile: {
                ...profile,
                name: trimmedName,
                brand: syncedBrand,
                brandAccent: syncedAccent,
                aboutText: cleanedAbout,
            },
            socialLinks,
            aboutHighlights: cleanedHighlights,
        }));
        if (res?.ok) {
            setDirty(false);
        }
    };

    return (
        <form className="studio-page" onSubmit={handleSubmit}>
            <div className="studio-page-head">
                <div>
                    <h2>Perfil &amp; Sobre mim</h2>
                    <p>
                        Alimenta a capa do portfólio, cabeçalho do currículo PDF, rodapé e links
                        sociais.
                    </p>
                </div>
                <button
                    type="submit"
                    className="studio-btn-primary"
                    disabled={saving || !dirty}
                >
                    <CheckIcon size={14} />
                    <span>{saving ? 'Salvando...' : dirty ? 'Salvar alterações' : 'Salvo'}</span>
                </button>
            </div>

            <div className="studio-stack">
                <section className="studio-panel">
                    <div className="studio-panel-head">
                        <h3>Identidade &amp; Contato</h3>
                    </div>

                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="prof-name">Nome de exibição (Hero / Navbar)</label>
                            <input
                                id="prof-name"
                                type="text"
                                required
                                value={profile.name || ''}
                                onChange={(e) => updateField('name', e.target.value)}
                            />
                        </div>
                        <div className="studio-field">
                            <label htmlFor="prof-fullName">Nome completo (Currículo PDF)</label>
                            <input
                                id="prof-fullName"
                                type="text"
                                required
                                value={profile.fullName || ''}
                                onChange={(e) => updateField('fullName', e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="studio-field">
                        <label htmlFor="prof-role">Cargo / Subtítulo do Portfólio</label>
                        <input
                            id="prof-role"
                            type="text"
                            required
                            value={profile.role || ''}
                            onChange={(e) => updateField('role', e.target.value)}
                        />
                    </div>

                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="prof-location">Localização</label>
                            <input
                                id="prof-location"
                                type="text"
                                value={profile.location || ''}
                                onChange={(e) => updateField('location', e.target.value)}
                            />
                        </div>
                        <div className="studio-field">
                            <label htmlFor="prof-phone">Telefone</label>
                            <input
                                id="prof-phone"
                                type="text"
                                value={profile.phone || ''}
                                onChange={(e) => updateField('phone', e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="prof-email">E-mail do Site</label>
                            <input
                                id="prof-email"
                                type="email"
                                value={profile.email || ''}
                                onChange={(e) => updateField('email', e.target.value)}
                            />
                        </div>
                        <div className="studio-field">
                            <label htmlFor="prof-resumeEmail">E-mail do Currículo PDF</label>
                            <input
                                id="prof-resumeEmail"
                                type="email"
                                value={profile.resumeEmail || ''}
                                onChange={(e) => updateField('resumeEmail', e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="studio-field-row">
                        <div className="studio-field">
                            <label htmlFor="prof-siteUrl">URL do Site</label>
                            <input
                                id="prof-siteUrl"
                                type="url"
                                value={profile.siteUrl || ''}
                                onChange={(e) => updateField('siteUrl', e.target.value)}
                            />
                        </div>
                        <div className="studio-field">
                            <label htmlFor="prof-siteDisplay">Site exibido no rodapé do PDF</label>
                            <input
                                id="prof-siteDisplay"
                                type="text"
                                value={profile.siteDisplay || ''}
                                onChange={(e) => updateField('siteDisplay', e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="studio-field">
                        <label htmlFor="prof-api-url">Endpoint da API de Contato (e-mail)</label>
                        <input
                            id="prof-api-url"
                            type="url"
                            placeholder="https://api.eusaulosilva.com.br/api/enviar-email"
                            value={profile.apiContactUrl || ''}
                            onChange={(e) => updateField('apiContactUrl', e.target.value)}
                        />
                    </div>

                    <div className="studio-field">
                        <label htmlFor="prof-desc">Descrição SEO (Google / Open Graph)</label>
                        <textarea
                            id="prof-desc"
                            rows={2}
                            value={profile.description || ''}
                            onChange={(e) => updateField('description', e.target.value)}
                        />
                    </div>
                </section>

                <section className="studio-panel">
                    <div className="studio-panel-head">
                        <div>
                            <h3>Texto &ldquo;Sobre mim&rdquo;</h3>
                            <p>
                                Edição em um único campo contínuo no painel. Separe parágrafos com
                                uma linha em branco e use <code>**texto**</code> para destacar em
                                negrito no portfólio.
                            </p>
                        </div>
                    </div>

                    <div className="studio-field">
                        <label htmlFor="prof-about-text">Apresentação completa</label>
                        <textarea
                            id="prof-about-text"
                            rows={9}
                            required
                            placeholder="Escreva sua apresentação aqui..."
                            value={profile.aboutText || ''}
                            onChange={(e) => updateField('aboutText', e.target.value)}
                        />
                        <span className="studio-field-hint">
                            {(() => {
                                const clean = normalizeAboutInput(profile.aboutText);
                                const paragraphs = clean
                                    ? clean.split(/\n\s*\n+|\n+/).filter(Boolean).length
                                    : 0;
                                const words = clean ? clean.split(/\s+/).length : 0;
                                return `${paragraphs} ${paragraphs === 1 ? 'parágrafo' : 'parágrafos'} · ${words} palavras · ${clean.length} caracteres`;
                            })()}
                        </span>
                    </div>
                </section>

                <section className="studio-panel">
                    <div className="studio-panel-head">
                        <h3>Links Sociais</h3>
                    </div>

                    <div className="studio-stack-sm">
                        {socialLinks.map((social, idx) => (
                            <div key={social.id} className="studio-subbox">
                                <span className="studio-chip">{social.label}</span>
                                <div className="studio-field-row">
                                    <div className="studio-field">
                                        <label htmlFor={`social-href-${social.id}`}>Link</label>
                                        <input
                                            id={`social-href-${social.id}`}
                                            type="text"
                                            value={social.href || ''}
                                            onChange={(e) =>
                                                updateSocial(idx, 'href', e.target.value)
                                            }
                                        />
                                    </div>
                                    {social.id !== 'email' && (
                                        <div className="studio-field">
                                            <label htmlFor={`social-display-${social.id}`}>
                                                Texto no currículo
                                            </label>
                                            <input
                                                id={`social-display-${social.id}`}
                                                type="text"
                                                value={social.display || ''}
                                                onChange={(e) =>
                                                    updateSocial(idx, 'display', e.target.value)
                                                }
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="studio-panel">
                    <div className="studio-panel-head">
                        <h3>Cards de Destaque</h3>
                        <button
                            type="button"
                            className="studio-btn-ghost"
                            onClick={addHighlight}
                        >
                            <PlusIcon size={13} />
                            <span>Novo card</span>
                        </button>
                    </div>

                    <div className="studio-stack-sm">
                        {aboutHighlights.map((item, idx) => (
                            <div key={item.id} className="studio-subbox">
                                <div className="studio-field-row">
                                    <div className="studio-field">
                                        <label htmlFor={`hl-title-${item.id}`}>Título</label>
                                        <input
                                            id={`hl-title-${item.id}`}
                                            type="text"
                                            value={item.title || ''}
                                            onChange={(e) =>
                                                updateHighlight(idx, 'title', e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="studio-field">
                                        <label htmlFor={`hl-icon-${item.id}`}>Ícone</label>
                                        <select
                                            id={`hl-icon-${item.id}`}
                                            value={item.icon || 'code'}
                                            onChange={(e) =>
                                                updateHighlight(idx, 'icon', e.target.value)
                                            }
                                        >
                                            {HIGHLIGHT_ICONS.map((opt) => (
                                                <option key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                                <div className="studio-inline-row">
                                    <div className="studio-field studio-field-grow">
                                        <label htmlFor={`hl-sub-${item.id}`}>Descrição</label>
                                        <input
                                            id={`hl-sub-${item.id}`}
                                            type="text"
                                            value={item.subtitle || ''}
                                            onChange={(e) =>
                                                updateHighlight(idx, 'subtitle', e.target.value)
                                            }
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        className="studio-icon-btn is-danger"
                                        onClick={() => removeHighlight(idx)}
                                        title="Remover card"
                                    >
                                        <TrashIcon size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </form>
    );
}

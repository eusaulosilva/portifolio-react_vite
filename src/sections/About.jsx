import { Fragment } from 'react';
import { Reveal } from '../components/ui';
import { CodeIcon, DatabaseIcon, GraduationCapIcon } from '../components/ui/Icons';
import { usePortfolioData } from '../context/PortfolioDataContext';

function HighlightIcon({ icon }) {
    switch (icon) {
        case 'graduation':
            return <GraduationCapIcon size={20} />;
        case 'database':
            return <DatabaseIcon size={20} />;
        case 'code':
            return <CodeIcon size={20} />;
        default:
            return null;
    }
}

function renderFormattedParagraph(text) {
    const parts = (text || '').split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return <strong key={idx}>{part.slice(2, -2)}</strong>;
        }
        return <Fragment key={idx}>{part}</Fragment>;
    });
}

const About = () => {
    const { content } = usePortfolioData();
    const rawAbout = (content.profile.aboutText || '').trim();
    const paragraphs = rawAbout
        .split(/\n\s*\n+|\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
    const aboutHighlights = content.aboutHighlights || [];

    return (
        <section id="sobre" className="container-fluid">
            <div className="sobre-section">
                <Reveal>
                    <div className="header">
                        <span className="section-kicker">01 / Perfil</span>
                        <h2>Sobre mim</h2>
                    </div>
                </Reveal>

                <div className="about-layout">
                    <Reveal delay={80}>
                        <div className="sobre-conteudo">
                            {paragraphs.map((paragraph, index) => (
                                <p
                                    key={index}
                                    className={`container-conteudo-texto${
                                        index === 0 ? ' container-conteudo-lead' : ''
                                    }`}
                                >
                                    {renderFormattedParagraph(paragraph)}
                                </p>
                            ))}
                        </div>
                    </Reveal>

                    <div className="about-highlights">
                        {aboutHighlights.map((item, index) => (
                            <Reveal
                                key={item.id}
                                delay={120 + index * 90}
                                className="about-highlight-reveal"
                            >
                                <article className="about-highlight-card">
                                    <div className="about-highlight-icon">
                                        <HighlightIcon icon={item.icon} />
                                    </div>
                                    <div className="about-highlight-body">
                                        <h3>{item.title}</h3>
                                        <p>{item.subtitle}</p>
                                    </div>
                                </article>
                            </Reveal>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
};

export default About;

import { Reveal, SkillItem } from '../components/ui';
import { usePortfolioData } from '../context/PortfolioDataContext';

export default function Skills() {
    const { content } = usePortfolioData();
    const skillCategories = content.skillCategories;
    const skillsData = content.skills;
    const populatedCategories = skillCategories
        .map((category) => ({
            name: category,
            items: skillsData.filter((skill) => skill.category === category),
        }))
        .filter((group) => group.items.length > 0);

    return (
        <section id="skills" className="container-fluid">
            <div className="skills-section">
                <Reveal>
                    <div className="header">
                        <span className="section-kicker">02 / Stack Técnica</span>
                        <h2>Tecnologias</h2>
                    </div>
                </Reveal>

                <div className="container-fluid container-skills">
                    <div className="skills-grid">
                        {populatedCategories.map((group, index) => (
                            <Reveal
                                key={group.name}
                                delay={index * 100}
                                className="skill-category-reveal"
                            >
                                <div className="category">
                                    <div className="category-header">
                                        <h3>{group.name}</h3>
                                        <span className="category-count">
                                            {group.items.length}
                                        </span>
                                    </div>
                                    <div className="category-items">
                                        {group.items.map((skill) => (
                                            <SkillItem
                                                key={skill.name}
                                                name={skill.name}
                                                icon={skill.icon}
                                                customIcon={skill.customIcon}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </Reveal>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

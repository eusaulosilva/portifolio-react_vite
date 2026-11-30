import { CheckIcon } from '../ui/Icons';

export default function ResumeProjectPicker({
    projects,
    selectedIds,
    defaultIds,
    allIds,
    onSelectIds,
    onToggleProject,
    onMoveProject,
}) {
    const isAllSelected = selectedIds.length === allIds.length;
    const isDefaultSelected =
        selectedIds.length === defaultIds.length &&
        defaultIds.every((id) => selectedIds.includes(id));

    // Mostra projetos selecionados primeiro na ordem escolhida, depois os não selecionados
    const projectById = new Map(projects.map((p) => [p.id, p]));
    const orderedSelected = selectedIds.map((id) => projectById.get(id)).filter(Boolean);
    const unselected = projects.filter((p) => !selectedIds.includes(p.id));
    const displayList = [...orderedSelected, ...unselected];

    return (
        <div id="resume-project-picker" className="resume-project-picker">
            <div className="resume-picker-head">
                <span className="resume-picker-label">Projetos no currículo</span>
                <span className="resume-picker-counter">
                    {selectedIds.length}/{projects.length}
                </span>
            </div>

            <div className="resume-picker-presets">
                <button
                    type="button"
                    className={`resume-preset-btn ${isDefaultSelected ? 'active' : ''}`}
                    onClick={() => onSelectIds(defaultIds)}
                >
                    Destaques ({defaultIds.length})
                </button>
                <button
                    type="button"
                    className={`resume-preset-btn ${isAllSelected ? 'active' : ''}`}
                    onClick={() => onSelectIds(allIds)}
                >
                    Todos ({allIds.length})
                </button>
                {selectedIds.length > 0 && (
                    <button
                        type="button"
                        className="resume-preset-btn resume-preset-clear"
                        onClick={() => onSelectIds([])}
                    >
                        Limpar
                    </button>
                )}
            </div>

            <div
                className="resume-picker-chips"
                role="group"
                aria-label="Selecionar e ordenar projetos exibidos no currículo"
            >
                {displayList.map((project) => {
                    const selectedIndex = selectedIds.indexOf(project.id);
                    const isSelected = selectedIndex !== -1;

                    return (
                        <div
                            key={project.id}
                            className={`resume-course-row ${isSelected ? 'selected' : ''}`}
                        >
                            <button
                                type="button"
                                className={`resume-picker-chip resume-course-toggle ${isSelected ? 'selected' : ''}`}
                                onClick={() => onToggleProject(project.id)}
                                aria-pressed={isSelected}
                            >
                                <span className="resume-chip-check" aria-hidden="true">
                                    {isSelected && <CheckIcon size={11} />}
                                </span>
                                <span className="resume-chip-info">
                                    <span className="resume-chip-title">{project.title}</span>
                                    <span className="resume-chip-category">{project.category}</span>
                                </span>
                            </button>

                            {onMoveProject && isSelected && selectedIds.length > 1 && (
                                <div className="resume-reorder-group">
                                    <button
                                        type="button"
                                        className="resume-reorder-btn"
                                        onClick={() => onMoveProject(project.id, -1)}
                                        disabled={selectedIndex === 0}
                                        aria-label={`Subir ${project.title}`}
                                        title="Mover para cima"
                                    >
                                        ↑
                                    </button>
                                    <button
                                        type="button"
                                        className="resume-reorder-btn"
                                        onClick={() => onMoveProject(project.id, 1)}
                                        disabled={selectedIndex === selectedIds.length - 1}
                                        aria-label={`Descer ${project.title}`}
                                        title="Mover para baixo"
                                    >
                                        ↓
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

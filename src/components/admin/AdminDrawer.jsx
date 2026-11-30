import { useEffect } from 'react';
import { CloseIcon } from '../ui/Icons';

export default function AdminDrawer({
    isOpen,
    title,
    subtitle,
    onClose,
    formId,
    submitLabel = 'Salvar',
    saving = false,
    submitDisabled = false,
    children,
}) {
    useEffect(() => {
        if (!isOpen) return undefined;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                onClose?.();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <div
            className="studio-drawer-backdrop"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose?.();
            }}
        >
            <aside
                className="studio-drawer"
                role="dialog"
                aria-modal="true"
                aria-label={title}
            >
                <header className="studio-drawer-header">
                    <div className="studio-drawer-titles">
                        <h3>{title}</h3>
                        {subtitle && <p>{subtitle}</p>}
                    </div>
                    <button
                        type="button"
                        className="studio-icon-btn"
                        onClick={onClose}
                        aria-label="Fechar painel lateral"
                    >
                        <CloseIcon size={17} />
                    </button>
                </header>

                <div className="studio-drawer-body">{children}</div>

                <footer className="studio-drawer-footer">
                    <button
                        type="button"
                        className="studio-btn-ghost"
                        onClick={onClose}
                        disabled={saving}
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        form={formId}
                        className="studio-btn-primary"
                        disabled={saving || submitDisabled}
                    >
                        {saving ? 'Salvando...' : submitLabel}
                    </button>
                </footer>
            </aside>
        </div>
    );
}

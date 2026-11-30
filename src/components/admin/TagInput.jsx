import { useState } from 'react';
import { CloseIcon } from '../ui/Icons';

export default function TagInput({
    id,
    values = [],
    onChange,
    placeholder = 'Digite e pressione Enter...',
}) {
    const [draft, setDraft] = useState('');

    const commitTokens = (raw) => {
        const tokens = raw
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
        if (tokens.length === 0) return;

        const existingLower = new Set(values.map((v) => v.toLowerCase()));
        const additions = tokens.filter((t) => !existingLower.has(t.toLowerCase()));
        if (additions.length > 0) {
            onChange([...values, ...additions]);
        }
    };

    const handleKeyDown = (event) => {
        if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault();
            if (draft.trim()) {
                commitTokens(draft);
                setDraft('');
            }
        } else if (event.key === 'Backspace' && !draft && values.length > 0) {
            onChange(values.slice(0, -1));
        }
    };

    const handleBlur = () => {
        if (draft.trim()) {
            commitTokens(draft);
            setDraft('');
        }
    };

    const removeAt = (idx) => {
        onChange(values.filter((_, i) => i !== idx));
    };

    return (
        <div className="studio-tag-input">
            {values.map((tag, idx) => (
                <span key={`${tag}-${idx}`} className="studio-tag-chip">
                    <span>{tag}</span>
                    <button
                        type="button"
                        className="studio-tag-remove"
                        onClick={() => removeAt(idx)}
                        aria-label={`Remover ${tag}`}
                    >
                        <CloseIcon size={11} />
                    </button>
                </span>
            ))}
            <input
                id={id}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={handleBlur}
                placeholder={values.length === 0 ? placeholder : 'Adicionar...'}
            />
        </div>
    );
}

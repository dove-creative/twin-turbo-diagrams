import { useState } from 'react';
import { useMessages } from '../i18n/useMessages';

interface NumberFieldProps {
    label: string;
    unit: string;
    /** Shared value, or `null` when the selected shapes differ. */
    value: number | null;
    min?: number;
    max?: number;
    /** Shown in the empty field instead of the note that the values differ. */
    placeholder?: string;
    onChange: (value: number) => void;
    /** Called when the user empties the field. Without it, the value comes back. */
    onClear?: () => void;
}

/** A number that Enter or leaving the field applies. Text that is no number brings the value back. */
export function NumberField(props: NumberFieldProps) {
    const { label, unit, value, min = -Infinity, max = Infinity, onChange } = props;
    const messages = useMessages();
    const [text, setText] = useState<string | null>(null);

    const apply = (): void => {
        const typed = text === null || text.trim() === '' ? NaN : Number(text);
        setText(null);

        if (text?.trim() === '')
            props.onClear?.();
        else if (Number.isFinite(typed) && typed !== value)
            onChange(Math.min(max, Math.max(min, typed)));
    };

    return (
        <label className="number-row">
            <span>{label}</span>
            <input
                type="text"
                inputMode="decimal"
                value={text ?? (value === null ? '' : String(value))}
                placeholder={value === null ? props.placeholder ?? messages.common.multipleValues : undefined}
                onChange={(event) => setText(event.target.value)}
                onFocus={(event) => event.target.select()}
                onBlur={apply}
                onKeyDown={(event) => {
                    if (event.key === 'Enter')
                        event.currentTarget.blur();

                    // Escape first takes back what was typed, before it closes or deselects anything.
                    if (event.key === 'Escape' && text !== null) {
                        event.preventDefault();
                        event.stopPropagation();
                        setText(null);
                    }

                    // A field of differing values is already empty, so deleting there changes no text.
                    if ((event.key === 'Delete' || event.key === 'Backspace') && value === null && text === null
                        && props.onClear !== undefined)
                        setText('');
                }}
            />
            <span>{unit}</span>
        </label>
    );
}

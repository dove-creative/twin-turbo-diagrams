import { useEffect, useRef } from 'react';
import { useMessages } from '../i18n/useMessages';
import { closePreferences, setBoxPaddingPreference, useEditorStore } from '../store/editorStore';
import { DEFAULT_BOX_PADDING } from '../store/preferences';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';
import { PaddingFields } from './PaddingFields';

/** Settings of the app. Each one applies and is saved as soon as it changes. */
export function PreferencesDialog() {
    const messages = useMessages();
    const text = messages.preferences;
    const paddingX = useEditorStore((state) => state.boxPaddingX);
    const paddingY = useEditorStore((state) => state.boxPaddingY);
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    /** Applies a number that is still being typed before the dialog goes away. */
    const close = (): void => {
        if (document.activeElement instanceof HTMLElement)
            document.activeElement.blur();

        closePreferences();
    };

    return (
        <dialog
            ref={ref}
            className="dialog file-dialog"
            aria-labelledby="preferences-title"
            onKeyDown={(event) => event.stopPropagation()}
            onCancel={(event) => {
                event.preventDefault();
                close();
            }}
        >
            <div className="panel-header">
                <h2 id="preferences-title">{text.title}</h2>
                <IconButton label={messages.common.close} onClick={close}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="dialog-body">
                <h3 className="panel-section-title">{text.boxPadding}</h3>
                <PaddingFields paddingX={paddingX} paddingY={paddingY} onChange={setBoxPaddingPreference} />
                <p className="hint">{text.boxPaddingHint}</p>
            </div>
            <div className="button-row">
                <button
                    type="button"
                    className="button"
                    disabled={paddingX === DEFAULT_BOX_PADDING && paddingY === DEFAULT_BOX_PADDING}
                    onClick={() => setBoxPaddingPreference({
                        paddingX: DEFAULT_BOX_PADDING,
                        paddingY: DEFAULT_BOX_PADDING,
                    })}
                >
                    {text.reset}
                </button>
            </div>
        </dialog>
    );
}

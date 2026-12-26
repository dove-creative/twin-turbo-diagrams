import { Fragment, useState } from 'react';
import { joinClassNames } from '../dom';
import type { Messages } from '../i18n/messages';
import { useMessages } from '../i18n/useMessages';
import { closeHelp, useEditorStore } from '../store/editorStore';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

/** Address that the usage gives for questions and suggestions. */
const DEVELOPER_EMAIL = 'vkdl4062@gmail.com';

export function HelpDialog() {
    const messages = useMessages();
    const topic = useEditorStore((state) => state.helpTopic);

    if (topic === null)
        return null;

    return (
        <div
            className="dialog-backdrop"
            onPointerDown={(event) => {
                if (event.target === event.currentTarget)
                    closeHelp();
            }}
        >
            <section
                className={joinClassNames('dialog', topic === 'shortcuts' && 'shortcuts-dialog')}
                role="dialog"
                aria-modal="true"
                aria-labelledby="help-dialog-title"
            >
                <div className="panel-header">
                    <h2 id="help-dialog-title">{messages.help.titles[topic]}</h2>
                    <IconButton label={messages.common.close} onClick={closeHelp}>
                        <CloseIcon size={16} />
                    </IconButton>
                </div>
                {topic === 'usage' ? <div className="dialog-body"><Usage /></div> : <Shortcuts />}
            </section>
        </div>
    );
}

/**
 * Paragraphs of the usage, with the keys between backticks shown as key caps, and the developer's address at the end.
 */
function Usage() {
    const messages = useMessages();

    return (
        <>
            <ul className="help-list">
                {messages.help.usage.map((paragraph) => (
                    <li key={paragraph}>
                        {paragraph.split('`').map((part, index) => index % 2 === 1
                            ? <kbd key={index}>{part}</kbd>
                            : <Fragment key={index}>{part}</Fragment>)}
                    </li>
                ))}
            </ul>
            <p className="help-contact">
                {messages.help.contact}{' '}
                <a
                    href={`mailto:${DEVELOPER_EMAIL}`}
                    onClick={(event) => {
                        // The mail program opens it, so that the window stays on the editor.
                        event.preventDefault();
                        void openMail();
                    }}
                >
                    {DEVELOPER_EMAIL}
                </a>
            </p>
        </>
    );
}

/** Opens a new mail to the developer in the mail program of the system. */
async function openMail(): Promise<void> {
    const error = await window.desktopApi.openLink(`mailto:${DEVELOPER_EMAIL}`, null);

    if (error !== null)
        await window.desktopApi.showError(error);
}

/** Text of a shortcut that a search looks through, without case or spaces. */
function normalize(text: string): string {
    return text.toLowerCase().replace(/\s+/g, '');
}

/** Keys of the commands that an embedded editor leaves to the app around it. */
const APP_FILE_KEYS = ['Ctrl+N', 'Ctrl+Shift+S'];

/** Groups with the shortcuts that the editor has where it runs. */
function getShortcutGroups(messages: Messages): Messages['help']['shortcutGroups'] {
    const { shortcutGroups } = messages.help;

    if (!window.desktopApi.isEmbedded)
        return shortcutGroups;

    return shortcutGroups.map(({ title, rows }) => ({
        title,
        rows: rows.filter(([, keys]) => !keys.some((key) => APP_FILE_KEYS.includes(key))),
    }));
}

/** Groups with the rows that hold every word of the query in their group, action or keys. */
function findShortcuts(groups: Messages['help']['shortcutGroups'], query: string): Messages['help']['shortcutGroups'] {
    const words = query.split(/\s+/).filter(Boolean).map(normalize);

    return groups
        .map(({ title, rows }) => ({
            title,
            rows: rows.filter(([action, keys]) => {
                const text = normalize([title, action, ...keys].join(' '));
                return words.every((word) => text.includes(word));
            }),
        }))
        .filter(({ rows }) => rows.length > 0);
}

function Shortcuts() {
    const messages = useMessages();
    const [query, setQuery] = useState('');
    const groups = findShortcuts(getShortcutGroups(messages), query);

    return (
        <>
            <div className="shortcut-search">
                <input
                    type="search"
                    className="text-input"
                    aria-label={messages.help.shortcutSearch}
                    placeholder={messages.help.shortcutSearchPlaceholder}
                    value={query}
                    autoFocus
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                        // Esc first clears the search, and closes the dialog once the search is empty.
                        if (event.key === 'Escape' && query !== '') {
                            event.preventDefault();
                            event.stopPropagation();
                            setQuery('');
                        }
                    }}
                />
            </div>
            <div className="dialog-body shortcut-groups">
                {groups.length === 0 && <p className="empty-state">{messages.help.noShortcuts(query.trim())}</p>}
                {groups.map(({ title, rows }) => (
                    <section key={title} className="panel-section">
                        <h3 className="panel-section-title">{title}</h3>
                        <table className="shortcut-table">
                            <tbody>
                                {rows.map(([action, keys]) => (
                                    <tr key={action}>
                                        <td>{action}</td>
                                        <td>
                                            {keys.map((key, index) => (
                                                <Fragment key={key}>
                                                    {index > 0 && ' '}
                                                    <kbd>{key}</kbd>
                                                </Fragment>
                                            ))}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                ))}
            </div>
        </>
    );
}

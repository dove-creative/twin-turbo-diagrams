import { useMessages } from '../i18n/useMessages';
import { useEffect, useMemo, useRef } from 'react';
import { joinClassNames } from '../dom';
import { searchBoxes } from '../model/boxSearch';
import { closeBoxSearch, getPages, setBoxSearchQuery, stepBoxSearch, useEditorStore } from '../store/editorStore';
import { IconButton } from './IconButton';
import { ArrowDownIcon, ArrowUpIcon, CloseIcon } from './icons';

/**
 * Search for boxes in the top right corner of the canvas, as the find widget of a code editor. Typing shows the first
 * result, Enter and Shift+Enter go to the next and previous ones, and Esc closes it.
 */
export function BoxSearch() {
    const messages = useMessages();
    const { query, index, focusRequests } = useEditorStore((state) => state.boxSearch);
    const pages = useEditorStore((state) => state.pages);
    const diagram = useEditorStore((state) => state.diagram);
    const pageId = useEditorStore((state) => state.pageId);
    const count = useMemo(() => {
        return searchBoxes(getPages({ pages, diagram, pageId }), query).length;
    }, [pages, diagram, pageId, query]);
    const inputRef = useRef<HTMLInputElement>(null);
    const isEmpty = query.trim() === '';

    // Every request for the keyboard, Ctrl+F again included, selects the query so that typing replaces it.
    useEffect(() => {
        inputRef.current!.focus();
        inputRef.current!.select();
    }, [focusRequests]);

    const status = isEmpty
        ? ''
        : count === 0
            ? messages.boxSearch.noResults
            : index >= 0 && index < count ? `${index + 1}/${count}` : messages.boxSearch.count(count);

    return (
        <div className="box-search" role="search">
            <input
                ref={inputRef}
                type="text"
                className="box-search-input"
                aria-label={messages.boxSearch.label}
                placeholder={messages.boxSearch.label}
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={(event) => setBoxSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                    // The key that ends a Korean syllable belongs to the input method.
                    if (event.nativeEvent.isComposing)
                        return;

                    if (event.key === 'Enter') {
                        event.preventDefault();
                        stepBoxSearch(event.shiftKey ? -1 : 1);
                    } else if (event.key === 'Escape') {
                        event.preventDefault();
                        closeBoxSearch();
                    }
                }}
            />
            <span
                className={joinClassNames('box-search-count', !isEmpty && count === 0 && 'is-empty')}
                aria-live="polite"
            >
                {status}
            </span>
            <IconButton label={messages.boxSearch.previous} isDisabled={count === 0} onClick={() => stepBoxSearch(-1)}>
                <ArrowUpIcon size={16} />
            </IconButton>
            <IconButton label={messages.boxSearch.next} isDisabled={count === 0} onClick={() => stepBoxSearch(1)}>
                <ArrowDownIcon size={16} />
            </IconButton>
            <IconButton label={messages.common.close} onClick={closeBoxSearch}>
                <CloseIcon size={16} />
            </IconButton>
        </div>
    );
}

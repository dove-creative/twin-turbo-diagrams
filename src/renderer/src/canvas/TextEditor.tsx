import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { joinClassNames } from '../dom';
import { FONT_SIZE, LINE_HEIGHT, TEXT_PADDING, TITLE_HEIGHT } from '../model/constants';
import type { DiagramNode } from '../model/types';
import { commitNodeText, type Viewport } from '../store/editorStore';

interface TextEditorProps {
    node: DiagramNode;
    viewport: Viewport;
}

/** Inline editor placed over a node's label. Escape, Ctrl+Enter or a click elsewhere applies the text. */
export function TextEditor({ node, viewport }: TextEditorProps) {
    const [value, setValue] = useState(node.text);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const isCommittedRef = useRef(false);

    useEffect(() => {
        textareaRef.current?.focus();
        textareaRef.current?.select();
    }, []);

    const commit = () => {
        if (isCommittedRef.current)
            return;

        isCommittedRef.current = true;
        commitNodeText(node.id, value);
    };

    const { zoom } = viewport;
    const isText = node.type === 'text';
    const area = node.type === 'titled-box'
        ? { x: node.x, y: node.y, width: node.width, height: Math.min(TITLE_HEIGHT, node.height) }
        : node;
    const lineCount = value.split('\n').length;
    const paddingTop = isText ? TEXT_PADDING : Math.max(0, (area.height - lineCount * LINE_HEIGHT) / 2);
    const style: CSSProperties = {
        left: area.x * zoom + viewport.x,
        top: area.y * zoom + viewport.y,
        width: isText ? undefined : area.width * zoom,
        height: isText ? undefined : area.height * zoom,
        minWidth: isText ? Math.max(area.width, 48) * zoom : undefined,
        minHeight: isText ? area.height * zoom : undefined,
        padding: `${paddingTop * zoom}px ${TEXT_PADDING * zoom}px`,
        fontSize: FONT_SIZE * zoom,
        lineHeight: `${LINE_HEIGHT * zoom}px`,
        fontWeight: node.bold ? 700 : 400,
        textDecoration: node.underline ? 'underline' : undefined,
    };

    return (
        <textarea
            ref={textareaRef}
            className={joinClassNames('text-editor', isText && 'is-text')}
            style={style}
            value={value}
            spellCheck={false}
            onChange={(event) => setValue(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
                if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
                    event.preventDefault();
                    commit();
                }
            }}
        />
    );
}

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { LABEL_FONT_SIZE, TEXT_PADDING } from '../model/constants';
import { getCenter, getRight } from '../model/geometry';
import { layOutLabel } from '../model/lineLabels';
import { measurePlainText } from '../model/textMeasure';
import type { DiagramLine, LabelPlace, Point } from '../model/types';
import { commitLineLabel, type Viewport } from '../store/editorStore';

/** Narrowest text of the editor, so that an empty label has room for the caret. */
const MIN_TEXT_WIDTH = 40;

interface LabelEditorProps {
    line: DiagramLine;
    place: LabelPlace;
    route: Point[];
    viewport: Viewport;
}

/**
 * Inline editor of a line's label, which stays at the label's place while the text grows. Escape, Ctrl+Enter or a click
 * elsewhere applies the text.
 */
export function LabelEditor({ line, place, route, viewport }: LabelEditorProps) {
    const label = line.labels?.[place];
    const [text, setText] = useState(label?.text ?? '');
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const isCommittedRef = useRef(false);

    useLayoutEffect(() => {
        inputRef.current!.focus();
        inputRef.current!.select();
    }, []);

    const commit = (): void => {
        if (isCommittedRef.current)
            return;

        isCommittedRef.current = true;
        commitLineLabel(line.id, place, text);
    };

    const { zoom } = viewport;
    const { rect, align } = layOutLabel(line, route, place, { ...label, text });
    const { lineHeight } = measurePlainText(text, LABEL_FONT_SIZE);
    // One more pixel keeps the browser from wrapping a line that fits exactly.
    const width = Math.max(rect.width + 1, MIN_TEXT_WIDTH);
    const left = align === 'left' ? rect.x : align === 'right' ? getRight(rect) - width : getCenter(rect).x - width / 2;
    const style: CSSProperties = {
        left: (left - TEXT_PADDING) * zoom + viewport.x,
        top: rect.y * zoom + viewport.y,
        width: width * zoom,
        height: rect.height * zoom,
        padding: `0 ${TEXT_PADDING * zoom}px`,
        fontSize: LABEL_FONT_SIZE * zoom,
        lineHeight: `${lineHeight * zoom}px`,
        textAlign: align,
        color: line.color,
    };

    return (
        <textarea
            ref={inputRef}
            className="text-editor label-editor"
            style={style}
            value={text}
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
                if (event.nativeEvent.isComposing)
                    return;

                if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
                    event.preventDefault();
                    commit();
                }
            }}
        />
    );
}

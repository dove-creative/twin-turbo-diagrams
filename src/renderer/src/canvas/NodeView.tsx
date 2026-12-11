import { memo, type CSSProperties } from 'react';
import { joinClassNames } from '../dom';
import { TITLE_HEIGHT } from '../model/constants';
import type { DiagramNode } from '../model/types';
import { LinkIcon, MemoIcon } from '../ui/icons';

interface NodeViewProps {
    node: DiagramNode;
    isEditing: boolean;
}

export const NodeView = memo(function NodeView({ node, isEditing }: NodeViewProps) {
    const style: CSSProperties = { left: node.x, top: node.y, width: node.width, height: node.height };
    const label = (
        <span
            className={joinClassNames(
                'node-label',
                node.bold && 'is-bold',
                node.underline && 'is-underlined',
                isEditing && 'is-hidden',
            )}
        >
            {node.text}
        </span>
    );
    const hasBody = node.height > TITLE_HEIGHT;

    return (
        <div
            className={joinClassNames('node', `node-${node.type}`, node.dashed && 'is-dashed')}
            style={style}
            title={node.memo === '' ? undefined : node.memo}
        >
            {node.type === 'titled-box' ? (
                <>
                    <div
                        className={joinClassNames('node-title', hasBody && 'has-body')}
                        style={{ height: hasBody ? TITLE_HEIGHT - 1 : '100%' }}
                    >
                        {label}
                    </div>
                    {node.dividerOffset !== null && hasBody && (
                        <div
                            className="node-divider"
                            style={{ left: node.dividerOffset - 1.5, top: TITLE_HEIGHT - 1 }}
                        />
                    )}
                </>
            ) : label}
            {(node.memo !== '' || node.link !== '') && (
                <span className="node-badges">
                    {node.memo !== '' && <MemoIcon size={10} />}
                    {node.link !== '' && <LinkIcon size={10} />}
                </span>
            )}
        </div>
    );
});

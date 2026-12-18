import { useMessages } from '../i18n/useMessages';
import { fitToContent, resetZoom, useEditorStore, zoomBy } from '../store/editorStore';
import { IconButton } from './IconButton';
import { FitIcon, MinusIcon, PlusIcon } from './icons';
import { useBottomPanelLift } from './BottomPanel';

const ZOOM_STEP = 1.2;

export function ZoomControls() {
    const messages = useMessages();
    const zoom = useEditorStore((state) => state.viewport.zoom);
    const liftStyle = useBottomPanelLift();

    return (
        <div className="zoom-controls" style={liftStyle}>
            <IconButton label={messages.zoom.zoomOut} onClick={() => zoomBy(1 / ZOOM_STEP)}>
                <MinusIcon size={16} />
            </IconButton>
            <button type="button" className="zoom-value" title={messages.zoom.reset} onClick={resetZoom}>
                {Math.round(zoom * 100)}%
            </button>
            <IconButton label={messages.zoom.zoomIn} onClick={() => zoomBy(ZOOM_STEP)}>
                <PlusIcon size={16} />
            </IconButton>
            <IconButton label={messages.zoom.fit} onClick={fitToContent}>
                <FitIcon size={16} />
            </IconButton>
        </div>
    );
}

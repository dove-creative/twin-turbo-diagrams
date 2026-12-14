import { fitToContent, resetZoom, useEditorStore, zoomBy } from '../store/editorStore';
import { IconButton } from './IconButton';
import { FitIcon, MinusIcon, PlusIcon } from './icons';
import { useBottomPanelLift } from './BottomPanel';

const ZOOM_STEP = 1.2;

export function ZoomControls() {
    const zoom = useEditorStore((state) => state.viewport.zoom);
    const liftStyle = useBottomPanelLift();

    return (
        <div className="zoom-controls" style={liftStyle}>
            <IconButton label="축소 (Ctrl+-)" onClick={() => zoomBy(1 / ZOOM_STEP)}>
                <MinusIcon size={16} />
            </IconButton>
            <button type="button" className="zoom-value" title="100%로 보기 (Ctrl+0)" onClick={resetZoom}>
                {Math.round(zoom * 100)}%
            </button>
            <IconButton label="확대 (Ctrl+=)" onClick={() => zoomBy(ZOOM_STEP)}>
                <PlusIcon size={16} />
            </IconButton>
            <IconButton label="전체 보기 (Ctrl+Shift+H)" onClick={fitToContent}>
                <FitIcon size={16} />
            </IconButton>
        </div>
    );
}

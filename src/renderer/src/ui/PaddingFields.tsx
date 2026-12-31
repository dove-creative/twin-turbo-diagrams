import { useMessages } from '../i18n/useMessages';
import { GRID_SIZE, MAX_CELL_PADDING } from '../model/constants';
import type { PaddingPatch } from '../model/containment';
import { NumberField } from './NumberField';

interface PaddingFieldsProps {
    /** Padding in pixels, `null` for none, or `undefined` when the selected cells differ. */
    paddingX: number | null | undefined;
    paddingY: number | null | undefined;
    onChange: (patch: PaddingPatch) => void;
}

/** The padding at the top and bottom and at the left and right, in grid steps. An empty field stands for none. */
export function PaddingFields({ paddingX, paddingY, onChange }: PaddingFieldsProps) {
    const { propertyPanel } = useMessages();

    return ([['paddingY', paddingY], ['paddingX', paddingX]] as const).map(([side, padding]) => (
        <NumberField
            key={side}
            label={propertyPanel[side]}
            unit={propertyPanel.gridSteps}
            value={typeof padding === 'number' ? padding / GRID_SIZE : null}
            placeholder={padding === null ? propertyPanel.defaultPadding : undefined}
            min={0}
            max={MAX_CELL_PADDING / GRID_SIZE}
            onChange={(steps) => onChange({ [side]: Math.round(steps) * GRID_SIZE })}
            onClear={() => onChange({ [side]: null })}
        />
    ));
}

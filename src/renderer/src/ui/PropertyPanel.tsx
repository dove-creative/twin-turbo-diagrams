import type { Messages } from '../i18n/messages';
import { useMessages } from '../i18n/useMessages';
import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { getMarkerInset, MarkerShape } from '../canvas/lineMarkers';
import { getArrowFrame, MIN_ARROW_PART } from '../model/blockArrow';
import { joinClassNames } from '../dom';
import {
    DEFAULT_LINE_COLOR,
    FILL_SWATCHES,
    LABEL_PLACES,
    LINE_MARKERS,
    MARKER_SIZE_RANGE,
    MARKER_SIZES,
    RELATIONSHIP_MARKERS,
    TEXT_COLOR_SWATCHES,
    TRANSPARENT_FILL,
} from '../model/constants';
import { updateNode } from '../model/diagram';
import {
    getCellIndexesInRange,
    getColumnCount,
    getRowCount,
    hasGrid,
    type CellRange,
} from '../model/grid';
import { withoutLabelOffsets } from '../model/lineLabels';
import { getPicturePaths, holdsText } from '../model/pictures';
import {
    DEFAULT_TEXT_COLOR,
    FONT_SIZES,
    getNextFontSize,
    getTextRuns,
    LINE_SPACINGS,
    type TextStyleName,
} from '../model/richText';
import { describeNode } from '../model/selectionReference';
import { measureTextNode } from '../model/textMeasure';
import type {
    DiagramLine,
    DiagramNode,
    LineMarker,
    LineStyle,
    PictureFit,
    TextAlign,
    VerticalAlign,
} from '../model/types';
import {
    addGridLine,
    beginGesture,
    copyLineStyle,
    endGesture,
    endLineLabelEdit,
    fitTextSize,
    getCommonLineStyle,
    getSelectedBoxPair,
    getSelectedCells,
    getSeparableLines,
    getStyleValues,
    getTargetCells,
    hasLineStyle,
    hasMergedCells,
    isArrow,
    mergeSelectedBoxes,
    mergeSelectedCells,
    openNodeLink,
    pasteLineStyle,
    previewLineColor,
    previewNodeFill,
    previewTextColor,
    removeCellPictures,
    removeSelectedGridLines,
    removesEveryLine,
    separateSelectedCells,
    setFontSize,
    resetArrowShapes,
    setArrowPart,
    setArrowRotation,
    setDefaultLineStyle,
    setLineSpacing,
    setNodeFill,
    setPictureFit,
    setPropertyPanelWidth,
    setSelectedCellPadding,
    setStyle,
    setTextAlign,
    setTextColor,
    setVerticalAlign,
    splitSelectedCells,
    startLinkPick,
    stepFontSize,
    togglePropertyPanel,
    updateGesture,
    updateLineLabel,
    swapLineMarkers,
    updateLineProperties,
    useEditorStore,
} from '../store/editorStore';
import { getDocumentName } from '../store/fileActions';
import { clampSize, PROPERTY_PANEL_WIDTH } from '../store/preferences';
import { IconButton } from './IconButton';
import { MemoFields } from './MemoField';
import { NumberField } from './NumberField';
import { PaddingFields } from './PaddingFields';
import { ResizeHandle } from './ResizeHandle';
import {
    AlignBottomIcon,
    AlignCenterIcon,
    AlignLeftIcon,
    AlignMiddleIcon,
    AlignRightIcon,
    AlignTopIcon,
    ChevronRightIcon,
    CloseIcon,
    LinkIcon,
    MinusIcon,
    PlusIcon,
    SwapIcon,
    TargetIcon,
} from './icons';

export function PropertyPanel() {
    const messages = useMessages();
    const diagram = useEditorStore((state) => state.diagram);
    const selection = useEditorStore((state) => state.selection);
    const nodes = diagram.nodes.filter((node) => selection.nodeIds.includes(node.id));
    const lines = diagram.lines.filter((line) => selection.lineIds.includes(line.id));
    const width = useEditorStore((state) => state.propertyPanelWidth);
    const panelRef = useRef<HTMLElement>(null);

    let content;

    if (nodes.length === 1 && lines.length === 0) {
        const range = getSelectedCells(diagram, selection)?.range ?? null;
        content = <NodeProperties key={nodes[0].id} node={nodes[0]} nodes={diagram.nodes} range={range} />;
    }
    else if (lines.length > 0 && nodes.length === 0)
        content = <LineProperties lines={lines} nodes={diagram.nodes} />;
    else if (nodes.length > 0)
        content = <MultipleProperties nodes={nodes} lines={lines} />;
    else
        content = <FileProperties />;

    return (
        <aside ref={panelRef} className="side-panel property-panel" style={{ width }}>
            <ResizeHandle
                dimension="width"
                direction={-1}
                label={messages.propertyPanel.width}
                className="panel-resize-handle"
                getSize={() => panelRef.current?.getBoundingClientRect().width ?? width}
                // The canvas keeps at least half of the space beside the panel.
                getMaxSize={() => Math.min(
                    PROPERTY_PANEL_WIDTH.max,
                    Math.max(PROPERTY_PANEL_WIDTH.min, (panelRef.current?.parentElement?.clientWidth ?? 0) / 2),
                )}
                minSize={PROPERTY_PANEL_WIDTH.min}
                onResize={setPropertyPanelWidth}
                onReset={() => setPropertyPanelWidth(PROPERTY_PANEL_WIDTH.default, true)}
            />
            <div className="panel-header">
                <h2>{messages.propertyPanel.title}</h2>
                <IconButton label={messages.propertyPanel.close} onClick={togglePropertyPanel}>
                    <CloseIcon size={16} />
                </IconButton>
            </div>
            <div className="panel-body">{content}</div>
        </aside>
    );
}

/** Shows the memo of the whole file while nothing is selected. */
function FileProperties() {
    const messages = useMessages();
    const filePath = useEditorStore((state) => state.filePath);
    const suggestedPath = useEditorStore((state) => state.suggestedPath);
    // The bottom panel over the canvas shows the memo instead.
    const isBottomPanelOpen = useEditorStore((state) => state.isBottomPanelOpen);

    return (
        <>
            <div className="node-identity">
                <span className="node-type">{messages.propertyPanel.file}</span>
                <span className="file-identity-name" title={filePath ?? undefined}>
                    {getDocumentName(filePath ?? suggestedPath)}
                </span>
            </div>
            {!isBottomPanelOpen && <MemoFields owner={null} />}
            <div className="empty-state file-properties-hint">
                <p>{messages.propertyPanel.noSelection}</p>
                <p>{messages.propertyPanel.noSelectionHint}</p>
            </div>
        </>
    );
}

interface NodePropertiesProps {
    node: DiagramNode;
    nodes: DiagramNode[];
    /** Selected block of cells, or `null` when the whole node is selected. */
    range: CellRange | null;
}

function NodeProperties({ node, nodes, range }: NodePropertiesProps) {
    const messages = useMessages();
    const parent = node.parentId === null ? undefined : nodes.find((candidate) => candidate.id === node.parentId);
    // The bottom panel over the canvas shows the memo instead.
    const isBottomPanelOpen = useEditorStore((state) => state.isBottomPanelOpen);

    const editLive = (patch: Partial<DiagramNode>): void => {
        updateGesture(updateNode(useEditorStore.getState().diagram, node.id, patch));
    };

    return (
        <>
            <div className="node-identity">
                <span className="node-type">{messages.nodeTypes[node.type]}</span>
                <span className="node-id" title={messages.propertyPanel.nodeIdTitle}>{node.id}</span>
            </div>
            <p className="hint">
                {parent === undefined
                    ? messages.propertyPanel.topLevel
                    : messages.propertyPanel.inside(describeNode(parent))}
            </p>

            {!isBottomPanelOpen && <MemoFields owner={{ kind: 'node', id: node.id }} />}

            <LinkSection node={node} nodes={nodes} editLive={editLive} />

            <PictureSection node={node} range={range} />

            {/* Images and marks have no text, cells or background to style. */}
            {holdsText(node) && <NodeStyleSections node={node} range={range} />}
        </>
    );
}

const PICTURE_FITS: readonly PictureFit[] = ['contain', 'cover'];

/**
 * Files of the pictures in the selected cells or in the whole node, and how they fill their cells. An image shows its
 * picture whole, and deleting the image is what removes it.
 */
function PictureSection({ node, range }: { node: DiagramNode; range: CellRange | null }) {
    const messages = useMessages();
    const indexes = range === null ? [...node.cells.keys()] : getCellIndexesInRange(node, range);
    const cells = indexes.map((index) => node.cells[index]).filter((cell) => cell.picture !== undefined);

    if (cells.length === 0)
        return null;

    const fit = getCommonValue(cells.map((cell) => cell.picture!.fit));

    return (
        <section className="panel-section">
            <h3 className="panel-section-title">{messages.propertyPanel.picture}</h3>
            {getPicturePaths([{ ...node, cells }]).map((path) => <p key={path} className="picture-path">{path}</p>)}
            {node.type === 'box' && (
                <>
                    <div className="toggle-row">
                        {PICTURE_FITS.map((option) => (
                            <button
                                key={option}
                                type="button"
                                className={joinClassNames('button', fit === option && 'is-active')}
                                title={messages.propertyPanel.pictureFitTitles[option]}
                                aria-pressed={fit === option}
                                onClick={() => setPictureFit(node.id, option, range ?? undefined)}
                            >
                                {messages.propertyPanel.pictureFits[option]}
                            </button>
                        ))}
                    </div>
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            onClick={() => removeCellPictures(node.id, range ?? undefined)}
                        >
                            {messages.propertyPanel.removePicture}
                        </button>
                    </div>
                </>
            )}
        </section>
    );
}

function NodeStyleSections({ node, range }: { node: DiagramNode; range: CellRange | null }) {
    const messages = useMessages();

    return (
        <>
            {node.type === 'box' && <CellSection node={node} range={range} />}
            {node.type === 'text' && <TextSizeSection node={node} />}
            {node.type === 'arrow' && <ArrowSection arrows={[node]} />}

            <section className="panel-section">
                <h3 className="panel-section-title">{messages.propertyPanel.textStyle}</h3>
                <TextStyleControls />
            </section>

            <section className="panel-section">
                <h3 className="panel-section-title">{messages.propertyPanel.cellStyle}</h3>
                <CellStyleControls />
            </section>

            <section className="panel-section">
                <h3 className="panel-section-title">
                    {range === null ? messages.propertyPanel.background : messages.propertyPanel.cellBackground}
                </h3>
                <FillPicker nodes={[node]} range={range ?? undefined} />
            </section>
        </>
    );
}

/** Whether the link section is open. It starts folded and stays as the user leaves it while the app runs. */
let isLinkSectionOpen = false;

interface LinkSectionProps {
    node: DiagramNode;
    nodes: DiagramNode[];
    editLive: (patch: Partial<DiagramNode>) => void;
}

/** Link of a node, in a section that starts folded. A folded section still shows the link. */
function LinkSection({ node, nodes, editLive }: LinkSectionProps) {
    const messages = useMessages();
    const [isOpen, setIsOpen] = useState(isLinkSectionOpen);
    const linkTargetId = node.link.startsWith('#') ? node.link.slice(1) : null;
    const linkTarget = linkTargetId === null ? undefined : nodes.find((candidate) => candidate.id === linkTargetId);

    return (
        <section className="panel-section">
            <button
                type="button"
                className={joinClassNames('section-toggle', isOpen && 'is-open')}
                aria-expanded={isOpen}
                aria-controls="node-link-section"
                onClick={() => {
                    isLinkSectionOpen = !isOpen;
                    setIsOpen(!isOpen);
                }}
            >
                <ChevronRightIcon size={12} />
                <span className="field-label">{messages.propertyPanel.link}</span>
                {!isOpen && node.link !== '' && <span className="section-summary">{node.link}</span>}
            </button>
            {isOpen && (
                <div id="node-link-section">
                    <input
                        className="text-input"
                        aria-label={messages.propertyPanel.link}
                        value={node.link}
                        placeholder={messages.propertyPanel.linkPlaceholder}
                        spellCheck={false}
                        onFocus={beginGesture}
                        onBlur={endGesture}
                        onChange={(event) => editLive({ link: event.target.value })}
                    />
                    {linkTargetId !== null && (
                        <p className="hint">
                            {linkTarget === undefined
                                ? messages.propertyPanel.linkTargetMissing
                                : messages.propertyPanel.linkTarget(describeNode(linkTarget))}
                        </p>
                    )}
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            disabled={node.link.trim() === ''}
                            onClick={() => void openNodeLink(node.id)}
                        >
                            <LinkIcon size={14} />
                            {messages.propertyPanel.openLink}
                        </button>
                        <button type="button" className="button" onClick={() => startLinkPick(node.id)}>
                            <TargetIcon size={14} />
                            {messages.propertyPanel.pickLinkTarget}
                        </button>
                    </div>
                    <p className="hint">
                        {messages.propertyPanel.linkHint}
                    </p>
                </div>
            )}
        </section>
    );
}

/** Angles of the direction buttons with their signs. */
const DIRECTIONS = [['left', 180, '←'], ['up', 270, '↑'], ['down', 90, '↓'], ['right', 0, '→']] as const;

/** The angle and the shape of block arrows. */
function ArrowSection({ arrows }: { arrows: DiagramNode[] }) {
    const { propertyPanel } = useMessages();
    const frames = arrows.map(getArrowFrame);
    const rotation = getCommonValue(frames.map((frame) => frame.rotation));
    const getShare = (part: 'head' | 'shaft'): number | null => {
        return getCommonValue(frames.map((frame) => Math.round(frame[part] / frame.breadth * 100)));
    };
    const isDefault = arrows.every(({ arrow }) => arrow?.head === undefined && arrow?.shaft === undefined);

    return (
        <section className="panel-section">
            <h3 className="panel-section-title">{propertyPanel.arrowShape}</h3>
            <div className="toggle-row" role="group" aria-label={propertyPanel.direction}>
                {DIRECTIONS.map(([direction, angle, sign]) => (
                    <button
                        key={direction}
                        type="button"
                        className={joinClassNames('button', 'icon-only', rotation === angle && 'is-active')}
                        title={propertyPanel.directions[direction]}
                        aria-label={propertyPanel.directions[direction]}
                        aria-pressed={rotation === angle}
                        onClick={() => setArrowRotation(angle)}
                    >
                        {sign}
                    </button>
                ))}
            </div>
            <NumberField label={propertyPanel.rotation} unit="°" value={rotation} onChange={setArrowRotation} />
            <NumberField
                label={propertyPanel.arrowHead}
                unit="%"
                value={getShare('head')}
                min={MIN_ARROW_PART}
                onChange={(percent) => setArrowPart('head', percent)}
            />
            <NumberField
                label={propertyPanel.arrowShaft}
                unit="%"
                value={getShare('shaft')}
                min={MIN_ARROW_PART}
                max={100}
                onChange={(percent) => setArrowPart('shaft', percent)}
            />
            <div className="button-row">
                <button type="button" className="button" disabled={isDefault} onClick={resetArrowShapes}>
                    {propertyPanel.resetArrowShape}
                </button>
            </div>
            <p className="hint">{propertyPanel.arrowShapeHint}</p>
        </section>
    );
}

/** Size of a text: whether the user set it, and a way back to the size of the text itself. */
function TextSizeSection({ node }: { node: DiagramNode }) {
    const messages = useMessages();
    const size = measureTextNode(node.cells[0]);
    const isFitted = !node.fixedSize && node.width === size.width && node.height === size.height;

    return (
        <section className="panel-section">
            <h3 className="panel-section-title">{messages.propertyPanel.size}</h3>
            <div className="button-row">
                <button type="button" className="button" disabled={isFitted} onClick={() => fitTextSize(node.id)}>
                    {messages.propertyPanel.fitToText}
                </button>
            </div>
            <p className="hint">
                {node.fixedSize
                    ? messages.propertyPanel.fixedSizeHint
                    : messages.propertyPanel.fittedSizeHint}
            </p>
        </section>
    );
}

/** Grid of a box: its size, the selected cells and the changes that apply to them. */
function CellSection({ node, range }: { node: DiagramNode; range: CellRange | null }) {
    const messages = useMessages();
    const rowCount = getRowCount(node);
    const columnCount = getColumnCount(node);
    const selectedCount = range === null ? 0 : getCellIndexesInRange(node, range).length;

    return (
        <section className="panel-section">
            <h3 className="panel-section-title">{messages.propertyPanel.cells}</h3>
            <p className="hint">
                {messages.propertyPanel.gridSize(rowCount, columnCount)}
                {range === null ? '' : messages.propertyPanel.selectedCells(selectedCount)}
            </p>
            <div className="button-row">
                <button type="button" className="button" onClick={() => addGridLine(node.id, 'column', columnCount)}>
                    {messages.propertyPanel.addColumn}
                </button>
                <button type="button" className="button" onClick={() => addGridLine(node.id, 'row', rowCount)}>
                    {messages.propertyPanel.addRow}
                </button>
            </div>
            {range !== null && (
                <>
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            disabled={selectedCount < 2}
                            onClick={mergeSelectedCells}
                        >
                            {messages.propertyPanel.mergeCells}
                        </button>
                        <button
                            type="button"
                            className="button"
                            disabled={!hasMergedCells(node, range)}
                            onClick={splitSelectedCells}
                        >
                            {messages.propertyPanel.splitCells}
                        </button>
                    </div>
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            disabled={removesEveryLine(node, range, 'column')}
                            onClick={() => removeSelectedGridLines('column')}
                        >
                            {messages.propertyPanel.deleteColumns}
                        </button>
                        <button
                            type="button"
                            className="button"
                            disabled={removesEveryLine(node, range, 'row')}
                            onClick={() => removeSelectedGridLines('row')}
                        >
                            {messages.propertyPanel.deleteRows}
                        </button>
                    </div>
                    <div className="button-row">
                        <button
                            type="button"
                            className="button"
                            disabled={getSeparableLines(node, range) === null}
                            onClick={separateSelectedCells}
                        >
                            {messages.propertyPanel.detachCells}
                        </button>
                    </div>
                </>
            )}
            {hasGrid(node) && (
                <p className="hint">{messages.propertyPanel.cellsHint}</p>
            )}
        </section>
    );
}

/**
 * Makes the style of the selected lines the default style of their kind, as draw.io's 'Set as Default Style' does. A
 * style with an end marker goes to new arrows, and one without to new plain lines. Only lines that share one style can
 * give it.
 */
function DefaultLineStyleButton({ lines }: { lines: DiagramLine[] }) {
    const messages = useMessages();
    const style = getCommonLineStyle(lines);
    const isArrowStyle = style !== null && isArrow(style);
    const defaultStyle = useEditorStore((state) => isArrowStyle ? state.lineStyle : state.plainLineStyle);
    const isDefault = style !== null && hasLineStyle(style, defaultStyle);
    const { propertyPanel } = messages;
    let hint = isArrowStyle ? propertyPanel.defaultStyleHint : propertyPanel.defaultPlainStyleHint;

    if (style === null)
        hint = propertyPanel.defaultStyleMixed;
    else if (isDefault)
        hint = isArrowStyle ? propertyPanel.defaultStyleCurrent : propertyPanel.defaultPlainStyleCurrent;

    return (
        <div className="button-row">
            <button
                type="button"
                className="button"
                title={hint}
                disabled={style === null || isDefault}
                onClick={() => style !== null && setDefaultLineStyle(style)}
            >
                {messages.propertyPanel.setDefaultStyle}
            </button>
        </div>
    );
}

/** Describes a line style in a few words, such as the copied style under the copy and paste buttons. */
function describeLineStyle(style: LineStyle, messages: Messages): string {
    const { startMarker, endMarker, markerSize, dashed, double, color, straight } = style;
    const { propertyPanel, lineMarkers, colors } = messages;
    const swatch = TEXT_COLOR_SWATCHES.find((candidate) => candidate.color === color);
    return [
        propertyPanel.styleStart(lineMarkers[startMarker]),
        propertyPanel.styleEnd(lineMarkers[endMarker]),
        `${markerSize}%`,
        dashed ? propertyPanel.dashed : propertyPanel.solid,
        ...(double ? [propertyPanel.double] : []),
        swatch === undefined ? color : colors[swatch.name],
        ...(straight ? [propertyPanel.straight] : []),
    ].join(' · ');
}

/**
 * Copies the style of the lines and pastes a copied style onto them, as format painting does. The lines are the ones
 * that `copyLineStyle` and `pasteLineStyle` take from the selection.
 */
function LineStyleClipboard({ lines }: { lines: DiagramLine[] }) {
    const messages = useMessages();
    const copiedLineStyle = useEditorStore((state) => state.copiedLineStyle);
    const style = getCommonLineStyle(lines);

    return (
        <>
            <div className="button-row">
                <button
                    type="button"
                    className="button"
                    title={messages.propertyPanel.copyStyleTitle}
                    disabled={style === null}
                    onClick={copyLineStyle}
                >
                    {messages.propertyPanel.copyStyle}
                </button>
                <button
                    type="button"
                    className="button"
                    title={messages.propertyPanel.pasteStyleTitle}
                    disabled={copiedLineStyle === null}
                    onClick={pasteLineStyle}
                >
                    {messages.propertyPanel.pasteStyle}
                </button>
            </div>
            {copiedLineStyle !== null && (
                <p className="hint">
                    {messages.propertyPanel.copiedStyle(describeLineStyle(copiedLineStyle, messages))}
                </p>
            )}
        </>
    );
}

/** End markers, marker size, color, dash and straightness of lines, which apply to every line given. */
function LineStyleSections({ lines }: { lines: DiagramLine[] }) {
    const messages = useMessages();
    const lineIds = lines.map((line) => line.id);

    return (
        <>
            <section className="panel-section">
                <h3 className="panel-section-title">{messages.propertyPanel.startMarker}</h3>
                <MarkerPicker
                    which="start"
                    value={getCommonValue(lines.map((line) => line.startMarker))}
                    onChange={(marker) => updateLineProperties(lineIds, { startMarker: marker })}
                />
                <div className="button-row">
                    <button
                        type="button"
                        className="button"
                        title={messages.propertyPanel.swapMarkersTitle}
                        disabled={lines.every((line) => line.startMarker === line.endMarker)}
                        onClick={() => swapLineMarkers(lineIds)}
                    >
                        <SwapIcon size={14} />
                        {messages.propertyPanel.swapMarkers}
                    </button>
                </div>
            </section>
            <section className="panel-section">
                <h3 className="panel-section-title">{messages.propertyPanel.endMarker}</h3>
                <MarkerPicker
                    which="end"
                    value={getCommonValue(lines.map((line) => line.endMarker))}
                    onChange={(marker) => updateLineProperties(lineIds, { endMarker: marker })}
                />
            </section>
            <section className="panel-section">
                <h3 className="panel-section-title">{messages.propertyPanel.style}</h3>
                <div className="field-label">{messages.propertyPanel.lineColor}</div>
                <LineColorPicker lines={lines} />
                <MarkerSizeField
                    value={getCommonValue(lines.map((line) => line.markerSize))}
                    onChange={(size) => updateLineProperties(lineIds, { markerSize: size })}
                />
                <label className="checkbox-row">
                    <input
                        type="checkbox"
                        checked={lines.every((line) => line.dashed)}
                        onChange={(event) => updateLineProperties(lineIds, { dashed: event.target.checked })}
                    />
                    {messages.propertyPanel.dashed}
                </label>
                <label className="checkbox-row">
                    <input
                        type="checkbox"
                        checked={lines.every((line) => line.double)}
                        onChange={(event) => updateLineProperties(lineIds, { double: event.target.checked })}
                    />
                    {messages.propertyPanel.double}
                </label>
                <label className="checkbox-row" title={messages.propertyPanel.straightTitle}>
                    <input
                        type="checkbox"
                        checked={lines.every((line) => line.straight)}
                        onChange={(event) => updateLineProperties(lineIds, { straight: event.target.checked })}
                    />
                    {messages.propertyPanel.straight}
                </label>
                <LineStyleClipboard lines={lines} />
                <DefaultLineStyleButton lines={lines} />
            </section>
        </>
    );
}

/** Texts at the start, the middle and the end of a line. */
function LineLabelSection({ line }: { line: DiagramLine }) {
    const messages = useMessages();

    return (
        <section className="panel-section">
            <h3 className="panel-section-title">{messages.propertyPanel.lineLabels}</h3>
            {LABEL_PLACES.map((place) => (
                <label key={`${line.id}-${place}`} className="line-label-row">
                    <span>{messages.propertyPanel.labelPlaces[place]}</span>
                    <textarea
                        className="text-input"
                        rows={1}
                        aria-label={messages.lineLabels[place]}
                        value={line.labels?.[place]?.text ?? ''}
                        spellCheck={false}
                        onFocus={beginGesture}
                        onBlur={() => endLineLabelEdit(line.id, place)}
                        onChange={(event) => updateLineLabel(line.id, place, event.target.value)}
                    />
                </label>
            ))}
            <p className="hint">{messages.propertyPanel.lineLabelsHint}</p>
            <div className="button-row">
                <button
                    type="button"
                    className="button"
                    disabled={LABEL_PLACES.every((place) => line.labels?.[place]?.offset === undefined)}
                    onClick={() => updateLineProperties([line.id], withoutLabelOffsets(line))}
                >
                    {messages.propertyPanel.resetLabels}
                </button>
            </div>
        </section>
    );
}

function LineProperties({ lines, nodes }: { lines: DiagramLine[]; nodes: DiagramNode[] }) {
    const messages = useMessages();
    const lineIds = lines.map((line) => line.id);
    // The bottom panel over the canvas shows the memo instead.
    const isBottomPanelOpen = useEditorStore((state) => state.isBottomPanelOpen);
    const describeEnd = (nodeId: string | null): string => {
        const node = nodeId === null ? undefined : nodes.find((candidate) => candidate.id === nodeId);
        return node === undefined ? messages.common.notConnected : describeNode(node);
    };

    return (
        <>
            <div className="node-identity">
                <span className="node-type">
                    {lines.length === 1 ? messages.propertyPanel.line : messages.propertyPanel.lineCount(lines.length)}
                </span>
                {lines.length === 1 && <span className="node-id">{lines[0].id}</span>}
            </div>
            {lines.length === 1 && (
                <p className="hint">
                    {messages.propertyPanel.lineStart}{describeEnd(lines[0].start.nodeId)}
                    <br />
                    {messages.propertyPanel.lineEnd}{describeEnd(lines[0].end.nodeId)}
                </p>
            )}
            {lines.length === 1 && <LineLabelSection line={lines[0]} />}
            {lines.length === 1 && !isBottomPanelOpen && <MemoFields owner={{ kind: 'line', id: lines[0].id }} />}
            <LineStyleSections lines={lines} />
            <section className="panel-section">
                <h3 className="panel-section-title">{messages.propertyPanel.route}</h3>
                <p className="hint">
                    {lines.every((line) => line.straight)
                        ? messages.propertyPanel.straightRouteHint
                        : messages.propertyPanel.routeHint}
                </p>
                <div className="button-row">
                    <button
                        type="button"
                        className="button"
                        disabled={!lines.some((line) => line.manualRoute)}
                        onClick={() => updateLineProperties(lineIds, { manualRoute: undefined })}
                    >
                        {messages.propertyPanel.resetRoute}
                    </button>
                </div>
            </section>
        </>
    );
}

/**
 * Properties of nodes selected with other shapes, as when everything is selected. The line styles apply only to the
 * selected arrows, so that the plain lines keep their look.
 */
function MultipleProperties({ nodes, lines }: { nodes: DiagramNode[]; lines: DiagramLine[] }) {
    const messages = useMessages();
    const arrows = lines.filter(isArrow);
    // Images and marks have no text, cells or background to style.
    const styledNodes = nodes.filter(holdsText);
    const blockArrows = nodes.filter((node) => node.type === 'arrow');

    return (
        <>
            <div className="node-identity">
                <span className="node-type">{messages.propertyPanel.selectedCount(nodes.length + lines.length)}</span>
            </div>
            {styledNodes.length === 2 && nodes.length === 2 && lines.length === 0 && <BoxMergeSection />}
            {blockArrows.length > 0 && <ArrowSection arrows={blockArrows} />}
            {styledNodes.length > 0 && (
                <>
                    <section className="panel-section">
                        <h3 className="panel-section-title">{messages.propertyPanel.textStyle}</h3>
                        <TextStyleControls />
                    </section>
                    <section className="panel-section">
                        <h3 className="panel-section-title">
                            {lines.length > 0
                                ? messages.propertyPanel.cellAndLineStyle
                                : messages.propertyPanel.cellStyle}
                        </h3>
                        <CellStyleControls />
                    </section>
                    <section className="panel-section">
                        <h3 className="panel-section-title">{messages.propertyPanel.background}</h3>
                        <FillPicker nodes={styledNodes} />
                    </section>
                </>
            )}
            {arrows.length > 0 && (
                <>
                    <div className="node-identity arrow-identity">
                        <span className="node-type">{messages.propertyPanel.arrowCount(arrows.length)}</span>
                    </div>
                    <p className="hint">{messages.propertyPanel.arrowsHint}</p>
                    <LineStyleSections lines={arrows} />
                </>
            )}
        </>
    );
}

/** Merges two selected boxes that share a whole side into one box. */
function BoxMergeSection() {
    const messages = useMessages();
    const canMerge = useEditorStore((state) => getSelectedBoxPair(state.diagram, state.selection) !== null);

    return (
        <section className="panel-section">
            <h3 className="panel-section-title">{messages.propertyPanel.box}</h3>
            <div className="button-row">
                <button type="button" className="button" disabled={!canMerge} onClick={mergeSelectedBoxes}>
                    {messages.propertyPanel.mergeBoxes}
                </button>
            </div>
            <p className="hint">
                {canMerge
                    ? messages.propertyPanel.mergeBoxesHint
                    : messages.propertyPanel.mergeBoxesUnavailable}
            </p>
        </section>
    );
}

const TEXT_STYLE_TOGGLES: readonly TextStyleName[] = ['bold', 'italic', 'underline'];

const ALIGN_OPTIONS: { align: TextAlign; icon: ReactNode }[] = [
    { align: 'left', icon: <AlignLeftIcon size={16} /> },
    { align: 'center', icon: <AlignCenterIcon size={16} /> },
    { align: 'right', icon: <AlignRightIcon size={16} /> },
];

const VERTICAL_ALIGN_OPTIONS: { align: VerticalAlign; icon: ReactNode }[] = [
    { align: 'top', icon: <AlignTopIcon size={16} /> },
    { align: 'middle', icon: <AlignMiddleIcon size={16} /> },
    { align: 'bottom', icon: <AlignBottomIcon size={16} /> },
];

/** Keeps the focus in the open text editor, so that a style applies to its selected text. */
function keepEditorFocus(event: MouseEvent): void {
    event.preventDefault();
}

/** Listed values with a value that the list lacks, such as a size read from draw.io, in order. */
function withValue(values: readonly number[], value: number | null): readonly number[] {
    return value === null || values.includes(value) ? values : [...values, value].sort((a, b) => a - b);
}

/**
 * Text style buttons for the selection: the styles, alignment, size, line spacing and color of the selected cells, or
 * of every cell of the selected nodes. While the text editor is open, the styles and colors apply to its selected
 * text.
 */
function TextStyleControls() {
    const messages = useMessages();
    const diagram = useEditorStore((state) => state.diagram);
    const selection = useEditorStore((state) => state.selection);
    const editorStyle = useEditorStore((state) => state.textEditorStyle);
    const cells = getTargetCells(diagram, selection);
    const align = getCommonValue(cells.map((cell) => cell.align));
    const verticalAlign = getCommonValue(cells.map((cell) => cell.verticalAlign));
    const sizes = cells.map((cell) => cell.fontSize);
    const fontSize = getCommonValue(sizes);
    const canShrink = sizes.some((size) => getNextFontSize(size, -1) < size);
    const canGrow = sizes.some((size) => getNextFontSize(size, 1) > size);
    const lineSpacing = getCommonValue(cells.map((cell) => cell.lineSpacing));
    const color = editorStyle?.color
        ?? getCommonValue(cells.flatMap((cell) => getTextRuns(cell).map((run) => run.color)));

    return (
        <>
            <div className="toggle-row">
                {TEXT_STYLE_TOGGLES.map((style) => {
                    const label = messages.propertyPanel[style];
                    const title = messages.propertyPanel[`${style}Title`];
                    const values = getStyleValues(diagram, selection, style);
                    const isActive = editorStyle === null
                        ? values.length > 0 && values.every(Boolean)
                        : editorStyle[style];
                    return (
                        <button
                            key={style}
                            type="button"
                            className={joinClassNames('button', isActive && 'is-active', `style-${style}`)}
                            title={title}
                            aria-pressed={isActive}
                            onMouseDown={keepEditorFocus}
                            onClick={() => setStyle(style, !isActive)}
                        >
                            {label}
                        </button>
                    );
                })}
            </div>
            <div className="toggle-row align-row" role="group" aria-label={messages.propertyPanel.align}>
                {ALIGN_OPTIONS.map((option) => (
                    <button
                        key={option.align}
                        type="button"
                        className={joinClassNames('button', 'icon-only', align === option.align && 'is-active')}
                        title={messages.propertyPanel.alignments[option.align]}
                        aria-label={messages.propertyPanel.alignments[option.align]}
                        aria-pressed={align === option.align}
                        onMouseDown={keepEditorFocus}
                        onClick={() => setTextAlign(option.align)}
                    >
                        {option.icon}
                    </button>
                ))}
                {VERTICAL_ALIGN_OPTIONS.map((option, index) => (
                    <button
                        key={option.align}
                        type="button"
                        className={joinClassNames('button', 'icon-only', index === 0 && 'group-start',
                            verticalAlign === option.align && 'is-active')}
                        title={messages.propertyPanel.alignments[option.align]}
                        aria-label={messages.propertyPanel.alignments[option.align]}
                        aria-pressed={verticalAlign === option.align}
                        onMouseDown={keepEditorFocus}
                        onClick={() => setVerticalAlign(option.align)}
                    >
                        {option.icon}
                    </button>
                ))}
            </div>
            <div className="select-row spacing-row">
                <span>{messages.propertyPanel.fontSize}</span>
                <div className="font-size-control">
                    <button
                        type="button"
                        className="button icon-only"
                        title={messages.propertyPanel.smallerTextTitle}
                        aria-label={messages.propertyPanel.smallerText}
                        disabled={!canShrink}
                        onClick={() => stepFontSize(-1)}
                    >
                        <MinusIcon size={14} />
                    </button>
                    <select
                        className="select"
                        aria-label={messages.propertyPanel.fontSize}
                        value={fontSize ?? ''}
                        onChange={(event) => setFontSize(Number(event.target.value))}
                    >
                        {fontSize === null && <option value="" disabled>{messages.common.multipleValues}</option>}
                        {withValue(FONT_SIZES, fontSize).map((size) => (
                            <option key={size} value={size}>{size}px</option>
                        ))}
                    </select>
                    <button
                        type="button"
                        className="button icon-only"
                        title={messages.propertyPanel.largerTextTitle}
                        aria-label={messages.propertyPanel.largerText}
                        disabled={!canGrow}
                        onClick={() => stepFontSize(1)}
                    >
                        <PlusIcon size={14} />
                    </button>
                </div>
            </div>
            <label className="select-row spacing-row">
                {messages.propertyPanel.lineSpacing}
                <select
                    className="select"
                    value={lineSpacing ?? ''}
                    onChange={(event) => setLineSpacing(Number(event.target.value))}
                >
                    {lineSpacing === null && <option value="" disabled>{messages.common.multipleValues}</option>}
                    {withValue(LINE_SPACINGS, lineSpacing).map((spacing) => (
                        <option key={spacing} value={spacing}>
                            {messages.propertyPanel.lineSpacingValue((spacing / 100).toFixed(1))}
                        </option>
                    ))}
                </select>
            </label>
            <div className="field-label">{messages.propertyPanel.textColor}</div>
            <TextColorPicker color={color} />
        </>
    );
}

/** Text color swatches and a custom color. The custom picker keeps the text editor open while it chooses. */
function TextColorPicker({ color }: { color: string | null }) {
    const messages = useMessages();
    const isCustom = color !== null && !TEXT_COLOR_SWATCHES.some((swatch) => swatch.color === color);
    const colorInputRef = useRef<HTMLInputElement>(null);

    // The picker reports each color while it is open; its native change event marks the final choice.
    useEffect(() => {
        const input = colorInputRef.current!;
        input.addEventListener('change', endGesture);
        return () => input.removeEventListener('change', endGesture);
    }, []);

    return (
        <div className="fill-picker">
            {TEXT_COLOR_SWATCHES.map((swatch) => (
                <button
                    key={swatch.color}
                    type="button"
                    className={joinClassNames('fill-swatch', 'text-color-swatch',
                        color === swatch.color && 'is-active')}
                    style={{ color: swatch.color }}
                    title={messages.colors[swatch.name]}
                    aria-label={messages.propertyPanel.textColorSwatch(messages.colors[swatch.name])}
                    aria-pressed={color === swatch.color}
                    onMouseDown={keepEditorFocus}
                    onClick={() => setTextColor(swatch.color)}
                >
                    {messages.propertyPanel.textColorSample}
                </button>
            ))}
            <label
                className={joinClassNames('fill-swatch', 'is-custom', isCustom && 'is-active')}
                style={isCustom ? { background: color } : undefined}
                title={messages.common.otherColor}
            >
                <input
                    ref={colorInputRef}
                    type="color"
                    aria-label={messages.propertyPanel.otherTextColor}
                    data-keeps-text-editor=""
                    value={color ?? DEFAULT_TEXT_COLOR}
                    onChange={(event) => previewTextColor(event.target.value)}
                    onBlur={endGesture}
                />
            </label>
        </div>
    );
}

/** Line color swatches, the same colors as the text colors, and a custom color. */
function LineColorPicker({ lines }: { lines: DiagramLine[] }) {
    const messages = useMessages();
    const lineIds = lines.map((line) => line.id);
    const color = getCommonValue(lines.map((line) => line.color));
    const isCustom = color !== null && !TEXT_COLOR_SWATCHES.some((swatch) => swatch.color === color);
    const colorInputRef = useRef<HTMLInputElement>(null);

    // The picker reports each color while it is open; its native change event marks the final choice.
    useEffect(() => {
        const input = colorInputRef.current!;
        input.addEventListener('change', endGesture);
        return () => input.removeEventListener('change', endGesture);
    }, []);

    return (
        <div className="fill-picker line-color-picker">
            {TEXT_COLOR_SWATCHES.map((swatch) => (
                <button
                    key={swatch.color}
                    type="button"
                    className={joinClassNames('fill-swatch', 'line-color-swatch',
                        color === swatch.color && 'is-active')}
                    style={{ color: swatch.color }}
                    title={messages.colors[swatch.name]}
                    aria-label={messages.propertyPanel.lineColorSwatch(messages.colors[swatch.name])}
                    aria-pressed={color === swatch.color}
                    onClick={() => updateLineProperties(lineIds, { color: swatch.color })}
                />
            ))}
            <label
                className={joinClassNames('fill-swatch', 'is-custom', isCustom && 'is-active')}
                style={isCustom ? { background: color } : undefined}
                title={messages.common.otherColor}
            >
                <input
                    ref={colorInputRef}
                    type="color"
                    aria-label={messages.propertyPanel.otherLineColor}
                    value={color ?? DEFAULT_LINE_COLOR}
                    onChange={(event) => previewLineColor(lineIds, event.target.value)}
                    onBlur={endGesture}
                />
            </label>
        </div>
    );
}

/** Outline button for the selection: the border of the selected cells or nodes, and the selected lines. */
function CellStyleControls() {
    const messages = useMessages();
    const diagram = useEditorStore((state) => state.diagram);
    const selection = useEditorStore((state) => state.selection);
    const values = getStyleValues(diagram, selection, 'dashed');
    const isActive = values.length > 0 && values.every(Boolean);

    const range = getSelectedCells(diagram, selection)?.range;
    const cells = diagram.nodes.filter((node) => node.type === 'box' && selection.nodeIds.includes(node.id))
        .flatMap((node) => {
            const indexes = range === undefined ? [...node.cells.keys()] : getCellIndexesInRange(node, range);
            return indexes.map((index) => node.cells[index]);
        });
    /** Shared padding of the cells, `null` for none, or `undefined` when they differ. */
    const getPadding = (side: 'paddingX' | 'paddingY'): number | null | undefined => {
        const values = new Set(cells.map((cell) => cell[side] ?? null));
        return values.size === 1 ? [...values][0] : undefined;
    };

    return (
        <>
            <div className="toggle-row">
                <button
                    type="button"
                    className={joinClassNames('button', isActive && 'is-active', 'style-dashed')}
                    title={messages.propertyPanel.dashedBorder}
                    aria-pressed={isActive}
                    onClick={() => setStyle('dashed', !isActive)}
                >
                    {messages.propertyPanel.dashedBorder}
                </button>
            </div>
            {cells.length > 0 && (
                <>
                    <div className="field-label">{messages.propertyPanel.padding}</div>
                    <PaddingFields
                        paddingX={getPadding('paddingX')}
                        paddingY={getPadding('paddingY')}
                        onChange={setSelectedCellPadding}
                    />
                    <p className="hint">{messages.propertyPanel.paddingHint}</p>
                </>
            )}
        </>
    );
}

/** Backgrounds of the cells of a block, or of every cell, in each of the nodes. */
function getFillValues(nodes: DiagramNode[], range: CellRange | undefined): string[] {
    return nodes.flatMap((node) => {
        const indexes = range === undefined ? [...node.cells.keys()] : getCellIndexesInRange(node, range);
        return indexes.map((index) => node.cells[index].fill);
    });
}

/** Preset background colors, a transparent choice, and a custom color picker for a block of cells or every cell. */
function FillPicker({ nodes, range }: { nodes: DiagramNode[]; range?: CellRange }) {
    const messages = useMessages();
    const nodeIds = nodes.map((node) => node.id);
    const fill = getCommonValue(getFillValues(nodes, range));
    const isCustom = fill !== null && fill !== TRANSPARENT_FILL && !FILL_SWATCHES.some(({ color }) => color === fill);
    const colorInputRef = useRef<HTMLInputElement>(null);

    // The picker reports each color while it is open; its native change event marks the final choice.
    useEffect(() => {
        const input = colorInputRef.current!;
        input.addEventListener('change', endGesture);
        return () => input.removeEventListener('change', endGesture);
    }, []);

    return (
        <div className="fill-picker">
            {FILL_SWATCHES.map(({ color, name }) => (
                <button
                    key={color}
                    type="button"
                    className={joinClassNames('fill-swatch', fill === color && 'is-active')}
                    style={{ background: color }}
                    title={messages.colors[name]}
                    aria-label={messages.colors[name]}
                    aria-pressed={fill === color}
                    onClick={() => setNodeFill(nodeIds, color, range)}
                />
            ))}
            <button
                type="button"
                className={joinClassNames('fill-swatch', 'is-transparent', fill === TRANSPARENT_FILL && 'is-active')}
                title={messages.propertyPanel.transparent}
                aria-label={messages.propertyPanel.transparent}
                aria-pressed={fill === TRANSPARENT_FILL}
                onClick={() => setNodeFill(nodeIds, TRANSPARENT_FILL, range)}
            />
            <label
                className={joinClassNames('fill-swatch', 'is-custom', isCustom && 'is-active')}
                style={isCustom ? { background: fill } : undefined}
                title={messages.common.otherColor}
            >
                <input
                    ref={colorInputRef}
                    type="color"
                    aria-label={messages.common.otherColor}
                    value={fill !== null && fill !== TRANSPARENT_FILL ? fill : '#ffffff'}
                    onChange={(event) => previewNodeFill(nodeIds, event.target.value, range)}
                    onBlur={endGesture}
                />
            </label>
        </div>
    );
}

/** Height of one listed marker size, which decides the side that the list opens on. */
const MARKER_SIZE_OPTION_HEIGHT = 26;

/** Reads a typed marker size as whole percent within the range, or `null` for text that is no number. */
function readMarkerSize(text: string): number | null {
    const match = /^\s*(\d+(?:\.\d*)?)\s*%?\s*$/.exec(text);
    return match === null ? null : clampSize(Number(match[1]), MARKER_SIZE_RANGE);
}

/** Typed text that waits to become a marker size, and the lines it goes to. */
interface MarkerSizeDraft {
    text: string;
    value: number | null;
    onChange: (size: number) => void;
}

interface MarkerSizeFieldProps {
    /** Size that the lines share, or `null` when they differ. */
    value: number | null;
    onChange: (size: number) => void;
}

/**
 * Marker size that the user types in whole percent or picks from the listed sizes. Clicking the number selects it to
 * type over, and Enter or leaving the field applies it. A size beyond the range takes the nearest end of the range,
 * and text that is no number keeps the size.
 */
function MarkerSizeField({ value, onChange }: MarkerSizeFieldProps) {
    const messages = useMessages();
    const inputId = useId();
    const [text, setText] = useState<string | null>(null);
    const [listSide, setListSide] = useState<'below' | 'above' | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    // The typed size goes to the lines that were selected at the first key, even if the selection changes first.
    const draftRef = useRef<MarkerSizeDraft | null>(null);
    const selectsOnMouseUpRef = useRef(false);
    const sizes = withValue(MARKER_SIZES, value);
    const shownText = text ?? (value === null ? '' : String(value));

    const finishTyping = (isApplied: boolean): void => {
        const draft = draftRef.current;
        draftRef.current = null;
        setText(null);

        if (draft === null || !isApplied)
            return;

        const size = readMarkerSize(draft.text);

        if (size !== null && size !== draft.value)
            draft.onChange(size);
    };

    // A field that goes away while the user types, as when a box is selected, still applies the typed size.
    useEffect(() => () => finishTyping(true), []);

    useEffect(() => {
        if (listSide === null)
            return;

        const handlePointerDown = (event: PointerEvent): void => {
            if (!rootRef.current?.contains(event.target as Node))
                setListSide(null);
        };

        const handleEscape = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                setListSide(null);
            }
        };

        window.addEventListener('pointerdown', handlePointerDown);
        window.addEventListener('keydown', handleEscape, true);
        return () => {
            window.removeEventListener('pointerdown', handlePointerDown);
            window.removeEventListener('keydown', handleEscape, true);
        };
    }, [listSide]);

    const toggleList = (): void => {
        if (listSide !== null) {
            setListSide(null);
            return;
        }

        // The list opens below the field unless the scrolling panel has more room above it.
        const root = rootRef.current!;
        const bounds = (root.closest('.panel-body') ?? document.body).getBoundingClientRect();
        const { top, bottom } = root.getBoundingClientRect();
        const listHeight = sizes.length * MARKER_SIZE_OPTION_HEIGHT + 10;
        const roomBelow = bounds.bottom - bottom;
        setListSide(roomBelow >= listHeight || roomBelow >= top - bounds.top ? 'below' : 'above');
    };

    return (
        <div className="select-row">
            <label htmlFor={inputId}>{messages.propertyPanel.markerSize}</label>
            <div ref={rootRef} className="number-combo">
                <input
                    id={inputId}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    spellCheck={false}
                    value={shownText}
                    placeholder={messages.common.multipleValues}
                    title={messages.propertyPanel.markerSizeTitle(MARKER_SIZE_RANGE.min, MARKER_SIZE_RANGE.max)}
                    onMouseDown={(event) => {
                        selectsOnMouseUpRef.current = document.activeElement !== event.currentTarget;
                    }}
                    onMouseUp={(event) => {
                        // Keeps the text that the focus selected, so that typing replaces the size.
                        if (selectsOnMouseUpRef.current)
                            event.preventDefault();

                        selectsOnMouseUpRef.current = false;
                    }}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => {
                        const typedText = event.target.value;

                        if (draftRef.current === null)
                            draftRef.current = { text: typedText, value, onChange };
                        else
                            draftRef.current.text = typedText;

                        setText(typedText);
                    }}
                    onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== 'Escape')
                            return;

                        event.preventDefault();
                        finishTyping(event.key === 'Enter');
                        event.currentTarget.blur();
                    }}
                    onBlur={() => finishTyping(true)}
                />
                {shownText !== '' && <span className="number-combo-unit">%</span>}
                <button
                    type="button"
                    className="number-combo-toggle"
                    aria-label={messages.propertyPanel.markerSizeList}
                    aria-haspopup="listbox"
                    aria-expanded={listSide !== null}
                    onClick={toggleList}
                >
                    <ChevronRightIcon size={12} />
                </button>
                {listSide !== null && (
                    <div
                        className={joinClassNames('number-combo-list', listSide === 'above' && 'is-above')}
                        role="listbox"
                        aria-label={messages.propertyPanel.markerSize}
                    >
                        {sizes.map((size) => (
                            <button
                                key={size}
                                type="button"
                                role="option"
                                className={joinClassNames('number-combo-option', size === value && 'is-active')}
                                aria-selected={size === value}
                                onClick={() => {
                                    setListSide(null);

                                    if (size !== value)
                                        onChange(size);
                                }}
                            >
                                {size}%
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

interface MarkerPickerProps {
    which: 'start' | 'end';
    value: LineMarker | null;
    onChange: (marker: LineMarker) => void;
}

/** Size of a marker in its button. The markers of a relationship have finer parts, so they show larger. */
function getPreviewSize(marker: LineMarker): number {
    return RELATIONSHIP_MARKERS.includes(marker) ? 75 : 50;
}

/**
 * Whether the relationship markers of each end are open. They start folded and stay as the user leaves them while the
 * app runs.
 */
const areRelationshipMarkersOpen = { start: false, end: false };

/**
 * Marker choices drawn on a short line, pointing the way the line leaves through that end. The markers of a
 * relationship are folded until they are needed, but the chosen one always shows.
 */
function MarkerPicker({ which, value, onChange }: MarkerPickerProps) {
    const messages = useMessages();
    const isStart = which === 'start';
    const tip = { x: isStart ? 4 : 32, y: 11 };
    const tail = isStart ? 32 : 4;
    const [isOpen, setIsOpen] = useState(areRelationshipMarkersOpen[which]);
    const listId = useId();

    const renderMarkers = (markers: readonly LineMarker[]) => (
        <div className="marker-grid">
            {markers.map((marker) => (
                <button
                    key={marker}
                    type="button"
                    role="radio"
                    className={joinClassNames('marker-option', value === marker && 'is-active')}
                    title={messages.lineMarkers[marker]}
                    aria-label={messages.lineMarkers[marker]}
                    aria-checked={value === marker}
                    onClick={() => onChange(marker)}
                >
                    <svg width="36" height="22" viewBox="0 0 36 22" aria-hidden="true">
                        {/* Stop the line at the back of a closed shape, as the canvas does. */}
                        <line
                            x1={tail}
                            y1="11"
                            x2={tip.x + Math.sign(tail - tip.x) * getMarkerInset(marker, getPreviewSize(marker))}
                            y2="11"
                            stroke="#111"
                        />
                        <MarkerShape
                            marker={marker}
                            size={getPreviewSize(marker)}
                            tip={tip}
                            angle={isStart ? 180 : 0}
                        />
                    </svg>
                </button>
            ))}
        </div>
    );

    return (
        <div className="marker-picker" role="radiogroup">
            {renderMarkers(LINE_MARKERS.filter((marker) => {
                return !RELATIONSHIP_MARKERS.includes(marker) || (!isOpen && marker === value);
            }))}
            <button
                type="button"
                className={joinClassNames('section-toggle', isOpen && 'is-open')}
                aria-expanded={isOpen}
                aria-controls={listId}
                onClick={() => {
                    areRelationshipMarkersOpen[which] = !isOpen;
                    setIsOpen(!isOpen);
                }}
            >
                <ChevronRightIcon size={12} />
                <span className="field-label">{messages.propertyPanel.relationshipMarkers}</span>
            </button>
            {isOpen && <div id={listId}>{renderMarkers(RELATIONSHIP_MARKERS)}</div>}
        </div>
    );
}

/** The value shared by every item, or `null` when the items differ. */
function getCommonValue<T>(values: T[]): T | null {
    return values.length > 0 && values.every((value) => value === values[0]) ? values[0] : null;
}

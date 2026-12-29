import type { ReactNode, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 18, children, ...props }: IconProps & { children: ReactNode }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            {...props}
        >
            {children}
        </svg>
    );
}

export const PointerIcon = (props: IconProps) => (
    <Icon {...props}><path d="M5 3l14 8-6 1.5L10 19z" /></Icon>
);

export const HandIcon = (props: IconProps) => (
    <Icon {...props}>
        <path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11" />
        <path d="M11 10V4.5a1.5 1.5 0 0 1 3 0V11" />
        <path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a6.5 6.5 0 0 1-6.5 6.5h-.6" />
        <path d="M9.9 20a5 5 0 0 1-3.9-1.9L3.6 15a1.5 1.5 0 0 1 2.3-1.9L8 15" />
    </Icon>
);

export const ArrowIcon = (props: IconProps) => (
    <Icon {...props}><path d="M5 19L19 5" /><path d="M10 5h9v9" /></Icon>
);

export const LineIcon = (props: IconProps) => (
    <Icon {...props}><path d="M5 19L19 5" /></Icon>
);

export const UndoIcon = (props: IconProps) => (
    <Icon {...props}><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></Icon>
);

export const RedoIcon = (props: IconProps) => (
    <Icon {...props}><path d="M15 14l5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></Icon>
);

export const LeftPanelIcon = (props: IconProps) => (
    <Icon {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></Icon>
);

export const RightPanelIcon = (props: IconProps) => (
    <Icon {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></Icon>
);

export const BottomPanelIcon = (props: IconProps) => (
    <Icon {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 14h18" /></Icon>
);

export const MenuIcon = (props: IconProps) => (
    <Icon {...props}><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
);

export const CloseIcon = (props: IconProps) => (
    <Icon {...props}><path d="M6 6l12 12M18 6L6 18" /></Icon>
);

export const PlusIcon = (props: IconProps) => (
    <Icon {...props}><path d="M12 5v14M5 12h14" /></Icon>
);

export const MinusIcon = (props: IconProps) => (
    <Icon {...props}><path d="M5 12h14" /></Icon>
);

export const FitIcon = (props: IconProps) => (
    <Icon {...props}>
        <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </Icon>
);

export const LinkIcon = (props: IconProps) => (
    <Icon {...props}>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </Icon>
);

export const MemoIcon = (props: IconProps) => (
    <Icon {...props}>
        <path d="M5 4h10l4 4v12H5z" />
        <path d="M9 12h6M9 16h4" />
    </Icon>
);

export const TargetIcon = (props: IconProps) => (
    <Icon {...props}><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" /></Icon>
);

export const CheckIcon = (props: IconProps) => (
    <Icon {...props}><path d="M5 12.5l4.5 4.5L19 7.5" /></Icon>
);

export const ChevronRightIcon = (props: IconProps) => (
    <Icon {...props}><path d="M9 6l6 6-6 6" /></Icon>
);

/** Two arrows that point past each other, for things that change places. */
export const SwapIcon = (props: IconProps) => (
    <Icon {...props}><path d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4" /></Icon>
);

export const ArrowUpIcon = (props: IconProps) => (
    <Icon {...props}><path d="M12 19V5M6 11l6-6 6 6" /></Icon>
);

export const ArrowDownIcon = (props: IconProps) => (
    <Icon {...props}><path d="M12 5v14M6 13l6 6 6-6" /></Icon>
);

/** Two arrows that point past each other sideways, for columns that change places. */
export const SwapColumnsIcon = (props: IconProps) => (
    <Icon {...props}><path d="M4 8h16M16 4l4 4-4 4M20 16H4M8 12l-4 4 4 4" /></Icon>
);

export const RenameIcon = (props: IconProps) => (
    <Icon {...props}><path d="M4 20l1-4L16 5l3 3L8 19z" /><path d="M14 7l3 3" /></Icon>
);

export const RefreshIcon = (props: IconProps) => (
    <Icon {...props}><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v5h-5" /></Icon>
);

export const FolderIcon = (props: IconProps) => (
    <Icon {...props}>
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </Icon>
);

export const FileIcon = (props: IconProps) => (
    <Icon {...props}><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /></Icon>
);

/** File that the editor opens, a page with a box on it. */
export const DiagramFileIcon = (props: IconProps) => (
    <Icon {...props}>
        <path d="M6 3h8l4 4v14H6z" />
        <path d="M14 3v4h4" />
        <rect x="9" y="11" width="6" height="5" rx="0.5" />
    </Icon>
);

/** Lines of text, each a start and an end on the x axis, with the alignment that the lines show. */
const alignedLines = (lines: [number, number][]) => lines.map(([start, end], index) => (
    <path key={index} d={`M${start} ${6 + index * 4}H${end}`} />
));

export const AlignLeftIcon = (props: IconProps) => (
    <Icon {...props}>{alignedLines([[4, 20], [4, 14], [4, 20], [4, 14]])}</Icon>
);

export const AlignCenterIcon = (props: IconProps) => (
    <Icon {...props}>{alignedLines([[4, 20], [7, 17], [4, 20], [7, 17]])}</Icon>
);

export const AlignRightIcon = (props: IconProps) => (
    <Icon {...props}>{alignedLines([[4, 20], [10, 20], [4, 20], [10, 20]])}</Icon>
);

/** A cell's top and bottom edges with two lines of text placed between them. */
const placedLines = (top: number) => (
    <>
        <path d="M4 4H20" />
        <path d="M4 20H20" />
        <path d={`M8 ${top}H16`} />
        <path d={`M8 ${top + 3.5}H16`} />
    </>
);

export const AlignTopIcon = (props: IconProps) => <Icon {...props}>{placedLines(7.5)}</Icon>;
export const AlignMiddleIcon = (props: IconProps) => <Icon {...props}>{placedLines(10.25)}</Icon>;
export const AlignBottomIcon = (props: IconProps) => <Icon {...props}>{placedLines(13)}</Icon>;

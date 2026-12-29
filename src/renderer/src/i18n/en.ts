import type { Messages } from './ko';

// English text of the editor, which follows the Korean text in `ko.ts`.

/** A count with the noun that suits it, such as `1 box` or `3 boxes`. */
function count(value: number, one: string, many: string): string {
    return `${value} ${value === 1 ? one : many}`;
}

export const en: Messages = {
    language: {
        menu: 'Language',
        system: 'Use System Language',
        systemTitle: 'Follows the display language of Windows, and shows English for a language other than Korean.',
    },

    common: {
        close: 'Close (Esc)',
        cancel: 'Cancel',
        otherColor: 'Other color',
        multipleValues: 'Mixed',
        notConnected: 'Not connected',
        cannotOpenFile: 'Could not open the file.',
        cannotOpenLink: 'Could not open the link.',
    },

    nodeTypes: {
        box: 'Box',
        ellipse: 'Ellipse',
        diamond: 'Diamond',
        text: 'Text',
        image: 'Picture',
        start: 'Start mark',
        end: 'End mark',
        choice: 'Choice mark',
    },

    newShapes: {
        text: 'Text',
        title: 'Title',
    },

    colors: {
        white: 'White',
        black: 'Black',
        gray: 'Gray',
        red: 'Red',
        orange: 'Orange',
        yellow: 'Yellow',
        green: 'Green',
        blue: 'Blue',
        indigo: 'Indigo',
        purple: 'Purple',
    },

    lineMarkers: {
        none: 'None',
        arrow: 'Open arrow',
        triangle: 'Filled triangle',
        'hollow-triangle': 'Hollow triangle',
        diamond: 'Filled diamond',
        'hollow-diamond': 'Hollow diamond',
        circle: 'Filled circle',
        'hollow-circle': 'Hollow circle',
        one: 'One (bar)',
        'exactly-one': 'Exactly one (two bars)',
        many: 'Many (crow\'s foot)',
        'zero-or-one': 'Zero or one (circle and bar)',
        'one-or-many': 'One or many (bar and crow\'s foot)',
        'zero-or-many': 'Zero or many (circle and crow\'s foot)',
    },

    pages: {
        defaultName: (number) => `Page ${number}`,
        copyName: (name) => `${name} copy`,
    },

    document: {
        untitled: 'Untitled diagram',
        copyName: (name) => `${name} copy`,
        exportFormats: {
            png: 'PNG image',
            pdf: 'PDF document',
            svg: 'SVG image',
            drawio: 'draw.io file',
        },
        onlyDiagramFiles: (first, second) => `Only ${first} and ${second} files can be opened.`,
        cannotOpenDrawio: 'Could not open the draw.io file.',
        cannotImport: 'Could not import the file.',
        cannotExport: 'Could not export the file.',
        cannotSave: 'Could not save the file.',
        cannotAddPicture: 'Could not add the picture.',
        unreadablePicture: (name) => `The file could not be read as a picture: ${name}`,
        noShapesOnAnyPage: 'No page has any boxes or lines.',
        noShapes: 'The drawing has no boxes or lines.',
        cannotMakePng: 'Could not make the PNG image.',
        linkTargetMissing: 'Could not find the linked box. It may have been deleted.',
    },

    fileFormat: {
        invalidJson: 'The file is not valid JSON.',
        notDiagram: 'The file is not a Twin Turbo Diagrams file.',
        newerVersion: 'This version of the app cannot open the file. Please update the app.',
        noPages: 'The file has no pages.',
        invalidPage: 'A page in the file is not valid.',
        invalidNode: 'A box in the file is not valid.',
        invalidLine: 'A line in the file is not valid.',
        invalidGridSize: (id) => `The cell sizes of box ${id} are not valid.`,
        invalidCell: (id) => `A cell of box ${id} is not valid.`,
        gridNotFilled: (id) => `The cells of box ${id} do not fill its grid exactly, without gaps or overlaps.`,
    },

    drawio: {
        noPage: 'Could not find a draw.io page.',
        noDiagram: 'The page has no diagram.',
        invalidPage: 'The structure of the draw.io page is not valid.',
        doctype: 'XML with a document type declaration is not supported.',
        invalidXml: 'The XML is not valid.',
        cannotInflate: (megabytes) =>
            `Could not decompress the page. It is damaged, or larger than ${megabytes} MB once decompressed.`,
        invalidNumber: (key) => `A number attribute is not valid (${key}).`,
        noCells: 'Could not find the cells of the page.',
        invalidCellIds: 'A shape has no ID, or shares its ID with another.',
        invalidRoot: 'The root cells of the page are not valid.',
        noParent: 'Could not find the parent cell of a shape.',
        containmentCycle: 'Boxes contain each other in a cycle.',
        invalidPageSize: 'The page size and scale must be positive.',
    },

    drawioChanges: {
        hiddenLayers: 'Hidden layers or shapes and their content are left out.',
        lineShapes: 'Shapes attached to lines are left out.',
        lineLinks: 'Links on lines are left out.',
        lineLabelStyles: 'Styles of line labels are set to the default.',
        embeddedObjects: 'Images and HTML objects in text are left out.',
        mixedFontSizes: 'Parts of a text in other sizes take the size of most of the text in the shape.',
        mergedLayers: 'Visible layers are merged into one canvas.',
        missingLinkTarget: 'An internal link has no target.',
        outerDividers: 'Vertical dividers outside the body are left out.',
        looseLineEnds: 'Line ends without a target become free end points.',
        missingLineEnds: 'Lines whose ends cannot be found are left out.',
        manualRoutes: 'Curved or hand-drawn routes become the editor\'s automatic routes.',
        lineWidths: 'Line widths are reset to the default.',
        movedConnections: 'Connection points that take no line ends move to the nearest place on the same side.',
        mismatchedCells: 'Cells of boxes with inconsistent cell data come in as separate boxes.',
        classCompartments: 'Compartments of UML classes come in as cells.',
        mismatchedTables: 'Tables whose cells do not line up come in as separate shapes.',
        tables: 'Tables come in as cells.',
        unsupportedShapes: 'Unsupported shapes become rectangles.',
        shapeEffects: 'Rounded corners, rotation, gradients and shadows are left out.',
        borders: 'Border colors, widths and double lines are reset to the default.',
        textAlignment: 'Unsupported text alignment is reset to the default alignment.',
        lowHeaders: 'Low title areas grow to 30px, and the shapes inside move down as much.',
        headerHeights: 'Title areas are set to a height of 30px.',
        unsupportedLinks: 'Unsupported actions and page links are left out.',
        widenedText: 'Texts are widened so that their text is not cut off.',
        offSideConnections: 'Connection points that are not on a side become automatic connections.',
        backgrounds: 'Unsupported background colors are reset to the default color.',
        lineMarkers: 'Unsupported line end markers become open arrows.',
        mergedBoxes: 'Touching boxes are merged into cells of one box.',
        mergedMemos: 'Memos of touching boxes are combined into one memo, divided by name.',
        mergedLinks: 'Of the links of touching boxes, only the link of the top or left box is kept.',
        ttcCardBodies: 'Shapes drawn on the body of a TTC card are put into the card.',
    },

    lineLabels: {
        start: 'Start label',
        middle: 'Middle label',
        end: 'End label',
    },

    selectionReference: {
        title: 'Twin Turbo Diagrams selection',
        file: (path) => `File: ${path}`,
        unsavedFile: 'New unsaved document (save it first so that an agent can read it)',
        page: (name, id) => `Page: ${name} (id: ${id})`,
        boxCount: (value) => count(value, 'box', 'boxes'),
        parent: (name) => `Parent: ${name}`,
        cell: (row, column, text) => `Cell [${row}, ${column}]: ${text}`,
        emptyCell: '(empty cell)',
        picture: (path) => `picture ${path}`,
        lineCount: (value) => count(value, 'line', 'lines'),
    },

    app: {
        linkPickBanner: 'Click the box to link to. Press Esc to cancel.',
    },

    topBar: {
        menu: 'Menu',
        file: 'File',
        new: 'New',
        open: 'Open...',
        save: 'Save',
        saveAs: 'Save As...',
        import: 'Import',
        importTitle: 'Brings pages of a .ttd or .drawio file into this document.',
        export: 'Export',
        exportTitle: 'Exports to a PNG, PDF or SVG image or a draw.io file. Choose the file type in the save dialog.',
        exportTitleEmbedded: 'Exports to a PNG or SVG image or a draw.io file. Choose the type in the save dialog.',
        copyPath: 'Copy Path',
        copyPathTitle: (path) => `Copies the path of this file. Ctrl+C with nothing selected does the same.\n${path}`,
        copyPathUnsaved: 'Only a saved file has a path to copy.',
        openFolder: 'Open Folder',
        openFolderTitle: (folder) => `Opens the folder of this file with the file selected.\n${folder}`,
        openFolderUnsaved: 'Only a saved file has a folder to open.',
        help: 'Help',
        usage: 'Usage',
        shortcuts: 'Keyboard Shortcuts',
        shapePanel: 'Shapes panel ([)',
        undo: 'Undo (Ctrl+Z)',
        redo: 'Redo (Ctrl+Y)',
        bottomPanel: "Bottom panel (')",
        propertyPanel: 'Properties panel (])',
        tools: {
            select: 'Select (V)',
            hand: 'Pan (H, or drag with Space held)',
            arrow: 'Arrow (A)',
            line: 'Line (L)',
        },
        status: {
            pathCopied: 'Path copied.',
            conflict: 'Another program changed the file.',
            saveFailed: 'Could not save automatically.',
            unsaved: 'There are unsaved changes.',
            new: 'New diagram, not saved yet',
            saving: 'Saving automatically in a moment.',
            saved: 'All changes saved.',
        },
    },

    recentFiles: {
        title: 'Recent Files',
        clear: 'Clear List',
        clearTitle: 'Clears the list of recent files. The files themselves stay.',
        empty: 'No recent files.',
        remove: 'Remove from recent files',
        removeLabel: (name) => `Remove ${name} from recent files`,
        cannotChange: 'Could not change the list of recent files.',
    },

    shapePanel: {
        title: 'Shapes',
        close: 'Close Shapes panel ([)',
        box: 'A box with its text in the middle',
        titledBox: 'Titled box',
        titledBoxDescription: 'A box with a title row above its body row',
        text: 'Text without a border',
        line: 'Line',
        lineDescription: 'A horizontal line. Drag its ends to change its length and direction.',
        start: 'A filled circle where a flow starts',
        end: 'A circle in a ring where a flow ends',
        choice: 'A diamond where a flow branches on a condition',
        ellipse: 'An ellipse with its text in the middle, such as an attribute in an ERD',
        diamond: 'A diamond with its text in the middle, such as a relationship in an ERD',
        shapeTitle: (description, key) => `${description}\nDrag it onto the canvas or click it to add it. `
            + `On the canvas, ${key} adds it at the mouse.`,
        textSample: 'Aa',
    },

    canvas: {
        cellMenu: 'Cell',
        addCell: {
            top: 'Add Cell Above',
            bottom: 'Add Cell Below',
            left: 'Add Cell to the Left',
            right: 'Add Cell to the Right',
        },
    },

    zoom: {
        zoomOut: 'Zoom out (Ctrl+-)',
        reset: 'Zoom to 100% (Ctrl+0)',
        zoomIn: 'Zoom in (Ctrl+=)',
        fit: 'Fit to view (Z)',
    },

    pageTabs: {
        label: 'Pages',
        tabTitle: (name) => `${name} (double-click or press F2 to rename)`,
        add: 'Add page',
        name: 'Page name',
        rename: 'Rename',
        duplicate: 'Duplicate',
        delete: 'Delete',
        moveLeft: 'Move Left',
        moveRight: 'Move Right',
    },

    boxSearch: {
        label: 'Find box',
        noResults: 'No results',
        count: (value) => count(value, 'result', 'results'),
        previous: 'Previous result (Shift+Enter)',
        next: 'Next result (Enter)',
    },

    resizeHandle: {
        title: (label) => `${label}: drag to resize, double-click to return to the default size.`,
    },

    fileNotice: {
        conflict: 'Another program changed the file. Autosave stopped because there are unsaved changes.',
        reload: 'Load File Content',
        overwrite: 'Overwrite with My Changes',
        unreadable: 'Could not read the changed file, so the last content read is shown. It is read again once the '
            + 'file is fixed.',
        saveFailed: 'Could not save automatically.',
        saveAgain: 'Save Again',
    },

    originNotice: {
        undone: 'Origin alignment undone. The drawing is back at the coordinates it had when the file was opened.',
        alignAgain: 'Align Again',
        close: 'Close notice',
    },

    fileDrop: {
        title: 'Drop to open the file',
        types: '.ttd or .drawio file',
    },

    exportDialog: {
        title: (format) => `Export as ${format}`,
        pages: 'Pages to export',
        currentPage: 'Current page',
        allPages: 'All pages',
        pdfHint: 'With all pages, each page becomes a PDF page the size of its drawing, all in one document.',
        imageHint: (stem, extension) =>
            `With all pages, each page becomes a file named ‘${stem} - page name${extension}’, replacing any file of `
            + 'the same name.',
        emptyPages: 'Empty pages are skipped.',
        export: 'Export',
    },

    importDialog: {
        openTitle: 'Open draw.io File',
        importTitle: 'Import',
        pages: 'Pages',
        selectAll: 'Select All',
        deselectAll: 'Deselect All',
        conversion: 'Shape conversion',
        conversions: {
            none: 'Import shapes as they are',
            ttc: 'Restore TTC containment',
        },
        conversionHints: {
            none: 'Brings in each draw.io shape as a box, and reads only the containment that the file states.',
            ttc: 'Merges boxes that share a whole side into cells of one box, then puts the shapes that lie wholly on '
                + 'the body of a card with a name cell into that cell. Shapes keep their position and size.',
        },
        reading: 'Reading pages…',
        choosePages: 'Choose the pages to import.',
        pageCount: (value) => count(value, 'page', 'pages'),
        boxCount: (value) => count(value, 'box', 'boxes'),
        lineCount: (value) => count(value, 'line', 'lines'),
        paper: (width, height) => `original paper ${width} × ${height}px`,
        noChanges: 'Nothing needs to be replaced or left out.',
        changeCount: (change, value) => `${change} (${value}×)`,
        openHint: 'Opens every page as a new document and routes the lines again. Saving makes a .ttd file.',
        emptyPageHintMany: 'The current page is empty, so the first page goes onto it and the others follow as new '
            + 'pages.',
        emptyPageHint: 'The current page is empty, so the page goes onto it.',
        destination: 'Import to',
        asNewPages: 'Add as new pages',
        intoCurrentPage: 'Paste into the current page',
        pasteHint: 'The pasted shapes go to the middle of the view and are selected.',
        pasteUnavailable: 'Pasting works only with a single page chosen.',
        open: 'Open',
        import: 'Import',
    },

    mergeMemo: {
        title: 'Merge Boxes',
        hint: 'Both boxes have memos. Choose the memo that the merged box keeps.',
        kept: 'Memo to keep',
        warning: 'The memo of the other box is lost. Ctrl+Z undoes the merge.',
        merge: 'Merge',
    },

    memo: {
        summary: 'Summary',
        detail: 'Detail',
        placeholders: {
            node: {
                summary: 'What this box is, in a few words.',
                detail: 'Explains this box at length. Markdown works here.',
            },
            line: {
                summary: 'What this line stands for, in a few words.',
                detail: 'Explains this line at length. Markdown works here.',
            },
            file: {
                summary: 'What this file shows, in a few words.',
                detail: 'Explains this file at length. Markdown works here.',
            },
        },
        detailHeight: 'Detail height',
        task: 'Task',
        doneTask: 'Done task',
        image: 'Image',
    },

    bottomPanel: {
        noSelection: 'Select a single box or line to read and edit its memo here in a larger view.',
        height: 'Bottom panel height',
        memo: 'Memo',
        file: 'File',
        showMemo: 'Show Memo',
        showFile: 'Show File',
        close: "Close Bottom panel (')",
    },

    dataTable: {
        title: 'Data table',
        show: 'Show Data Table',
        open: 'Open Data Table',
        rowCount: (count) => (count === 1 ? '1 row' : `${count} rows`),
        missing: (count) => (count === 1 ? '1 value points at no row' : `${count} values point at no row`),
        loading: 'Reading the file.',
        unsavedDocument: 'Save the diagram to edit the CSV file that the box links to as a table here.',
        readAgain: 'Read Again',
        unavailable: {
            missing: 'Could not find the CSV file. Please check the link of the box.',
            'too-large': 'The CSV file is over 2 MB, so it does not open as a table.',
            'not-utf8': 'The file is not in UTF-8, so it cannot be edited. Once saved in UTF-8, it opens as a table.',
            refused: 'This link does not open as a table. Please link to a CSV file on this computer.',
        },
        problems: {
            empty: 'The CSV file is empty. Please write the column names in its first line.',
            openQuote: (line) => `The quote that starts in line ${line} never closes, so the file cannot be edited.`,
            cellCount: (line, expected, actual) => (
                `Line ${line} has ${actual} cells but the first line has ${expected}, so the file cannot be edited.`
            ),
        },
        conflict: 'Another program changed the file, so the table was not saved.',
        saveFailed: 'Could not save the table.',
        rejected: (text) => `No row matches ‘${text}’, so the value did not change.`,
        issues: {
            'no-line': (column) => `${column}: points at an unknown table. Write (FK: Table) or draw an arrow.`,
            'no-mark': (column) => `${column}: has an arrow, but is not marked (FK).`,
            'no-target': (column) => `${column}: could not read the column that it points at.`,
            'unknown-table': (column) => `${column}: no table on this page, or more than one, has the name in (FK).`,
            'other-table': (column) => `${column}: the arrow leads to a table other than the one in (FK).`,
        },
        onlyInBox: (columns) => `Columns only in the box: ${columns}`,
        onlyInTable: (columns) => `Columns only in the CSV: ${columns}`,
        toolbar: 'Table editing',
        row: 'Row',
        column: 'Column',
        addRow: 'Add Row Below',
        removeRow: 'Delete Row',
        moveRowUp: 'Move Row Up (Alt+↑)',
        moveRowDown: 'Move Row Down (Alt+↓)',
        addColumn: 'Add Column to the Right',
        renameColumn: 'Rename Column',
        moveColumn: 'Move Column',
        removeColumn: 'Delete Column',
        dragRow: 'Drag to move the row',
        dragColumn: 'Drag to move the column, double-click to rename it',
        undo: 'Undo in Table (Ctrl+Z)',
        redo: 'Redo in Table (Ctrl+Y)',
        cell: (column, row) => `${column}, row ${row}`,
        pointsAt: (table, column) => `${column} of ${table}`,
        missingRow: (table) => `${table} has no such row.`,
        noMatch: 'No row matches. Search by number or name.',
        rowDialog: {
            title: 'Delete a Row That Other Tables Point At',
            hint: 'Without this row, the following values point at no row.',
            use: (table, column, count) => `${column} of ${table}: ${count === 1 ? '1 row' : `${count} rows`}`,
            unread: (tables) => `Tables that could not be read or checked: ${tables}`,
            remove: 'Delete Row',
        },
        columnDialog: {
            titles: { insert: 'Add Column', rename: 'Rename Column', remove: 'Delete Column', move: 'Move Column' },
            name: 'Column name',
            emptyName: 'Please enter a column name.',
            takenName: 'There is already a column with this name.',
            place: 'New place',
            first: 'First',
            after: (column) => `After ${column}`,
            header: 'First line of the CSV',
            headerBefore: 'Before',
            headerAfter: 'After',
            box: 'Box',
            changes: {
                insert: 'A row for the new column is added, and the box grows by one row.',
                rename: 'The row of the column takes the new name. Its (FK) mark and description stay.',
                remove: 'The row of the column is deleted too.',
                move: 'The row of the column moves to the same place.',
            },
            removedLines: 'The lines attached to that row are deleted with it.',
            kept: {
                'other-rows': 'The box does not describe the columns, so it stays as it is.',
                'no-row': 'The box has no row for this column, so it stays as it is.',
                'same-order': 'The rows of the box are in that order already, so it stays as it is.',
                'merged-cells': 'The cells of the box cannot be divided or moved, so it stays as it is. Please edit the '
                    + 'box yourself.',
            },
            lostValues: (count) => `The ${count === 1 ? 'value' : `${count} values`} in this column will be deleted too.`,
            warning: 'If a program checks the first line, its code has to change as well. To go back, undo in the table '
                + 'and in the diagram, each on its own.',
            conflict: 'Another program changed the file, so the columns did not change. Please check the new content and '
                + 'try again.',
            failed: 'Could not save the CSV file, so the columns and the box did not change.',
            apply: 'Apply',
        },
    },

    fileExplorer: {
        label: 'File explorer',
        width: 'File explorer width',
        noFile: 'Open a saved file to see its folder here.',
        unreadable: 'Could not read the folder.',
        empty: 'The folder is empty.',
        parent: 'Parent folder',
        files: 'Files',
        reveal: 'Go to the folder of the open file',
        refresh: 'Refresh',
    },

    textFileView: {
        binary: 'This is not a text file, so its content cannot be shown. Double-click it to open it in its program.',
        tooLarge: 'The file is too large to show. Double-click it to open it in its program.',
        unreadable: 'Could not read the file. It may have been deleted or moved.',
    },

    propertyPanel: {
        width: 'Properties panel width',
        title: 'Properties',
        close: 'Close Properties panel (])',
        file: 'File',
        noSelection: 'Select a box to edit its memo and link, or a line to edit its memo.',
        noSelectionHint: 'Memos and links are saved in the file, where agents read them to understand the diagram.',
        nodeIdTitle: 'The id that names this box in the saved file',
        topLevel: 'At the top level.',
        inside: (name) => `Inside ‘${name}’.`,
        textStyle: 'Text style',
        cellStyle: 'Cell style',
        cellAndLineStyle: 'Cell and line style',
        background: 'Background',
        cellBackground: 'Cell background',
        link: 'Link',
        linkPlaceholder: 'https://, a file path, or pick a box',
        linkTargetMissing: 'Could not find the linked box.',
        linkTarget: (name) => `Links to the box ‘${name}’ in the diagram.`,
        openLink: 'Open',
        pickLinkTarget: 'Pick Box',
        linkHint: 'A file path may also be relative to the folder of the diagram file.',
        picture: 'Picture',
        pictureFits: { contain: 'Fit', cover: 'Fill' },
        pictureFitTitles: {
            contain: 'Fits the whole picture inside the cell.',
            cover: 'Fills the whole cell and cuts the edges that do not fit.',
        },
        removePicture: 'Remove Picture',
        size: 'Size',
        fitToText: 'Fit to Text',
        fixedSizeHint: 'Lines wrap to the width you set, and the text grows downward when it overflows.',
        fittedSizeHint: 'The size follows the text. Drag a handle to set the width.',
        cells: 'Cells',
        gridSize: (rows, columns) => `${count(rows, 'row', 'rows')} × ${count(columns, 'column', 'columns')}`,
        selectedCells: (value) => `, ${count(value, 'cell', 'cells')} selected.`,
        addColumn: 'Add Column',
        addRow: 'Add Row',
        mergeCells: 'Merge Cells',
        splitCells: 'Split Cells',
        deleteColumns: 'Delete Columns',
        deleteRows: 'Delete Rows',
        detachCells: 'Detach Cells',
        cellsHint: 'Click a cell of the selected box to select it, and Shift+click to select several. Drag the lines '
            + 'between cells to resize them. Drag a selected cell to move its row or column within the box. Select a '
            + 'whole row or column and press ‘Detach Cells’ to make those cells a new box in the same place.',
        defaultStyleHint: 'New arrows take these end markers, marker size, dash and color, and run straight or bent as '
            + 'this one does.',
        defaultPlainStyleHint: 'Lines drawn with the Line tool take this marker size, dash and color, and run straight '
            + 'or bent as this one does.',
        defaultStyleMixed: 'Select lines that share one style to make it the default style.',
        defaultStyleCurrent: 'This is the default arrow style. New arrows take this style.',
        defaultPlainStyleCurrent: 'This is the default line style. Lines drawn with the Line tool take this style.',
        setDefaultStyle: 'Set as Default Style',
        styleStart: (marker) => `Start ${marker}`,
        styleEnd: (marker) => `End ${marker}`,
        dashed: 'Dashed',
        solid: 'Solid',
        straight: 'Straight line',
        straightTitle: 'Joins both ends directly instead of bending at right angles.',
        copyStyle: 'Copy Style',
        copyStyleTitle: 'Copy style (Ctrl+Shift+C)',
        pasteStyle: 'Paste Style',
        pasteStyleTitle: 'Paste style (Ctrl+Shift+V)',
        copiedStyle: (style) => `Copied style: ${style}`,
        lineLabels: 'Line labels',
        labelPlaces: { start: 'Start', middle: 'Middle', end: 'End' },
        lineLabelsHint: 'Labels move along with the line. A label dragged on the canvas remembers where it was put.',
        resetLabels: 'Reset label positions',
        startMarker: 'Start marker',
        endMarker: 'End marker',
        relationshipMarkers: 'Relationship markers (ERD)',
        swapMarkers: 'Swap Start and End Markers',
        swapMarkersTitle: 'Swaps the start and end markers. The line keeps its direction.',
        style: 'Style',
        lineColor: 'Line color',
        line: 'Line',
        lineCount: (value) => count(value, 'line', 'lines'),
        lineStart: 'Start: ',
        lineEnd: 'End: ',
        route: 'Route',
        routeHint: 'Select a line and drag the dot in the middle of a segment to move the route by grid steps.',
        straightRouteHint: 'The route of a straight line cannot be moved. Turn off ‘Straight line’ to bend it at '
            + 'right angles.',
        resetRoute: 'Use Automatic Route',
        selectedCount: (value) => `${value} selected`,
        arrowCount: (value) => count(value, 'arrow', 'arrows'),
        arrowsHint: 'The settings below apply only to the selected arrows. Boxes and lines without end markers stay as '
            + 'they are.',
        box: 'Box',
        mergeBoxes: 'Merge Boxes',
        mergeBoxesHint: 'Merges the two boxes into one box divided into cells. A memo that only one box has is kept, '
            + 'and if both have one, the memo of the box selected first. If you selected both boxes at once, you are '
            + 'asked which memo to keep.',
        mergeBoxesUnavailable: 'Only two boxes in the same cell whose sides of equal width or height touch can be '
            + 'merged.',
        bold: 'Bold',
        boldTitle: 'Bold (Ctrl+B)',
        italic: 'Italic',
        italicTitle: 'Italic (Ctrl+I)',
        underline: 'Underline',
        underlineTitle: 'Underline (Ctrl+U)',
        align: 'Alignment',
        alignments: {
            left: 'Align left',
            center: 'Align center',
            right: 'Align right',
            top: 'Align top',
            middle: 'Align middle',
            bottom: 'Align bottom',
        },
        fontSize: 'Font size',
        smallerText: 'Smaller text',
        smallerTextTitle: 'Smaller text (Ctrl+Shift+<)',
        largerText: 'Larger text',
        largerTextTitle: 'Larger text (Ctrl+Shift+>)',
        lineSpacing: 'Line spacing',
        lineSpacingValue: (value) => `${value}×`,
        textColor: 'Text color',
        textColorSwatch: (color) => `Text color ${color}`,
        textColorSample: 'A',
        otherTextColor: 'Other text color',
        lineColorSwatch: (color) => `Line color ${color}`,
        otherLineColor: 'Other line color',
        dashedBorder: 'Dashed border',
        transparent: 'Transparent',
        markerSize: 'Marker size',
        markerSizeList: 'Marker sizes',
        markerSizeTitle: (min, max) => `Enter a whole number from ${min} to ${max}.`,
    },

    help: {
        titles: {
            usage: 'Usage',
            shortcuts: 'Keyboard Shortcuts',
        },
        contact: 'Send questions and suggestions to the developer by email.',
        shortcutSearch: 'Search shortcuts',
        shortcutSearchPlaceholder: 'Find by action or key (such as copy, Ctrl+D)',
        noShortcuts: (query) => `No shortcuts match ‘${query}’.`,
        shortcutGroups: [
            {
                title: 'Shapes and tools',
                rows: [
                    ['Add a box, titled box or line', ['1', '2', '3']],
                    ['Add a start, end or choice mark', ['4', '5', '6']],
                    ['Add an ellipse or diamond', ['7', '8']],
                    ['Add a box', ['B']],
                    ['Type a text at the mouse', ['T']],
                    ['Select tool', ['V']],
                    ['Pan tool', ['H']],
                    ['Arrow tool', ['A']],
                    ['Line tool', ['L']],
                ],
            },
            {
                title: 'Editing',
                rows: [
                    ['Undo', ['Ctrl+Z']],
                    ['Redo', ['Ctrl+Y', 'Ctrl+Shift+Z']],
                    ['Select all', ['Ctrl+A']],
                    ['Copy, cut, paste', ['Ctrl+C', 'Ctrl+X', 'Ctrl+V']],
                    ['Copy and paste line style', ['Ctrl+Shift+C', 'Ctrl+Shift+V']],
                    ['Duplicate', ['Ctrl+D']],
                    ['Delete', ['Delete', 'Backspace']],
                    ['Edit the text of a box or line', ['Enter', 'F2']],
                    ['Bold, italic, underline', ['Ctrl+B', 'Ctrl+I', 'Ctrl+U']],
                    ['Larger and smaller text', ['Ctrl+Shift+>', 'Ctrl+Shift+<']],
                    ['Move by a pixel, move by a grid step', ['Arrow keys', 'Shift+Arrow keys']],
                    ['Move the rows of selected cells up or down, columns left or right', ['Alt+Arrow keys']],
                    ['From cells back to the box, clear the selection', ['Esc']],
                ],
            },
            {
                title: 'Mouse',
                rows: [
                    ['Move out of the parent or into another cell', ['Ctrl+Drag']],
                    ['Select several cells of the selected box', ['Shift+Click']],
                    ['Move the rows or columns of selected cells within the box', ['Drag']],
                    ['Open a link', ['Ctrl+Click']],
                    ['Add to or remove from the selection', ['Shift+Click']],
                    ['Move a copy', ['Alt+Drag']],
                    ['Move horizontally or vertically', ['Shift+Drag']],
                    ['Resize with the opposite side too', ['Alt+Drag handle']],
                    ['Resize keeping the cell proportions', ['Shift+Drag handle']],
                    ['Horizontal or vertical line', ['Shift+Drag']],
                    ['Zoom in and out', ['Wheel']],
                    ['Pan sideways', ['Shift+Wheel']],
                    ['Pan', ['Space+Drag', 'Wheel button drag']],
                ],
            },
            {
                title: 'Files and view',
                rows: [
                    ['New, open', ['Ctrl+N', 'Ctrl+O']],
                    ['Save, save as', ['Ctrl+S', 'Ctrl+Shift+S']],
                    ['Copy the file path (with nothing selected)', ['Ctrl+C']],
                    ['Zoom in, zoom out, 100%', ['Ctrl+=', 'Ctrl+-', 'Ctrl+0']],
                    ['Fit to view', ['Z', 'Ctrl+Shift+H']],
                    ['Find a box, next result, previous result', ['Ctrl+F', 'Enter', 'Shift+Enter']],
                    ['Show or hide the grid (snapping stays)', ['Ctrl+Shift+G']],
                    ['Show or hide the Shapes, Properties and Bottom panels', ['[', ']', "'"]],
                    ['Previous page, next page', ['Ctrl+PageUp', 'Ctrl+PageDown']],
                    ['Help', ['F1']],
                ],
            },
        ],
        usage: [
            'Open the Shapes panel on the left with the Shapes panel button in the top bar, and drag a shape onto the '
                + 'canvas or click it to add it. On the canvas, `1` `2` `3` add a box, a titled box or a line at the '
                + 'mouse, and `T` makes a text there to type in right away. `B` also adds a box.',
            '`4` `5` `6` add the start, end and choice marks, which show where a flow starts, ends and branches. They '
                + 'move, take arrows and hold memos as boxes do, and keep their size. Write the conditions of a choice '
                + 'as labels of its arrows.',
            '`7` `8` add an ellipse and a diamond that hold text. In an ERD, ellipses are attributes and diamonds are '
                + 'relationships. They move, resize and take text, a background color and a dashed border as boxes do, '
                + 'but they cannot be divided into cells or hold other boxes. A fixed line end attaches to the middle '
                + 'of one of their four sides.',
            'A box dropped inside another box goes into it. Several boxes dropped together keep their arrangement, and '
                + 'a cell that is too small grows to hold them all.',
            'When you drag boxes from inside and outside a box together, those outside go in only when the box held '
                + 'with the mouse goes in from outside. They stay outside when the held box is already inside.',
            'A box inside another belongs to the cell it lies in. Moving it pushes the cell borders and the parent box '
                + 'along, keeping a margin of one grid step.',
            'Hold `Ctrl` while moving a box to take it out of its parent or into another cell.',
            'Drag with `Alt` held to move a copy. The original boxes and lines stay where they are.',
            'Drag with `Shift` held to move only horizontally or vertically, whichever way you moved more.',
            '`Ctrl+V` pastes the copied shapes with their top left at the mouse. With the mouse inside a box, they go '
                + 'into that cell, which grows to fit them. Pressing it again without moving the mouse pastes a little '
                + 'further off each time, and with the mouse outside the canvas, they go to the middle of the view.',
            'Drop a picture file on an empty part of the canvas, or paste a copied picture with `Ctrl+V` while nothing '
                + 'is selected, to place it on its own. It moves, takes arrows and holds a memo and a link as a box '
                + 'does, and dragging a corner handle resizes it in proportion.',
            'Drop a picture file on a box, or select a cell or a box of one cell and press `Ctrl+V`, to put the '
                + 'picture in that cell. The cell keeps its size, and its text and the boxes inside show over the '
                + 'picture. In the Properties panel, ‘Fit’ shows the whole picture, ‘Fill’ fills the whole cell, and '
                + '‘Remove Picture’ takes it out. Several pictures added together are placed side by side instead of in '
                + 'a cell.',
            'Pictures are kept in a folder named ‘file name.images’ next to the diagram file, so move this folder '
                + 'along with the file. Adding a picture to a document that was never saved opens the save dialog '
                + 'first. Deleting a picture from the diagram leaves its file in the folder.',
            'Drag a handle of the selected box to resize it. Cell borders stay where they are, so only the cells along '
                + 'the dragged side change. With `Alt`, the opposite side moves the other way and the center stays. '
                + 'With `Shift`, every cell scales in proportion and the boxes inside move with their cells, while '
                + 'title and name rows keep their height. When shrinking, cells that reach their smallest size stay as '
                + 'they are and the others keep shrinking.',
            'With several boxes selected, dragging a handle of one of them moves the same side of every selected box '
                + 'by the same amount.',
            'The size of a text follows its text. Select a single text and drag a handle to set a width that its lines '
                + 'wrap to, and its height grows to hold every line. ‘Fit to Text’ in the Properties panel makes it '
                + 'follow its text again.',
            'Right-click a cell to open a menu that adds a cell above, below, left or right of it. In a box with '
                + 'several cells, a whole row goes above or below, and a whole column left or right. The new cell is '
                + 'selected, so `Enter` lets you type in it right away.',
            'Add columns or rows under Cells in the Properties panel. The box keeps its outline and its cells are '
                + 'divided: the new cell gets an equal share and the others shrink in proportion. When the space does '
                + 'not divide evenly, the box grows by a few pixels. Title and name rows keep their height. A new '
                + 'column takes the background of the cell beside it, and a new row has a transparent background. Drag '
                + 'a border to resize cells. Dragging further once a neighboring cell reaches its smallest size or a '
                + 'box inside it pushes the whole rows or columns beyond the border along and grows the box.',
            'Click a cell of the selected box to select it, and `Shift`-click to select several. In the Properties '
                + 'panel, merge or split the selected cells, or delete columns or rows. Text formatting, background '
                + 'color and dashed borders apply only to the selected cells, and `Delete` clears their text and '
                + 'pictures. Select a whole row or column and press `Delete` to delete it, together with the boxes '
                + 'inside and the lines attached to them. A border between a dashed cell and a solid one is drawn solid. A titled box is a '
                + 'box with a title row above its body row.',
            'Drag a selected cell up or down to move its row within the box, or left or right to move its column. One '
                + 'cell is enough. `Alt`+`Arrow keys` move it one place at a time. A cell merged across several '
                + 'columns, such as a title, stays in place when a column moves. Rows and columns cannot go where they '
                + 'would split a merged cell. To move the box, drag a cell that is not selected, or press `Esc` to '
                + 'deselect the cells first.',
            'Select two boxes in the same cell that touch top to bottom with equal widths, or side by side with equal '
                + 'heights, and ‘Merge Boxes’ in the Properties panel makes them one box. The memo of the box selected '
                + 'first is kept, and if you selected both at once and both have memos, you are asked which to keep.',
            'Select a whole row or column and press ‘Detach Cells’ in the Properties panel to make the selected cells '
                + 'a new box in the same place. Boxes inside and line ends follow their cells, and the memo stays with '
                + 'the original box.',
            'Drag one of the dots that appear when the mouse is over a box to connect an arrow.',
            'Select a line and press ‘Set as Default Style’ in the Properties panel, and new arrows take its end '
                + 'markers, marker size, dash, color and straightness. Select a line without end markers instead, and '
                + 'lines drawn with the Line tool take its marker size, dash, color and straightness.',
            'Lines bend at right angles. Turn on ‘Straight line’ in the Properties panel to join both ends directly '
                + 'at any angle. An end dropped inside a box points at the middle of the box, and one dropped on a '
                + 'connection point stays there.',
            'The bar, circle and crow\'s foot among the end markers tell how many take part in a relationship. A bar '
                + 'is one, a circle is zero and a crow\'s foot is many, so a circle with a crow\'s foot is zero or '
                + 'many.',
            'Choose the color of a line under ‘Line color’ in the Style section of the Properties panel. Its end '
                + 'markers take the same color.',
            'Choose a marker size from the list, or click the number, type a whole number from 10 to 500 and press '
                + '`Enter`. ‘Copy Style’ (`Ctrl+Shift+C`) copies the end markers, marker size, dash, color and '
                + 'straightness of a line. Select other lines and press ‘Paste Style’ (`Ctrl+Shift+V`) to give them '
                + 'the same style.',
            'With boxes and lines selected together, such as everything after `Ctrl+A`, the arrow settings at the '
                + 'bottom of the Properties panel and pasting a style apply only to arrows, which have end markers. '
                + 'Lines without end markers stay as they are.',
            'Line ends attach to the cells of a box. With the mouse over a box, a × connection point appears in the '
                + 'middle of each side of its outer cells. Start a line from a connection point, or drop a line end on '
                + 'one, and the line stays fixed to that point when the box moves. Dropped elsewhere on a side, the '
                + 'end stays fixed to the nearest grid step. Dropped inside a box, the end attaches to the outer cell '
                + 'where it lands, and the side it attaches to depends on where it is.',
            'A selected line shows a dot in the middle of each segment. Drag a dot to move its segment by grid steps. '
                + 'A moved segment stays where it is when boxes move.',
            'Drop the end of a line on another connection point of the same box, or elsewhere on its sides, to make a '
                + 'line that comes back to it.',
            'Double-click a line, or select it and press `Enter`, to write a label at its middle. ‘Line labels’ in the '
                + 'Properties panel also writes labels at its start and end. Labels stand beside the line in its color '
                + 'and move along with it. Drag a label to move it, and press ‘Reset label positions’ to put it back.',
            'Double-click an empty spot to add a text.',
            'Double-click a box or cell, or press `Enter`, to edit the text of that cell.',
            'Set bold, italic, underline, text color, horizontal and vertical alignment, font size and line spacing '
                + 'under Text style in the Properties panel. While editing text, drag over part of it and press '
                + '`Ctrl+B` `Ctrl+I` `Ctrl+U`, or a button or color in the Properties panel, to apply it only to that '
                + 'part. Text that overflows its cell is shown with tighter line spacing, and text too large for even '
                + 'one line is shown beyond the cell. Dashed borders are under Cell style.',
            '`Ctrl`-click a box to open its link.',
            'A memo has a summary, a few words on what the box or line is, and a detail that explains it at length. '
                + 'The summary shows when the mouse is over the box or line. A box with a memo carries a memo icon.',
            'With nothing selected, the Properties panel shows the summary and detail of the whole file. A file has '
                + 'one such memo, which all of its pages share.',
            'A memo shows its Markdown formatting as you write, and marks such as ## or ** show only where the cursor '
                + 'is. Clicking a checkbox switches [ ] and [x] in the text. A formatted link opens with a click, and '
                + 'a link whose marks show opens with `Ctrl`-click.',
            'Drag the bottom border of the detail to change its height, and the left edge of the Properties panel to '
                + 'change its width. Double-click to return to the default size.',
            'The Bottom panel button in the top bar opens a panel at the bottom of the canvas. The file explorer on '
                + 'the left shows the folder of the open file, and double-clicking a diagram file opens it in the '
                + 'editor. On the right, you read and edit the memo of the selected box or line, or of the file with '
                + 'nothing selected, in a larger view, with the summary on the left and the detail on the right. '
                + 'Clicking another text file in the explorer shows its content read-only in place of the memo, and '
                + 'the ‘Show Memo’ and ‘Show File’ buttons switch between the two. Drag the line between the explorer '
                + 'and the memo to change the width of the explorer.',
            'Select a box that links to a CSV file and press ‘Open Data Table’ in the Properties panel to show the '
                + 'file as a table in the Bottom panel. Select a '
                + 'cell and type, or press `Enter` to edit it, and the value is saved to the CSV at once. A cell that '
                + 'points at another table also shows the name of that row, which you can find by number or name. '
                + '`Ctrl+Z` in the table undoes only that table. Drag the number of a row or press `Alt`+`↑` `↓` to '
                + 'move the row, and drag the name of a column to move the column. Changing a column '
                + 'changes the row of the box as well. Data tables show only in the desktop app.',
            '`[` `]` `\'` show or hide the Shapes panel, the Properties panel and the Bottom panel.',
            'Hold `Shift` while drawing a line to keep it horizontal or vertical.',
            'Zoom with the wheel, and pan by dragging with `Space` or the wheel button held.',
            '`Ctrl+F` opens a search box at the top right of the canvas. Type the text or id of a box to search every '
                + 'page and go straight to the first result, and use `Enter` and `Shift+Enter` for the next and '
                + 'previous results. Closing it with `Esc` leaves the found box selected.',
            'Switch pages with the tabs at the bottom left, and add a page with `+`. Double-click a tab, or select it '
                + 'and press `F2`, to rename it, and right-click it for a menu to duplicate, delete or reorder pages. '
                + 'Page changes can be undone too. An internal link goes to the page that holds its box when the box '
                + 'is not on the same page.',
            'A .ttd or .drawio file also opens when you drag it from File Explorer onto the window.',
            'Choosing a .drawio file in ‘Open...’ in the File menu opens all its pages as a new document. UML class '
                + 'compartments and tables come in as cells. Restoring TTC containment, the default, merges boxes that '
                + 'share a side into cells of one box and puts the shapes drawn on the body of a card into the card. '
                + 'Save the imported document as a .ttd file with `Ctrl+S`.',
            'Press ‘Import’ and choose another .ttd or .drawio file to bring the checked pages in as new pages after '
                + 'the current one. If the current page is empty, the first page takes its place. With a single page '
                + 'chosen, you can also paste it into the middle of the view on the current page.',
            'Press ‘Export’ and choose, as the file type in the save dialog, a PNG, PDF or SVG image or an editable '
                + 'draw.io copy with every page. For a document with several pages, an image then lets you choose '
                + 'between the current page and all pages. A PDF of all pages is one document, while PNG and SVG make '
                + 'a file for each page. Images are drawn on a white background with a margin of 20 pixels on every '
                + 'side. A draw.io copy includes pictures, memos, links and file paths, so check it before '
                + 'sharing it.',
            'The canvas has no paper edge. When exporting to draw.io without the original paper settings, each page '
                + 'gets a margin of 60 pixels around its drawing. An empty page uses A4 portrait paper.',
            '‘Copy Path’ in the top bar, or `Ctrl+C` with nothing selected, puts the full path of the open file on the '
                + 'clipboard. ‘Open Folder’ opens the folder of the file in File Explorer with the file selected.',
            'In a narrow window, the menus of the top bar fold into a single menu button with three horizontal lines.',
            'Choose the language of the editor under ‘Language’ in the top bar. At first it follows the display '
                + 'language of Windows. The text you wrote in diagrams does not change.',
            'Select boxes or lines, press `Ctrl+C` and paste into the chat of an agent to give it the file path, the '
                + 'page, and the names and ids of the selected objects. `Ctrl+V` in the editor pastes the shapes as '
                + 'usual.',
            'Once saved, a file saves itself shortly after every change. When another program, such as an agent, '
                + 'changes the file, the editor reads it again right away.',
            'Opening a file moves its coordinates so that the drawing starts near the origin, and saves it. Undoing '
                + 'right away brings back the coordinates of the opened file, and ‘Align Again’ in the notice at the '
                + 'bottom moves it again.',
        ],
    },
};

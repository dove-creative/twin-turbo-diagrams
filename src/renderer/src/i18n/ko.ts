// Korean text of the editor. It is the source that the other languages follow, so a text added here must be added to
// each of them, which the type of `Messages` checks.
//
// Text between backticks in the help is a key, which the help shows as a key cap.

export const ko = {
    language: {
        menu: '언어',
        system: '시스템 설정 따르기',
        systemTitle: 'Windows의 표시 언어를 따릅니다. 한국어가 아니면 영어로 보여 줍니다.',
    },

    common: {
        close: '닫기 (Esc)',
        cancel: '취소',
        otherColor: '다른 색',
        multipleValues: '여러 값',
        notConnected: '연결 안 됨',
        cannotOpenFile: '파일을 열 수 없습니다.',
        cannotOpenLink: '링크를 열 수 없습니다.',
    },

    /** Names of node types. */
    nodeTypes: {
        box: '상자',
        ellipse: '타원',
        diamond: '마름모',
        text: '텍스트',
        image: '사진',
        start: '시작 표시',
        end: '종료 표시',
        choice: '분기 표시',
    },

    /** Text of new shapes. */
    newShapes: {
        text: '텍스트',
        title: '제목',
    },

    colors: {
        white: '흰색',
        black: '검정',
        gray: '회색',
        red: '빨강',
        orange: '주황',
        yellow: '노랑',
        green: '초록',
        blue: '파랑',
        indigo: '남색',
        purple: '보라',
    },

    lineMarkers: {
        none: '없음',
        arrow: '열린 화살표',
        triangle: '채운 삼각형',
        'hollow-triangle': '빈 삼각형',
        diamond: '채운 마름모',
        'hollow-diamond': '빈 마름모',
        circle: '채운 원',
        'hollow-circle': '빈 원',
        one: '하나 (막대)',
        'exactly-one': '정확히 하나 (막대 두 개)',
        many: '여럿 (까마귀발)',
        'zero-or-one': '없거나 하나 (원과 막대)',
        'one-or-many': '하나 이상 (막대와 까마귀발)',
        'zero-or-many': '없거나 여럿 (원과 까마귀발)',
    },

    pages: {
        /** Name of a new page, and of a page that a file left unnamed. */
        defaultName: (number: number) => `페이지 ${number}`,
        copyName: (name: string) => `${name} 사본`,
    },

    document: {
        untitled: '제목 없는 다이어그램',
        /** Name of a draw.io copy of a document, which must not replace the file it came from. */
        copyName: (name: string) => `${name} 사본`,
        exportFormats: {
            png: 'PNG 이미지',
            pdf: 'PDF 문서',
            svg: 'SVG 이미지',
            drawio: 'draw.io 파일',
        },
        onlyDiagramFiles: (first: string, second: string) => `${first} 또는 ${second} 파일만 열 수 있습니다.`,
        cannotOpenDrawio: 'draw.io 파일을 열 수 없습니다.',
        cannotImport: '파일을 불러올 수 없습니다.',
        cannotExport: '파일을 내보낼 수 없습니다.',
        cannotSave: '파일을 저장할 수 없습니다.',
        cannotAddPicture: '사진을 넣을 수 없습니다.',
        unreadablePicture: (name: string) => `사진으로 읽을 수 없는 파일입니다: ${name}`,
        noShapesOnAnyPage: '어느 페이지에도 상자나 선이 없습니다.',
        noShapes: '그림에 상자나 선이 없습니다.',
        cannotMakePng: 'PNG 이미지를 만들 수 없습니다.',
        linkTargetMissing: '연결된 상자를 찾을 수 없습니다. 삭제되었을 수 있습니다.',
    },

    fileFormat: {
        invalidJson: 'JSON 형식이 올바르지 않은 파일입니다.',
        notDiagram: 'Twin Turbo Diagrams 파일이 아닙니다.',
        newerVersion: '이 버전의 앱에서 열 수 없는 파일입니다. 앱을 업데이트해 주세요.',
        noPages: '페이지가 없는 파일입니다.',
        invalidPage: '페이지 정보가 올바르지 않습니다.',
        invalidNode: '상자 정보가 올바르지 않습니다.',
        invalidLine: '선 정보가 올바르지 않습니다.',
        invalidGridSize: (id: string) => `상자 ${id}의 칸 크기가 올바르지 않습니다.`,
        invalidCell: (id: string) => `상자 ${id}의 칸 정보가 올바르지 않습니다.`,
        gridNotFilled: (id: string) => `상자 ${id}의 칸이 격자를 빈틈없이 겹치지 않게 채우지 않습니다.`,
    },

    drawio: {
        noPage: 'draw.io 페이지를 찾을 수 없습니다.',
        noDiagram: '페이지에 다이어그램이 없습니다.',
        invalidPage: 'draw.io 페이지 구조가 올바르지 않습니다.',
        doctype: '문서 형식 선언이 있는 XML은 지원하지 않습니다.',
        invalidXml: 'XML 형식이 올바르지 않습니다.',
        cannotInflate: (megabytes: number) =>
            `페이지 압축을 풀 수 없습니다. 손상되었거나 압축 해제 크기가 ${megabytes}MB를 초과합니다.`,
        invalidNumber: (key: string) => `숫자 속성이 올바르지 않습니다 (${key}).`,
        noCells: '페이지의 셀 목록을 찾을 수 없습니다.',
        invalidCellIds: '도형 ID가 없거나 중복됩니다.',
        invalidRoot: '페이지의 루트 셀이 올바르지 않습니다.',
        noParent: '도형의 부모 셀을 찾을 수 없습니다.',
        containmentCycle: '상자의 포함관계가 순환합니다.',
        invalidPageSize: '페이지 크기와 배율은 양수여야 합니다.',
    },

    /** What an import from draw.io replaced or left out, which the import dialog lists with a count. */
    drawioChanges: {
        hiddenLayers: '숨겨진 레이어 또는 도형과 그 내용을 생략합니다.',
        lineShapes: '선에 붙은 도형을 생략합니다.',
        lineLinks: '선에 붙은 링크를 생략합니다.',
        lineLabelStyles: '선 글자의 서식을 기본값으로 바꿉니다.',
        embeddedObjects: '글자에 포함된 이미지나 HTML 개체를 생략합니다.',
        mixedFontSizes: '글자 일부의 크기를 도형에서 가장 많은 글자의 크기로 맞춥니다.',
        mergedLayers: '표시된 레이어를 한 캔버스에 합칩니다.',
        missingLinkTarget: '내부 링크의 대상이 없습니다.',
        outerDividers: '본문 밖의 세로 구분선을 생략합니다.',
        looseLineEnds: '연결 대상이 없는 선 끝을 자유 끝점으로 변환합니다.',
        missingLineEnds: '끝점을 찾을 수 없는 선을 생략합니다.',
        manualRoutes: '곡선 또는 수동 경로를 편집기의 자동 경로로 변환합니다.',
        lineWidths: '선의 두께를 기본값으로 바꿉니다.',
        movedConnections: '선 끝이 붙을 수 없는 연결점을 같은 변의 가장 가까운 자리로 옮깁니다.',
        mismatchedCells: '칸 정보가 맞지 않는 상자의 칸을 각각의 상자로 가져옵니다.',
        classCompartments: 'UML 클래스의 구획을 칸으로 가져옵니다.',
        mismatchedTables: '칸이 맞지 않는 표를 각각의 도형으로 가져옵니다.',
        tables: '표를 칸으로 가져옵니다.',
        unsupportedShapes: '지원하지 않는 도형을 사각형으로 변환합니다.',
        shapeEffects: '둥근 모서리·회전·그라데이션·그림자 효과를 생략합니다.',
        borders: '테두리의 색상, 두께와 겹선을 기본값으로 바꿉니다.',
        textAlignment: '지원하지 않는 글자 정렬을 기본 정렬로 바꿉니다.',
        lowHeaders: '낮은 제목 영역을 30px로 늘리고 내부 도형을 그만큼 내립니다.',
        headerHeights: '제목 영역을 30px 높이로 맞춥니다.',
        unsupportedLinks: '지원하지 않는 동작 또는 페이지 링크를 생략합니다.',
        widenedText: '글자가 잘리지 않도록 텍스트의 폭을 늘립니다.',
        offSideConnections: '변 위에 있지 않은 연결점을 자동 연결로 바꿉니다.',
        backgrounds: '지원하지 않는 배경색을 기본색으로 바꿉니다.',
        lineMarkers: '지원하지 않는 선 끝 모양을 열린 화살표로 바꿉니다.',
        mergedBoxes: '붙어 있는 상자를 한 상자의 칸으로 합칩니다.',
        mergedMemos: '붙어 있는 상자의 메모를 이름별로 나누어 한 메모로 합칩니다.',
        mergedLinks: '붙어 있는 상자의 링크 중 위쪽 또는 왼쪽 상자의 링크만 유지합니다.',
        ttcCardBodies: 'TTC 카드의 본문에 그린 도형을 카드에 넣습니다.',
    },

    /** Text that tells an agent which shapes the user copied. */
    lineLabels: {
        start: '시작 글자',
        middle: '가운데 글자',
        end: '끝 글자',
    },

    selectionReference: {
        title: 'Twin Turbo Diagrams 선택 항목',
        file: (path: string) => `파일: ${path}`,
        unsavedFile: '저장하지 않은 새 문서 (에이전트가 읽으려면 먼저 저장해야 합니다)',
        page: (name: string, id: string) => `페이지: ${name} (id: ${id})`,
        boxCount: (count: number) => `상자 ${count}개`,
        parent: (name: string) => `부모: ${name}`,
        cell: (row: number, column: number, text: string) => `칸 [${row}, ${column}]: ${text}`,
        emptyCell: '(빈 칸)',
        picture: (path: string) => `사진 ${path}`,
        lineCount: (count: number) => `선 ${count}개`,
    },

    app: {
        linkPickBanner: '연결할 상자를 누르세요. Esc를 누르면 취소합니다.',
    },

    topBar: {
        menu: '메뉴',
        file: '파일',
        new: '새로 만들기',
        open: '열기...',
        save: '저장',
        saveAs: '다른 이름으로 저장...',
        import: '불러오기',
        importTitle: '.ttd 또는 .drawio 파일의 페이지를 이 문서로 불러옵니다.',
        export: '내보내기',
        exportTitle: 'PNG, PDF, SVG 이미지나 draw.io 파일로 내보냅니다. 저장 창의 파일 형식에서 고릅니다.',
        exportTitleEmbedded: 'PNG, SVG 이미지나 draw.io 파일로 내보냅니다. 저장 창의 파일 형식에서 고릅니다.',
        copyPath: '경로 복사',
        copyPathTitle: (path: string) => `이 파일의 경로를 복사합니다. 아무것도 고르지 않고 Ctrl+C를 눌러도 됩니다.\n${path}`,
        copyPathUnsaved: '저장한 파일만 경로를 복사할 수 있습니다.',
        openFolder: '폴더 열기',
        openFolderTitle: (folder: string) => `이 파일이 있는 폴더를 열고 파일을 선택합니다.\n${folder}`,
        openFolderUnsaved: '저장한 파일만 폴더를 열 수 있습니다.',
        help: '도움말',
        usage: '사용법',
        shortcuts: '단축키',
        shapePanel: '도형 패널 ([)',
        undo: '실행 취소 (Ctrl+Z)',
        redo: '다시 실행 (Ctrl+Y)',
        bottomPanel: "아래 패널 (')",
        propertyPanel: '속성 패널 (])',
        tools: {
            select: '선택 (V)',
            hand: '화면 이동 (H, 또는 Space를 누른 채 끌기)',
            arrow: '화살표 (A)',
            line: '선 (L)',
        },
        status: {
            pathCopied: '경로를 복사했습니다.',
            conflict: '다른 프로그램이 파일을 바꿨습니다.',
            saveFailed: '자동으로 저장하지 못했습니다.',
            unsaved: '저장하지 않은 변경 사항이 있습니다.',
            new: '아직 저장하지 않은 새 다이어그램',
            saving: '곧 자동으로 저장합니다.',
            saved: '모든 변경 사항이 저장되었습니다.',
        },
    },

    recentFiles: {
        title: '최근 파일',
        clear: '목록 비우기',
        clearTitle: '원본 파일을 유지하고 최근 파일 목록만 비웁니다.',
        empty: '최근 파일이 없습니다.',
        remove: '최근 파일 목록에서 지우기',
        removeLabel: (name: string) => `${name} 최근 파일 목록에서 지우기`,
        cannotChange: '최근 파일 목록을 변경할 수 없습니다.',
    },

    shapePanel: {
        title: '도형',
        close: '도형 패널 닫기 ([)',
        box: '글자가 가운데 놓이는 상자',
        titledBox: '제목 상자',
        titledBoxDescription: '제목 칸 아래에 내용 칸이 있는 상자',
        text: '테두리 없는 글자',
        line: '선',
        lineDescription: '가로선. 양 끝을 끌어 길이와 방향을 바꿉니다.',
        start: '흐름이 시작하는 곳을 나타내는 채운 원',
        end: '흐름이 끝나는 곳을 나타내는 이중 원',
        choice: '흐름이 조건에 따라 갈라지는 곳을 나타내는 마름모',
        ellipse: '글자가 가운데 놓이는 타원. ERD의 속성을 나타낼 때 씁니다.',
        diamond: '글자가 가운데 놓이는 마름모. ERD의 관계를 나타낼 때 씁니다.',
        shapeTitle: (description: string, key: string) =>
            `${description}\n끌어서 놓거나 눌러서 추가합니다. 캔버스에서 ${key} 키를 누르면 마우스 위치에 추가합니다.`,
        textSample: '가 Aa',
    },

    canvas: {
        cellMenu: '칸',
        addCell: {
            top: '위에 칸 추가',
            bottom: '아래에 칸 추가',
            left: '왼쪽에 칸 추가',
            right: '오른쪽에 칸 추가',
        },
    },

    zoom: {
        zoomOut: '축소 (Ctrl+-)',
        reset: '100%로 보기 (Ctrl+0)',
        zoomIn: '확대 (Ctrl+=)',
        fit: '전체 보기 (Z)',
    },

    pageTabs: {
        label: '페이지',
        tabTitle: (name: string) => `${name} (두 번 누르거나 F2를 누르면 이름 바꾸기)`,
        add: '페이지 추가',
        name: '페이지 이름',
        rename: '이름 바꾸기',
        duplicate: '복제',
        delete: '삭제',
        moveLeft: '왼쪽으로 옮기기',
        moveRight: '오른쪽으로 옮기기',
    },

    boxSearch: {
        label: '상자 찾기',
        noResults: '결과 없음',
        count: (count: number) => `${count}개`,
        previous: '이전 결과 (Shift+Enter)',
        next: '다음 결과 (Enter)',
    },

    resizeHandle: {
        title: (label: string) => `${label}: 끌어서 크기를 바꾸고, 두 번 누르면 기본 크기로 돌아갑니다.`,
    },

    fileNotice: {
        conflict: '다른 프로그램이 파일을 바꿨습니다. 저장하지 않은 변경 사항이 있어 자동 저장을 멈췄습니다.',
        reload: '파일 내용 불러오기',
        overwrite: '내 변경으로 덮어쓰기',
        unreadable: '바뀐 파일을 읽을 수 없어 마지막으로 읽은 내용을 보여 줍니다. 파일이 고쳐지면 다시 읽습니다.',
        saveFailed: '자동으로 저장하지 못했습니다.',
        saveAgain: '다시 저장',
    },

    originNotice: {
        undone: '원점 맞추기를 취소했습니다. 파일을 열 때의 좌표로 돌아가 그림이 그만큼 옮겨졌습니다.',
        alignAgain: '다시 맞추기',
        close: '알림 닫기',
    },

    fileDrop: {
        title: '놓으면 파일을 엽니다',
        types: '.ttd 또는 .drawio 파일',
    },

    exportDialog: {
        title: (format: string) => `${format}로 내보내기`,
        pages: '내보낼 페이지',
        currentPage: '현재 페이지',
        allPages: '모든 페이지',
        pdfHint: '모든 페이지를 고르면 페이지마다 그림 크기의 PDF 페이지를 만들어 한 문서에 담습니다.',
        imageHint: (stem: string, extension: string) =>
            `모든 페이지를 고르면 페이지마다 ‘${stem} - 페이지 이름${extension}’ 파일을 만들고, 같은 이름의 파일은 덮어씁니다.`,
        emptyPages: '빈 페이지는 건너뜁니다.',
        export: '내보내기',
    },

    importDialog: {
        openTitle: 'draw.io 파일 열기',
        importTitle: '불러오기',
        pages: '페이지',
        selectAll: '모두 선택',
        deselectAll: '모두 해제',
        conversion: '도형 변환',
        conversions: {
            none: '도형을 그대로 가져오기',
            ttc: 'TTC 포함관계 복원',
        },
        conversionHints: {
            none: 'draw.io의 도형을 하나씩 상자로 가져오고, 명시된 포함관계만 읽습니다.',
            ttc: '변 하나를 통째로 맞댄 상자를 한 상자의 칸으로 합친 뒤, 이름 칸이 있는 카드의 본문에 완전히 들어간 '
                + '도형을 그 칸의 자식으로 묶습니다. 도형의 위치와 크기는 바꾸지 않습니다.',
        },
        reading: '페이지를 읽는 중입니다…',
        choosePages: '불러올 페이지를 고르세요.',
        pageCount: (count: number) => `페이지 ${count}개`,
        boxCount: (count: number) => `상자 ${count}개`,
        lineCount: (count: number) => `선 ${count}개`,
        paper: (width: number, height: number) => `원본 용지 ${width} × ${height}px`,
        noChanges: '대체하거나 생략할 항목이 없습니다.',
        changeCount: (change: string, count: number) => `${change} (${count}건)`,
        openHint: '모든 페이지를 새 문서로 열고 선의 경로를 다시 계산합니다. 저장할 때 .ttd 파일을 만듭니다.',
        emptyPageHintMany: '현재 페이지가 비어 있어 첫 페이지는 이 페이지에, 나머지는 그 뒤에 새 페이지로 불러옵니다.',
        emptyPageHint: '현재 페이지가 비어 있어 이 페이지에 불러옵니다.',
        destination: '불러올 곳',
        asNewPages: '새 페이지로 추가',
        intoCurrentPage: '현재 페이지에 붙여넣기',
        pasteHint: '붙여넣은 도형은 화면 가운데에 놓이고 선택됩니다.',
        pasteUnavailable: '붙여넣기는 페이지를 하나만 골랐을 때 할 수 있습니다.',
        open: '열기',
        import: '불러오기',
    },

    mergeMemo: {
        title: '상자 합치기',
        hint: '두 상자에 모두 메모가 있습니다. 합친 상자에 남길 메모를 고르세요.',
        kept: '남길 메모',
        warning: '고르지 않은 상자의 메모는 사라집니다. 합친 뒤 Ctrl+Z로 되돌릴 수 있습니다.',
        merge: '합치기',
    },

    memo: {
        summary: '개요',
        detail: '상세',
        placeholders: {
            node: {
                summary: '이 상자가 무엇인지 짧게 적습니다.',
                detail: '이 상자를 자세히 설명합니다. 마크다운을 쓸 수 있습니다.',
            },
            line: {
                summary: '이 선이 무엇을 나타내는지 짧게 적습니다.',
                detail: '이 선을 자세히 설명합니다. 마크다운을 쓸 수 있습니다.',
            },
            file: {
                summary: '이 파일이 무엇을 그린 것인지 짧게 적습니다.',
                detail: '이 파일을 자세히 설명합니다. 마크다운을 쓸 수 있습니다.',
            },
        },
        detailHeight: '상세 높이',
        task: '할 일',
        doneTask: '완료한 할 일',
        image: '이미지',
    },

    bottomPanel: {
        noSelection: '상자나 선을 하나 선택하면 메모를 이곳에서 넓게 보고 고칠 수 있습니다.',
        height: '아래 패널 높이',
        memo: '메모',
        file: '파일',
        showMemo: '메모 보기',
        showFile: '파일 보기',
        close: "아래 패널 닫기 (')",
    },

    /** Table of the CSV file that a box links to, in the bottom panel. */
    dataTable: {
        title: '데이터 표',
        show: '데이터 표 보기',
        open: '데이터 표 열기',
        rowCount: (count: number) => `${count}행`,
        missing: (count: number) => `없는 행을 가리키는 값 ${count}개`,
        loading: '파일을 읽고 있습니다.',
        unsavedDocument: '다이어그램을 저장하면 링크로 이어진 CSV 파일을 이곳에서 표로 고칠 수 있습니다.',
        readAgain: '다시 읽기',
        /** Why a file does not show as a table. */
        unavailable: {
            missing: 'CSV 파일을 찾을 수 없습니다. 상자의 링크를 확인해 주세요.',
            'too-large': 'CSV 파일이 2MB를 넘어 표로 열 수 없습니다.',
            'not-utf8': 'UTF-8 파일이 아니어서 고칠 수 없습니다. UTF-8로 바꿔 저장하면 표로 열 수 있습니다.',
            refused: '이 링크는 표로 열 수 없습니다. 이 컴퓨터에 있는 CSV 파일로 이어 주세요.',
        },
        problems: {
            empty: 'CSV 파일이 비어 있습니다. 첫 줄에 열 이름을 적어 주세요.',
            openQuote: (line: number) => `${line}번째 줄에서 시작한 따옴표가 닫히지 않아 고칠 수 없습니다.`,
            cellCount: (line: number, expected: number, actual: number) => (
                `${line}번째 줄의 칸은 ${actual}개인데 첫 줄은 ${expected}개라서 고칠 수 없습니다.`
            ),
        },
        conflict: '다른 프로그램이 파일을 바꿔 표를 저장하지 않았습니다.',
        saveFailed: '표를 저장하지 못했습니다.',
        rejected: (text: string) => `‘${text}’에 맞는 행이 없어 값을 바꾸지 않았습니다.`,
        /** Differences between the box and its table, by column. */
        issues: {
            'no-line': (column: string) => `${column}: 어느 표를 가리키는지 알 수 없습니다. (FK: 표 이름)으로 적거나 화살표를 그어 주세요.`,
            'no-mark': (column: string) => `${column}: 화살표는 있지만 (FK) 표기가 없습니다.`,
            'no-target': (column: string) => `${column}: 가리키는 열을 읽을 수 없습니다.`,
            'unknown-table': (column: string) => `${column}: (FK)에 적은 이름의 표가 이 페이지에 없거나 둘 이상입니다.`,
            'other-table': (column: string) => `${column}: 화살표가 (FK)에 적은 표와 다른 표를 가리킵니다.`,
        },
        onlyInBox: (columns: string) => `상자에만 있는 열: ${columns}`,
        onlyInTable: (columns: string) => `CSV에만 있는 열: ${columns}`,
        toolbar: '표 편집',
        row: '행',
        column: '열',
        addRow: '아래에 행 추가',
        removeRow: '행 삭제',
        moveRowUp: '행을 위로 옮기기 (Alt+↑)',
        moveRowDown: '행을 아래로 옮기기 (Alt+↓)',
        addColumn: '오른쪽에 열 추가',
        renameColumn: '열 이름 바꾸기',
        moveColumn: '열 옮기기',
        removeColumn: '열 삭제',
        dragRow: '끌어서 행 옮기기',
        dragColumn: '끌어서 열 옮기기, 두 번 눌러 이름 바꾸기',
        undo: '표 실행 취소 (Ctrl+Z)',
        redo: '표 다시 실행 (Ctrl+Y)',
        cell: (column: string, row: number) => `${column}, ${row}번째 행`,
        pointsAt: (table: string, column: string) => `${table}의 ${column}`,
        missingRow: (table: string) => `${table}에 없는 행입니다.`,
        noMatch: '맞는 행이 없습니다. 번호나 이름으로 찾아 주세요.',
        rowDialog: {
            title: '다른 표가 가리키는 행 삭제',
            hint: '이 행을 지우면 다음 값이 없는 행을 가리키게 됩니다.',
            use: (table: string, column: string, count: number) => `${table}의 ${column}: ${count}행`,
            unread: (tables: string) => `읽을 수 없어 확인하지 못한 표: ${tables}`,
            remove: '행 삭제',
        },
        columnDialog: {
            titles: { insert: '열 추가', rename: '열 이름 바꾸기', remove: '열 삭제', move: '열 옮기기' },
            name: '열 이름',
            emptyName: '열 이름을 적어 주세요.',
            takenName: '이미 있는 열 이름입니다.',
            place: '옮길 자리',
            first: '맨 앞',
            after: (column: string) => `${column} 다음`,
            header: 'CSV 첫 줄',
            headerBefore: '바꾸기 전',
            headerAfter: '바꾼 뒤',
            box: '상자',
            changes: {
                insert: '새 열의 줄을 추가하고, 상자가 한 줄만큼 길어집니다.',
                rename: '열의 줄도 새 이름으로 바꿉니다. (FK) 표기와 설명은 그대로 둡니다.',
                remove: '열의 줄도 지웁니다.',
                move: '열의 줄도 같은 자리로 옮깁니다.',
            },
            removedLines: '그 줄에 이어진 선도 함께 지웁니다.',
            kept: {
                'other-rows': '상자가 열을 설명하지 않으므로 그대로 둡니다.',
                'no-row': '상자에 이 열의 줄이 없으므로 그대로 둡니다.',
                'same-order': '상자의 줄은 이미 그 순서이므로 그대로 둡니다.',
                'merged-cells': '상자의 칸을 나누거나 옮길 수 없어 그대로 둡니다. 상자는 직접 고쳐 주세요.',
            },
            lostValues: (count: number) => `이 열에 적힌 값 ${count}개도 지워집니다.`,
            warning: '첫 줄을 검사하는 프로그램이 있으면 그 코드도 함께 고쳐야 합니다. 되돌릴 때는 표와 다이어그램에서 '
                + '각각 실행을 취소합니다.',
            conflict: '다른 프로그램이 파일을 바꿔 열을 바꾸지 않았습니다. 새 내용을 확인하고 다시 해 주세요.',
            failed: 'CSV 파일을 저장하지 못해 열과 상자를 바꾸지 않았습니다.',
            apply: '적용',
        },
    },

    fileExplorer: {
        label: '파일 탐색기',
        width: '파일 탐색기 너비',
        noFile: '저장한 파일을 열면 그 파일이 있는 폴더를 이곳에서 봅니다.',
        unreadable: '폴더를 읽을 수 없습니다.',
        empty: '빈 폴더입니다.',
        parent: '상위 폴더',
        files: '파일',
        reveal: '열린 파일이 있는 폴더로 가기',
        refresh: '새로 고침',
    },

    textFileView: {
        binary: '텍스트 파일이 아니어서 내용을 보여 줄 수 없습니다. 두 번 누르면 연결된 프로그램으로 엽니다.',
        tooLarge: '파일이 커서 내용을 보여 줄 수 없습니다. 두 번 누르면 연결된 프로그램으로 엽니다.',
        unreadable: '파일을 읽을 수 없습니다. 지워졌거나 옮겨졌을 수 있습니다.',
    },

    propertyPanel: {
        width: '속성 패널 너비',
        title: '속성',
        close: '속성 패널 닫기 (])',
        file: '파일',
        noSelection: '상자를 선택하면 메모와 링크를, 선을 선택하면 메모를 편집할 수 있습니다.',
        noSelectionHint: '메모와 링크는 저장 파일에 함께 기록되어, 에이전트가 다이어그램을 해석할 때 참고합니다.',
        nodeIdTitle: '저장 파일에서 이 상자를 가리키는 id',
        topLevel: '최상위에 있습니다.',
        inside: (name: string) => `‘${name}’ 안에 있습니다.`,
        textStyle: '글자 스타일',
        cellStyle: '칸 스타일',
        cellAndLineStyle: '칸과 선 스타일',
        background: '배경',
        cellBackground: '칸 배경',
        link: '링크',
        linkPlaceholder: 'https://, 파일 경로, 또는 상자 선택',
        linkTargetMissing: '연결된 상자를 찾을 수 없습니다.',
        linkTarget: (name: string) => `다이어그램 안의 ‘${name}’ 상자로 연결됩니다.`,
        openLink: '열기',
        pickLinkTarget: '상자 선택',
        linkHint: '파일 경로는 다이어그램 파일이 있는 폴더를 기준으로 한 상대 경로도 쓸 수 있습니다.',
        picture: '사진',
        pictureFits: { contain: '맞추기', cover: '채우기' },
        pictureFitTitles: {
            contain: '사진 전체가 보이도록 칸 안에 맞춥니다.',
            cover: '칸을 꽉 채우고, 넘치는 가장자리를 자릅니다.',
        },
        removePicture: '사진 빼기',
        size: '크기',
        fitToText: '글자에 맞추기',
        fixedSizeHint: '정한 폭에 맞춰 줄을 바꿉니다. 글자가 넘치면 아래로 늘어납니다.',
        fittedSizeHint: '크기가 글자를 따라갑니다. 조절점을 끌면 폭을 정할 수 있습니다.',
        cells: '칸',
        gridSize: (rows: number, columns: number) => `${rows}행 ${columns}열`,
        selectedCells: (count: number) => ` 중 ${count}칸을 선택했습니다.`,
        addColumn: '열 추가',
        addRow: '행 추가',
        mergeCells: '칸 합치기',
        splitCells: '칸 나누기',
        deleteColumns: '열 삭제',
        deleteRows: '행 삭제',
        detachCells: '칸 분리하기',
        cellsHint: '선택한 상자의 칸을 클릭하면 칸을 선택하고, Shift+클릭으로 여러 칸을 선택합니다. 칸 사이의 선을 끌어 '
            + '크기를 바꿉니다. 고른 칸을 끌면 그 칸의 행이나 열이 상자 안에서 자리를 바꿉니다. 행이나 열 전체를 고르고 '
            + '‘칸 분리하기’를 누르면 그 칸을 같은 자리의 새 상자로 떼어 냅니다.',
        defaultStyleHint: '새로 그리는 화살표가 이 끝 모양, 크기, 점선, 색과 직선 여부를 따릅니다.',
        defaultPlainStyleHint: '선 도구로 그리는 선이 이 크기, 점선, 색과 직선 여부를 따릅니다.',
        defaultStyleMixed: '스타일이 같은 선을 고르면 기본 스타일로 정할 수 있습니다.',
        defaultStyleCurrent: '지금 화살표의 기본 스타일입니다. 새로 그리는 화살표가 이 스타일을 따릅니다.',
        defaultPlainStyleCurrent: '지금 선의 기본 스타일입니다. 선 도구로 그리는 선이 이 스타일을 따릅니다.',
        setDefaultStyle: '기본 스타일로 설정',
        styleStart: (marker: string) => `시작 ${marker}`,
        styleEnd: (marker: string) => `끝 ${marker}`,
        dashed: '점선',
        solid: '실선',
        straight: '직선으로 잇기',
        straightTitle: '직각으로 꺾지 않고 두 끝을 곧게 잇습니다.',
        copyStyle: '스타일 복사',
        copyStyleTitle: '스타일 복사 (Ctrl+Shift+C)',
        pasteStyle: '스타일 붙여넣기',
        pasteStyleTitle: '스타일 붙여넣기 (Ctrl+Shift+V)',
        copiedStyle: (style: string) => `복사한 스타일: ${style}`,
        lineLabels: '선 글자',
        labelPlaces: { start: '시작', middle: '가운데', end: '끝' },
        lineLabelsHint: '글자는 선을 따라 옮겨집니다. 캔버스에서 글자를 끌면 놓은 자리를 기억합니다.',
        resetLabels: '글자 위치 되돌리기',
        startMarker: '시작 모양',
        endMarker: '끝 모양',
        relationshipMarkers: '관계 수 모양 (ERD)',
        swapMarkers: '시작/끝 모양 바꾸기',
        swapMarkersTitle: '선의 방향은 그대로 두고 시작 모양과 끝 모양을 맞바꿉니다.',
        style: '스타일',
        lineColor: '선 색',
        line: '선',
        lineCount: (count: number) => `선 ${count}개`,
        lineStart: '시작: ',
        lineEnd: '끝: ',
        route: '경로',
        routeHint: '선을 선택하고 선분 가운데의 점을 끌면 경로를 격자 단위로 옮깁니다.',
        straightRouteHint: '두 끝을 곧게 잇는 선은 경로를 옮길 수 없습니다. ‘직선으로 잇기’를 끄면 직각으로 꺾입니다.',
        resetRoute: '자동 경로로 되돌리기',
        selectedCount: (count: number) => `${count}개 선택됨`,
        arrowCount: (count: number) => `화살표 ${count}개`,
        arrowsHint: '아래 설정은 선택한 화살표에만 적용합니다. 상자와 끝 모양이 없는 선은 그대로입니다.',
        box: '상자',
        mergeBoxes: '상자 합치기',
        mergeBoxesHint: '두 상자를 칸이 나뉜 한 상자로 합칩니다. 메모가 한쪽에만 있으면 그 메모를, 둘 다 있으면 먼저 고른 '
            + '상자의 메모를 남깁니다. 두 상자를 함께 골랐으면 남길 메모를 묻습니다.',
        mergeBoxesUnavailable: '같은 칸 안에서 너비나 높이가 같은 변이 맞닿은 두 상자만 합칠 수 있습니다.',
        bold: '굵게',
        boldTitle: '굵게 (Ctrl+B)',
        italic: '기울임',
        italicTitle: '기울임 (Ctrl+I)',
        underline: '밑줄',
        underlineTitle: '밑줄 (Ctrl+U)',
        align: '정렬',
        alignments: {
            left: '왼쪽 정렬',
            center: '가운데 정렬',
            right: '오른쪽 정렬',
            top: '위쪽 정렬',
            middle: '중간 정렬',
            bottom: '아래쪽 정렬',
        },
        fontSize: '글자 크기',
        smallerText: '글자 작게',
        smallerTextTitle: '글자 작게 (Ctrl+Shift+<)',
        largerText: '글자 크게',
        largerTextTitle: '글자 크게 (Ctrl+Shift+>)',
        lineSpacing: '행간',
        lineSpacingValue: (value: string) => `${value}배`,
        textColor: '글자 색',
        textColorSwatch: (color: string) => `글자 색 ${color}`,
        textColorSample: '가',
        otherTextColor: '다른 글자 색',
        lineColorSwatch: (color: string) => `선 색 ${color}`,
        otherLineColor: '다른 선 색',
        dashedBorder: '점선 테두리',
        transparent: '투명',
        markerSize: '양 끝 모양 크기',
        markerSizeList: '양 끝 모양 크기 목록',
        markerSizeTitle: (min: number, max: number) => `${min}에서 ${max} 사이의 정수를 입력합니다.`,
    },

    help: {
        titles: {
            usage: '사용법',
            shortcuts: '단축키',
        },
        contact: '문의나 제안은 개발자에게 메일로 보내 주세요.',
        shortcutSearch: '단축키 검색',
        shortcutSearchPlaceholder: '기능이나 키로 찾기 (예: 복사, Ctrl+D)',
        noShortcuts: (query: string) => `‘${query}’에 맞는 단축키가 없습니다.`,
        /** Shortcuts by group, each row an action and the keys that do it. */
        shortcutGroups: [
            {
                title: '도형과 도구',
                rows: [
                    ['상자, 제목 상자, 선 추가', ['1', '2', '3']],
                    ['시작, 종료, 분기 표시 추가', ['4', '5', '6']],
                    ['타원, 마름모 추가', ['7', '8']],
                    ['상자 추가', ['B']],
                    ['마우스 위치에 텍스트 입력', ['T']],
                    ['선택 도구', ['V']],
                    ['화면 이동 도구', ['H']],
                    ['화살표 도구', ['A']],
                    ['선 도구', ['L']],
                ],
            },
            {
                title: '편집',
                rows: [
                    ['실행 취소', ['Ctrl+Z']],
                    ['다시 실행', ['Ctrl+Y', 'Ctrl+Shift+Z']],
                    ['모두 선택', ['Ctrl+A']],
                    ['복사, 잘라내기, 붙여넣기', ['Ctrl+C', 'Ctrl+X', 'Ctrl+V']],
                    ['선 스타일 복사, 붙여넣기', ['Ctrl+Shift+C', 'Ctrl+Shift+V']],
                    ['복제', ['Ctrl+D']],
                    ['삭제', ['Delete', 'Backspace']],
                    ['상자나 선의 글자 고치기', ['Enter', 'F2']],
                    ['굵게, 기울임, 밑줄', ['Ctrl+B', 'Ctrl+I', 'Ctrl+U']],
                    ['글자 크게, 작게', ['Ctrl+Shift+>', 'Ctrl+Shift+<']],
                    ['1픽셀씩 옮기기, 1칸씩 옮기기', ['방향키', 'Shift+방향키']],
                    ['고른 칸의 행을 위아래로, 열을 좌우로 옮기기', ['Alt+방향키']],
                    ['칸 선택에서 상자 선택으로, 선택 해제', ['Esc']],
                ],
            },
            {
                title: '마우스',
                rows: [
                    ['부모 밖이나 다른 칸으로 옮기기', ['Ctrl+끌기']],
                    ['선택한 상자에서 여러 칸 고르기', ['Shift+누르기']],
                    ['고른 칸의 행이나 열을 상자 안에서 옮기기', ['끌기']],
                    ['링크 열기', ['Ctrl+누르기']],
                    ['선택에 더하거나 빼기', ['Shift+누르기']],
                    ['복사해서 옮기기', ['Alt+끌기']],
                    ['수평·수직으로 옮기기', ['Shift+끌기']],
                    ['반대쪽 변도 함께 움직여 크기 바꾸기', ['Alt+조절점 끌기']],
                    ['칸 비율을 유지하며 크기 바꾸기', ['Shift+조절점 끌기']],
                    ['수평·수직 선', ['Shift+끌기']],
                    ['확대·축소', ['휠']],
                    ['가로로 화면 이동', ['Shift+휠']],
                    ['화면 이동', ['Space+끌기', '휠 버튼 끌기']],
                ],
            },
            {
                title: '파일과 화면',
                rows: [
                    ['새로 만들기, 열기', ['Ctrl+N', 'Ctrl+O']],
                    ['저장, 다른 이름으로 저장', ['Ctrl+S', 'Ctrl+Shift+S']],
                    ['파일 경로 복사 (아무것도 고르지 않았을 때)', ['Ctrl+C']],
                    ['확대, 축소, 100%', ['Ctrl+=', 'Ctrl+-', 'Ctrl+0']],
                    ['전체 보기', ['Z', 'Ctrl+Shift+H']],
                    ['상자 찾기, 다음 결과, 이전 결과', ['Ctrl+F', 'Enter', 'Shift+Enter']],
                    ['격자 보이기·숨기기 (맞춤은 유지)', ['Ctrl+Shift+G']],
                    ['도형 패널, 속성 패널, 아래 패널 보이기·숨기기', ['[', ']', "'"]],
                    ['이전 페이지, 다음 페이지', ['Ctrl+PageUp', 'Ctrl+PageDown']],
                    ['도움말', ['F1']],
                ],
            },
        ] as { title: string; rows: [string, string[]][] }[],
        /** Paragraphs of the usage, one list item each. */
        usage: [
            '위쪽 막대의 도형 패널 버튼으로 왼쪽 도형 패널을 열고, 도형을 끌어 놓거나 눌러서 추가합니다. 캔버스에서 '
                + '`1` `2` `3`을 누르면 마우스 위치에 상자, 제목 상자, 선을 추가하고, `T`를 누르면 마우스 위치에 텍스트를 '
                + '만들어 바로 입력합니다. 상자는 `B`로도 추가합니다.',
            '`4` `5` `6`을 누르면 흐름의 시작, 끝, 갈림길을 나타내는 시작 표시, 종료 표시, 분기 표시를 추가합니다. '
                + '상자처럼 옮기고 화살표를 이으며 메모를 붙일 수 있고, 크기는 바뀌지 않습니다. 갈라지는 조건은 화살표의 '
                + '선 글자로 적습니다.',
            '`7` `8`을 누르면 글자를 적을 수 있는 타원과 마름모를 추가합니다. ERD에서 속성은 타원으로, 관계는 마름모로 '
                + '그립니다. 상자처럼 옮기고 크기를 바꾸며 글자, 배경색과 점선 테두리를 정하지만, 칸을 나누거나 다른 '
                + '상자를 안에 넣을 수는 없습니다. 선 끝을 고정하면 네 변의 가운데에 붙습니다.',
            '상자를 다른 상자 안에 놓으면 그 안으로 들어갑니다. 여러 상자를 함께 놓으면 배치를 유지한 채 들어가고, '
                + '칸이 좁으면 모두 담도록 늘어납니다.',
            '안팎에 걸쳐 고른 상자를 함께 끌면, 밖에 있는 상자는 마우스로 잡은 상자가 밖에서 안으로 들어갈 때만 함께 '
                + '들어갑니다. 잡은 상자가 이미 그 안에 있으면 밖에 남습니다.',
            '안에 든 상자는 자기가 놓인 칸에 속합니다. 상자를 옮기면 칸 경계선과 부모 상자가 1칸 여백을 두고 함께 '
                + '밀려납니다.',
            '`Ctrl`을 누른 채 옮기면 상자를 부모 밖으로 꺼내거나 다른 칸으로 옮길 수 있습니다.',
            '`Alt`를 누른 채 끌면 사본을 옮기고 원래 상자와 선은 제자리에 남습니다.',
            '`Shift`를 누른 채 끌면 더 많이 움직인 쪽에 맞춰 가로나 세로로만 옮깁니다.',
            '`Ctrl+V`는 마우스 커서 위치가 왼쪽 위가 되도록 복사한 도형을 붙여 넣습니다. 커서가 상자 안에 있으면 그 '
                + '칸에 넣고 칸이 도형에 맞춰 커집니다. 커서를 옮기지 않고 다시 누르면 조금씩 비켜 붙여 넣고, 커서가 캔버스 '
                + '밖에 있으면 화면 가운데에 붙여 넣습니다.',
            '사진 파일을 캔버스의 빈 곳에 끌어다 놓거나, 복사한 사진을 아무것도 고르지 않고 `Ctrl+V`로 붙여 넣으면 사진이 '
                + '따로 놓입니다. 상자처럼 옮기고 화살표를 이으며 메모와 링크를 붙일 수 있고, 모서리의 조절점을 끌면 '
                + '비율을 유지하며 크기가 바뀝니다.',
            '사진 파일을 상자 위에 끌어다 놓거나, 칸 또는 칸이 하나인 상자를 고르고 `Ctrl+V`를 누르면 사진이 그 칸에 '
                + '들어갑니다. 칸의 크기는 그대로이고 글자와 안에 든 상자는 사진 위에 보입니다. 속성 패널의 ‘맞추기’는 '
                + '사진 전체를 보여 주고 ‘채우기’는 칸을 꽉 채우며, ‘사진 빼기’로 뺍니다. 여러 장을 한꺼번에 넣으면 칸에 '
                + '넣지 않고 따로 나란히 놓습니다.',
            '사진은 다이어그램 파일 옆의 ‘파일 이름.images’ 폴더에 저장되므로, 파일을 옮길 때는 이 폴더도 함께 옮깁니다. '
                + '저장한 적 없는 문서에 사진을 넣으면 먼저 저장 창이 열립니다. 다이어그램에서 사진을 지워도 폴더의 '
                + '파일은 남습니다.',
            '선택한 상자의 조절점을 끌면 크기가 바뀝니다. 칸 경계선은 제자리에 있어 끌린 변에 닿은 칸만 바뀝니다. '
                + '`Alt`를 누르면 반대쪽 변도 반대로 움직여 가운데가 유지됩니다. `Shift`를 누르면 모든 칸이 비율대로 '
                + '바뀌고 안에 든 상자도 칸을 따라 옮겨지며, 제목 칸과 이름 칸은 높이를 유지합니다. 줄일 때 가장 작은 '
                + '크기에 닿은 칸은 그대로 두고 나머지 칸이 계속 줄어듭니다.',
            '상자를 여러 개 고르고 그중 한 상자의 조절점을 끌면, 고른 상자의 같은 변이 모두 같은 양만큼 움직입니다.',
            '텍스트의 크기는 글자를 따라갑니다. 텍스트 하나만 고르고 조절점을 끌면 정한 폭에 맞춰 줄을 바꾸고, 높이는 '
                + '모든 줄을 담도록 늘어납니다. 속성 패널의 ‘글자에 맞추기’를 누르면 다시 글자를 따라갑니다.',
            '칸을 마우스 오른쪽 버튼으로 누르면 그 칸의 위, 아래, 왼쪽, 오른쪽에 칸을 추가하는 메뉴가 열립니다. 칸이 '
                + '여럿인 상자에서는 위와 아래에 행이, 왼쪽과 오른쪽에 열이 통째로 들어갑니다. 추가한 칸이 선택되므로 '
                + '`Enter`를 누르면 바로 글자를 적을 수 있습니다.',
            '속성 패널의 칸 메뉴에서 열이나 행을 추가합니다. 상자의 외곽선은 그대로 두고 칸을 나누며, 새 칸은 고른 몫을 '
                + '받고 다른 칸은 비율대로 줄어듭니다. 고르게 나누어떨어지지 않으면 상자가 몇 픽셀 늘어납니다. 제목 칸과 '
                + '이름 칸은 높이를 유지합니다. 새 열은 옆 칸의 배경색을 따르고, 새 행은 배경이 투명합니다. 경계선을 끌면 '
                + '칸 크기가 바뀝니다. 이웃 칸이 가장 작은 크기나 안에 든 상자에 닿은 뒤에도 더 끌면 경계선 너머의 행이나 '
                + '열이 통째로 밀려나고 상자가 커집니다.',
            '선택한 상자에서 칸을 누르면 칸을 고르고, `Shift`를 누른 채 누르면 여러 칸을 고릅니다. 속성 패널에서 고른 '
                + '칸을 합치거나 나누고, 열이나 행을 지웁니다. 글자 서식, 배경색과 점선 테두리는 고른 칸에만 적용되고, '
                + '`Delete`는 고른 칸의 글자와 사진을 지웁니다. 행이나 열 전체를 고르고 `Delete`를 누르면 그 행이나 열을 '
                + '지웁니다. 그 칸 안의 상자와 이어진 선도 함께 지워집니다. 점선 칸과 실선 칸 사이의 선은 실선으로 '
                + '그립니다. 제목 상자는 제목 칸 아래에 내용 칸이 있는 상자입니다.',
            '고른 칸을 위아래로 끌면 그 칸의 행이, 좌우로 끌면 그 칸의 열이 상자 안에서 자리를 바꿉니다. 칸 하나만 '
                + '골라도 됩니다. `Alt`+`방향키`를 누르면 한 자리씩 옮깁니다. 제목 칸처럼 여러 열에 걸쳐 합친 칸은 열을 '
                + '옮겨도 제자리에 남습니다. 합친 칸이 갈라지는 자리로는 옮길 수 없습니다. 상자를 '
                + '옮기려면 고르지 않은 칸을 끌거나 `Esc`를 눌러 칸 선택을 풀고 끕니다.',
            '같은 칸 안에서 너비가 같게 위아래로, 또는 높이가 같게 좌우로 맞닿은 두 상자를 고르면 속성 패널의 ‘상자 '
                + '합치기’로 한 상자로 합칩니다. 메모는 먼저 고른 상자의 것을 남기고, 두 상자를 함께 골랐는데 둘 다 메모가 '
                + '있으면 남길 메모를 묻습니다.',
            '행이나 열 전체를 고르고 속성 패널의 ‘칸 분리하기’를 누르면 고른 칸이 같은 자리의 새 상자로 떨어져 나옵니다. '
                + '안에 든 상자와 선 끝은 칸을 따라가고, 메모는 원래 상자에 남습니다.',
            '상자에 마우스를 올리면 나타나는 점을 끌어 화살표를 연결합니다.',
            '선을 고르고 속성 패널의 ‘기본 스타일로 설정’을 누르면 새로 그리는 화살표가 그 선의 끝 모양, 크기, 점선, '
                + '색과 직선 여부를 따릅니다. 끝 모양이 없는 선을 고르면 선 도구로 그리는 선이 그 선의 크기, 점선, 색과 '
                + '직선 여부를 따릅니다.',
            '선은 직각으로 꺾입니다. 속성 패널의 ‘직선으로 잇기’를 켜면 두 끝을 비스듬히 곧게 잇습니다. 상자 안쪽에 '
                + '놓은 선 끝은 상자 가운데를 향하고, 연결점에 놓은 끝은 그 점에 붙습니다.',
            '끝 모양의 막대, 원, 까마귀발은 관계에 참여하는 수를 나타냅니다. 막대는 하나, 원은 없음, 까마귀발은 '
                + '여럿을 뜻하고, 원과 까마귀발을 함께 쓰면 없거나 여럿이라는 뜻입니다.',
            '선의 색은 속성 패널 스타일의 ‘선 색’에서 고릅니다. 끝 모양도 선과 같은 색으로 그립니다.',
            '끝 모양 크기는 목록에서 고르거나 숫자를 눌러 10에서 500 사이의 정수를 입력하고 `Enter`를 누릅니다. '
                + '‘스타일 복사’(`Ctrl+Shift+C`)로 선의 끝 모양, 크기, 점선, 색과 직선 여부를 복사하고 다른 선을 고른 뒤 '
                + '‘스타일 붙여넣기’(`Ctrl+Shift+V`)를 누르면 같은 스타일이 됩니다.',
            '상자와 선을 함께 고르면, 예를 들어 `Ctrl+A`로 모두 고르면, 속성 패널 아래쪽의 화살표 설정과 스타일 '
                + '붙여넣기는 끝 모양이 있는 화살표에만 적용됩니다. 끝 모양이 없는 선은 그대로입니다.',
            '선 끝은 상자의 칸에 붙습니다. 상자에 마우스를 올리면 외곽에 놓인 칸마다 변 가운데에 × 연결점이 나타납니다. '
                + '연결점에서 선을 끌어 시작하거나 선 끝을 연결점에 놓으면, 상자를 옮겨도 선이 그 점에 고정됩니다. 선 '
                + '끝을 변의 다른 곳에 놓으면 가장 가까운 격자 자리에 고정됩니다. 상자 안쪽에 놓으면 놓은 곳의 바깥 '
                + '칸에 붙고, 위치에 따라 붙는 변이 바뀝니다.',
            '선을 선택하면 선분마다 가운데에 점이 나타납니다. 점을 끌면 선분을 격자 단위로 옮깁니다. 옮긴 선분은 상자를 '
                + '옮겨도 제자리에 있습니다.',
            '선 끝을 같은 상자의 다른 연결점이나 변의 다른 자리에 놓으면 자기 자신으로 돌아오는 선이 됩니다.',
            '선을 두 번 누르거나 선을 고르고 `Enter`를 누르면 선 가운데에 글자를 적습니다. 속성 패널의 ‘선 글자’에서는 '
                + '시작과 끝에도 글자를 적습니다. 글자는 선과 같은 색으로 선 옆에 놓이고 선을 따라 옮겨집니다. 글자를 끌면 '
                + '자리를 옮기고, ‘글자 위치 되돌리기’를 누르면 처음 자리로 돌아갑니다.',
            '빈 곳을 두 번 누르면 텍스트를 추가합니다.',
            '상자나 칸을 두 번 누르거나 `Enter`를 누르면 그 칸의 글자를 고칩니다.',
            '속성 패널의 글자 스타일에서 굵게, 기울임, 밑줄, 글자 색과 가로·세로 정렬, 글자 크기, 행간을 정합니다. '
                + '글자를 고치는 중에 일부 글자를 끌어 고른 뒤 `Ctrl+B` `Ctrl+I` `Ctrl+U`나 속성 패널의 버튼과 색을 '
                + '누르면 고른 글자에만 적용됩니다. 칸을 넘치는 글자는 줄 사이를 좁혀 보여 주고, 한 줄도 들어가지 않는 큰 '
                + '글자는 칸 밖까지 보여 줍니다. 점선 테두리는 칸 스타일에 있습니다.',
            '`Ctrl`을 누른 채 상자를 누르면 링크를 엽니다.',
            '메모는 상자나 선이 무엇인지 짧게 적는 개요와 자세히 설명하는 상세로 나뉩니다. 상자나 선에 마우스를 '
                + '올리면 개요가 보입니다. 메모가 있는 상자에는 메모 아이콘이 붙습니다.',
            '아무것도 고르지 않으면 속성 패널에 파일 전체의 개요와 상세가 나옵니다. 이 메모는 파일에 하나이며 모든 '
                + '페이지가 함께 씁니다.',
            '메모는 쓰는 동안 마크다운 서식을 입혀 보여 주고, ##이나 ** 같은 기호는 커서가 있는 곳에서만 보여 줍니다. '
                + '체크박스를 누르면 원문의 [ ]와 [x]가 바뀝니다. 서식이 입혀진 링크는 누르면 열리고, 기호가 보이는 '
                + '링크는 `Ctrl`을 누른 채 누릅니다.',
            '상세 칸의 아래쪽 테두리를 끌어 높이를, 속성 패널의 왼쪽 가장자리를 끌어 너비를 바꿉니다. 두 번 누르면 원래 '
                + '크기로 돌아갑니다.',
            '위쪽 막대의 아래 패널 버튼을 누르면 캔버스 아래쪽에 패널이 열립니다. 왼쪽의 파일 탐색기는 열린 파일이 있는 '
                + '폴더를 보여 주고, 다이어그램 파일을 두 번 누르면 편집기에서 엽니다. 오른쪽에서는 선택한 상자나 선의 '
                + '메모를, 아무것도 고르지 않았으면 파일의 메모를 넓게 보고 고칩니다. 개요가 왼쪽에, 상세가 오른쪽에 놓입니다. '
                + '탐색기에서 다른 텍스트 파일을 누르면 메모 자리에 그 내용을 읽기 전용으로 보여 주고, \'메모 보기\'와 '
                + '\'파일 보기\' 버튼으로 둘 사이를 오갑니다. 탐색기와 메모 사이의 선을 끌어 탐색기 너비를 바꿉니다.',
            'CSV 파일이 링크된 상자를 고르고 속성 패널의 \'데이터 표 열기\'를 누르면 아래 패널에 그 파일이 표로 '
                + '나옵니다. 칸을 고르고 바로 입력하거나 `Enter`로 고치며, 고친 값은 바로 CSV에 저장됩니다. 다른 표를 가리키는 칸에는 그 행의 이름이 함께 '
                + '보이고, 번호나 이름으로 찾아 고릅니다. 표 안의 `Ctrl+Z`는 그 표만 되돌리고, 행 번호를 '
                + '끌거나 `Alt`+`↑` `↓`를 누르면 행을, 열 이름을 끌면 열을 옮깁니다. 열을 바꾸면 상자의 줄도 함께 '
                + '바뀝니다. 데이터 표는 데스크톱 앱에서만 나옵니다.',
            '`[` `]` `\'`를 누르면 도형 패널, 속성 패널, 아래 패널을 보이거나 숨깁니다.',
            '선을 그릴 때 `Shift`를 누르면 수평·수직으로 맞춥니다.',
            '휠로 확대·축소하고, `Space`나 휠 버튼을 누른 채 끌어 화면을 옮깁니다.',
            '`Ctrl+F`를 누르면 캔버스 오른쪽 위에 찾기 창이 뜹니다. 상자의 글자나 id를 입력하면 모든 페이지에서 찾아 첫 '
                + '결과로 바로 가고, `Enter`와 `Shift+Enter`로 다음·이전 결과로 갑니다. `Esc`로 닫으면 찾은 상자가 '
                + '선택된 채 남습니다.',
            '화면 왼쪽 아래의 탭으로 페이지를 바꾸고, `+`로 페이지를 추가합니다. 탭을 두 번 누르거나 탭을 고른 채 `F2`를 '
                + '누르면 이름을 바꾸고, 마우스 오른쪽 버튼으로 누르면 복제, 삭제, 순서 바꾸기 메뉴가 열립니다. 페이지 '
                + '변경도 실행 취소할 수 있습니다. 내부 링크는 같은 페이지에 상자가 없으면 그 상자가 있는 페이지로 '
                + '이동합니다.',
            '.ttd나 .drawio 파일은 탐색기에서 창에 끌어다 놓아도 열립니다.',
            '파일 메뉴의 ‘열기...’에서 .drawio 파일을 고르면 모든 페이지를 새 문서로 엽니다. UML 클래스의 구획과 표는 '
                + '칸으로 가져옵니다. 기본인 TTC 포함관계 복원은 변을 맞대고 붙은 상자를 한 상자의 칸으로 합치고, 카드 '
                + '본문 위에 따로 그린 도형을 카드에 넣습니다. 가져온 문서는 `Ctrl+S`로 .ttd 파일에 저장합니다.',
            '‘불러오기’를 누르고 다른 .ttd나 .drawio 파일을 고르면 체크한 페이지들을 현재 페이지 뒤에 새 페이지로 '
                + '가져옵니다. 현재 페이지가 비어 있으면 첫 페이지가 그 자리를 차지합니다. 페이지를 하나만 고르면 현재 '
                + '페이지의 화면 가운데에 붙여 넣을 수도 있습니다.',
            '‘내보내기’를 누르고 저장 창의 파일 형식에서 PNG, PDF, SVG 이미지나 모든 페이지를 담은 편집 가능한 draw.io '
                + '사본을 고릅니다. 페이지가 여럿이면 이미지는 저장 창 다음에 현재 페이지와 모든 페이지 중에서 고릅니다. '
                + '모든 페이지의 PDF는 한 문서에 담고, PNG와 SVG는 페이지마다 파일을 만듭니다. 이미지는 사방 20픽셀 '
                + '여백을 두고 흰 배경에 그립니다. draw.io 사본에는 사진, 메모와 링크, 파일 경로가 포함됩니다. 공유하기 전에 '
                + '확인해 주세요.',
            '캔버스에는 용지 경계가 없습니다. draw.io로 내보낼 때 원본 용지 설정이 없으면 페이지마다 그림에 사방 60픽셀 '
                + '여백을 둡니다. 빈 페이지에는 A4 세로 용지를 사용합니다.',
            '위쪽 막대의 ‘경로 복사’를 누르거나 아무것도 고르지 않고 `Ctrl+C`를 누르면 열린 파일의 전체 경로를 '
                + '클립보드에 복사합니다. ‘폴더 열기’를 누르면 파일 탐색기에서 그 파일이 있는 폴더를 열고 파일을 '
                + '선택합니다.',
            '창이 좁으면 위쪽 막대의 메뉴가 가로선 세 개로 된 메뉴 버튼 하나로 접힙니다.',
            '위쪽 막대의 ‘언어’에서 편집기의 언어를 고릅니다. 처음에는 Windows의 표시 언어를 따르고, 다이어그램에 적은 '
                + '글자는 바뀌지 않습니다.',
            '상자나 선을 고르고 `Ctrl+C`를 누른 뒤 에이전트 창에 붙여 넣으면 파일 경로, 페이지와 고른 객체의 이름과 '
                + 'id가 들어갑니다. 편집기 안에서 `Ctrl+V`를 누르면 그대로 도형을 붙여 넣습니다.',
            '한 번 저장한 파일은 고칠 때마다 잠시 뒤 자동으로 저장됩니다. 에이전트 같은 다른 프로그램이 파일을 바꾸면 '
                + '화면에 바로 다시 읽어 옵니다.',
            '파일을 열면 그림이 원점 가까이에서 시작하도록 좌표를 옮기고 저장합니다. 바로 실행 취소하면 연 파일의 '
                + '좌표로 돌아가고, 화면 아래 알림의 ‘다시 맞추기’로 다시 옮길 수 있습니다.',
        ],
    },
};

export type Messages = typeof ko;

import { Fragment, useState } from 'react';
import { joinClassNames } from '../dom';
import { closeHelp, useEditorStore, type HelpTopic } from '../store/editorStore';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';

const HELP_TITLES: Record<HelpTopic, string> = {
    usage: '사용법',
    shortcuts: '단축키',
};

/** Shortcuts by group, each row an action and the keys that do it. */
const SHORTCUT_GROUPS: { title: string; rows: [string, string[]][] }[] = [
    {
        title: '도형과 도구',
        rows: [
            ['상자, 제목 상자, 선 추가', ['1', '2', '3']],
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
            ['글자 고치기', ['Enter', 'F2']],
            ['굵게, 기울임, 밑줄', ['Ctrl+B', 'Ctrl+I', 'Ctrl+U']],
            ['글자 크게, 작게', ['Ctrl+Shift+>', 'Ctrl+Shift+<']],
            ['1픽셀씩 옮기기, 1칸씩 옮기기', ['방향키', 'Shift+방향키']],
            ['칸 선택에서 상자 선택으로, 선택 해제', ['Esc']],
        ],
    },
    {
        title: '마우스',
        rows: [
            ['부모 밖이나 다른 칸으로 옮기기', ['Ctrl+끌기']],
            ['선택한 상자에서 여러 칸 고르기', ['Shift+누르기']],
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
];

export function HelpDialog() {
    const topic = useEditorStore((state) => state.helpTopic);

    if (topic === null)
        return null;

    return (
        <div
            className="dialog-backdrop"
            onPointerDown={(event) => {
                if (event.target === event.currentTarget)
                    closeHelp();
            }}
        >
            <section
                className={joinClassNames('dialog', topic === 'shortcuts' && 'shortcuts-dialog')}
                role="dialog"
                aria-modal="true"
                aria-labelledby="help-dialog-title"
            >
                <div className="panel-header">
                    <h2 id="help-dialog-title">{HELP_TITLES[topic]}</h2>
                    <IconButton label="닫기 (Esc)" onClick={closeHelp}>
                        <CloseIcon size={16} />
                    </IconButton>
                </div>
                {topic === 'usage' ? <div className="dialog-body"><Usage /></div> : <Shortcuts />}
            </section>
        </div>
    );
}

function Usage() {
    return (
        <ul className="help-list">
            <li>
                위쪽 막대의 도형 패널 버튼으로 왼쪽 도형 패널을 열고, 도형을 끌어 놓거나 눌러서 추가합니다.
                캔버스에서 <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>을 누르면 마우스 위치에 상자, 제목 상자, 선을
                추가하고, <kbd>T</kbd>를 누르면 마우스 위치에 텍스트를 만들어 바로 입력합니다. 상자는 <kbd>B</kbd>로도
                추가합니다.
            </li>
            <li>상자를 다른 상자 안에 놓으면 그 안으로 들어갑니다.</li>
            <li>
                안에 든 상자는 자기가 놓인 칸에 속합니다. 상자를 옮기면 칸 경계선과 부모 상자가 1칸 여백을 두고 함께
                밀려납니다.
            </li>
            <li>
                <kbd>Ctrl</kbd>을 누른 채 옮기면 상자를 부모 밖으로 꺼내거나 다른 칸으로 옮길 수 있습니다.
            </li>
            <li><kbd>Alt</kbd>를 누른 채 끌면 사본을 옮기고 원래 상자와 선은 제자리에 남습니다.</li>
            <li><kbd>Shift</kbd>를 누른 채 끌면 더 많이 움직인 쪽에 맞춰 가로나 세로로만 옮깁니다.</li>
            <li>
                <kbd>Ctrl+V</kbd>는 마우스 커서 위치가 왼쪽 위가 되도록 복사한 도형을 붙여 넣습니다. 커서가 상자
                안에 있으면 그 칸에 넣고 칸이 도형에 맞춰 커집니다. 커서를 옮기지 않고 다시 누르면 조금씩 비켜 붙여
                넣고, 커서가 캔버스 밖에 있으면 화면 가운데에 붙여 넣습니다.
            </li>
            <li>
                선택한 상자의 조절점을 끌면 크기가 바뀝니다. 칸 경계선은 제자리에 있어 끌린 변에 닿은 칸만 바뀝니다.
                <kbd>Alt</kbd>를 누르면 반대쪽 변도 반대로 움직여 가운데가 유지됩니다. <kbd>Shift</kbd>를 누르면
                모든 칸이 비율대로 바뀌고 안에 든 상자도 칸을 따라 옮겨지며, 제목 칸과 이름 칸은 높이를 유지합니다.
                줄일 때 가장 작은 크기에 닿은 칸은 그대로 두고 나머지 칸이 계속 줄어듭니다.
            </li>
            <li>
                상자를 여러 개 고르고 그중 한 상자의 조절점을 끌면, 고른 상자의 같은 변이 모두 같은 양만큼 움직입니다.
            </li>
            <li>
                칸을 마우스 오른쪽 버튼으로 누르면 그 칸의 위, 아래, 왼쪽, 오른쪽에 칸을 추가하는 메뉴가 열립니다. 칸이
                여럿인 상자에서는 위와 아래에 행이, 왼쪽과 오른쪽에 열이 통째로 들어갑니다. 추가한 칸이 선택되므로
                <kbd>Enter</kbd>를 누르면 바로 글자를 적을 수 있습니다.
            </li>
            <li>
                속성 패널의 칸 메뉴에서 열이나 행을 추가합니다. 상자의 외곽선은 그대로 두고 칸을 나누며, 새 칸은
                고른 몫을 받고 다른 칸은 비율대로 줄어듭니다. 고르게 나누어떨어지지 않으면 상자가 몇 픽셀 늘어납니다.
                제목 칸과 이름 칸은 높이를 유지합니다. 새 열은 옆 칸의 배경색을 따르고, 새 행은 배경이 투명합니다.
                경계선을 끌면 칸 크기가 바뀝니다. 이웃 칸이 가장 작은 크기나 안에 든 상자에 닿은 뒤에도 더 끌면 경계선
                너머의 행이나 열이 통째로 밀려나고 상자가 커집니다.
            </li>
            <li>
                선택한 상자에서 칸을 누르면 칸을 고르고, <kbd>Shift</kbd>를 누른 채 누르면 여러 칸을 고릅니다.
                속성 패널에서 고른 칸을 합치거나 나누고, 열이나 행을 지웁니다. 글자 서식, 배경색과 점선 테두리는 고른
                칸에만 적용되고, <kbd>Delete</kbd>는 고른 칸의 글자를 지웁니다. 행이나 열 전체를 고르고
                <kbd>Delete</kbd>를 누르면 그 행이나 열을 지웁니다. 그 칸 안의 상자와 이어진 선도 함께 지워집니다.
                점선 칸과 실선 칸 사이의 선은 실선으로 그립니다.
                제목 상자는 제목 칸 아래에 내용 칸이 있는 상자입니다.
            </li>
            <li>
                같은 칸 안에서 너비가 같게 위아래로, 또는 높이가 같게 좌우로 맞닿은 두 상자를 고르면 속성 패널의
                ‘상자 합치기’로 한 상자로 합칩니다. 메모는 먼저 고른 상자의 것을 남기고, 두 상자를 함께 골랐는데
                둘 다 메모가 있으면 남길 메모를 묻습니다.
            </li>
            <li>
                행이나 열 전체를 고르고 속성 패널의 ‘칸 분리하기’를 누르면 고른 칸이 같은 자리의 새 상자로 떨어져
                나옵니다. 안에 든 상자와 선 끝은 칸을 따라가고, 메모는 원래 상자에 남습니다.
            </li>
            <li>상자에 마우스를 올리면 나타나는 점을 끌어 화살표를 연결합니다.</li>
            <li>
                선을 고르고 속성 패널의 ‘기본 스타일로 설정’을 누르면 새로 그리는 화살표가 그 선의 끝 모양, 크기,
                점선과 색을 따릅니다.
            </li>
            <li>선의 색은 속성 패널 스타일의 ‘선 색’에서 고릅니다. 끝 모양도 선과 같은 색으로 그립니다.</li>
            <li>
                끝 모양 크기는 목록에서 고르거나 숫자를 눌러 10에서 500 사이의 정수를 입력하고 <kbd>Enter</kbd>를
                누릅니다. ‘스타일 복사’(<kbd>Ctrl+Shift+C</kbd>)로 선의 끝 모양, 크기, 점선과 색을 복사하고 다른
                선을 고른 뒤 ‘스타일 붙여넣기’(<kbd>Ctrl+Shift+V</kbd>)를 누르면 같은 스타일이 됩니다.
            </li>
            <li>
                상자와 선을 함께 고르면, 예를 들어 <kbd>Ctrl+A</kbd>로 모두 고르면, 속성 패널 아래쪽의 화살표 설정과
                스타일 붙여넣기는 끝 모양이 있는 화살표에만 적용됩니다. 끝 모양이 없는 선은 그대로입니다.
            </li>
            <li>
                선 끝은 상자의 칸에 붙습니다. 상자에 마우스를 올리면 외곽에 놓인 칸마다 변 가운데에 × 연결점이
                나타납니다. 연결점에서 선을 끌어 시작하거나 선 끝을 연결점에 놓으면, 상자를 옮겨도 선이 그 점에
                고정됩니다. 상자 안쪽에 놓으면 놓은 곳의 바깥 칸에 붙고, 위치에 따라 붙는 변이 바뀝니다.
            </li>
            <li>
                선을 선택하면 선분마다 가운데에 점이 나타납니다. 점을 끌면 선분을 격자 단위로 옮깁니다. 옮긴 선분은
                상자를 옮겨도 제자리에 있습니다.
            </li>
            <li>빈 곳을 두 번 누르면 텍스트를 추가합니다.</li>
            <li>상자나 칸을 두 번 누르거나 <kbd>Enter</kbd>를 누르면 그 칸의 글자를 고칩니다.</li>
            <li>
                속성 패널의 글자 스타일에서 굵게, 기울임, 밑줄, 글자 색과 가로·세로 정렬, 글자 크기, 행간을 정합니다. 글자를
                고치는 중에 일부 글자를 끌어 고른 뒤 <kbd>Ctrl+B</kbd> <kbd>Ctrl+I</kbd> <kbd>Ctrl+U</kbd>나 속성
                패널의 버튼과 색을 누르면 고른 글자에만 적용됩니다. 칸을 넘치는 글자는 줄 사이를 좁혀 보여 주고,
                한 줄도 들어가지 않는 큰 글자는 칸 밖까지 보여 줍니다.
                점선 테두리는 칸 스타일에 있습니다.
            </li>
            <li><kbd>Ctrl</kbd>을 누른 채 상자를 누르면 링크를 엽니다.</li>
            <li>
                메모는 상자가 무엇인지 짧게 적는 개요와 자세히 설명하는 상세로 나뉩니다. 상자에 마우스를 올리면 개요가
                보입니다.
            </li>
            <li>
                메모는 쓰는 동안 마크다운 서식을 입혀 보여 주고, ##이나 ** 같은 기호는 커서가 있는 곳에서만
                보여 줍니다. 체크박스를 누르면 원문의 [ ]와 [x]가 바뀝니다. 서식이 입혀진 링크는 누르면 열리고, 기호가
                보이는 링크는 <kbd>Ctrl</kbd>을 누른 채 누릅니다.
            </li>
            <li>
                상세 칸의 아래쪽 테두리를 끌어 높이를, 속성 패널의 왼쪽 가장자리를 끌어 너비를 바꿉니다. 두 번 누르면
                원래 크기로 돌아갑니다.
            </li>
            <li>
                위쪽 막대의 아래 패널 버튼을 누르면 캔버스 아래쪽에 패널이 열립니다. 왼쪽의 파일 탐색기는 열린 파일이
                있는 폴더를 보여 주고, 다이어그램 파일을 두 번 누르면 편집기에서 엽니다. 오른쪽에서는 선택한 상자의
                메모를 넓게 보고 고칩니다. 개요가 왼쪽에, 상세가 오른쪽에 놓입니다. 탐색기에서 다른 텍스트 파일을 누르면 메모 자리에 그 내용을 읽기 전용으로
                보여 주고, '메모 보기'와 '파일 보기' 버튼으로 둘 사이를 오갑니다. 탐색기와 메모 사이의 선을 끌어
                탐색기 너비를 바꿉니다.
            </li>
            <li>
                <kbd>[</kbd> <kbd>]</kbd> <kbd>&apos;</kbd>를 누르면 도형 패널, 속성 패널, 아래 패널을 보이거나
                숨깁니다.
            </li>
            <li>선을 그릴 때 <kbd>Shift</kbd>를 누르면 수평·수직으로 맞춥니다.</li>
            <li>휠로 확대·축소하고, <kbd>Space</kbd>나 휠 버튼을 누른 채 끌어 화면을 옮깁니다.</li>
            <li>
                <kbd>Ctrl+F</kbd>를 누르면 캔버스 오른쪽 위에 찾기 창이 뜹니다. 상자의 글자나 id를 입력하면 모든 페이지에서
                찾아 첫 결과로 바로 가고, <kbd>Enter</kbd>와 <kbd>Shift+Enter</kbd>로 다음·이전 결과로 갑니다.
                <kbd>Esc</kbd>로 닫으면 찾은 상자가 선택된 채 남습니다.
            </li>
            <li>
                화면 왼쪽 아래의 탭으로 페이지를 바꾸고, <kbd>+</kbd>로 페이지를 추가합니다. 탭을 두 번 누르거나
                탭을 고른 채 <kbd>F2</kbd>를 누르면 이름을 바꾸고, 마우스 오른쪽 버튼으로 누르면 복제, 삭제, 순서
                바꾸기 메뉴가 열립니다. 페이지 변경도 실행 취소할 수 있습니다. 내부 링크는 같은 페이지에 상자가 없으면 그 상자가 있는 페이지로 이동합니다.
            </li>
            <li>
                .ttd나 .drawio 파일은 탐색기에서 창에 끌어다 놓아도 열립니다.
            </li>
            <li>
                파일 메뉴의 ‘열기...’에서 .drawio 파일을 고르면 모든 페이지를 새 문서로 엽니다. UML 클래스의 구획과
                표는 칸으로 가져옵니다. 기본인 TTC 포함관계 복원은 변을 맞대고 붙은 상자를 한 상자의 칸으로 합치고,
                카드 본문 위에 따로 그린 도형을 카드에 넣습니다. 가져온 문서는 <kbd>Ctrl+S</kbd>로 .ttd 파일에
                저장합니다.
            </li>
            <li>
                ‘불러오기’를 누르고 다른 .ttd나 .drawio 파일을 고르면 체크한 페이지들을 현재 페이지 뒤에 새 페이지로
                가져옵니다. 현재 페이지가 비어 있으면 첫 페이지가 그 자리를 차지합니다. 페이지를 하나만 고르면 현재
                페이지의 화면 가운데에 붙여 넣을 수도 있습니다.
            </li>
            <li>
                ‘내보내기’를 누르고 저장 창의 파일 형식에서 PNG, PDF, SVG 이미지나 모든 페이지를 담은 편집 가능한
                draw.io 사본을 고릅니다. 페이지가 여럿이면 이미지는 저장 창 다음에 현재 페이지와 모든 페이지 중에서
                고릅니다. 모든 페이지의 PDF는 한
                문서에 담고, PNG와 SVG는 페이지마다 파일을 만듭니다. 이미지는 사방 20픽셀 여백을 두고 흰 배경에
                그립니다. draw.io 사본에는 메모와 링크, 파일 경로가 포함됩니다. 공유하기 전에 확인해 주세요.
            </li>
            <li>
                캔버스에는 용지 경계가 없습니다. draw.io로 내보낼 때 원본 용지 설정이 없으면 페이지마다 그림에 사방
                60픽셀 여백을 둡니다. 빈 페이지에는 A4 세로 용지를 사용합니다.
            </li>
            <li>
                위쪽 막대의 ‘경로 복사’를 누르거나 아무것도 고르지 않고 <kbd>Ctrl+C</kbd>를 누르면 열린 파일의 전체
                경로를 클립보드에 복사합니다. ‘폴더 열기’를 누르면 파일 탐색기에서 그 파일이 있는 폴더를 열고 파일을
                선택합니다.
            </li>
            <li>창이 좁으면 위쪽 막대의 메뉴가 가로선 세 개로 된 메뉴 버튼 하나로 접힙니다.</li>
            <li>
                상자나 선을 고르고 <kbd>Ctrl+C</kbd>를 누른 뒤 에이전트 창에 붙여 넣으면 파일 경로, 페이지와 고른
                객체의 이름과 id가 들어갑니다. 편집기 안에서 <kbd>Ctrl+V</kbd>를 누르면 그대로 도형을 붙여 넣습니다.
            </li>
            <li>
                한 번 저장한 파일은 고칠 때마다 잠시 뒤 자동으로 저장됩니다. 에이전트 같은 다른 프로그램이 파일을
                바꾸면 화면에 바로 다시 읽어 옵니다.
            </li>
            <li>
                파일을 열면 그림이 원점 가까이에서 시작하도록 좌표를 옮기고 저장합니다. 바로 실행 취소하면 연 파일의
                좌표로 돌아가고, 화면 아래 알림의 ‘다시 맞추기’로 다시 옮길 수 있습니다.
            </li>
        </ul>
    );
}

/** Text of a shortcut that a search looks through, without case or spaces. */
function normalize(text: string): string {
    return text.toLowerCase().replace(/\s+/g, '');
}

/** Groups with the rows that hold every word of the query in their group, action or keys. */
function findShortcuts(query: string): typeof SHORTCUT_GROUPS {
    const words = query.split(/\s+/).filter(Boolean).map(normalize);

    return SHORTCUT_GROUPS
        .map(({ title, rows }) => ({
            title,
            rows: rows.filter(([action, keys]) => {
                const text = normalize([title, action, ...keys].join(' '));
                return words.every((word) => text.includes(word));
            }),
        }))
        .filter(({ rows }) => rows.length > 0);
}

function Shortcuts() {
    const [query, setQuery] = useState('');
    const groups = findShortcuts(query);

    return (
        <>
            <div className="shortcut-search">
                <input
                    type="search"
                    className="text-input"
                    aria-label="단축키 검색"
                    placeholder="기능이나 키로 찾기 (예: 복사, Ctrl+D)"
                    value={query}
                    autoFocus
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                        // Esc first clears the search, and closes the dialog once the search is empty.
                        if (event.key === 'Escape' && query !== '') {
                            event.preventDefault();
                            event.stopPropagation();
                            setQuery('');
                        }
                    }}
                />
            </div>
            <div className="dialog-body shortcut-groups">
                {groups.length === 0 && <p className="empty-state">‘{query.trim()}’에 맞는 단축키가 없습니다.</p>}
                {groups.map(({ title, rows }) => (
                    <section key={title} className="panel-section">
                        <h3 className="panel-section-title">{title}</h3>
                        <table className="shortcut-table">
                            <tbody>
                                {rows.map(([action, keys]) => (
                                    <tr key={action}>
                                        <td>{action}</td>
                                        <td>
                                            {keys.map((key, index) => (
                                                <Fragment key={key}>
                                                    {index > 0 && ' '}
                                                    <kbd>{key}</kbd>
                                                </Fragment>
                                            ))}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                ))}
            </div>
        </>
    );
}

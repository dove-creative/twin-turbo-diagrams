import { app } from 'electron';
import { resolveLanguage, type Language } from '../shared/language';

// Text that the main process shows: file dialogs, the question about unsaved changes, errors and the Jump List. It
// follows the language that the editor window tells, and the system's languages until it does.

const ko = {
    diagrams: '다이어그램',
    imageFormats: {
        png: 'PNG 이미지',
        pdf: 'PDF 문서',
        svg: 'SVG 이미지',
    },
    importTitle: '불러오기',
    exportTitle: '내보내기',
    saveForPictureTitle: '사진을 넣기 전에 문서 저장',
    onlyDiagramFiles: (first: string, second: string) => `${first} 또는 ${second} 파일만 열 수 있습니다.`,
    chooseDiagramFile: (first: string, second: string) => `${first} 또는 ${second} 파일을 선택해 주세요.`,
    chooseFile: (extension: string) => `${extension} 파일을 선택해 주세요.`,
    invalidExportFormat: '내보낼 형식이 올바르지 않습니다.',
    missingExportExtension: (extensions: string) => `파일 이름에 ${extensions} 중 하나의 확장자를 붙여 주세요.`,
    chooseExportFileAgain: '내보낼 파일을 다시 골라 주세요.',
    invalidExportContent: '내보낼 내용이 올바르지 않습니다.',
    defaultPageName: (number: number) => `페이지 ${number}`,
    invalidFilePath: '파일 경로가 올바르지 않습니다.',
    invalidFolderPath: '폴더 경로가 올바르지 않습니다.',
    invalidPicture: '사진 정보가 올바르지 않습니다.',
    notRecentFile: '최근 파일 목록에 없는 항목입니다. 파일 메뉴에서 다시 열어 주세요.',
    missingRecentFile: (path: string) => `파일을 찾을 수 없어 최근 파일 목록에서 지웠습니다.\n${path}`,
    droppedItemNotFile: '끌어다 놓은 항목은 디스크의 파일이 아닙니다.',
    missingFileExtension: (extension: string) => `파일 이름에 ${extension} 확장자를 붙여 주세요.`,
    unsavedChanges: {
        save: '저장',
        overwrite: '내 변경으로 덮어쓰기',
        discard: '저장하지 않음',
        cancel: '취소',
        message: '저장하지 않은 변경 사항이 있습니다.',
        conflictMessage: '다른 프로그램이 파일을 바꿨고, 저장하지 않은 변경 사항이 있습니다.',
        tableMessage: (names: string) => `데이터 표에 저장하지 못한 변경 사항이 있습니다.\n${names}`,
        tableConflictMessage: (names: string) => (
            `다른 프로그램이 파일을 바꿨고, 데이터 표에 저장하지 않은 변경 사항이 있습니다.\n${names}`
        ),
        detail: '저장하지 않으면 마지막으로 저장한 뒤의 변경 사항이 사라집니다.',
    },
    emptyLink: '링크가 비어 있습니다.',
    unsupportedLink: '지원하지 않는 링크 형식입니다.',
    blockedProgram: '실행 파일은 편집기에서 열 수 없습니다.',
    unknownSvgSize: 'SVG 이미지의 크기를 알 수 없습니다.',
    recentFiles: '최근 파일',
};

type MainMessages = typeof ko;

const en: MainMessages = {
    diagrams: 'Diagrams',
    imageFormats: {
        png: 'PNG image',
        pdf: 'PDF document',
        svg: 'SVG image',
    },
    importTitle: 'Import',
    exportTitle: 'Export',
    saveForPictureTitle: 'Save the Document Before Adding Pictures',
    onlyDiagramFiles: (first, second) => `Only ${first} and ${second} files can be opened.`,
    chooseDiagramFile: (first, second) => `Please choose a ${first} or ${second} file.`,
    chooseFile: (extension) => `Please choose a ${extension} file.`,
    invalidExportFormat: 'The export format is not valid.',
    missingExportExtension: (extensions) => `Please end the file name with one of ${extensions}.`,
    chooseExportFileAgain: 'Please choose the file to export to again.',
    invalidExportContent: 'The content to export is not valid.',
    defaultPageName: (number) => `Page ${number}`,
    invalidFilePath: 'The file path is not valid.',
    invalidFolderPath: 'The folder path is not valid.',
    invalidPicture: 'The picture is not valid.',
    notRecentFile: 'The item is not in the list of recent files. Please open it again from the File menu.',
    missingRecentFile: (path) => `Could not find the file, so it was removed from the recent files.\n${path}`,
    droppedItemNotFile: 'The dropped item is not a file on the disk.',
    missingFileExtension: (extension) => `Please end the file name with ${extension}.`,
    unsavedChanges: {
        save: 'Save',
        overwrite: 'Overwrite with My Changes',
        discard: "Don't Save",
        cancel: 'Cancel',
        message: 'There are unsaved changes.',
        conflictMessage: 'Another program changed the file, and there are unsaved changes.',
        tableMessage: (names) => `Data tables have changes that could not be saved.\n${names}`,
        tableConflictMessage: (names) => (
            `Another program changed the file, and data tables have unsaved changes.\n${names}`
        ),
        detail: 'Without saving, the changes since the last save are lost.',
    },
    emptyLink: 'The link is empty.',
    unsupportedLink: 'This kind of link is not supported.',
    blockedProgram: 'Executable files cannot be opened from the editor.',
    unknownSvgSize: 'Could not tell the size of the SVG image.',
    recentFiles: 'Recent Files',
};

const MESSAGES: Record<Language, MainMessages> = { ko, en };

let currentLanguage: Language | null = null;

/** Text in the language of the editor. Before the window tells it, the system's languages choose one. */
export function getMessages(): MainMessages {
    currentLanguage ??= resolveLanguage('system', app.getPreferredSystemLanguages());
    return MESSAGES[currentLanguage];
}

/** Takes the language of the editor. Returns whether it changed. */
export function setLanguage(language: Language): boolean {
    if (language === currentLanguage)
        return false;

    currentLanguage = language;
    return true;
}

import { getLanguage } from 'obsidian';
import { resolveLanguage, type Language } from '../shared/language';

// Text that the plugin shows outside the editor, in the language of Obsidian.

const ko = {
    newDiagram: '새 다이어그램 만들기',
    newDiagramHere: '새 다이어그램',
    untitled: '제목 없는 다이어그램',
    cannotCreate: '다이어그램을 만들 수 없습니다.',
    cannotOpen: '이 파일을 다이어그램으로 열 수 없습니다. 파일을 고치면 다시 엽니다.',
    cannotSave: (name: string) => `${name}의 마지막 변경 사항을 저장하지 못했습니다.`,
    conflictCopy: (name: string) => `${name} (충돌 사본)`,
    conflictSaved: (name: string, copy: string) => `다른 프로그램이 ${name} 파일을 바꿔서, 이 탭의 변경 사항을 ${copy} 파일로 `
        + '따로 저장했습니다.',
};

type PluginMessages = typeof ko;

const en: PluginMessages = {
    newDiagram: 'Create new diagram',
    newDiagramHere: 'New diagram',
    untitled: 'Untitled Diagram',
    cannotCreate: 'Could not create the diagram.',
    cannotOpen: 'This file cannot be opened as a diagram. It opens again once the file is fixed.',
    cannotSave: (name) => `Could not save the last changes to ${name}.`,
    conflictCopy: (name) => `${name} (conflict copy)`,
    conflictSaved: (name, copy) => `Another program changed ${name}, so the changes of this tab were saved separately `
        + `to ${copy}.`,
};

const MESSAGES: Record<Language, PluginMessages> = { ko, en };

/** Language of Obsidian, or English when the editor does not have it. */
export function getAppLanguage(): Language {
    return resolveLanguage('system', [getLanguage()]);
}

export function getPluginMessages(): PluginMessages {
    return MESSAGES[getAppLanguage()];
}

import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import { IpcChannel, type DesktopApi, type NewPicture, type OpenedFile } from '../shared/desktopApi';

function listen<T extends unknown[]>(channel: string, listener: (...args: T) => void): () => void {
    const handler = (_event: IpcRendererEvent, ...args: unknown[]): void => listener(...(args as T));
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
}

const desktopApi: DesktopApi = {
    isEmbedded: false,
    openFile: (source) => ipcRenderer.invoke(IpcChannel.OpenFile, source),
    // A file that did not come from the disk, such as one made in the page, has no path.
    openDroppedFile: (file) => ipcRenderer.invoke(IpcChannel.OpenDroppedFile, webUtils.getPathForFile(file)),
    chooseImportFile: () => ipcRenderer.invoke(IpcChannel.ChooseImportFile),
    chooseExportFile: (suggestedPath, format) => ipcRenderer.invoke(IpcChannel.ChooseExportFile, suggestedPath, format),
    exportFile: (request) => ipcRenderer.invoke(IpcChannel.ExportFile, request),
    confirmOpened: (path) => ipcRenderer.send(IpcChannel.ConfirmOpened, path),
    getRecentFiles: () => ipcRenderer.invoke(IpcChannel.GetRecentFiles),
    removeRecentFile: (id) => ipcRenderer.invoke(IpcChannel.RemoveRecentFile, id),
    chooseSaveFile: (suggestedPath, isForPicture) => {
        return ipcRenderer.invoke(IpcChannel.ChooseSaveFile, suggestedPath, isForPicture);
    },
    saveFile: (request) => ipcRenderer.invoke(IpcChannel.SaveFile, request),
    addPicture: (file, name, content, documentPath) => {
        const picture: NewPicture = { name, content, sourcePath: webUtils.getPathForFile(file) };
        return ipcRenderer.invoke(IpcChannel.AddPicture, picture, documentPath);
    },
    copyPictures: (paths, fromDocument, toDocument) => {
        return ipcRenderer.invoke(IpcChannel.CopyPictures, paths, fromDocument, toDocument);
    },
    readPicture: (path, documentPath, knownVersion) => {
        return ipcRenderer.invoke(IpcChannel.ReadPicture, path, documentPath, knownVersion);
    },
    clearClipboardPicture: () => ipcRenderer.send(IpcChannel.ClearClipboardPicture),
    closeFile: () => ipcRenderer.send(IpcChannel.CloseFile),
    acceptFileChange: (content) => ipcRenderer.send(IpcChannel.AcceptFileChange, content),
    onFileChanged: (listener) => listen<[OpenedFile]>(IpcChannel.FileChanged, listener),
    askUnsavedChanges: (isConflict, tableNames) => {
        return ipcRenderer.invoke(IpcChannel.AskUnsavedChanges, isConflict, tableNames);
    },
    onCloseRequested: (listener) => listen<[]>(IpcChannel.CloseRequested, listener),
    closeWindow: () => ipcRenderer.send(IpcChannel.CloseWindow),
    showError: (message) => ipcRenderer.invoke(IpcChannel.ShowError, message),
    listFolder: (path) => ipcRenderer.invoke(IpcChannel.ListFolder, path),
    readTextFile: (path) => ipcRenderer.invoke(IpcChannel.ReadTextFile, path),
    watchTextFile: (path) => ipcRenderer.send(IpcChannel.WatchTextFile, path),
    onTextFileChanged: (listener) => listen<[string]>(IpcChannel.TextFileChanged, listener),
    readTable: (link, documentPath) => ipcRenderer.invoke(IpcChannel.ReadTable, link, documentPath),
    saveTable: (request) => ipcRenderer.invoke(IpcChannel.SaveTable, request),
    closeTables: () => ipcRenderer.send(IpcChannel.CloseTables),
    onTableChanged: (listener) => listen<[string]>(IpcChannel.TableChanged, listener),
    openLink: (link, documentPath) => ipcRenderer.invoke(IpcChannel.OpenLink, link, documentPath),
    writeClipboardText: (text) => ipcRenderer.send(IpcChannel.WriteClipboardText, text),
    showInFolder: (path) => ipcRenderer.send(IpcChannel.ShowInFolder, path),
    setDirty: (isDirty) => ipcRenderer.send(IpcChannel.SetDirty, isDirty),
    setLanguage: (language) => ipcRenderer.send(IpcChannel.SetLanguage, language),
};

contextBridge.exposeInMainWorld('desktopApi', desktopApi);

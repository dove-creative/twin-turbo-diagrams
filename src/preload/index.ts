import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IpcChannel, type DesktopApi, type OpenedFile } from '../shared/desktopApi';

function listen<T extends unknown[]>(channel: string, listener: (...args: T) => void): () => void {
    const handler = (_event: IpcRendererEvent, ...args: unknown[]): void => listener(...(args as T));
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
}

const desktopApi: DesktopApi = {
    openFile: (recentId) => ipcRenderer.invoke(IpcChannel.OpenFile, recentId),
    confirmOpened: (path) => ipcRenderer.send(IpcChannel.ConfirmOpened, path),
    takeLaunchFile: () => ipcRenderer.invoke(IpcChannel.TakeLaunchFile),
    getRecentFiles: () => ipcRenderer.invoke(IpcChannel.GetRecentFiles),
    removeRecentFile: (id) => ipcRenderer.invoke(IpcChannel.RemoveRecentFile, id),
    saveFile: (request) => ipcRenderer.invoke(IpcChannel.SaveFile, request),
    closeFile: () => ipcRenderer.send(IpcChannel.CloseFile),
    acceptFileChange: (content) => ipcRenderer.send(IpcChannel.AcceptFileChange, content),
    onFileChanged: (listener) => listen<[OpenedFile]>(IpcChannel.FileChanged, listener),
    askUnsavedChanges: (isConflict) => ipcRenderer.invoke(IpcChannel.AskUnsavedChanges, isConflict),
    onCloseRequested: (listener) => listen<[]>(IpcChannel.CloseRequested, listener),
    closeWindow: () => ipcRenderer.send(IpcChannel.CloseWindow),
    showError: (message) => ipcRenderer.invoke(IpcChannel.ShowError, message),
    openLink: (link, documentPath) => ipcRenderer.invoke(IpcChannel.OpenLink, link, documentPath),
    setDirty: (isDirty) => ipcRenderer.send(IpcChannel.SetDirty, isDirty),
};

contextBridge.exposeInMainWorld('desktopApi', desktopApi);

import { contextBridge, ipcRenderer } from 'electron';
import { IpcChannel, type DesktopApi } from '../shared/desktopApi';

const desktopApi: DesktopApi = {
    openFile: () => ipcRenderer.invoke(IpcChannel.OpenFile),
    saveFile: (request) => ipcRenderer.invoke(IpcChannel.SaveFile, request),
    confirmDiscard: () => ipcRenderer.invoke(IpcChannel.ConfirmDiscard),
    showError: (message) => ipcRenderer.invoke(IpcChannel.ShowError, message),
    openLink: (link, documentPath) => ipcRenderer.invoke(IpcChannel.OpenLink, link, documentPath),
    setDirty: (isDirty) => ipcRenderer.send(IpcChannel.SetDirty, isDirty),
};

contextBridge.exposeInMainWorld('desktopApi', desktopApi);

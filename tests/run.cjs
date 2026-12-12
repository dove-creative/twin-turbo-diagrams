// Use the same XML, HTML and compression implementations as the editor.
const { app, BrowserWindow } = require('electron');
const { resolve } = require('node:path');

app.setPath('userData', resolve('dist/tests/profile'));
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
    const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
    window.webContents.on('console-message', (event) => console.log(event.message));
    await window.loadFile(resolve('dist/tests/index.html'));
    const result = await window.webContents.executeJavaScript('window.testResult');
    app.exit(result === true ? 0 : 1);
}).catch((error) => {
    console.error(error);
    app.exit(1);
});

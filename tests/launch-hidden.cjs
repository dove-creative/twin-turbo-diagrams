// Starts the built editor for automated checks without showing it on the screen. Windows open far off the screen,
// without taking focus or a taskbar button, and keep painting and running timers so that a script can drive them
// through the remote debugging port.
const { app } = require('electron');
const { resolve } = require('node:path');

/** Screen coordinate of the windows' top left corner, beyond any monitor. */
const OFF_SCREEN = -30000;

// Chromium stops painting a window that it finds covered or off the screen, and slows down its timers and input.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

// Recent files and other settings go to a profile of their own unless the command line names one.
if (!app.commandLine.hasSwitch('user-data-dir'))
    app.setPath('userData', resolve(__dirname, '../dist/tests/app-profile'));

app.on('browser-window-created', (_event, window) => {
    window.setSkipTaskbar(true);
    window.setPosition(OFF_SCREEN, OFF_SCREEN);
    window.show = () => window.showInactive();
    window.focus = () => undefined;
});

require(resolve(__dirname, '../out/main/index.js'));

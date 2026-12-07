// Ana pencere köprüsü → window.ctApp (KONTRAT §5a)
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ctApp', {
  isApp: true,
  platform: process.platform,
  publishState: (state) => {
    try { ipcRenderer.send('ct:state', JSON.parse(JSON.stringify(state))); } catch (err) {}
  },
  onCommand: (fn) => {
    if (typeof fn !== 'function') return () => {};
    const handler = (_event, cmd) => { try { fn(cmd); } catch (err) { console.warn(err); } };
    ipcRenderer.on('ct:command', handler);
    return () => ipcRenderer.removeListener('ct:command', handler);
  },
  setWidgetVisible: (visible) => ipcRenderer.send('ct:widget-visible', !!visible)
});

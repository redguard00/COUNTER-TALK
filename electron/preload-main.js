// Ana pencere köprüsü → window.ctApp (KONTRAT §5a)
'use strict';

const { contextBridge, ipcRenderer, webFrame } = require('electron');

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
  // Yazı boyutu: sayfa yakınlaştırma (tarayıcıdaki Ctrl +/− gibi; düzen bozulmaz). 0.8–1.5
  setZoom: (factor) => {
    const f = Number(factor);
    if (f >= 0.8 && f <= 1.5) webFrame.setZoomFactor(f);
  },
  setWidgetVisible: (visible) => ipcRenderer.send('ct:widget-visible', !!visible),
  // Windows'un sohbet sırasında diğer sesleri kısması: 'get' | 'fix' | 'undo' | 'open' → Promise<{ supported, value, error? }>
  ducking: (action) => ipcRenderer.invoke('ct:ducking', String(action)),
  // "W" düğmesi: ana pencere gizlenir, sadece widget kalır.
  enterWidgetMode: () => ipcRenderer.send('ct:widget-mode'),
  // Çerçevesiz pencerenin kendi düğmeleri: 'minimize' | 'toggleMaximize' | 'close'
  windowControl: (action) => ipcRenderer.send('ct:win', String(action)),
  onWindowState: (fn) => {
    if (typeof fn !== 'function') return () => {};
    const handler = (_event, state) => { try { fn(state); } catch (err) { console.warn(err); } };
    ipcRenderer.on('ct:win-state', handler);
    ipcRenderer.send('ct:win', 'getState');
    return () => ipcRenderer.removeListener('ct:win-state', handler);
  }
});

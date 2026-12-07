// Widget köprüsü → window.ctWidget (KONTRAT §5b)
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ctWidget', {
  onState: (fn) => {
    if (typeof fn !== 'function') return () => {};
    const handler = (_event, state) => { try { fn(state); } catch (err) { console.warn(err); } };
    ipcRenderer.on('ct:state', handler);
    return () => ipcRenderer.removeListener('ct:state', handler);
  },
  command: (cmd) => {
    if (!cmd || typeof cmd !== 'object') return;
    ipcRenderer.send('ct:command', { type: String(cmd.type || ''), peerId: cmd.peerId ? String(cmd.peerId) : undefined });
  },
  setExpanded: (expanded) => ipcRenderer.send('ct:widget-expand', !!expanded),
  showMain: () => ipcRenderer.send('ct:show-main'),
  hide: () => ipcRenderer.send('ct:widget-hide')
});

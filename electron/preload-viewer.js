// İzleme penceresi köprüsü → window.ctViewerPin(bool) (KONTRAT §6c)
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ctViewerPin', (on) => ipcRenderer.send('ct:viewer-pin', !!on));

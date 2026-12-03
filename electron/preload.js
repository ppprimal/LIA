'use strict'

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('lia', {
  getInfo: () => ipcRenderer.invoke('lia:get-info')
})

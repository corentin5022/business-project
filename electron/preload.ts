import { contextBridge, ipcRenderer } from 'electron'

// Seul pont entre l'appli web et Electron : volontairement minuscule.
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  focus: () => ipcRenderer.send('focus-window'),
})

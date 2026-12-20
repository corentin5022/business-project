import { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, shell } from 'electron'
import path from 'node:path'
import { startAutoUpdate } from './updater'

// Adresse du serveur de développement (npm run electron:dev) ; sinon on charge l'appli compilée.
const DEV_URL = process.env.ELECTRON_DEV_URL
const SMOKE = process.env.ELECTRON_SMOKE === '1' // test automatique : charge la page, affiche un rapport, quitte

let win: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false

// Nécessaire pour que les notifications Windows s'affichent avec le bon nom d'appli.
app.setAppUserModelId('com.businessproject.app')

// Une seule fenêtre : relancer l'appli ramène la fenêtre existante.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', showWindow)
}

function iconPath() {
  return path.join(app.getAppPath(), 'build', 'icon.png')
}

function showWindow() {
  if (!win) return createWindow()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: !SMOKE,
    title: 'Business Project',
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  Menu.setApplicationMenu(null)

  if (DEV_URL) win.loadURL(DEV_URL)
  else win.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'))

  // Les liens externes (Google Drive, Canva…) s'ouvrent dans le navigateur, pas dans l'appli.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // Fermer la fenêtre = la ranger dans la barre système (les notifications continuent d'arriver).
  win.on('close', (e) => {
    if (!quitting && !SMOKE) {
      e.preventDefault()
      win?.hide()
    }
  })
  win.on('closed', () => { win = null })

  if (SMOKE) {
    win.webContents.on('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 1500))
      const report = await win!.webContents.executeJavaScript(
        `JSON.stringify({ title: document.title, desktopBridge: typeof window.desktop, isDesktop: window.desktop && window.desktop.isDesktop, notification: typeof Notification, permission: Notification.permission, root: document.getElementById('root').children.length > 0 })`,
      )
      console.log('SMOKE_REPORT ' + report)
      quitting = true
      app.quit()
    })
  }
}

function createTray() {
  const img = nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 })
  tray = new Tray(img)
  tray.setToolTip('Business Project')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Ouvrir Business Project', click: showWindow },
      { type: 'separator' },
      { label: 'Quitter', click: () => { quitting = true; app.quit() } },
    ]),
  )
  tray.on('click', showWindow)
}

app.whenReady().then(() => {
  ipcMain.on('focus-window', showWindow)
  createWindow()
  if (!SMOKE) { createTray(); startAutoUpdate() }
})

app.on('before-quit', () => { quitting = true })
app.on('activate', showWindow) // clic sur l'icône du Dock (Mac)
// On ne quitte pas quand la dernière fenêtre est fermée : l'appli reste dans la barre système.
app.on('window-all-closed', () => { if (SMOKE) app.quit() })

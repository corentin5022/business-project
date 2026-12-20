import { app, dialog } from 'electron'
import { autoUpdater } from 'electron-updater'
import fs from 'node:fs'
import path from 'node:path'

// Mise à jour automatique (Windows). L'appli cherche les nouvelles versions publiées sur GitHub
// (dépôt public), les télécharge en arrière-plan puis propose de redémarrer pour les installer.
// Sur Mac, l'appli n'est pas signée : la mise à jour automatique n'y est pas possible.
const LOG = () => path.join(app.getPath('userData'), 'mises-a-jour.log')
function log(msg: string) {
  try { fs.appendFileSync(LOG(), `${new Date().toISOString()} ${msg}\n`) } catch { /* sans importance */ }
}

export function startAutoUpdate() {
  if (!app.isPackaged || process.platform !== 'win32') return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true // sinon : installée à la prochaine fermeture
  autoUpdater.logger = null

  autoUpdater.on('checking-for-update', () => log('recherche d’une mise à jour (version actuelle ' + app.getVersion() + ')'))
  autoUpdater.on('update-not-available', () => log('à jour'))
  autoUpdater.on('update-available', (i) => log('nouvelle version trouvée : ' + i.version))
  autoUpdater.on('error', (e) => log('erreur : ' + (e?.message ?? e)))
  autoUpdater.on('update-downloaded', async (i) => {
    log('téléchargée : ' + i.version)
    const r = await dialog.showMessageBox({
      type: 'info',
      title: 'Mise à jour de Business Project',
      message: `La version ${i.version} est prête.`,
      detail: 'Redémarre l’appli pour l’installer (quelques secondes). Sinon, elle s’installera à la prochaine fermeture.',
      buttons: ['Redémarrer maintenant', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
    })
    if (r.response === 0) autoUpdater.quitAndInstall(true, true) // installation silencieuse, puis relance
  })

  const check = () => autoUpdater.checkForUpdates().catch((e) => log('vérification impossible : ' + (e?.message ?? e)))
  setTimeout(check, 15_000) // peu après le démarrage
  setInterval(check, 4 * 60 * 60 * 1000) // puis toutes les 4 heures
}

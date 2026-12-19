// Notifications système (Mac / Windows). Dans l'appli de bureau Electron, elles marchent directement ;
// dans un navigateur, il faut d'abord que l'utilisateur donne son autorisation.
export const canNotify = () => typeof Notification !== 'undefined'

export async function askPermission(): Promise<NotificationPermission> {
  if (!canNotify()) return 'denied'
  return Notification.requestPermission()
}

export function showDesktopNotification(title: string, body: string, onClick: () => void) {
  if (!canNotify() || Notification.permission !== 'granted') return
  const n = new Notification(title, { body })
  n.onclick = () => {
    window.desktop?.focus() // ramène la fenêtre au premier plan (Electron)
    window.focus()
    onClick()
    n.close()
  }
}

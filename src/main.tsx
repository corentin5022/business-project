import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary'
import { captureShare } from './lib/share'

captureShare() // « Partager → Business Project » : à faire avant que l'appli lise l'adresse

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

// PWA : le service worker permet l'installation sur le téléphone et la réception des notifications push.
// (Pas dans l'appli de bureau, qui charge des fichiers locaux et a ses propres notifications.)
if (import.meta.env.PROD && !window.desktop && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}) })
}

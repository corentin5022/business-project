import { useEffect, useState } from 'react'

// Mode clair/sombre : mémorisé sur l'appareil, appliqué via la classe "dark" sur <html>.
export function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  return { dark, toggle: () => setDark((d) => !d) }
}

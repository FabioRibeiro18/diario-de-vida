import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './index.css'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { aplicarTamanho, lerTamanho } from './conta/aparencia'

const janelaRegisto = window.location.hash === '#rapido' || ('__TAURI_INTERNALS__' in window && getCurrentWindow().label === 'rapido')

// a janela do atalho tem um tamanho fixo: não acompanha a escala da app
if (!janelaRegisto) aplicarTamanho(lerTamanho(window.localStorage), document.documentElement)

const raiz = createRoot(document.getElementById('root')!)

if (janelaRegisto) {
  void Promise.all([import('./dados/JanelaRegisto'), import('./lib/canalRegisto')]).then(([{ JanelaRegisto }, { canalDaJanela }]) => {
    raiz.render(<StrictMode><JanelaRegisto canal={canalDaJanela} /></StrictMode>)
  })
} else {
  void import('./App.tsx').then(({ default: App }) => {
    raiz.render(<StrictMode><App /></StrictMode>)
  })
}

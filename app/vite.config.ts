import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  // caminhos relativos: o Tauri serve os ficheiros a partir do próprio programa
  base: './',
  // momento em que a app foi gerada, para a Conta mostrar que versão está instalada
  define: { __GERADA_EM__: JSON.stringify(new Date().toISOString()) },
  server: { port: 5173, strictPort: true },
  test: { environment: 'jsdom', setupFiles: './src/test/setup.ts' },
})

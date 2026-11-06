import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification'
import { invoke } from '@tauri-apps/api/core'
import { openUrl } from '@tauri-apps/plugin-opener'
import type { Cofre } from '../financas/movimentos'
import type { TransporteOllama } from '../ia/iaLocal'

// Na janela do programa, os links abrem no browser do computador.
export async function abrirExterno(url: string): Promise<void> {
  if ('__TAURI_INTERNALS__' in window) await openUrl(url)
  else window.open(url, '_blank', 'noopener')
}

export function guardarFicheiro(nome: string, conteudo: string, tipo = 'text/calendar;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function pedirPermissaoNotificacoes(): Promise<boolean> {
  if (!('__TAURI_INTERNALS__' in window)) return false
  if (await isPermissionGranted()) return true
  return (await requestPermission()) === 'granted'
}

export function notificar(titulo: string, corpo: string): void {
  if ('__TAURI_INTERNALS__' in window) sendNotification({ title: titulo, body: corpo })
}

export const transporteOllama: TransporteOllama = {
  modelos: () => invoke<string>('ollama_modelos'),
  chat: (corpo) => invoke<string>('ollama_chat', { corpo }),
}

export const cofreFinancas: Cofre = {
  ler: (uid) => invoke<string | null>('financas_ler', { uid }),
  guardar: (uid, dados) => invoke<void>('financas_guardar', { uid, dados }),
}

import type { ApiGoogle } from '../calendario/googleCalendar'
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification'
import { invoke } from '@tauri-apps/api/core'
import { openUrl } from '@tauri-apps/plugin-opener'
import type { Cofre } from '../financas/movimentos'
import type { TransporteOllama } from '../ia/iaLocal'
import type { ClaudeLocal } from '../compras/claudePrecos'

// Na janela do programa, os links abrem no browser do computador.
// Só abre páginas seguras: os endereços podem vir de dados importados.
export async function abrirExterno(url: string): Promise<void> {
  if (!/^https:\/\//i.test(url)) return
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

export const lerPaginaProduto = (url: string) => invoke<string>('ler_pagina_produto', { url })
export const claudeLocal: ClaudeLocal = {
  disponivel: async () => '__TAURI_INTERNALS__' in window && (await invoke<boolean>('claude_disponivel')),
  procurarLinks: (produtos) => invoke<string>('claude_links', { produtos }),
}
export const lerCotacao = (simbolo: string) => invoke<string>('ler_cotacao', { simbolo })
export const lerHistoricoAcao = (simbolo: string) => invoke<string>('ler_historico_acao', { simbolo })
export const googleCalendar = (uid: string): ApiGoogle => ({
  estado: () => invoke<boolean>('google_estado', { uid }),
  ligar: (clientId, clientSecret) => invoke<void>('google_ligar', { uid, clientId, clientSecret }),
  desligar: () => invoke<void>('google_desligar', { uid }),
  eventos: (de, ate) => invoke<string>('google_eventos', { uid, de, ate }),
  criar: (titulo, inicio, fim, detalhes) => invoke<string>('google_criar_evento', { uid, titulo, inicio, fim, detalhes }),
  apagar: (id) => invoke<void>('google_apagar_evento', { uid, id }),
})
export const lerCambio = () => invoke<string>('ler_cambio')

export const arranqueAtivo = () => invoke<boolean>('arranque_ativo')
export const arranqueDefinir = (ativo: boolean) => invoke<void>('arranque_definir', { ativo })

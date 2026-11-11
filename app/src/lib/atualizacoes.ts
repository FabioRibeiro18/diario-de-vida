import { useEffect, useRef, useState } from 'react'

// Versões novas vêm do espaço privado «versoes» no Supabase: o pedido leva a sessão de quem
// está na app, e o instalador só é aceite se vier assinado com a chave deste projeto.

export type VersaoNova = { versao: string; instalar: () => Promise<void> }
export type ProcurarVersao = () => Promise<VersaoNova | null>
export type EstadoAtualizacao =
  | { fase: 'nada' }
  | { fase: 'pronta'; versao: string }
  | { fase: 'a-instalar'; versao: string }
  | { fase: 'erro'; mensagem: string }

const SEIS_HORAS = 6 * 60 * 60 * 1000

/**
 * Ao abrir, instala logo (ainda não há nada a meio). Depois, de 6 em 6 horas, só avisa:
 * quem estiver a escrever escolhe quando reiniciar.
 */
export function useAtualizacao(procurar: ProcurarVersao | null, intervalo = SEIS_HORAS) {
  const [estado, setEstado] = useState<EstadoAtualizacao>({ fase: 'nada' })
  const nova = useRef<VersaoNova | null>(null)
  // A função pode ser recriada a cada desenho; só conta haver ou não haver uma
  const procurarAtual = useRef(procurar)
  useEffect(() => { procurarAtual.current = procurar })
  const ligado = procurar !== null

  async function instalar(v: VersaoNova) {
    setEstado({ fase: 'a-instalar', versao: v.versao })
    try {
      await v.instalar()
    } catch (e) {
      setEstado({ fase: 'erro', mensagem: e instanceof Error ? e.message : String(e) })
    }
  }

  useEffect(() => {
    if (!ligado) return
    const vivo = { ativo: true }
    const ver = async (logo: boolean) => {
      try {
        const v = await procurarAtual.current?.()
        if (!vivo.ativo || !v) return
        nova.current = v
        if (logo) await instalar(v)
        else setEstado({ fase: 'pronta', versao: v.versao })
      } catch {
        // sem internet ou sem versão publicada: tenta-se na próxima volta, sem incomodar
      }
    }
    void ver(true)
    const id = window.setInterval(() => void ver(false), intervalo)
    return () => { vivo.ativo = false; window.clearInterval(id) }
  }, [ligado, intervalo])

  return { estado, instalarAgora: () => (nova.current ? instalar(nova.current) : Promise.resolve()) }
}

/** Liga ao atualizador do Tauri; fora da app (browser, testes) não há nada a procurar. */
export function procurarNoTauri(obterToken: () => Promise<string | null>, apikey: string): ProcurarVersao | null {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return null
  return async () => {
    const token = await obterToken()
    if (!token) return null
    const [{ check }, { relaunch }] = await Promise.all([import('@tauri-apps/plugin-updater'), import('@tauri-apps/plugin-process')])
    const update = await check({ headers: { Authorization: `Bearer ${token}`, apikey }, timeout: 60000 })
    if (!update) return null
    return {
      versao: update.version,
      instalar: async () => {
        await update.downloadAndInstall()
        await relaunch()
      },
    }
  }
}

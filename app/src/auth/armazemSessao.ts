// Onde fica a sessão da conta. Na app, no cofre do Windows: é escrita no disco no momento,
// ao contrário do armazenamento do WebView, que grava com atraso e a perdia quando o Windows
// fechava a app logo depois de entrar.

export type CofreSessao = {
  ler(chave: string): Promise<string | null>
  guardar(chave: string, valor: string): Promise<void>
  apagar(chave: string): Promise<void>
}

type Antigo = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function criarArmazemSessao(cofre: CofreSessao, antigo: Antigo) {
  // A cópia antiga sai sempre que o cofre fica com a sessão: um token antigo usado mais tarde
  // seria tomado como reutilizado e o Supabase terminava a sessão.
  const largarAntigo = (chave: string) => {
    try { antigo.removeItem(chave) } catch { /* sem armazenamento antigo */ }
  }

  return {
    async getItem(chave: string): Promise<string | null> {
      let guardado: string | null
      try {
        guardado = await cofre.ler(chave)
      } catch (e) {
        // se o cofre não abrir, a cópia antiga ainda evita pedir a palavra-passe
        console.error('Sessão no cofre:', e)
        return antigo.getItem(chave)
      }
      if (guardado !== null) return guardado
      // vem de uma versão que guardava no WebView: passa para o cofre
      const anterior = antigo.getItem(chave)
      if (anterior === null) return null
      try {
        await cofre.guardar(chave, anterior)
        largarAntigo(chave)
      } catch (e) {
        console.error('Sessão no cofre:', e)
      }
      return anterior
    },
    async setItem(chave: string, valor: string): Promise<void> {
      try {
        await cofre.guardar(chave, valor)
        largarAntigo(chave)
      } catch (e) {
        console.error('Sessão no cofre:', e)
        antigo.setItem(chave, valor)
      }
    },
    async removeItem(chave: string): Promise<void> {
      largarAntigo(chave)
      await cofre.apagar(chave).catch((e: unknown) => console.error('Sessão no cofre:', e))
    },
  }
}

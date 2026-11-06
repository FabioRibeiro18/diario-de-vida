import { invoke } from '@tauri-apps/api/core'
import { emit, listen } from '@tauri-apps/api/event'
import type { Canal } from '../dados/JanelaRegisto'

// Mensagens entre a janela do atalho e a janela principal.
const PEDIDO = 'registo-pedido'
const ANULAR = 'registo-anular'
const RESULTADO = 'registo-resultado'

type Resultado = { ok: boolean; mensagem: string }

function ouvir<T>(nome: string, f: (dados: T) => void): () => void {
  const parar = listen<T>(nome, (e) => f(e.payload))
  return () => void parar.then((p) => p()).catch(() => undefined)
}

export const canalDaJanela: Canal = {
  enviar: (texto) => void emit(PEDIDO, texto),
  anular: () => void emit(ANULAR),
  fechar: () => void invoke('rapido_fechar'),
  aoResultado: (f) => ouvir<Resultado>(RESULTADO, f),
}

// Lado da janela principal. Fora do programa (no browser, em testes) não faz nada.
export function ouvirRegistos(registar: (texto: string) => Resultado, anular: () => Resultado): () => void {
  if (!('__TAURI_INTERNALS__' in window)) return () => {}
  const parar = [
    ouvir<string>(PEDIDO, (texto) => void emit(RESULTADO, registar(texto))),
    ouvir<null>(ANULAR, () => void emit(RESULTADO, anular())),
  ]
  return () => parar.forEach((p) => p())
}

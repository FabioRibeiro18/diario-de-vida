import { useCallback, useEffect, useState } from 'react'
import type { KeyValue } from '../dados/dayStore'
import { escolherModelo, guardarModelo, guardarModo, lerModelo, lerModo, listarModelos, type ModoIa, type TransporteOllama } from './iaLocal'

type Estado = { tipo: 'aVerificar' } | { tipo: 'ligado'; modelos: string[] } | { tipo: 'desligado' }

export function IaCard({ transporte, storage, onMudarModo }: { transporte: TransporteOllama; storage: KeyValue; onMudarModo: (m: ModoIa) => void }) {
  const [modo, setModo] = useState(() => lerModo(storage))
  const [estado, setEstado] = useState<Estado>({ tipo: 'aVerificar' })
  const [modelo, setModelo] = useState(() => lerModelo(storage))

  const verificar = useCallback(() => {
    listarModelos(transporte).then((modelos) => setEstado({ tipo: 'ligado', modelos })).catch(() => setEstado({ tipo: 'desligado' }))
  }, [transporte])

  useEffect(verificar, [verificar])

  function mudarModo(novo: ModoIa) {
    setModo(novo)
    guardarModo(storage, novo)
    onMudarModo(novo)
  }

  const modelos = estado.tipo === 'ligado' ? estado.modelos : []
  const atual = escolherModelo(modelos, modelo)

  return (
    <section className="cartao">
      <h3>Inteligência artificial</h3>
      <p role="status" className="detalhe">
        {estado.tipo === 'aVerificar' ? 'A procurar o Ollama…' : null}
        {estado.tipo === 'desligado' ? 'O Ollama não está a responder. Abre-o neste computador e verifica de novo.' : null}
        {estado.tipo === 'ligado' && !modelos.length ? 'O Ollama está ligado, mas não tem nenhum modelo instalado.' : null}
        {estado.tipo === 'ligado' && modelos.length ? `Ollama ligado, com ${atual}.` : null}
      </p>
      <div className="form-campos">
        {modelos.length > 1 ? (
          <label className="campo-inteiro">
            Modelo
            <select
              name="modelo"
              value={atual ?? ''}
              onChange={(e) => {
                setModelo(e.target.value)
                guardarModelo(storage, e.target.value)
              }}
            >
              {modelos.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
        ) : null}
        <label className="campo-inteiro opcao">
          <input type="radio" name="modo-ia" checked={modo === 'local'} onChange={() => mudarModo('local')} />
          Só neste computador: nada sai para serviços de IA externos
        </label>
        <label className="campo-inteiro opcao">
          <input type="radio" name="modo-ia" checked={modo === 'local+online'} onChange={() => mudarModo('local+online')} />
          Usar a IA online quando o modelo local falhar: o pedido segue para um serviço externo
        </label>
        <button type="button" className="secundario campo-inteiro" onClick={verificar}>Verificar de novo</button>
      </div>
    </section>
  )
}

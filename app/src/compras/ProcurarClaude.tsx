import { useState } from 'react'
import { MAX_PRODUTOS_CLAUDE, type ResultadoProcura } from './claudePrecos'

type Props = {
  produtos: number
  jaHoje: boolean
  onProcurar: () => Promise<ResultadoProcura>
}

function resumo(r: ResultadoProcura): string {
  if (!r.precos) return 'O Claude não encontrou preços para estes produtos nas lojas online.'
  const falta = r.semPreco.length ? ` Sem preço: ${r.semPreco.slice(0, 5).join(', ')}${r.semPreco.length > 5 ? '…' : ''}.` : ''
  return `${r.precos} ${r.precos === 1 ? 'preço lido' : 'preços lidos'} para ${r.produtos} ${r.produtos === 1 ? 'produto' : 'produtos'}. O preço de cada produto passa a ser o mais barato; os das outras lojas ficam na comparação.${falta}`
}

export function ProcurarClaude({ produtos, jaHoje, onProcurar }: Props) {
  const [estado, setEstado] = useState<'parado' | 'a-procurar'>('parado')
  const [mensagem, setMensagem] = useState('')

  async function procurar() {
    setEstado('a-procurar')
    setMensagem('')
    try {
      setMensagem(resumo(await onProcurar()))
    } catch (e) {
      setMensagem(e instanceof Error ? e.message : 'Não foi possível procurar os preços.')
    } finally {
      setEstado('parado')
    }
  }

  return (
    <div className="procurar-claude">
      <button type="button" className="secundario" disabled={estado === 'a-procurar' || jaHoje || !produtos} onClick={() => void procurar()}>
        {estado === 'a-procurar' ? 'A procurar nas lojas…' : 'Procurar preços nas lojas com o Claude'}
      </button>
      <small className="detalhe" role="status">
        {estado === 'a-procurar'
          ? 'O Claude procura os produtos no Continente, Pingo Doce, Auchan e outras lojas online; a app lê o preço em cada página. Pode demorar alguns minutos.'
          : mensagem || (jaHoje ? 'Já procuraste hoje. Volta a poder amanhã.' : `Uma procura por dia, até ${MAX_PRODUTOS_CLAUDE} produtos por comprar. Usa o Claude Code deste computador.`)}
      </small>
    </div>
  )
}

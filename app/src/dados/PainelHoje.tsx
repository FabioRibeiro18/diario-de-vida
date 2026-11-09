import { useEffect, useState } from 'react'
import { formatarEuros } from '../compras/lista'
import type { Evento } from '../calendario/calendario'

export type DadosPainel = { eventos: Evento[]; gastoMes: number | null; previsao: number | null; alertas: number; prazos?: number; porRever?: number }

type Props = {
  hoje: string
  porComprar: number
  carregar: () => Promise<DadosPainel>
  onAbrir: (pagina: 'calendario' | 'compras' | 'financas') => void
}

// Calendário, casa e dinheiro de relance. Um dado que falhe não impede o resto do Dia.
export function PainelHoje({ hoje, porComprar, carregar, onAbrir }: Props) {
  const [dados, setDados] = useState<DadosPainel | null>(null)

  useEffect(() => {
    let vivo = true
    carregar().then((d) => {
      if (vivo) setDados(d)
    }).catch(() => {
      if (vivo) setDados({ eventos: [], gastoMes: null, previsao: null, alertas: 0 })
    })
    return () => {
      vivo = false
    }
  }, [carregar, hoje])

  const eventos = dados?.eventos.filter((e) => e.data === hoje) ?? []

  return (
    <section className="cartao painel-hoje" aria-label="Também hoje">
      <h3>Também hoje</h3>
      <button type="button" className="painel-linha" onClick={() => onAbrir('calendario')}>
        <span>Calendário</span>
        <small>{dados === null ? '…' : eventos.length ? eventos.slice(0, 3).map((e) => `${e.inicio} ${e.titulo}`.trim()).join(' · ') : 'Sem eventos'}</small>
      </button>
      <button type="button" className="painel-linha" onClick={() => onAbrir('compras')}>
        <span>Casa</span>
        <small>{porComprar ? `${porComprar} por comprar` : 'Nada por comprar'}</small>
      </button>
      {dados?.gastoMes != null ? (
        <button type="button" className="painel-linha" onClick={() => onAbrir('financas')}>
          <span>Finanças</span>
          <small>
            {formatarEuros(dados.gastoMes)} gastos{dados.previsao !== null && dados.previsao !== dados.gastoMes ? `, previsão ${formatarEuros(dados.previsao)}` : ''}
            {dados.alertas ? ` · ${dados.alertas} ${dados.alertas === 1 ? 'aviso' : 'avisos'}` : ''}
            {dados.prazos ? ` · ${dados.prazos} ${dados.prazos === 1 ? 'prazo de empréstimo' : 'prazos de empréstimos'}` : ''}
          </small>
        </button>
      ) : null}
    </section>
  )
}

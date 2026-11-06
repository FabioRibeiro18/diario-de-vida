import { useEffect, useState } from 'react'
import { formatarEuros } from '../compras/lista'
import { formatarNumero, type DiaDatado } from '../dados/pesoSono'
import { formatarData, somarDias } from '../dados/resumoDia'
import type { PedirIa } from '../ia/ia'
import { balancoDaSemana, textoDoBalanco } from './balanco'
import { formatarHorasMin } from './estatisticas'
import { relacoes } from './relacoes'

type Props = {
  dias: DiaDatado[]
  hoje: string
  metaKcal?: number | null
  // só o modelo deste computador, porque pode incluir o total de gastos
  pedirLocal?: PedirIa
  gastosEntre?: (de: string, ate: string) => Promise<number | null>
}

export function BalancoCard({ dias, hoje, metaKcal, pedirLocal, gastosEntre }: Props) {
  const [fim, setFim] = useState(hoje)
  const [gastos, setGastos] = useState<number | null>(null)
  const [texto, setTexto] = useState('')
  const [aEscrever, setAEscrever] = useState(false)
  const b = balancoDaSemana(dias, fim, metaKcal)
  const achados = relacoes(dias, hoje)

  useEffect(() => {
    let vivo = true
    gastosEntre?.(somarDias(fim, -6), fim).then((g) => {
      if (vivo) setGastos(g)
    }).catch(() => {
      if (vivo) setGastos(null)
    })
    return () => {
      vivo = false
    }
    // gastosEntre muda a cada desenho da página; só interessa pedir de novo ao mudar de semana
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fim])

  function mudar(novo: string) {
    setFim(novo)
    setTexto('')
    setGastos(null)
  }

  async function escrever() {
    if (!pedirLocal) return
    setAEscrever(true)
    setTexto('')
    try {
      const total = gastosEntre ? await gastosEntre(b.inicio, b.fim).catch(() => null) : null
      const resposta = await pedirLocal({
        systemPrompt: 'Escreves em português de Portugal. Com base só nos números dados, escreves 3 frases curtas e práticas sobre a semana. Não inventes números nem dês conselhos médicos.',
        userPrompt: `${textoDoBalanco(b)}${total !== null ? `; gastos da semana ${(total / 100).toFixed(2)} euros` : ''}.`,
        maxTokens: 400,
        purpose: 'chat',
      })
      setTexto(resposta.trim())
    } catch {
      setTexto('O modelo local não respondeu. Confirma que o Ollama está aberto.')
    } finally {
      setAEscrever(false)
    }
  }

  return (
    <section className="cartao largo relatorio" aria-label="Balanço da semana">
      <div className="dia-topo">
        <h3>Balanço da semana</h3>
        <div className="dia-nav">
          <button type="button" className="secundario quadrado" aria-label="Semana anterior" onClick={() => mudar(somarDias(fim, -7))}>‹</button>
          <strong className="relatorio-mes">{formatarData(b.inicio)} a {formatarData(b.fim)}</strong>
          <button type="button" className="secundario quadrado" aria-label="Semana seguinte" disabled={fim >= hoje} onClick={() => mudar(somarDias(fim, 7) > hoje ? hoje : somarDias(fim, 7))}>›</button>
        </div>
      </div>
      <dl className="metricas relatorio-grelha">
        <div><dt>Sono</dt><dd>{b.sono === null ? '—' : `${formatarHorasMin(b.sono)} por noite`}</dd></div>
        <div><dt>Peso</dt><dd>{b.peso === null ? '—' : `${formatarNumero(b.peso)} kg`}</dd></div>
        <div><dt>Calorias</dt><dd>{b.kcal === null ? '—' : `${formatarNumero(Math.round(b.kcal))} kcal/dia`}</dd></div>
        <div><dt>Passadeira</dt><dd>{b.sessoes} {b.sessoes === 1 ? 'sessão' : 'sessões'} · {formatarNumero(b.km)} km</dd></div>
        <div><dt>Humor</dt><dd>{b.humor === null ? '—' : `${formatarNumero(b.humor)} em 5`}</dd></div>
        {gastos !== null ? <div><dt>Gastos</dt><dd>{formatarEuros(gastos)}</dd></div> : null}
      </dl>
      {b.conclusoes.length ? <ul className="conclusoes">{b.conclusoes.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="detalhe">Ainda não há diferenças a assinalar face à semana anterior.</p>}
      {pedirLocal ? <div className="acoes"><button type="button" className="secundario" disabled={aEscrever} onClick={() => void escrever()}>{aEscrever ? 'A escrever…' : 'Pedir um resumo ao modelo local'}</button></div> : null}
      {texto ? <p role="status" className="detalhe balanco-texto">{texto}</p> : null}
      {achados.length ? (
        <>
          <h3 className="relacoes-titulo">Relações nos últimos 3 meses</h3>
          <ul className="conclusoes">{achados.map((a) => <li key={a.texto}>{a.texto} <small>({a.diasA} e {a.diasB} dias)</small></li>)}</ul>
          <p className="detalhe">Mostra o que acontece em simultâneo, não prova que uma coisa causa a outra.</p>
        </>
      ) : null}
    </section>
  )
}

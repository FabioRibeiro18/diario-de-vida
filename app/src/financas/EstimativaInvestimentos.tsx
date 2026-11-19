import { useState } from 'react'
import { formatarEuros } from '../compras/lista'
import { ESTIMATIVA_INICIAL, depoisDeImposto, estimarCarteira, type Estimativa } from './certificados'
import { retornosDaMedia, retornosRealistas } from './cenarios'
import { GraficoFuturo } from './GraficoFuturo'

function Campo({ rotulo, valor, onMudar }: { rotulo: string; valor: number; onMudar: (n: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  return (
    <label>{rotulo}
      <input
        inputMode="decimal"
        autoComplete="off"
        value={texto ?? String(valor).replace('.', ',')}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onBlur={() => {
          const n = texto === null ? NaN : Number(texto.replace(/\s|%|€/g, '').replace(',', '.'))
          if (texto?.trim() && Number.isFinite(n) && n !== valor) onMudar(n)
          setTexto(null)
        }}
      />
    </label>
  )
}

export function EstimativaInvestimentos({ carteira, estimativa, media, onMudar }: { carteira: number; estimativa?: Estimativa; media?: number | null; onMudar: (e: Estimativa) => void }) {
  // enquanto não mudares nada, o cenário médio segue o histórico da tua carteira
  const e = estimativa ?? (media != null ? { ...ESTIMATIVA_INICIAL, retornos: retornosDaMedia(media) } : ESTIMATIVA_INICIAL)
  const linhas = estimarCarteira(carteira, e)
  const fim = linhas[linhas.length - 1]
  const retorno = (i: number, n: number) => onMudar({ ...e, retornos: e.retornos.map((r, j) => (j === i ? Math.max(-50, Math.min(50, n)) : r)) })
  const pct = (n: number) => `${String(n).replace('.', ',')}%`
  return (
    <>
      <div className="campos-orcamento">
        <Campo rotulo="Reforço por mês (€)" valor={e.reforcoMensal / 100} onMudar={(n) => onMudar({ ...e, reforcoMensal: Math.max(0, Math.round(n * 100)) })} />
        <Campo rotulo="Anos" valor={e.anos} onMudar={(n) => onMudar({ ...e, anos: Math.min(40, Math.max(1, Math.round(n))) })} />
        <Campo rotulo="Cenário baixo (% ao ano)" valor={e.retornos[0]} onMudar={(n) => retorno(0, n)} />
        <Campo rotulo="Cenário médio (% ao ano)" valor={e.retornos[1]} onMudar={(n) => retorno(1, n)} />
        <Campo rotulo="Cenário alto (% ao ano)" valor={e.retornos[2]} onMudar={(n) => retorno(2, n)} />
      </div>
      <p>
        <button type="button" className="secundario" onClick={() => onMudar({ ...e, retornos: retornosRealistas(media) })}>Usar expetativas realistas</button>
        {' '}<span className="detalhe">Põe 2 %, 6 % e 9 % ao ano (ou a média da carteira, se for mais baixa). O histórico de poucas ações que subiram muito costuma exagerar o futuro; a longo prazo, um índice mundial de ações rendeu cerca de 7 % ao ano antes de custos.</span>
      </p>
      <p role="status"><strong>Daqui a {fim.ano} {fim.ano === 1 ? 'ano' : 'anos'}: {formatarEuros(fim.valores[1])}</strong> no cenário médio, entre {formatarEuros(fim.valores[0])} e {formatarEuros(fim.valores[2])}, com {formatarEuros(fim.investido)} postos por ti.</p>
      <GraficoFuturo
        pontos={linhas.map((l) => ({ ano: l.ano, principal: l.valores[1], base: l.investido, baixo: l.valores[0], alto: l.valores[2] }))}
        rotuloPrincipal={`Cenário médio (${pct(e.retornos[1])})`}
        rotuloFaixa={`Entre ${pct(e.retornos[0])} e ${pct(e.retornos[2])}`}
        rotuloBase="Posto por ti"
      />
      <div className="tabela-rolar">
        <table className="tabela-orcamento">
          <thead><tr><th scope="col">Ano</th><th scope="col">Posto por ti</th><th scope="col">Baixo ({pct(e.retornos[0])})</th><th scope="col">Médio ({pct(e.retornos[1])})</th><th scope="col">Alto ({pct(e.retornos[2])})</th><th scope="col">Médio após imposto</th></tr></thead>
          <tbody>
            {linhas.map((l) => <tr key={l.ano}><th scope="row">{l.ano === 0 ? 'Hoje' : l.ano}</th><td>{formatarEuros(l.investido)}</td><td>{formatarEuros(l.valores[0])}</td><td>{formatarEuros(l.valores[1])}</td><td>{formatarEuros(l.valores[2])}</td><td>{formatarEuros(depoisDeImposto(l.valores[1], l.investido))}</td></tr>)}
          </tbody>
        </table>
      </div>
      <p className="detalhe">Os retornos podem ser mudados e não são previsões: as ações não rendem o mesmo todos os anos e podem perder valor. O cálculo parte da carteira de hoje, sem os Certificados de Aforro. A coluna após imposto usa 28 % sobre o ganho total, como se vendesses tudo nesse ano, sem comissões nem dividendos. Só faz contas; não é uma recomendação de investimento.</p>
    </>
  )
}

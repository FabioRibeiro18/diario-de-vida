import { useId, useState } from 'react'
import { formatarData } from '../dados/resumoDia'
import { formatarNumero } from '../dados/pesoSono'
import { limiteArredondado, type Ponto } from './estatisticas'

type Props = {
  titulo: string
  unidade: string
  pontos: Ponto[]
  tipo: 'linha' | 'barras'
  resumo?: string
}

const L = 640
const A = 200
const M = { esq: 44, dir: 12, topo: 12, fundo: 24 }
const LARGURA_MAX_BARRA = 22

function dataCurta(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`
}

export function Grafico({ titulo, unidade, pontos, tipo, resumo }: Props) {
  const [ativo, setAtivo] = useState<number | null>(null)
  const idTitulo = useId()
  const valores = pontos.map((p) => p.valor).filter((v): v is number => v !== null)

  if (!valores.length) {
    return (
      <section className="cartao">
        <h3>{titulo}</h3>
        <p className="vazio">Sem registos neste período.</p>
      </section>
    )
  }

  const larguraUtil = L - M.esq - M.dir
  const alturaUtil = A - M.topo - M.fundo
  const banda = larguraUtil / pontos.length
  const maxDados = Math.max(...valores)
  const minDados = Math.min(...valores)
  // barras partem do zero; a linha aproxima-se dos dados para mostrar a variação do peso
  const folga = Math.max((maxDados - minDados) * 0.2, 1)
  const yMin = tipo === 'barras' ? 0 : Math.floor(minDados - folga)
  const yMax = tipo === 'barras' ? limiteArredondado(maxDados) : Math.ceil(maxDados + folga)
  const x = (i: number) => M.esq + banda * i + banda / 2
  const y = (v: number) => M.topo + alturaUtil * (1 - (v - yMin) / (yMax - yMin || 1))
  const grelha = [yMin, (yMin + yMax) / 2, yMax]
  const passoEtiquetas = Math.max(1, Math.ceil(pontos.length / 6))
  const larguraBarra = Math.min(LARGURA_MAX_BARRA, Math.max(2, banda - 2))
  const raio = Math.min(4, larguraBarra / 2)
  const comValor = pontos.map((p, i) => ({ ...p, i })).filter((p): p is { data: string; valor: number; i: number } => p.valor !== null)
  const pontoAtivo = ativo !== null ? pontos[ativo] : null

  return (
    <section className="cartao grafico">
      <div className="grafico-topo">
        <h3 id={idTitulo}>{titulo}</h3>
        {resumo ? <small>{resumo}</small> : null}
      </div>
      <div className="grafico-area" onMouseLeave={() => setAtivo(null)}>
        <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-labelledby={idTitulo}>
          {grelha.map((v) => (
            <g key={v}>
              <line className="grafico-grelha" x1={M.esq} x2={L - M.dir} y1={y(v)} y2={y(v)} />
              <text className="grafico-eixo" x={M.esq - 8} y={y(v) + 4} textAnchor="end">{formatarNumero(v)}</text>
            </g>
          ))}
          {pontos.map((p, i) => (i % passoEtiquetas === 0 ? (
            <text key={p.data} className="grafico-eixo" x={x(i)} y={A - 6} textAnchor="middle">{dataCurta(p.data)}</text>
          ) : null))}

          {tipo === 'barras'
            ? comValor.map((p) => {
              const topo = y(p.valor)
              const base = y(0)
              const esq = x(p.i) - larguraBarra / 2
              const r = Math.min(raio, base - topo)
              return (
                <path
                  key={p.data}
                  className={ativo === p.i ? 'grafico-marca ativa' : 'grafico-marca'}
                  d={`M${esq} ${base}V${topo + r}Q${esq} ${topo} ${esq + r} ${topo}H${esq + larguraBarra - r}Q${esq + larguraBarra} ${topo} ${esq + larguraBarra} ${topo + r}V${base}Z`}
                />
              )
            })
            : (
              <>
                <polyline className="grafico-linha" points={comValor.map((p) => `${x(p.i)},${y(p.valor)}`).join(' ')} />
                {pontoAtivo?.valor != null && ativo !== null ? (
                  <line className="grafico-mira" x1={x(ativo)} x2={x(ativo)} y1={M.topo} y2={A - M.fundo} />
                ) : null}
                {comValor.map((p) => <circle key={p.data} className="grafico-ponto" cx={x(p.i)} cy={y(p.valor)} r={4} />)}
              </>
            )}

          {pontos.map((p, i) => (
            <rect
              key={p.data}
              data-testid={`alvo-${p.data}`}
              className="grafico-alvo"
              x={M.esq + banda * i}
              y={M.topo}
              width={banda}
              height={alturaUtil}
              onMouseEnter={() => setAtivo(i)}
            />
          ))}
        </svg>
        {pontoAtivo ? (
          <div
            className="grafico-dica"
            style={{ left: `${(x(ativo ?? 0) / L) * 100}%`, transform: `translateX(${(ativo ?? 0) > pontos.length / 2 ? '-100%' : '0'})` }}
          >
            <small>{formatarData(pontoAtivo.data)}</small>
            <strong>{pontoAtivo.valor === null ? 'Sem registo' : `${formatarNumero(pontoAtivo.valor)} ${unidade}`}</strong>
          </div>
        ) : null}
      </div>
      <details className="grafico-tabela">
        <summary>Ver como tabela</summary>
        <table>
          <thead><tr><th scope="col">Dia</th><th scope="col">{titulo} ({unidade})</th></tr></thead>
          <tbody>
            {comValor.map((p) => <tr key={p.data}><td>{dataCurta(p.data)}</td><td>{formatarNumero(p.valor)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </section>
  )
}

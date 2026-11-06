type Ponto = { ano: number; principal: number; base: number; baixo?: number; alto?: number }

const EUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const euros = (c: number) => EUR.format(c / 100)

// Linha principal, faixa entre dois cenários e, a tracejado, o que foi posto do bolso
export function GraficoFuturo({ pontos, rotuloPrincipal, rotuloBase, rotuloFaixa }: { pontos: Ponto[]; rotuloPrincipal: string; rotuloBase: string; rotuloFaixa?: string }) {
  if (pontos.length < 2) return null
  const L = 640
  const A = 200
  const M = 8
  const max = Math.max(1, ...pontos.flatMap((p) => [p.principal, p.base, p.alto ?? 0]))
  const x = (i: number) => M + (i / (pontos.length - 1)) * (L - 2 * M)
  const y = (v: number) => A - M - (v / max) * (A - 2 * M)
  const linha = (f: (p: Ponto) => number) => pontos.map((p, i) => `${x(i)},${y(f(p))}`).join(' ')
  const temFaixa = pontos.every((p) => p.baixo !== undefined && p.alto !== undefined)
  const ultimo = pontos[pontos.length - 1]
  return (
    <figure className="grafico-futuro">
      <div className="legenda" aria-hidden="true">
        <span><i className="cor-entradas" /> {rotuloPrincipal}</span>
        {temFaixa && rotuloFaixa ? <span><i className="cor-faixa" /> {rotuloFaixa}</span> : null}
        <span><i className="cor-base" /> {rotuloBase}</span>
      </div>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`${rotuloPrincipal} ao fim de ${ultimo.ano} anos: ${euros(ultimo.principal)}. ${rotuloBase}: ${euros(ultimo.base)}. Os valores estão na tabela abaixo.`}>
        {temFaixa ? <polygon className="futuro-faixa" points={`${linha((p) => p.alto!)} ${[...pontos].map((p, i) => ({ p, i })).reverse().map(({ p, i }) => `${x(i)},${y(p.baixo!)}`).join(' ')}`} /> : null}
        <polyline className="futuro-base" points={linha((p) => p.base)} />
        <polyline className="futuro-principal" points={linha((p) => p.principal)} />
        {pontos.map((p, i) => <circle key={p.ano} className="ponto-carteira" cx={x(i)} cy={y(p.principal)} r={8}><title>{`Ano ${p.ano}: ${euros(p.principal)} (${rotuloBase.toLowerCase()}: ${euros(p.base)})`}</title></circle>)}
      </svg>
      <div className="evolucao-limites"><small>Hoje</small><small>Daqui a {ultimo.ano} {ultimo.ano === 1 ? 'ano' : 'anos'}</small></div>
    </figure>
  )
}

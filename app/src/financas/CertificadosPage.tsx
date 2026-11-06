import { useMemo, useState, type FormEvent } from 'react'
import { formatarEuros, lerValor } from '../compras/lista'
import { GraficoFuturo } from './GraficoFuturo'
import {
  CERTIFICADOS_VAZIO,
  avisosConta,
  capitalEm,
  dataParaAlvo,
  limitarTaxaBase,
  premioDoAno,
  projetar,
  proximoVencimento,
  valorEm,
  valorTotal,
  type Certificados,
} from './certificados'
import type { EstadoFinancas } from './movimentos'
import { aplicarCertificados, estadoInvestimentos, estadoObjetivos, evolucao, type Orcamento } from './orcamento'
import { Seccao } from './Seccao'

const dataPt = (d: string) => d.split('-').reverse().join('/')
const FORMATO_MES = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' })
const mesPt = (d: string) => FORMATO_MES.format(new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, 1))
const lerNumero = (s: string) => {
  const n = Number(s.replace(/\s|%|€/g, '').replace(',', '.'))
  return s.trim() && Number.isFinite(n) && n >= 0 ? n : null
}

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
          const n = texto === null ? null : lerNumero(texto)
          if (n !== null && n !== valor) onMudar(n)
          setTexto(null)
        }}
      />
    </label>
  )
}

export function CertificadosPage({ estado, orc, hoje, onMudar }: { estado: EstadoFinancas; orc: Orcamento; hoje: string; onMudar: (o: Orcamento) => void }) {
  const c = orc.certificados ?? CERTIFICADOS_VAZIO
  const [data, setData] = useState(hoje)
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  const mudar = (p: Partial<Certificados>) => onMudar(aplicarCertificados({ ...orc, certificados: { ...c, ...p } }, hoje))

  const capital = capitalEm(c.subscricoes, hoje)
  const atual = valorTotal(c.subscricoes, hoje, c.taxaBase)
  const projecao = useMemo(() => projetar(c, hoje), [c, hoje])
  const objetivos = estadoObjetivos(orc, evolucao(estado, orc))
  const guardadoObjetivos = objetivos.reduce((s, o) => s + o.guardado, 0)
  const naFolha = !c.subscricoes.length ? estadoInvestimentos(orc).linhas.find((i) => i.foraDaCarteira)?.total ?? 0 : 0
  const avisos = avisosConta(c.subscricoes, hoje)
  const chaveObjetivos = objetivos.map((o) => `${o.id}:${o.guardado}:${o.alvo}:${o.pct}`).join()
  const chegadas = useMemo(() => new Map(objetivos.filter((o) => o.alvo > 0 && o.falta > 0).map((o) => [o.id, dataParaAlvo(o.guardado, Math.round((c.reforcoMensal * o.pct) / 100), o.alvo, c.taxaBase, hoje)])), [chaveObjetivos, c.reforcoMensal, c.taxaBase, hoje]) // eslint-disable-line react-hooks/exhaustive-deps
  const ultima = projecao[projecao.length - 1]

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const v = lerValor(valor)
    if (v === null) { setErro('Escreve o valor subscrito, por exemplo 100.'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hoje) { setErro('Escolhe a data da subscrição, que não pode ser no futuro.'); return }
    setErro('')
    setValor('')
    mudar({ subscricoes: [...c.subscricoes, { id: crypto.randomUUID(), data, valor: v }].sort((a, b) => a.data.localeCompare(b.data)) })
  }

  return (
    <>
      <section className="cartao bloco-financas">
        <h3>Resumo</h3>
        <dl className="resumo-bloco">
          <div><dt>Valor hoje</dt><dd>{formatarEuros(atual)}</dd></div>
          <div><dt>Capital subscrito</dt><dd>{formatarEuros(capital)}</dd></div>
          <div><dt>Juros já recebidos</dt><dd>{formatarEuros(atual - capital)}</dd></div>
          <div><dt>Guardado nos objetivos</dt><dd>{formatarEuros(guardadoObjetivos)}</dd></div>
          <div><dt>Por depositar nos certificados</dt><dd>{formatarEuros(Math.max(0, guardadoObjetivos - atual))}</dd></div>
        </dl>
        <p className="detalhe">É uma estimativa: aplica a taxa base de hoje também aos trimestres passados, em que foi diferente, por isso o valor exato está no AforroNet. Já tem os 28 % de IRS descontados e só conta trimestres completos, que é o que recebes num resgate. Contas para a Série F; a Série E tem outras condições.</p>
        {avisos.map((a) => <p key={a} className="erro">{a}</p>)}
      </section>

      <section className="cartao bloco-financas">
        <Seccao id="ca-subscricoes" titulo={`As tuas subscrições (${c.subscricoes.length})`}>
          {naFolha ? <p className="detalhe">O ficheiro Budget indica {formatarEuros(naFolha)}, sem datas. Os juros dependem da data de cada subscrição, por isso acrescenta-as aqui; quando o fizeres, este valor passa a ser calculado.</p> : null}
          <form className="form-campos" onSubmit={adicionar}>
            <label>Data da subscrição<input name="data-subscricao" type="date" max={hoje} autoComplete="off" value={data} onChange={(e) => setData(e.target.value)} /></label>
            <label>Valor (€)<input name="valor-subscricao" inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
            {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
            <button type="submit" className="secundario campo-inteiro">Acrescentar subscrição</button>
          </form>
          {c.subscricoes.length ? (
            <div className="tabela-rolar">
              <table className="tabela-orcamento">
                <thead><tr><th scope="col">Data</th><th scope="col">Subscrito</th><th scope="col">Valor hoje</th><th scope="col">Taxa agora</th><th scope="col">Próximo juro</th><th scope="col"><span className="so-leitor">Apagar</span></th></tr></thead>
                <tbody>
                  {c.subscricoes.map((s) => {
                    const prox = proximoVencimento(s, hoje)
                    return (
                      <tr key={s.id}>
                        <th scope="row">{dataPt(s.data)}</th>
                        <td>{formatarEuros(s.valor)}</td>
                        <td>{formatarEuros(valorEm(s, hoje, c.taxaBase))}</td>
                        <td>{prox ? `${String(limitarTaxaBase(c.taxaBase) + premioDoAno(prox.ano)).replace('.', ',')}%` : '—'}</td>
                        <td>{prox ? dataPt(prox.data) : 'Terminou'}</td>
                        <td><button type="button" className="remover" aria-label={`Apagar subscrição de ${dataPt(s.data)}`} onClick={() => mudar({ subscricoes: c.subscricoes.filter((x) => x.id !== s.id) })}>×</button></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </Seccao>

        <Seccao id="ca-estimativa" titulo="Estimativa para o futuro">
          <div className="campos-orcamento">
            <Campo rotulo="Reforço por mês (€)" valor={c.reforcoMensal / 100} onMudar={(n) => mudar({ reforcoMensal: Math.round(n * 100) })} />
            <Campo rotulo="Anos" valor={c.anos} onMudar={(n) => mudar({ anos: Math.min(40, Math.max(1, Math.round(n))) })} />
            <Campo rotulo="Taxa base (%)" valor={c.taxaBase} onMudar={(n) => mudar({ taxaBase: limitarTaxaBase(n) })} />
          </div>
          <p className="detalhe">A taxa base muda todos os meses, com a Euribor a 3 meses, e está limitada a 2,5 %. A estimativa mantém a que escreveres. Em novembro de 2026 está em 2,5 %, o máximo; confirma em igcp.pt. Cada reforço começa o seu próprio prazo e os seus próprios prémios.</p>
          {c.subscricoes.length || c.reforcoMensal ? (
            <>
              <p role="status"><strong>Daqui a {ultima.ano} {ultima.ano === 1 ? 'ano' : 'anos'}: {formatarEuros(ultima.valor)}</strong>, dos quais {formatarEuros(ultima.juros)} são juros já sem IRS.</p>
              <GraficoFuturo pontos={projecao.map((l) => ({ ano: l.ano, principal: l.valor, base: l.capital }))} rotuloPrincipal="Valor estimado" rotuloBase="Capital subscrito" />
              <div className="tabela-rolar">
                <table className="tabela-orcamento">
                  <thead><tr><th scope="col">Ano</th><th scope="col">Capital</th><th scope="col">Juros líquidos</th><th scope="col">Valor</th></tr></thead>
                  <tbody>
                    {projecao.map((l) => <tr key={l.ano}><th scope="row">{l.ano === 0 ? 'Hoje' : dataPt(l.data).slice(3)}</th><td>{formatarEuros(l.capital)}</td><td>{formatarEuros(l.juros)}</td><td>{formatarEuros(l.valor)}</td></tr>)}
                  </tbody>
                </table>
              </div>
            </>
          ) : <p className="vazio">Acrescenta uma subscrição ou um reforço para ver a estimativa.</p>}
        </Seccao>

        {objetivos.some((o) => o.alvo > 0) ? (
          <Seccao id="ca-objetivos" titulo="Quando chego a cada objetivo">
            {c.reforcoMensal ? null : <p className="detalhe">Escreve um reforço por mês na estimativa para ver as datas.</p>}
            <div className="tabela-rolar">
              <table className="tabela-orcamento">
                <thead><tr><th scope="col">Objetivo</th><th scope="col">Guardado</th><th scope="col">Falta</th><th scope="col">Por mês</th><th scope="col">Chega em</th></tr></thead>
                <tbody>
                  {objetivos.filter((o) => o.alvo > 0).map((o) => {
                    const porMes = Math.round((c.reforcoMensal * o.pct) / 100)
                    const d = chegadas.get(o.id)
                    const chega = o.falta === 0 ? 'Cumprido' : d ? mesPt(d) : porMes > 0 ? 'Mais de 40 anos' : 'Sem reforço'
                    return <tr key={o.id}><th scope="row">{o.nome}</th><td>{formatarEuros(o.guardado)}</td><td>{formatarEuros(o.falta)}</td><td>{formatarEuros(porMes)}</td><td>{chega}</td></tr>
                  })}
                </tbody>
              </table>
            </div>
            <p className="detalhe">Divide o reforço pela percentagem de cada objetivo e conta o que já está guardado como se estivesse hoje nos certificados.</p>
          </Seccao>
        ) : null}

        <Seccao id="ca-regras" titulo="Como funcionam">
          <ul className="regras-ca">
            <li><strong>Garantia:</strong> dívida pública, com garantia da totalidade do capital e sem comissões.</li>
            <li><strong>Prazo:</strong> 15 anos por subscrição. No fim, capital e juros vão para a conta associada.</li>
            <li><strong>Juros:</strong> vencem de 3 em 3 meses, no dia da subscrição, e são somados ao capital já sem os 28 % de IRS.</li>
            <li><strong>Taxa:</strong> taxa base no início do trimestre mais o prémio de permanência. A base é a média da Euribor a 3 meses e fica entre 0 % e 2,5 %.</li>
            <li><strong>Prémios por ano:</strong> 2.º a 5.º: +0,25; 6.º a 9.º: +0,50; 10.º e 11.º: +1,00; 12.º e 13.º: +1,50; 14.º e 15.º: +1,75 pontos.</li>
            <li><strong>Levantar:</strong> total ou parcial, a partir do primeiro vencimento. Perdes o juro do trimestre em curso, por isso compensa pedir logo a seguir a uma data de juros. O dinheiro chega até 7 dias depois.</li>
            <li><strong>Limites:</strong> 1 unidade = 1 €. Mínimo de 100 unidades na conta e de 10 em cada subscrição; máximo de 250 000 na Série F.</li>
            <li><strong>Titular:</strong> só pessoas individuais, uma conta por pessoa. Cada um de vocês teria a sua. Só se transmitem por morte do titular.</li>
            <li><strong>Onde:</strong> AforroNet, CTT, Espaços Cidadão e BiG.</li>
          </ul>
          <p className="detalhe">Regras da Série F lidas a 06/11/2026 nas fichas de produto dos CTT e do BiG (Portaria n.º 149-A/2023). Podem mudar: confirma em igcp.pt antes de decidir. Isto são contas, não uma recomendação.</p>
        </Seccao>
      </section>
    </>
  )
}

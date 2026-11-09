import { useState, type FormEvent } from 'react'
import { formatarEuros } from '../compras/lista'
import { formatarData } from '../dados/resumoDia'
import { emFalta, ordenarEmprestimos, situacaoPrazo, totaisEmprestimos, validarPagamento } from './emprestimos'
import { CampoNumero, CampoTexto } from './OrcamentoView'
import { lerNumero } from './lerNumero'
import type { Cobranca, Orcamento } from './orcamento'

type Props = { orc: Orcamento; hoje: string; onMudar: (o: Orcamento) => void }

const dataDe = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? formatarData(d) : d)

function Cartao({ c, hoje, onMudar, onApagar }: { c: Cobranca; hoje: string; onMudar: (p: Partial<Cobranca>) => void; onApagar: () => void }) {
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  const s = situacaoPrazo(c, hoje)
  const devo = c.sentido === 'devo'

  function registar(e: FormEvent) {
    e.preventDefault()
    const v = lerNumero(valor)
    const problema = validarPagamento(c, v)
    setErro(problema ?? '')
    if (problema || v === null) return
    onMudar({ pagamentos: [...c.pagamentos, { valor: Math.round(v * 100), data: hoje }] })
    setValor('')
  }

  return (
    <article className={`cartao emprestimo prazo-${s.estado}`}>
      <div className="momento-topo">
        <h3>{devo ? 'A pagar a' : 'A receber de'} {c.nome}</h3>
        <span className="etiqueta-prazo">{s.texto}</span>
      </div>
      <p className="valor">{formatarEuros(emFalta(c))} <small>de {formatarEuros(c.valor)}</small></p>
      <p className="detalhe">{c.prazo ? `Prazo: ${formatarData(c.prazo)}` : 'Sem prazo definido'}{c.notas ? ` · ${c.notas}` : ''}</p>

      {emFalta(c) > 0 ? (
        <form className="form-lista-curta" onSubmit={registar}>
          <input inputMode="decimal" autoComplete="off" aria-label={`Pagamento de ${c.nome}`} placeholder={devo ? 'Valor pago (€)' : 'Valor recebido (€)'} value={valor} onChange={(e) => setValor(e.target.value)} />
          <button type="submit" className="secundario">Registar</button>
        </form>
      ) : null}
      {erro ? <p role="alert" className="erro">{erro}</p> : null}

      {c.pagamentos.length ? (
        <ul className="lista-linhas">
          {c.pagamentos.map((p, i) => (
            <li key={`${p.data}-${i}`} className="movimento">
              <span className="item-nome">{dataDe(p.data)}</span>
              <strong>{formatarEuros(p.valor)}</strong>
              <button type="button" className="remover" aria-label={`Apagar pagamento de ${formatarEuros(p.valor)} de ${dataDe(p.data)}`} onClick={() => onMudar({ pagamentos: c.pagamentos.filter((_, j) => j !== i) })}>×</button>
            </li>
          ))}
        </ul>
      ) : null}

      <details className="emprestimo-editar">
        <summary>Editar</summary>
        <div className="campos-orcamento">
          <label>Pessoa<CampoTexto rotulo={`Pessoa de ${c.nome}`} valor={c.nome} onMudar={(nome) => onMudar({ nome })} /></label>
          <label>Valor (€)<CampoNumero rotulo={`Valor de ${c.nome}`} valor={c.valor / 100} onMudar={(n) => onMudar({ valor: Math.round(n * 100) })} /></label>
          <label>Prazo<input type="date" autoComplete="off" aria-label={`Prazo de ${c.nome}`} value={c.prazo ?? ''} onChange={(e) => onMudar({ prazo: e.target.value || undefined })} /></label>
          <label>Notas<CampoTexto rotulo={`Notas de ${c.nome}`} valor={c.notas ?? ''} onMudar={(notas) => onMudar({ notas })} /></label>
          <label>Tipo
            <select aria-label={`Tipo de ${c.nome}`} value={devo ? 'devo' : 'receber'} onChange={(e) => onMudar({ sentido: e.target.value === 'devo' ? 'devo' : undefined })}>
              <option value="receber">Emprestei (a receber)</option>
              <option value="devo">Pedi emprestado (a pagar)</option>
            </select>
          </label>
          <button type="button" className="secundario" onClick={onApagar}>Apagar empréstimo</button>
        </div>
      </details>
    </article>
  )
}

export function EmprestimosPage({ orc, hoje, onMudar }: Props) {
  const [sentido, setSentido] = useState<'receber' | 'devo'>('receber')
  const [nome, setNome] = useState('')
  const [valor, setValor] = useState('')
  const [prazo, setPrazo] = useState('')
  const [notas, setNotas] = useState('')
  const [erro, setErro] = useState('')
  const [apagado, setApagado] = useState<{ nome: string; antes: Cobranca[] } | null>(null)
  const totais = totaisEmprestimos(orc.cobrancas, hoje)
  const mudar = (id: string, p: Partial<Cobranca>) => onMudar({ ...orc, cobrancas: orc.cobrancas.map((c) => (c.id === id ? { ...c, ...p } : c)) })

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const limpo = nome.replace(/\s+/g, ' ').trim()
    const v = lerNumero(valor)
    if (!limpo) { setErro('Escreve o nome da pessoa.'); return }
    if (!v) { setErro('Escreve o valor emprestado.'); return }
    setErro('')
    setApagado(null)
    onMudar({ ...orc, cobrancas: [...orc.cobrancas, { id: crypto.randomUUID(), nome: limpo, valor: Math.round(v * 100), pagamentos: [], ...(sentido === 'devo' ? { sentido } : {}), ...(prazo ? { prazo } : {}), ...(notas.trim() ? { notas: notas.trim() } : {}) }] })
    setNome('')
    setValor('')
    setPrazo('')
    setNotas('')
  }

  return (
    <>
      <section className="faixa" aria-label="Resumo dos empréstimos">
        <div><span>A receber</span><strong>{formatarEuros(totais.aReceber)}</strong></div>
        <div><span>A pagar</span><strong>{formatarEuros(totais.aPagar)}</strong></div>
        <div><span>Prazos em atraso</span><strong className={totais.atrasados ? 'erro' : undefined}>{totais.atrasados}</strong></div>
      </section>

      <section className="cartao bloco-financas">
        <h3>Novo empréstimo</h3>
        <form className="form-campos" onSubmit={adicionar}>
          <label>Tipo
            <select name="tipo" value={sentido} onChange={(e) => setSentido(e.target.value === 'devo' ? 'devo' : 'receber')}>
              <option value="receber">Emprestei (a receber)</option>
              <option value="devo">Pedi emprestado (a pagar)</option>
            </select>
          </label>
          <label>Pessoa<input name="pessoa" autoComplete="off" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
          <label>Valor (€)<input name="valor" inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
          <label>Prazo de pagamento<input name="prazo" type="date" autoComplete="off" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></label>
          <label className="campo-inteiro">Notas<input name="notas" autoComplete="off" maxLength={60} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>
          {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
          <button type="submit" className="campo-inteiro">Adicionar</button>
        </form>
      </section>

      {apagado ? (
        <p role="status" className="detalhe">Apagado: {apagado.nome}. <button type="button" className="ligacao" onClick={() => { onMudar({ ...orc, cobrancas: apagado.antes }); setApagado(null) }}>Anular</button></p>
      ) : null}

      {orc.cobrancas.length ? (
        <div className="grelha-emprestimos">
          {ordenarEmprestimos(orc.cobrancas, hoje).map((c) => (
            <Cartao
              key={c.id}
              c={c}
              hoje={hoje}
              onMudar={(p) => mudar(c.id, p)}
              onApagar={() => {
                setApagado({ nome: c.nome, antes: orc.cobrancas })
                onMudar({ ...orc, cobrancas: orc.cobrancas.filter((x) => x.id !== c.id) })
              }}
            />
          ))}
        </div>
      ) : <p className="vazio">Ainda não há empréstimos registados.</p>}
    </>
  )
}

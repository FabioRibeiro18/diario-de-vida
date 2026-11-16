import { useCallback, useEffect, useState } from 'react'
import { linhasIngredientes } from '../receitas/receitas'
import { alternar, formatarEnvio, separar, type Dica, type NutricionistaApi } from './nutricionista'

/** A rotina diária: cada tarefa com uma caixa; guarda logo a cada clique. */
function CartaoHoje({ api, hoje, tarefas }: { api: NutricionistaApi; hoje: string; tarefas: Dica[] }) {
  const [feitos, setFeitos] = useState<string[] | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let vivo = true
    setFeitos(null)
    api.lerRotina(hoje).then((f) => { if (vivo) setFeitos(f) }).catch(() => { if (vivo) { setFeitos([]); setErro('Não foi possível ler o que já marcaste hoje.') } })
    return () => { vivo = false }
  }, [api, hoje])

  const marcar = async (id: string) => {
    if (feitos === null) return
    const antes = feitos
    const depois = alternar(feitos, id)
    setFeitos(depois)
    setErro('')
    try {
      await api.guardarRotina(hoje, depois)
    } catch {
      setFeitos(antes)
      setErro('Não foi possível guardar. Verifica a internet e tenta de novo.')
    }
  }

  const ids = new Set(tarefas.map((t) => t.id))
  const feitas = (feitos ?? []).filter((id) => ids.has(id)).length

  return (
    <section className="cartao nutri-hoje" aria-label="Rotina de hoje">
      <div className="tema-topo">
        <h3>Hoje</h3>
        <span className="etiqueta-prazo nutri-progresso" role="status">{feitos === null ? '…' : `${feitas} de ${tarefas.length}`}</span>
      </div>
      <p className="detalhe">O que a nutricionista pediu para fazer todos os dias.</p>
      <ul className="rotina">
        {tarefas.map((t) => {
          const feito = feitos?.includes(t.id) ?? false
          return (
            <li key={t.id} className={feito ? 'feito' : undefined}>
              <label>
                <input type="checkbox" checked={feito} disabled={feitos === null} onChange={() => void marcar(t.id)} />
                <span><span className="rotina-titulo">{t.titulo}</span>{t.texto ? <><br /><span className="rotina-hora">{t.texto}</span></> : null}</span>
              </label>
            </li>
          )
        })}
      </ul>
      {feitos !== null && tarefas.length > 0 && feitas === tarefas.length ? <p className="suave" role="status">Tudo feito hoje. 💚</p> : null}
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
    </section>
  )
}

function CartaoIndicacao({ dica }: { dica: Dica }) {
  return (
    <section className="cartao nutri-cartao" aria-label={dica.titulo}>
      <h3>{dica.titulo}</h3>
      {dica.enviado_em ? <p className="detalhe">Enviado a {formatarEnvio(dica.enviado_em)}</p> : null}
      <p className="receita-texto">{dica.texto}</p>
    </section>
  )
}

function CartaoReceitaNutri({ dica, onAdicionar }: { dica: Dica; onAdicionar: () => Promise<void> }) {
  const [aAdicionar, setAAdicionar] = useState(false)
  const [erro, setErro] = useState('')
  const ingredientes = linhasIngredientes(dica.ingredientes)

  const adicionar = async () => {
    setAAdicionar(true)
    setErro('')
    try {
      await onAdicionar()
    } catch {
      setErro('Não foi possível adicionar. Verifica a internet e tenta de novo.')
    }
    setAAdicionar(false)
  }

  return (
    <section className="cartao nutri-cartao" aria-label={dica.titulo}>
      <div className="tema-topo">
        <h3>{dica.titulo}</h3>
        {dica.receita_id ? <span className="etiqueta-prazo etiqueta-receita">nas Receitas</span> : null}
      </div>
      {dica.enviado_em ? <p className="detalhe">Enviada a {formatarEnvio(dica.enviado_em)}</p> : null}
      {ingredientes.length ? <><h4>Ingredientes</h4><ul className="ingredientes">{ingredientes.map((l, i) => <li key={i}>{l}</li>)}</ul></> : null}
      {dica.texto ? <><h4>Como fazer</h4><p className="receita-texto">{dica.texto}</p></> : null}
      {erro ? <p role="alert" className="erro">{erro}</p> : null}
      <div className="acoes-linha receita-acoes">
        {dica.receita_id
          ? <p className="suave">Já está na página Receitas.</p>
          : <button type="button" disabled={aAdicionar} onClick={() => void adicionar()} aria-label={`Adicionar ${dica.titulo} às Receitas`}>{aAdicionar ? 'A adicionar…' : 'Adicionar às Receitas'}</button>}
      </div>
    </section>
  )
}

export function NutricionistaPage({ api, hoje }: { api: NutricionistaApi; hoje: string }) {
  const [dicas, setDicas] = useState<Dica[] | null>(null)
  const [erro, setErro] = useState(false)

  const carregar = useCallback(() => {
    api.listar().then((d) => {
      setDicas(d)
      setErro(false)
    }).catch(() => setErro(true))
  }, [api])

  useEffect(carregar, [carregar])

  const adicionar = (dica: Dica) => async () => {
    const nova = await api.adicionarReceita(dica)
    setDicas((ds) => (ds ?? []).map((x) => (x.id === nova.id ? nova : x)))
  }

  const { rotina, indicacoes, receitas } = separar(dicas ?? [])

  return (
    <div className="pagina">
      <div className="dia-topo">
        <h2 className="titulo-pagina">Nutricionista</h2>
      </div>
      <p className="suave nutri-intro">O que a nutricionista enviou. As receitas só passam para a página Receitas quando carregam em «Adicionar às Receitas».</p>
      {erro ? <p role="alert" className="erro">Não foi possível carregar as dicas. Verifica a internet e <button type="button" className="secundario" onClick={carregar}>tenta de novo</button>.</p> : null}
      {!erro && dicas === null ? <p role="status" className="vazio">A carregar…</p> : null}
      {dicas !== null && dicas.length === 0 ? <p className="vazio">Ainda não há dicas da nutricionista.</p> : null}
      {rotina.length ? <CartaoHoje api={api} hoje={hoje} tarefas={rotina} /> : null}
      {indicacoes.length ? (
        <section aria-labelledby="nutri-indicacoes">
          <h3 id="nutri-indicacoes" className="nutri-seccao">Indicações</h3>
          <div className="cartoes nutri-grelha">{indicacoes.map((d) => <CartaoIndicacao key={d.id} dica={d} />)}</div>
        </section>
      ) : null}
      {receitas.length ? (
        <section aria-labelledby="nutri-receitas">
          <h3 id="nutri-receitas" className="nutri-seccao">Receitas</h3>
          <div className="cartoes nutri-grelha">{receitas.map((d) => <CartaoReceitaNutri key={d.id} dica={d} onAdicionar={adicionar(d)} />)}</div>
        </section>
      ) : null}
    </div>
  )
}

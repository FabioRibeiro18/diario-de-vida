import { useState, type FormEvent } from 'react'
import { formatarData, somarDias } from '../dados/resumoDia'
import { MOMENTOS_EMENTA, definirRefeicao, emFalta, guardarReceita, porNaListaDeCompras, removerReceita, semanaDe } from './ementa'
import type { Lista, ListaStore, Novo } from './lista'

type Props = {
  store: ListaStore
  lista: Lista
  hoje: string
  chave: string
  novo: () => Novo
  comDesfazer: (texto: string, alteracao: () => void) => void
}

export function EmentaPainel({ store, lista, hoje, chave, novo, comDesfazer }: Props) {
  const [inicio, setInicio] = useState(hoje)
  const [nome, setNome] = useState('')
  const [ingredientes, setIngredientes] = useState('')
  const [erro, setErro] = useState('')
  const dias = semanaDe(inicio)
  const receitas = lista.receitas ?? []
  const falta = emFalta(lista, chave, dias)
  const textoDe = (data: string, momento: string) => lista.ementa?.find((r) => r.id === `${data}|${momento}`)?.texto ?? ''

  function submeter(e: FormEvent) {
    e.preventDefault()
    const r = guardarReceita(lista, nome, ingredientes, novo().id)
    if ('erro' in r) {
      setErro(r.erro)
      return
    }
    setErro('')
    store.alterar(() => r.lista)
    setNome('')
    setIngredientes('')
  }

  function editar(id: string) {
    const r = receitas.find((x) => x.id === id)
    if (!r) return
    setNome(r.nome)
    setIngredientes(r.ingredientes.join('\n'))
    setErro('')
  }

  return (
    <div className="dia-colunas">
      <section className="cartao dia-principal" aria-label="Ementa da semana">
        <div className="dia-topo">
          <h3>Ementa da semana</h3>
          <div className="dia-nav">
            <button type="button" className="secundario quadrado" aria-label="Semana anterior" onClick={() => setInicio(somarDias(inicio, -7))}>‹</button>
            <button type="button" className="secundario quadrado" aria-label="Semana seguinte" onClick={() => setInicio(somarDias(inicio, 7))}>›</button>
          </div>
        </div>
        <datalist id="receitas-ementa">{receitas.map((r) => <option key={r.id} value={r.nome} />)}</datalist>
        <div className="ementa">
          {dias.map((d) => (
            <div className="ementa-dia" key={d}>
              <strong>{formatarData(d)}{d === hoje ? ' · hoje' : ''}</strong>
              {MOMENTOS_EMENTA.map((m) => (
                <input
                  key={`${d}|${m.id}|${textoDe(d, m.id)}`}
                  name={`ementa-${d}-${m.id}`}
                  list="receitas-ementa"
                  autoComplete="off"
                  aria-label={`${m.nome} de ${formatarData(d)}`}
                  placeholder={m.nome}
                  defaultValue={textoDe(d, m.id)}
                  onBlur={(e) => store.alterar((l) => definirRefeicao(l, d, m.id, e.target.value))}
                />
              ))}
            </div>
          ))}
        </div>
        {falta.length ? (
          <div className="acoes ementa-falta">
            <p className="detalhe">Em falta para esta semana: {falta.join(', ')}.</p>
            <button type="button" onClick={() => comDesfazer(falta.length === 1 ? '1 ingrediente na lista' : `${falta.length} ingredientes na lista`, () => store.alterar((l) => porNaListaDeCompras(l, chave, falta, novo)))}>Pôr na lista de compras</button>
          </div>
        ) : <p className="detalhe">Escolhe uma receita numa refeição e os ingredientes em falta aparecem aqui, já sem o que tens na despensa.</p>}
      </section>

      <section className="cartao dia-lateral" aria-label="Receitas">
        <h3>Receitas</h3>
        <form className="form-campos" onSubmit={submeter}>
          <label className="campo-inteiro">Nome<input name="receita" autoComplete="off" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
          <label className="campo-inteiro">Ingredientes, um por linha<textarea name="ingredientes" rows={4} value={ingredientes} onChange={(e) => setIngredientes(e.target.value)} /></label>
          {erro ? <p role="alert" className="erro campo-inteiro">{erro}</p> : null}
          <button type="submit" className="secundario campo-inteiro">Guardar receita</button>
        </form>
        {receitas.length ? (
          <ul className="lista-linhas">
            {receitas.map((r) => (
              <li key={r.id} className="movimento">
                <button type="button" className="ligacao item-nome" onClick={() => editar(r.id)}>{r.nome}</button>
                <button type="button" className="remover" aria-label={`Apagar ${r.nome}`} onClick={() => comDesfazer(`Receita apagada: ${r.nome}`, () => store.alterar((l) => removerReceita(l, r.id)))}>×</button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  )
}

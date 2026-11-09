import { useState, type FormEvent } from 'react'
import { formatarData } from '../dados/resumoDia'
import {
  CONTAS_APAGAO,
  DIAS_RESERVA,
  EMENTA_APAGAO,
  FASES_APAGAO,
  MESES_REVISAO,
  NOTA_EMENTA,
  NOTA_LAREIRA,
  adicionarItemKit,
  alterarItemKit,
  avisosApagao,
  definirMesesRevisao,
  emFalta,
  estadoValidade,
  marcarRevisto,
  planoDe,
  porGrupo,
  porPreparar,
  proximaRevisao,
  removerItemKit,
} from './apagao'
import { adicionarItem, estaNaLista, type Lista, type ListaStore } from './lista'
import type { ItemKit } from './apagao'

type Props = {
  store: ListaStore
  lista: Lista
  hoje: string
  comDesfazer: (texto: string, alteracao: () => void) => void
}

const novo = () => ({ id: crypto.randomUUID(), agora: Date.now() })

export function ApagaoPainel({ store, lista, hoje, comDesfazer }: Props) {
  const [nome, setNome] = useState('')
  const [qtd, setQtd] = useState('')
  const plano = planoDe(lista)
  const avisos = avisosApagao(plano, hoje)
  const proxima = proximaRevisao(plano)
  const meses = plano.mesesRevisao ?? MESES_REVISAO
  const tenho = plano.kit.length - avisos.emFalta
  const chave = hoje.slice(0, 7)
  const falta = emFalta(plano)
  const preparar = porPreparar(plano)
  const porPor = falta.filter((x) => !estaNaLista(lista, chave, x.nome))

  function porNaLista(itens: ItemKit[]) {
    store.alterar((l) => itens.reduce((acc, x) => adicionarItem(acc, chave, x.nome, x.paraLista ?? '', '', novo()).lista, l))
  }

  function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    store.alterar((l) => adicionarItemKit(l, nome, qtd, novo()))
    setNome('')
    setQtd('')
  }

  return (
    <div className="dia-colunas">
      <main className="dia-principal">
        <section className="cartao">
          <div className="momento-topo"><h3>Kit de emergência</h3><span className="estado">{tenho} de {plano.kit.length} em casa</span></div>
          <p className="detalhe">{`O suficiente para aguentarem ${DIAS_RESERVA} dias sem luz, os dois e o gato.`} Marca o que já tens e põe a validade no que se estraga.</p>
          {avisos.validades.length ? (
            <ul className="apagao-avisos" aria-label="Validades">
              {avisos.validades.map(({ item, estado }) => (
                <li key={item.id} className={estado}>{item.nome}: {estado === 'passou' ? 'passou da validade' : 'acaba em breve'} ({formatarData(item.validade!)})</li>
              ))}
            </ul>
          ) : null}
          {porGrupo(plano.kit).map((g) => (
            <div key={g.id} className="grupo-lista">
              <h4>{g.nome}</h4>
              <ul className="itens apagao-kit">
            {g.itens.map((x) => {
              const estado = estadoValidade(x, hoje)
              return (
                <li key={x.id} className="linha-apagao">
                  <label className="opcao item-nome">
                    <input type="checkbox" checked={x.tem} onChange={(e) => store.alterar((l) => alterarItemKit(l, x.id, { tem: e.target.checked }))} />
                    <span>
                      {x.nome}
                      {x.qtd ? <small className="detalhe"> · {x.qtd}</small> : null}
                    </span>
                  </label>
                  <label className={`apagao-validade ${estado ?? ''}`}>
                    Validade
                    <input
                      type="date"
                      aria-label={`Validade de ${x.nome}`}
                      value={x.validade ?? ''}
                      onChange={(e) => store.alterar((l) => alterarItemKit(l, x.id, { validade: e.target.value || undefined }))}
                    />
                  </label>
                  <button type="button" className="remover" aria-label={`Retirar ${x.nome} do kit`} onClick={() => comDesfazer(`Retirado do kit: ${x.nome}`, () => store.alterar((l) => removerItemKit(l, x.id)))}>×</button>
                </li>
              )
            })}
              </ul>
            </div>
          ))}
          <form className="form-despensa" onSubmit={adicionar}>
            <input autoComplete="off" aria-label="Novo item do kit" placeholder="Outro item" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input autoComplete="off" aria-label="Quantidade do novo item" placeholder="Quantidade" value={qtd} onChange={(e) => setQtd(e.target.value)} />
            <button type="submit" className="secundario">Adicionar</button>
          </form>
        </section>

        <section className="cartao">
          <h3>Ementa dos {DIAS_RESERVA} dias</h3>
          <p className="detalhe">{NOTA_EMENTA}</p>
          <p className="detalhe">{NOTA_LAREIRA}</p>
          {EMENTA_APAGAO.map((d) => (
            <details key={d.dia} className="apagao-dia" open={d.dia === 1}>
              <summary>Dia {d.dia}</summary>
              <dl className="apagao-refeicoes">
                {d.refeicoes.map((r) => (
                  <div key={r.momento}><dt>{r.momento}</dt><dd>{r.texto}</dd></div>
                ))}
              </dl>
            </details>
          ))}
        </section>

        <section className="cartao">
          <h3>O que fazer num apagão</h3>
          {FASES_APAGAO.map((f) => (
            <div key={f.fase} className="apagao-fase">
              <h4>{f.fase}</h4>
              <ol className="apagao-passos">
                {f.passos.map((p) => (
                  <li key={p.titulo}><strong>{p.titulo}</strong><span className="detalhe">{p.detalhe}</span></li>
                ))}
              </ol>
            </div>
          ))}
        </section>

        <section className="cartao">
          <h3>As contas do plano</h3>
          <p className="detalhe">De onde vêm as quantidades do kit.</p>
          <dl className="apagao-contas">
            {CONTAS_APAGAO.map((c) => (
              <div key={c.titulo}><dt>{c.titulo}</dt><dd>{c.texto}</dd></div>
            ))}
          </dl>
        </section>
      </main>

      <aside className="dia-lateral" aria-label="Falta comprar e revisão do kit">
        <section className="cartao">
          <div className="momento-topo"><h3>Falta comprar ({falta.length})</h3></div>
          {falta.length ? (
            <>
              <ul className="itens apagao-falta">
                {falta.map((x) => (
                  <li key={x.id}>
                    <span>{x.nome}{x.paraLista || x.qtd ? <small className="detalhe"> · {x.paraLista ?? x.qtd}</small> : null}</span>
                    {estaNaLista(lista, chave, x.nome)
                      ? <small className="estado">Na lista</small>
                      : <button type="button" className="sugestao" aria-label={`Pôr ${x.nome} na lista de compras`} onClick={() => porNaLista([x])}>Pôr na lista</button>}
                  </li>
                ))}
              </ul>
              {porPor.length > 1 ? <div className="acoes"><button type="button" className="secundario" onClick={() => porNaLista(porPor)}>Pôr tudo na lista de compras</button></div> : null}
              <p className="detalhe">Vai para a lista de compras deste mês. Quando o tiveres em casa, marca-o no kit.</p>
            </>
          ) : <p className="vazio">Já não falta comprar nada.</p>}
        </section>

        {preparar.length ? (
          <section className="cartao">
            <h3>Falta preparar ({preparar.length})</h3>
            <ul className="itens apagao-falta">
              {preparar.map((x) => (
                <li key={x.id}><span>{x.nome}<small className="detalhe"> · {x.qtd}</small></span></li>
              ))}
            </ul>
            <p className="detalhe">Não se compra: faz-se em casa. Quando estiver pronto, marca-o no kit.</p>
          </section>
        ) : null}

        <section className="cartao">
          <h3>Revisão</h3>
          {avisos.revisao === 'nunca' ? <p role="status" className="apagao-alerta">Ainda não reviste o kit.</p> : null}
          {avisos.revisao === 'em-atraso' ? <p role="status" className="apagao-alerta">Está na altura de rever o kit.</p> : null}
          <dl className="metricas">
            <div><dt>Última</dt><dd>{plano.revistoEm ? formatarData(plano.revistoEm) : '—'}</dd></div>
            <div><dt>Próxima</dt><dd>{proxima ? formatarData(proxima) : '—'}</dd></div>
          </dl>
          <label className="apagao-intervalo">
            Rever a cada
            <select aria-label="Intervalo da revisão" value={meses} onChange={(e) => store.alterar((l) => definirMesesRevisao(l, Number(e.target.value)))}>
              {[3, 6, 12].map((m) => <option key={m} value={m}>{m} meses</option>)}
            </select>
          </label>
          <p className="detalhe">Ao rever: confirma as validades, testa as lanternas e o rádio, carrega as powerbanks, troca a água e renova a medicação de reserva. No dia a dia, mantém o depósito do carro acima de metade.</p>
          <div className="acoes"><button type="button" className="secundario" onClick={() => store.alterar((l) => marcarRevisto(l, hoje))}>Revi o kit hoje</button></div>
        </section>
      </aside>
    </div>
  )
}

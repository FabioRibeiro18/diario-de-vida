import { useEffect, useMemo, useState } from 'react'
import { formatarData, somarDias } from '../dados/resumoDia'
import { MOMENTOS_EMENTA, definirRefeicao, emFalta, lerIngredientes, porNaListaDeCompras, semanaDe } from './ementa'
import type { Lista, ListaStore, Novo } from './lista'

type Props = {
  store: ListaStore
  lista: Lista
  hoje: string
  chave: string
  novo: () => Novo
  comDesfazer: (texto: string, alteracao: () => void) => void
  /** As receitas vêm da aba Receitas; as antigas guardadas na lista continuam a contar. */
  listarReceitas?: () => Promise<{ nome: string; ingredientes: string }[]>
}

export function EmentaPainel({ store, lista, hoje, chave, novo, comDesfazer, listarReceitas }: Props) {
  const [inicio, setInicio] = useState(hoje)
  const [daAba, setDaAba] = useState<{ nome: string; ingredientes: string[] }[]>([])
  const dias = semanaDe(inicio)

  useEffect(() => {
    if (!listarReceitas) return
    let ativo = true
    listarReceitas()
      .then((rs) => { if (ativo) setDaAba(rs.map((r) => ({ nome: r.nome, ingredientes: lerIngredientes(r.ingredientes) }))) })
      .catch(() => {})
    return () => { ativo = false }
  }, [listarReceitas])

  // As da aba Receitas ganham às antigas com o mesmo nome.
  const receitas = useMemo(() => {
    const nomes = new Set(daAba.map((r) => r.nome.trim().toLowerCase()))
    return [...daAba, ...(lista.receitas ?? []).filter((r) => !nomes.has(r.nome.trim().toLowerCase()))]
  }, [daAba, lista.receitas])
  const falta = emFalta(lista, chave, dias, receitas)
  const textoDe = (data: string, momento: string) => lista.ementa?.find((r) => r.id === `${data}|${momento}`)?.texto ?? ''

  return (
    <section className="cartao" aria-label="Ementa da semana">
      <div className="dia-topo">
        <h3>Ementa da semana</h3>
        <div className="dia-nav">
          <button type="button" className="secundario quadrado" aria-label="Semana anterior" onClick={() => setInicio(somarDias(inicio, -7))}>‹</button>
          <button type="button" className="secundario quadrado" aria-label="Semana seguinte" onClick={() => setInicio(somarDias(inicio, 7))}>›</button>
        </div>
      </div>
      <datalist id="receitas-ementa">{receitas.map((r) => <option key={r.nome} value={r.nome} />)}</datalist>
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
      ) : <p className="detalhe">Escolhe uma receita da aba Receitas numa refeição e os ingredientes em falta aparecem aqui, já sem o que tens na despensa.</p>}
    </section>
  )
}

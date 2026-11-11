import { useCallback, useEffect, useMemo, useState } from 'react'
import { formatarData, somarDias } from '../dados/resumoDia'
import { MOMENTOS_EMENTA, definirRefeicao, emFalta, evitadosEm, lerIngredientes, nomesEvitar, porNaListaDeCompras, semanaDe } from './ementa'
import type { Lista, ListaStore, Novo } from './lista'
import type { Estimativa } from '../ia/ia'
import { useEstimativa } from '../ia/useEstimativa'

function KcalPrato({ texto, calcularKcal, onKcal }: { texto: string; calcularKcal: (nome: string) => Promise<Estimativa>; onKcal: (kcal: number | null) => void }) {
  const { kcal, estado } = useEstimativa(texto, calcularKcal)
  useEffect(() => { onKcal(kcal) }, [kcal, onKcal])
  if (!texto) return null
  return <small className="ementa-kcal" title={estado || undefined}>{kcal !== null ? `~${kcal} kcal` : estado}</small>
}

type Props = {
  store: ListaStore
  lista: Lista
  hoje: string
  chave: string
  novo: () => Novo
  comDesfazer: (texto: string, alteracao: () => void) => void
  /** As receitas vêm da aba Receitas; as antigas guardadas na lista continuam a contar. */
  listarReceitas?: () => Promise<{ nome: string; ingredientes: string }[]>
  /** Calorias estimadas pela IA para cada prato (o mesmo cálculo do registo de refeições). */
  calcularKcal?: (nome: string) => Promise<Estimativa>
}

export function EmentaPainel({ store, lista, hoje, chave, novo, comDesfazer, listarReceitas, calcularKcal }: Props) {
  const [inicio, setInicio] = useState(hoje)
  const [kcal, setKcal] = useState<Record<string, number | null>>({})
  const guardarKcal = useCallback((id: string, v: number | null) => setKcal((k) => (k[id] === v ? k : { ...k, [id]: v })), [])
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
  const evitar = useMemo(() => nomesEvitar(lista), [lista])
  // Receitas com algo da lista «Não gostamos» não são sugeridas; se alguém as escrever à mão, fica o aviso.
  const problemas = useMemo(() => new Map(receitas.map((r) => [r.nome.trim().toLowerCase(), evitadosEm(r.ingredientes, evitar)])), [receitas, evitar])
  const sugeridas = receitas.filter((r) => !problemas.get(r.nome.trim().toLowerCase())?.length)
  const avisoDe = (texto: string) => problemas.get(texto.trim().toLowerCase()) ?? evitadosEm([texto], evitar)
  const falta = emFalta(lista, chave, dias, receitas)
  const textoDe = (data: string, momento: string) => lista.ementa?.find((r) => r.id === `${data}|${momento}`)?.texto ?? ''

  function totalDoDia(d: string): string {
    const valores = MOMENTOS_EMENTA.map((m) => (textoDe(d, m.id) ? kcal[`${d}|${m.id}`] ?? null : 0))
    const soma = valores.reduce<number>((s, v) => s + (v ?? 0), 0)
    return soma > 0 ? ` · ~${soma} kcal` : ''
  }

  return (
    <section className="cartao" aria-label="Ementa da semana">
      <div className="dia-topo">
        <h3>Ementa da semana</h3>
        <div className="dia-nav">
          <button type="button" className="secundario quadrado" aria-label="Semana anterior" onClick={() => setInicio(somarDias(inicio, -7))}>‹</button>
          <button type="button" className="secundario quadrado" aria-label="Semana seguinte" onClick={() => setInicio(somarDias(inicio, 7))}>›</button>
        </div>
      </div>
      <datalist id="receitas-ementa">{sugeridas.map((r) => <option key={r.nome} value={r.nome} />)}</datalist>
      <div className="ementa">
        {dias.map((d) => (
          <div className="ementa-dia" key={d}>
            <strong>{formatarData(d)}{d === hoje ? ' · hoje' : ''}{calcularKcal ? totalDoDia(d) : ''}</strong>
            {MOMENTOS_EMENTA.map((m) => (
              <div className="ementa-prato" key={m.id}>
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
              {avisoDe(textoDe(d, m.id)).length ? <small className="ementa-evitar" role="note">Tem {avisoDe(textoDe(d, m.id)).join(', ')}, da lista Não gostamos.</small> : null}
              {calcularKcal ? <KcalPrato texto={textoDe(d, m.id)} calcularKcal={calcularKcal} onKcal={(v) => guardarKcal(`${d}|${m.id}`, v)} /> : null}
              </div>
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

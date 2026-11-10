import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  EMENTA_APAGAO,
  KIT_SUGERIDO,
  porPreparar,
  adicionarItemKit,
  alterarItemKit,
  avisosApagao,
  emFalta,
  guardarApagaoAtivo,
  juntarApagao,
  lerApagaoAtivo,
  marcarRevisto,
  planoDe,
  proximaRevisao,
  removerItemKit,
  somarMeses,
  contasApagao,
  definirDias,
  ementaApagao,
  kitSugerido,
} from './apagao'
import { ApagaoCard } from '../conta/ApagaoCard'
import { RECOMENDACOES, orcamentoEmFalta, sugestao } from './apagaoLojas'
import { ComprasPage } from './ComprasPage'
import { juntarListas } from './juntar'
import { LISTA_VAZIA, adicionarItem, criarListaStore, estaNaLista, mesDe, validarLista, type Lista } from './lista'
import { partesCasa } from './partesCasa'

function memoria() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('Plano Apagão: dados', () => {
  it('começa com o kit sugerido sem gravar nada até haver uma alteração', () => {
    expect(planoDe(LISTA_VAZIA).kit).toEqual(KIT_SUGERIDO)
    expect(LISTA_VAZIA.apagao).toBeUndefined()
    const l = alterarItemKit(LISTA_VAZIA, 'k-agua', { tem: true })
    expect(l.apagao?.kit.find((x) => x.id === 'k-agua')?.tem).toBe(true)
    expect(l.apagao?.kit).toHaveLength(KIT_SUGERIDO.length)
  })

  it('adiciona, retira e limpa a validade', () => {
    let l = adicionarItemKit(LISTA_VAZIA, '  Gás de campismo ', '1 botija', { id: 'n1', agora: 1 })
    expect(planoDe(l).kit.at(-1)).toEqual({ id: 'n1', nome: 'Gás de campismo', qtd: '1 botija', tem: false, grupo: 'outros' })
    expect(adicionarItemKit(l, '   ', '', { id: 'n2', agora: 2 })).toBe(l)
    l = alterarItemKit(l, 'n1', { validade: '2027-01-01' })
    l = alterarItemKit(l, 'n1', { validade: undefined })
    expect('validade' in planoDe(l).kit.find((x) => x.id === 'n1')!).toBe(false)
    l = removerItemKit(l, 'n1')
    expect(planoDe(l).kit.some((x) => x.id === 'n1')).toBe(false)
  })

  it('soma meses sem passar do fim do mês', () => {
    expect(somarMeses('2026-08-31', 6)).toBe('2027-02-28')
    expect(somarMeses('2026-11-08', 12)).toBe('2027-11-08')
  })

  it('avisa da revisão e das validades', () => {
    const hoje = '2026-11-08'
    expect(avisosApagao(planoDe(LISTA_VAZIA), hoje).revisao).toBe('nunca')
    let l = marcarRevisto(LISTA_VAZIA, '2026-05-08')
    expect(proximaRevisao(planoDe(l))).toBe('2026-11-08')
    expect(avisosApagao(planoDe(l), hoje).revisao).toBe('em-atraso')
    l = marcarRevisto(l, hoje)
    l = alterarItemKit(l, 'k-agua', { validade: '2026-11-20' })
    l = alterarItemKit(l, 'k-pilhas', { validade: '2026-10-01' })
    l = alterarItemKit(l, 'k-comida', { validade: '2027-06-01' })
    const a = avisosApagao(planoDe(l), hoje)
    expect(a.revisao).toBeNull()
    expect(a.validades.map((v) => [v.item.id, v.estado])).toEqual([['k-agua', 'a-acabar'], ['k-pilhas', 'passou']])
  })

  it('sobrevive à validação e descarta lixo', () => {
    const l = { ...LISTA_VAZIA, apagao: { kit: [{ id: 'a', nome: 'Água', qtd: '6 L', tem: true, validade: 'amanhã' }, { nome: 'sem id' }], revistoEm: '2026-11-08', mesesRevisao: 3 } }
    expect(validarLista(l)?.apagao).toEqual({ kit: [{ id: 'a', nome: 'Água', qtd: '6 L', tem: true }], revistoEm: '2026-11-08', mesesRevisao: 3 })
    expect(validarLista(LISTA_VAZIA)?.apagao).toBeUndefined()
  })

  it('um plano guardado recebe os textos novos sem perder o que foi marcado', () => {
    const antigo: Lista = {
      ...LISTA_VAZIA,
      apagao: {
        kit: [
          { id: 'k-c-atum', nome: 'Atum em lata', qtd: '20 latas', tem: true, validade: '2028-01-01' },
          { id: 'k-velho', nome: 'Sugestão que já não existe', qtd: '', tem: false },
          { id: 'u-1', nome: 'Velas de aniversário', qtd: '', tem: true },
        ],
        retirados: ['k-jogos'],
      },
    }
    const kit = planoDe(antigo).kit
    const atum = kit.find((x) => x.id === 'k-c-atum')!
    expect(atum.qtd).toBe('10 latas: 2 por dia')
    expect([atum.tem, atum.validade]).toEqual([true, '2028-01-01'])
    expect(kit.some((x) => x.id === 'k-velho')).toBe(false)
    expect(kit.some((x) => x.id === 'k-jogos')).toBe(false)
    expect(kit.some((x) => x.id === 'k-solar')).toBe(true)
    expect(kit.at(-1)?.id).toBe('u-1')
    const semSolar = removerItemKit(antigo, 'k-solar')
    expect(semSolar.apagao?.retirados).toEqual(['k-jogos', 'k-solar'])
    expect(planoDe(semSolar).kit.some((x) => x.id === 'k-solar')).toBe(false)
  })

  it('o que só se prepara não vai para a lista de compras', () => {
    const p = planoDe(LISTA_VAZIA)
    expect(emFalta(p).some((x) => x.id === 'k-medicacao-lista')).toBe(false)
    expect(porPreparar(p).map((x) => x.id)).toEqual(['k-medicacao-lista', 'k-l-inspecao', 'k-l-teste', 'k-documentos-copias'])
  })

  it('as quantidades batem com a ementa', () => {
    const texto = EMENTA_APAGAO.flatMap((d) => d.refeicoes.map((r) => r.texto)).join(' ')
    const contar = (s: string) => texto.split(s).length - 1
    expect(contar('2 latas de atum')).toBe(5) // 10 latas
    expect(contar('1 lata de salsichas')).toBe(5)
    expect(contar('Salada de grão') + contar('Grão (1 frasco)')).toBe(5)
    expect(contar('pêssego')).toBe(2)
    expect(contar('ananás')).toBe(3)
  })

  it('retirado num computador não volta pelo outro', () => {
    const base = alterarItemKit(LISTA_VAZIA, 'k-agua', { tem: true })
    const local = removerItemKit(base, 'k-jogos')
    const remota = alterarItemKit(base, 'k-jogos', { tem: true })
    const junto = juntarListas(base, local, remota).apagao!
    expect(junto.retirados).toEqual(['k-jogos'])
    expect(planoDe({ ...LISTA_VAZIA, apagao: junto }).kit.some((x) => x.id === 'k-jogos')).toBe(false)
  })

  it('junta as alterações dos dois computadores', () => {
    const base = alterarItemKit(LISTA_VAZIA, 'k-agua', { tem: false })
    const local = alterarItemKit(marcarRevisto(base, '2026-11-01'), 'k-agua', { tem: true })
    const remota = adicionarItemKit(alterarItemKit(marcarRevisto(base, '2026-11-05'), 'k-radio', { tem: true }), 'Velas', '', { id: 'v', agora: 1 })
    const junto = juntarListas(base, local, remota).apagao!
    expect(junto.kit.find((x) => x.id === 'k-agua')?.tem).toBe(true)
    expect(junto.kit.find((x) => x.id === 'k-radio')?.tem).toBe(true)
    expect(junto.kit.some((x) => x.id === 'v')).toBe(true)
    expect(junto.revistoEm).toBe('2026-11-05')
    expect(juntarApagao(undefined, undefined, planoDe(remota))).toEqual(planoDe(remota))
  })

  it('a opção fica guardada por computador e esconde a parte em Casa', () => {
    const s = memoria()
    expect(lerApagaoAtivo(s)).toBe(false)
    guardarApagaoAtivo(s, true)
    expect(lerApagaoAtivo(s)).toBe(true)
    expect(partesCasa({ receitas: true, partilha: true }).some((p) => p.id === 'apagao')).toBe(false)
    expect(partesCasa({ receitas: true, partilha: true, apagao: true }).some((p) => p.id === 'apagao')).toBe(true)
  })

  it('as quantidades acompanham os dias de reserva', () => {
    const qtd = (dias: number, id: string) => kitSugerido(dias).find((x) => x.id === id)
    expect(kitSugerido(5)).toEqual(KIT_SUGERIDO)
    expect(qtd(10, 'k-c-atum')?.qtd).toBe('20 latas: 2 por dia')
    expect(qtd(10, 'k-agua')?.paraLista).toBe('11 garrafões')
    expect(qtd(1, 'k-c-grao')?.qtd).toBe('1 frasco: 1 por dia')
    expect(qtd(1, 'k-c-ananas')).toBeUndefined()
    expect(qtd(3, 'k-l-lenha')?.paraLista).toBe('36 kg')
    expect(qtd(7, 'k-c-tostas')?.paraLista).toBe('1,75 kg')
    expect(kitSugerido(99)).toEqual(kitSugerido(14))
    for (const d of [1, 3, 7, 14]) for (const x of kitSugerido(d)) expect((x.paraLista ?? '').length).toBeLessThanOrEqual(14)
    const ementa = ementaApagao(8)
    expect(ementa).toHaveLength(8)
    const texto = ementa.flatMap((d) => d.refeicoes.map((r) => r.texto)).join(' ')
    expect(texto.split('2 latas de atum').length - 1).toBe(8)
    expect(contasApagao(3).find((c) => c.titulo === 'Água')?.texto).toContain('= 15 L')
  })

  it('aumentar os dias avisa do que já não chega e diminuir não desmarca', () => {
    let l = alterarItemKit(LISTA_VAZIA, 'k-c-atum', { tem: true })
    l = alterarItemKit(l, 'k-abre-latas', { tem: true })
    l = definirDias(l, 10)
    let p = planoDe(l)
    expect(p.dias).toBe(10)
    expect(emFalta(p).map((x) => x.id)).toContain('k-c-atum')
    expect(emFalta(p).map((x) => x.id)).not.toContain('k-abre-latas')
    l = alterarItemKit(l, 'k-c-atum', { tem: true })
    expect(emFalta(planoDe(l)).map((x) => x.id)).not.toContain('k-c-atum')
    l = definirDias(l, 3)
    p = planoDe(l)
    expect(p.kit.find((x) => x.id === 'k-c-atum')?.tem).toBe(true)
    expect(emFalta(p).map((x) => x.id)).not.toContain('k-c-atum')
    expect(validarLista(l)?.apagao?.dias).toBe(3)
  })

  it('o que se gasta por dia muda logo de um dia para o outro', () => {
    const qtd = (dias: number) => new Map(kitSugerido(dias).map((x) => [x.id, x.qtd]))
    const a = qtd(4)
    const b = qtd(5)
    const mudaram = [...b.keys()].filter((id) => a.get(id) !== b.get(id))
    for (const id of ['k-agua', 'k-c-atum', 'k-c-leite', 'k-h-papel', 'k-medicamentos', 'k-dinheiro', 'k-l-lenha', 'k-gato-racao', 'k-f-maos', 'k-c-descartaveis']) expect(mudaram).toContain(id)
  })

  it('mudar os dias atualiza o que já estava na lista de compras', () => {
    let l = adicionarItem(LISTA_VAZIA, '2026-11', 'Atum em lata (cerca de 120 g)', '10 latas', '', { id: 'a', agora: 1 }).lista
    l = adicionarItem(l, '2026-11', 'Leite', '6 L', '', { id: 'b', agora: 2 }).lista
    l = definirDias(l, 8, '2026-11')
    const itens = mesDe(l, '2026-11').items
    expect(itens.find((x) => x.id === 'a')?.qty).toBe('16 latas')
    expect(itens.find((x) => x.id === 'b')?.qty).toBe('6 L')
  })

  it('sugere produto, loja e preço, com as embalagens certas para os dias', () => {
    const item = (id: string) => KIT_SUGERIDO.find((x) => x.id === id)!
    expect(sugestao(item('k-c-atum'), 5)).toMatchObject({ loja: 'Continente', embalagens: 10, total: 940 })
    expect(sugestao(item('k-c-tostas'), 5)?.embalagens).toBe(6) // 1250 g em pacotes de 225 g
    expect(sugestao(item('k-pilhas'), 5)?.embalagens).toBe(1)
    expect(sugestao(item('k-pilhas'), 14)?.embalagens).toBe(2)
    expect(sugestao(item('k-l-lenha'), 5)).toBeNull()
    for (const [id, r] of Object.entries(RECOMENDACOES)) {
      expect(KIT_SUGERIDO.some((x) => x.id === id), id).toBe(true)
      expect(r.link).toMatch(/^https:\/\/www\.(continente|decathlon|worten)\.pt\//)
      expect(r.centimos).toBeGreaterThan(0)
    }
    const o = orcamentoEmFalta(planoDe(LISTA_VAZIA), 5)
    expect(o.total).toBe(o.porLoja.reduce((t, l) => t + l.total, 0))
    expect(o.porLoja.map((l) => l.loja).sort()).toEqual(['Continente', 'Decathlon', 'Worten'])
    expect(orcamentoEmFalta(planoDe(LISTA_VAZIA), 10).total).toBeGreaterThan(o.total)
  })

  it('os dias escolhidos num computador chegam ao outro', () => {
    const base = alterarItemKit(LISTA_VAZIA, 'k-agua', { tem: true })
    const local = definirDias(base, 7)
    const remota = alterarItemKit(base, 'k-radio', { tem: true })
    expect(juntarListas(base, local, remota).apagao?.dias).toBe(7)
  })
})

describe('Plano Apagão: ecrã', () => {
  function pagina(apagao: boolean, inicial: Lista = LISTA_VAZIA) {
    let guardada: Lista = inicial
    const remoto = { ler: async () => guardada, gravar: async (l: Lista) => { guardada = l } }
    const store = criarListaStore(remoto, memoria(), 'u1')
    render(<ComprasPage store={store} hoje="2026-11-08" copiar={async () => {}} guardarFicheiro={() => {}} uid="u1" armazem={memoria()} pedirLocal={async () => ''} lerPagina={async () => ''} apagao={apagao} />)
    return store
  }

  it('só aparece em Casa depois de ativado', () => {
    pagina(false)
    expect(screen.queryByRole('button', { name: 'Plano Apagão' })).toBeNull()
  })

  it('marca um item, revê o kit e mostra o que fazer', async () => {
    const store = pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Plano Apagão' }))
    expect(screen.getByText('Ainda não reviste o kit.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'O que fazer num apagão' })).toBeTruthy()
    await userEvent.click(screen.getAllByRole('checkbox', { name: /Pilhas alcalinas AA/ })[0])
    expect(planoDe(store.obter()).kit.find((x) => x.id === 'k-pilhas')?.tem).toBe(true)
    expect(screen.queryByRole('button', { name: 'Pôr Pilhas alcalinas AA na lista de compras' })).toBeNull()
    await userEvent.type(screen.getByRole('textbox', { name: 'Novo item do kit' }), 'Gás de campismo')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(screen.getByRole('checkbox', { name: /Gás de campismo/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Revi o kit hoje' }))
    expect(screen.queryByText('Ainda não reviste o kit.')).toBeNull()
    expect(planoDe(store.obter()).revistoEm).toBe('2026-11-08')
  })

  it('põe o que falta na lista de compras do mês', async () => {
    const store = pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Plano Apagão' }))
    const falta = emFalta(planoDe(store.obter()))
    expect(falta.map((x) => x.id)).toContain('k-abre-latas')
    expect(falta.map((x) => x.id)).not.toContain('k-radio')
    await userEvent.click(screen.getByRole('button', { name: 'Pôr Abre-latas manual na lista de compras' }))
    expect(estaNaLista(store.obter(), '2026-11', 'Abre-latas manual')).toBe(true)
    expect(mesDe(store.obter(), '2026-11').items.find((x) => x.name === 'Abre-latas manual')?.qty).toBe('1')
    await userEvent.click(screen.getByRole('button', { name: 'Pôr tudo na lista de compras' }))
    expect(falta.filter((x) => !estaNaLista(store.obter(), "2026-11", x.nome)).map((x) => x.nome)).toEqual([])
    expect(screen.queryByRole('button', { name: 'Pôr tudo na lista de compras' })).toBeNull()
  })

  it('escolher os dias muda o kit e a ementa', async () => {
    pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Plano Apagão' }))
    expect(screen.getByRole('heading', { name: 'Ementa dos 5 dias' })).toBeTruthy()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Dias de reserva' }), '8')
    expect(screen.getByRole('heading', { name: 'Ementa dos 8 dias' })).toBeTruthy()
    expect(screen.getByText('Dia 8')).toBeTruthy()
    expect(screen.getAllByText(/16 latas: 2 por dia/).length).toBeGreaterThan(0)
  })

  it('mostra quanto custa e põe na lista com a loja e o link', async () => {
    const store = pagina(true)
    await userEvent.click(screen.getByRole('button', { name: 'Plano Apagão' }))
    expect(screen.getByText(/Custa cerca de/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Pôr Abre-latas manual na lista de compras' }))
    const l = store.obter()
    expect(mesDe(l, '2026-11').items.find((x) => x.name === 'Abre-latas manual')?.store).toBe('Continente')
    expect(l.produtos?.find((p) => p.name === 'Abre-latas manual')?.link).toContain('continente.pt')
  })

  it('o cartão das definições liga e desliga', async () => {
    const mudancas: boolean[] = []
    render(<ApagaoCard ativo={false} onMudar={(v) => mudancas.push(v)} />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mostrar o Plano Apagão em Casa' }))
    expect(mudancas).toEqual([true])
  })
})

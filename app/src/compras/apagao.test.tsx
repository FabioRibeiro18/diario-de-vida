import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  KIT_SUGERIDO,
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
} from './apagao'
import { ApagaoCard } from '../conta/ApagaoCard'
import { ComprasPage } from './ComprasPage'
import { juntarListas } from './juntar'
import { LISTA_VAZIA, criarListaStore, estaNaLista, mesDe, validarLista, type Lista } from './lista'
import { partesCasa } from './SubmenuCasa'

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
    await userEvent.click(screen.getByRole('checkbox', { name: /Pilhas de reserva/ }))
    expect(planoDe(store.obter()).kit.find((x) => x.id === 'k-pilhas')?.tem).toBe(true)
    expect(screen.queryByRole('button', { name: 'Pôr Pilhas de reserva na lista de compras' })).toBeNull()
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

  it('o cartão das definições liga e desliga', async () => {
    const mudancas: boolean[] = []
    render(<ApagaoCard ativo={false} onMudar={(v) => mudancas.push(v)} />)
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mostrar o Plano Apagão em Casa' }))
    expect(mudancas).toEqual([true])
  })
})

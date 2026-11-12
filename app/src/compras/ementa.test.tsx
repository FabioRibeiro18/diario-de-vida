import { describe, expect, it } from 'vitest'
import { proximasDatas, novoEventoPessoal, recolherEventos, gerarIcs, type EventoPessoal } from '../calendario/calendario'
import { adicionarEvitar, avisoEvitarParaIa, definirQuemEvitar, definirRefeicao, evitadosEm, nomesEvitar, removerEvitar, ementaDoDia, emFalta, guardarReceita, lerIngredientes, porNaListaDeCompras, removerReceita, semanaDe } from './ementa'
import { juntarListas } from './juntar'
import { LISTA_VAZIA, mesDe, validarLista, type Lista } from './lista'

let n = 0
const novo = () => ({ id: `n${(n += 1)}`, agora: 1 })
const comReceita = (): Lista => {
  const r = guardarReceita(LISTA_VAZIA, 'Arroz de pato', 'Arroz\npato, cebolas', 'r1')
  if ('erro' in r) throw new Error(r.erro)
  return r.lista
}

describe('ementa', () => {
  it('a semana começa ao domingo', () => {
    const s = semanaDe('2026-11-06')
    expect(s[0]).toBe('2026-11-01')
    expect(s[6]).toBe('2026-11-07')
    expect(semanaDe('2026-11-01')[0]).toBe('2026-11-01')
  })

  it('separa os ingredientes e tira repetidos', () => {
    expect(lerIngredientes('Cebola\ncebolas, alho;\n\nalho')).toEqual(['Cebola', 'alho'])
  })

  it('valida a receita e atualiza a que tem o mesmo nome', () => {
    expect(guardarReceita(LISTA_VAZIA, ' ', 'x', 'a')).toEqual({ erro: 'Escreve o nome da receita.' })
    expect(guardarReceita(LISTA_VAZIA, 'x', ' ', 'a')).toEqual({ erro: 'Escreve pelo menos um ingrediente.' })
    const r = guardarReceita(comReceita(), 'ARROZ DE PATO', 'arroz', 'outro')
    if ('erro' in r) throw new Error(r.erro)
    expect(r.lista.receitas).toEqual([{ id: 'r1', nome: 'ARROZ DE PATO', ingredientes: ['arroz'] }])
    expect(removerReceita(r.lista, 'r1').receitas).toEqual([])
  })

  it('limpar uma refeição retira-a e escrever o mesmo não altera nada', () => {
    const l = definirRefeicao(LISTA_VAZIA, '2026-11-02', 'jantar', ' Sopa ')
    expect(l.ementa).toEqual([{ id: '2026-11-02|jantar', data: '2026-11-02', momento: 'jantar', texto: 'Sopa' }])
    expect(definirRefeicao(l, '2026-11-02', 'jantar', 'Sopa')).toBe(l)
    expect(definirRefeicao(l, '2026-11-02', 'jantar', '').ementa).toEqual([])
  })

  it('só falta o que não está em casa nem na lista', () => {
    const dias = semanaDe('2026-11-06')
    let l = definirRefeicao(comReceita(), '2026-11-02', 'jantar', 'arroz de pato')
    l = definirRefeicao(l, '2026-11-03', 'almoco', 'Sem receita')
    expect(emFalta(l, '2026-11', dias)).toEqual(['Arroz', 'pato', 'cebolas'])
    l = { ...l, despensa: [{ id: 'd', name: 'cebola', cat: 'frescos', tem: true, at: 0 }, { id: 'e', name: 'pato', cat: 'frescos', tem: true, at: 0, qtd: 0 }] }
    expect(emFalta(l, '2026-11', dias)).toEqual(['Arroz', 'pato'])
    const compras = porNaListaDeCompras(l, '2026-11', ['Arroz'], novo)
    expect(mesDe(compras, '2026-11').items.map((x) => x.name)).toEqual(['Arroz'])
    expect(emFalta(compras, '2026-11', dias)).toEqual(['pato'])
  })

  it('refeições de outra semana não contam', () => {
    const l = definirRefeicao(comReceita(), '2026-11-20', 'jantar', 'Arroz de pato')
    expect(emFalta(l, '2026-11', semanaDe('2026-11-06'))).toEqual([])
  })

  it('sobrevive à gravação na nuvem e junta o que cada computador alterou', () => {
    const base = comReceita()
    expect(validarLista(JSON.parse(JSON.stringify(base)))?.receitas).toEqual(base.receitas)
    const local = definirRefeicao(base, '2026-11-02', 'jantar', 'Sopa')
    const remota = definirRefeicao(base, '2026-11-03', 'almoco', 'Massa')
    const junta = juntarListas(base, local, remota)
    expect(junta.ementa?.map((r) => r.texto).sort()).toEqual(['Massa', 'Sopa'])
    expect(junta.receitas).toEqual(base.receitas)
  })

  it('apagar num computador não volta a aparecer', () => {
    const base = definirRefeicao(comReceita(), '2026-11-02', 'jantar', 'Sopa')
    const local = definirRefeicao(base, '2026-11-02', 'jantar', '')
    expect(juntarListas(base, local, base).ementa).toEqual([])
  })
})

describe('eventos repetidos', () => {
  const base: Pick<EventoPessoal, 'data' | 'repete'> = { data: '2026-01-31', repete: 'mensal' }

  it('um evento sem repetição só aparece se ainda não passou', () => {
    expect(proximasDatas({ data: '2026-11-01' }, '2026-11-06')).toEqual([])
    expect(proximasDatas({ data: '2026-11-07' }, '2026-11-06')).toEqual(['2026-11-07'])
  })

  it('semanal continua a partir de hoje', () => {
    const d = proximasDatas({ data: '2026-10-01', repete: 'semanal' }, '2026-11-06')
    expect(d[0]).toBe('2026-11-12')
    expect(d).toHaveLength(8)
  })

  it('mensal no dia 31 fica no último dia de cada mês, sem perder o dia', () => {
    expect(proximasDatas(base, '2027-02-01')).toEqual(['2027-02-28', '2027-03-31', '2027-04-30'])
  })

  it('anual no dia 29 de fevereiro', () => {
    expect(proximasDatas({ data: '2024-02-29', repete: 'anual' }, '2026-11-06')).toEqual(['2027-02-28'])
  })

  it('o formulário aceita a repetição e ignora valores desconhecidos', () => {
    const campos = { titulo: 'x', data: '2026-11-07', inicio: '10:00', minutos: '30', notas: '' }
    expect(novoEventoPessoal({ ...campos, repete: 'anual' }, '2026-11-06', 'a')).toMatchObject({ evento: { repete: 'anual' } })
    expect(novoEventoPessoal({ ...campos, repete: 'xpto' }, '2026-11-06', 'a')).not.toHaveProperty('evento.repete')
  })

  it('cada ocorrência tem identificador próprio no ficheiro do calendário', () => {
    const e: EventoPessoal = { id: 'a', titulo: 'Renda', data: '2026-10-08', inicio: '09:00', minutos: 30, notas: '', repete: 'mensal' }
    const r = recolherEventos(null, null, '2026-11-06', [e])
    expect(r.map((x) => x.data)).toEqual(['2026-11-08', '2026-12-08', '2027-01-08'])
    const ics = gerarIcs(r, new Date())
    expect(ics).toContain('UID:dv-pessoal-a-2026-11-08@')
    expect(ics).toContain('UID:dv-pessoal-a-2026-12-08@')
  })
})

describe('ementaDoDia', () => {
  it('dá o almoço e o jantar desse dia com os nomes do registo', () => {
    let l = definirRefeicao(LISTA_VAZIA, '2026-11-09', 'jantar', ' Sopa ')
    l = definirRefeicao(l, '2026-11-09', 'almoco', 'Arroz de pato')
    l = definirRefeicao(l, '2026-11-10', 'almoco', 'Bacalhau')
    expect(ementaDoDia(l, '2026-11-09')).toEqual([{ momento: 'lunch', texto: 'Arroz de pato' }, { momento: 'dinner', texto: 'Sopa' }])
    expect(ementaDoDia(null, '2026-11-09')).toEqual([])
  })
})

describe('ingredientes que não gostamos', () => {
  const base: Lista = { ...LISTA_VAZIA, months: {} }

  it('acrescenta vários de uma vez, sem repetir singular e plural', () => {
    const l = adicionarEvitar(adicionarEvitar(base, 'coentros, fígado'), 'Coentro\nbeterraba')
    expect(nomesEvitar(l)).toEqual(['coentros', 'fígado', 'beterraba'])
    expect(nomesEvitar(removerEvitar(l, 'coentro'))).toEqual(['fígado', 'beterraba'])
  })

  it('reconhece a palavra inteira, sem confundir parecidas', () => {
    expect(evitadosEm(['1 molho de coentros frescos', 'cebolinho'], ['coentro', 'cebola'])).toEqual(['coentro'])
    expect(evitadosEm(['Fígado de vitela'], ['figado'])).toEqual(['figado'])
  })

  it('não põe na lista de compras o que não gostamos', () => {
    let l = adicionarEvitar(base, 'coentros')
    l = { ...l, receitas: [{ id: 'r', nome: 'Caril', ingredientes: ['frango', 'coentros'] }] }
    l = definirRefeicao(l, '2026-11-10', 'jantar', 'Caril')
    expect(emFalta(l, '2026-11', ['2026-11-10'])).toEqual(['frango'])
  })

  it('sobrevive à validação e junta-se entre os dois computadores', () => {
    const minha = adicionarEvitar(base, 'coentros')
    expect(nomesEvitar(validarLista(minha))).toEqual(['coentros'])
    const dela = adicionarEvitar(base, 'beterraba')
    expect(nomesEvitar(juntarListas(base, minha, dela)).sort()).toEqual(['beterraba', 'coentros'])
    // tirado de um lado, não volta
    const ambos = adicionarEvitar(minha, 'beterraba')
    expect(nomesEvitar(juntarListas(ambos, removerEvitar(ambos, 'coentros'), ambos))).toEqual(['beterraba'])
  })

  it('guarda quem não gosta e sobrevive à validação', () => {
    let l = adicionarEvitar(base, 'coentros', 'Marta')
    l = adicionarEvitar(l, 'fígado')
    expect(l.evitar).toEqual([{ nome: 'coentros', quem: 'Marta' }, { nome: 'fígado' }])
    l = definirQuemEvitar(l, 'figado', 'Fábio')
    l = definirQuemEvitar(l, 'coentro')
    expect(validarLista(l)!.evitar).toEqual([{ nome: 'coentros' }, { nome: 'fígado', quem: 'Fábio' }])
    expect(validarLista({ ...l, evitar: [{ nome: 'x', quem: 'Outro' as never }] })!.evitar).toEqual([{ nome: 'x' }])
  })

  it('a IA recebe a lista só quando há alguma coisa', () => {
    expect(avisoEvitarParaIa([])).toBe('')
    expect(avisoEvitarParaIa(['coentros'])).toContain('coentros')
  })
})

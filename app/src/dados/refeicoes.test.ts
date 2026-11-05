import { describe, expect, it } from 'vitest'
import { adicionar, itensDe, lerRefeicoes, remover, repetir, reporItem, sugerir } from './refeicoes'

describe('refeições', () => {
  it('adiciona no formato da app antiga e limpa o nome', () => {
    const r = adicionar({}, 'lunch', '  Arroz ', '500')
    expect(r.lunch).toEqual([{ name: 'Arroz', cal: 500, aiCalc: false }])
  })

  it('ignora nomes vazios e trata calorias inválidas como 0', () => {
    const vazio = {}
    expect(adicionar(vazio, 'lunch', '   ', 10)).toBe(vazio)
    expect(itensDe(adicionar({}, 'lunch', 'A', 'abc'), 'lunch')[0].cal).toBe(0)
    expect(itensDe(adicionar({}, 'lunch', 'A', -5), 'lunch')[0].cal).toBe(0)
  })

  it('não altera outros momentos nem campos desconhecidos', () => {
    const inicial = { dinner: [{ name: 'Sopa', cal: 100, foto: 'x' }], outroCampo: 1 }
    const r = adicionar(inicial, 'lunch', 'Arroz', 500)
    expect(r.dinner).toBe(inicial.dinner)
    expect(r.outroCampo).toBe(1)
  })

  it('remove pelo índice e repõe no mesmo sítio', () => {
    const a = { name: 'A' }
    const b = { name: 'B' }
    const c = { name: 'C' }
    const r = remover({ lunch: [a, b, c] }, 'lunch', 1)
    expect(r.lunch).toEqual([a, c])
    expect(reporItem(r, 'lunch', 1, b).lunch).toEqual([a, b, c])
  })

  it('aguenta formatos inválidos', () => {
    expect(lerRefeicoes({ meals: 'lixo' })).toEqual({})
    expect(lerRefeicoes({ meals: [] })).toEqual({})
    expect(itensDe({ lunch: [null, 'x', { name: 'A' }] }, 'lunch')).toEqual([{ name: 'A' }])
  })

  it('repete o dia anterior sem duplicar, ignorando maiúsculas', () => {
    const hoje = { lunch: [{ name: 'arroz', cal: 500 }] }
    const anterior = { lunch: [{ name: 'Arroz', cal: 400 }, { name: 'Sopa', cal: '100' }] }
    const { refeicoes, adicionadas } = repetir(hoje, anterior, 'lunch')
    expect(adicionadas).toBe(1)
    expect(refeicoes.lunch).toEqual([{ name: 'arroz', cal: 500 }, { name: 'Sopa', cal: 100, aiCalc: false }])
  })

  it('não muda nada se não houver o que repetir', () => {
    const hoje = { lunch: [{ name: 'Arroz' }] }
    expect(repetir(hoje, { lunch: [{ name: 'arroz' }] }, 'lunch')).toEqual({ refeicoes: hoje, adicionadas: 0 })
  })

  it('sugere primeiro o mais frequente, sem o que já foi registado', () => {
    const dia = (...nomes: string[]) => ({ meals: { lunch: nomes.map((name) => ({ name, cal: 100 })) } })
    const dias = [dia('Sopa', 'Arroz'), dia('Arroz'), dia('Massa', 'Peixe')]
    const hoje = { lunch: [{ name: 'peixe' }] }
    expect(sugerir(dias, hoje, 'lunch', 2)).toEqual([
      { nome: 'Arroz', kcal: 100 },
      { nome: 'Massa', kcal: 100 },
    ])
  })

  it('usa as primeiras calorias conhecidas de cada sugestão', () => {
    const dias = [{ meals: { snacks: [{ name: 'Maçã', cal: 0 }] } }, { meals: { snacks: [{ name: 'maçã', cal: 80 }] } }]
    expect(sugerir(dias, {}, 'snacks')).toEqual([{ nome: 'Maçã', kcal: 80 }])
  })
})

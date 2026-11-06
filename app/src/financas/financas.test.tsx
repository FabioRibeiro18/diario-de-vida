import { describe, expect, it } from 'vitest'
import { ExtratoInvalido, dataCompleta, lerExtratoBpi, nomeComerciante, paraCentimos, type ItemTexto } from './extratoBpi'

// Extrato inventado, com as posições do PDF do BPI.
function linha(y: number, dia: string, descricao: string, valor: string, saldo: string, mov = true): ItemTexto[] {
  return [
    ...(mov ? [{ x: 56, y, s: dia }] : []),
    { x: 82, y: y + 1, s: dia },
    { x: 113, y, s: descricao },
    { x: 491, y, s: valor },
    { x: 551, y, s: saldo },
  ]
}
const TOPO: ItemTexto[] = [{ x: 56, y: 620, s: 'Período' }, { x: 105, y: 619, s: 'De 01/11/2026 a 30/11/2026' }]
const CABECALHO: ItemTexto[] = [{ x: 56, y: 754, s: 'DATA' }, { x: 113, y: 754, s: 'DESCRIÇÃO DO MOVIMENTO' }, { x: 489, y: 754, s: 'VALOR' }, { x: 555, y: 754, s: 'SALDO' }]
const ANTERIOR: ItemTexto[] = [{ x: 113, y: 698, s: 'SALDO ANTERIOR CONTABILISTICO' }, { x: 551, y: 698, s: '1 000,00' }]
const MOVS = [
  ...linha(686, '03/11', '03/11 COMPRA 1234567/01 CONTINENTE LISBOA', '-50,25', '949,75'),
  ...linha(674, '04/11', 'LOJA DESCONHECIDA 123', '-9,75', '940,00', false),
  ...linha(662, '05/11', 'TRF ORDENADO', '1 500,00', '2 440,00'),
]
// Outras secções do extrato não têm a forma de um movimento.
const CREDITO: ItemTexto[] = [{ x: 56, y: 261, s: '05/11/26' }, { x: 87, y: 261, s: 'PRESTACAO' }, { x: 559, y: 261, s: '99,99' }]
const EXTRATO: ItemTexto[][] = [TOPO, [...CABECALHO, ...ANTERIOR, ...MOVS], CREDITO]

describe('leitura do extrato', () => {
  it('converte valores com espaços e sinal', () => {
    expect(paraCentimos('1 234,56')).toBe(123456)
    expect(paraCentimos('-9,05')).toBe(-905)
    expect(paraCentimos('0,10')).toBe(10)
  })

  it('junta as colunas pela posição, mesmo com pequenos desvios', () => {
    const r = lerExtratoBpi(EXTRATO)
    expect(r.periodo).toEqual({ de: '2026-11-01', ate: '2026-11-30' })
    expect(r.saldoInicialCentimos).toBe(100000)
    expect(r.saldoFinalCentimos).toBe(244000)
    expect(r.movimentos).toHaveLength(3)
    expect(r.movimentos[0]).toEqual({ data: '2026-11-03', descricao: '03/11 COMPRA 1234567/01 CONTINENTE LISBOA', centimos: -5025, saldoCentimos: 94975 })
  })

  it('junta descrições em vários pedaços', () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', 'LOJA', '-1,00', '999,00'), { x: 288, y: 686, s: 'NOME LONGO' }]
    expect(lerExtratoBpi([TOPO, itens]).movimentos[0].descricao).toBe('LOJA NOME LONGO')
  })

  it('recusa tudo se os saldos não baterem certo', () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', 'LOJA', '-1,00', '990,00')]
    expect(() => lerExtratoBpi([TOPO, itens])).toThrow(ExtratoInvalido)
    expect(() => lerExtratoBpi([TOPO, itens])).toThrow('Nada foi importado')
  })

  it('recusa ficheiros sem período, saldo ou movimentos', () => {
    expect(() => lerExtratoBpi([[{ x: 1, y: 1, s: 'outro documento' }]])).toThrow('período')
    expect(() => lerExtratoBpi([TOPO])).toThrow('saldo anterior')
    expect(() => lerExtratoBpi([TOPO, ANTERIOR])).toThrow('movimentos')
  })

  it('escolhe o ano certo de dezembro para janeiro', () => {
    const p = { de: '2026-12-15', ate: '2027-01-14' }
    expect(dataCompleta('20/12', p)).toBe('2026-12-20')
    expect(dataCompleta('05/01', p)).toBe('2027-01-05')
  })

  it('tira a data e o cartão do nome do comerciante', () => {
    expect(nomeComerciante('03/11 COMPRA 1234567/01 CONTINENTE LISBOA')).toBe('CONTINENTE LISBOA')
    expect(nomeComerciante('TRF ORDENADO')).toBe('TRF ORDENADO')
  })
})

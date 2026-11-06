import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FinancasPage } from './FinancasPage'
import { ExtratoInvalido, dataCompleta, lerExtratoBpi, nomeComerciante, paraCentimos, type ItemTexto } from './extratoBpi'
import { adicionarCategoria, categoriaPorRegra, categoriasDe, chaveComerciante, chavePrincipal, classificar, guardarEstado, importarExtrato, lerEstado, limparSugestoes, resumirMes, sugerirCategorias, sugestaoAceitavel, type EstadoFinancas } from './movimentos'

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

const vazio = (): EstadoFinancas => ({ movimentos: [], regras: {}, extra: [] })
function memoria() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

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

describe('movimentos', () => {
  const extrato = lerExtratoBpi(EXTRATO)

  it('classifica o que conhece e não duplica ao importar de novo', () => {
    const a = importarExtrato(vazio(), extrato)
    expect(a).toMatchObject({ novos: 3, repetidos: 0 })
    expect(a.estado.movimentos[0]).toMatchObject({ comerciante: 'CONTINENTE LISBOA', categoria: 'Compras', origem: 'regra' })
    expect(a.estado.movimentos[1].categoria).toBeNull()
    const b = importarExtrato(a.estado, extrato)
    expect(b).toMatchObject({ novos: 0, repetidos: 3 })
    expect(b.estado.movimentos).toHaveLength(3)
  })

  it('mantém compras iguais no mesmo dia, porque o saldo é diferente', () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', 'CAFE', '-1,00', '999,00'), ...linha(674, '03/11', 'CAFE', '-1,00', '998,00')]
    expect(importarExtrato(vazio(), lerExtratoBpi([TOPO, itens])).novos).toBe(2)
  })

  it('aprende com a escolha, sem mudar escolhas manuais', () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', 'LOJA X 1', '-1,00', '999,00'), ...linha(674, '04/11', 'LOJA X 2', '-1,00', '998,00')]
    const { estado } = importarExtrato(vazio(), lerExtratoBpi([TOPO, itens]))
    const a = classificar(estado, estado.movimentos[0].id, 'Lazer')
    expect(a.movimentos.map((m) => m.categoria)).toEqual(['Lazer', 'Lazer'])
    const b = classificar(a, a.movimentos[1].id, 'Diversos')
    expect(b.movimentos[1]).toMatchObject({ categoria: 'Diversos', origem: 'manual' })
    expect(b.movimentos[0]).toMatchObject({ categoria: 'Lazer', origem: 'manual' })
    expect(categoriaPorRegra('LOJA X 99', b.regras)).toBe('Diversos')
  })

  it('a chave ignora números e acentos', () => {
    expect(chaveComerciante('Café  Central 123')).toBe('cafe central')
  })

  it('resume o mês, com devoluções e sem transferências internas', () => {
    const base: EstadoFinancas = {
      regras: {},
      extra: [],
      movimentos: [
        { id: '1', data: '2026-11-01', descricao: '', comerciante: 'A', centimos: -1000, categoria: 'Compras', origem: 'manual' },
        { id: '2', data: '2026-11-02', descricao: '', comerciante: 'A', centimos: 200, categoria: 'Compras', origem: 'manual' },
        { id: '3', data: '2026-11-03', descricao: '', comerciante: 'B', centimos: -5000, categoria: 'Transferência interna', origem: 'manual' },
        { id: '4', data: '2026-11-04', descricao: '', comerciante: 'C', centimos: 150000, categoria: 'Rendimento', origem: 'manual' },
        { id: '5', data: '2026-11-05', descricao: '', comerciante: 'D', centimos: -300, categoria: null, origem: null },
        { id: '6', data: '2026-10-05', descricao: '', comerciante: 'E', centimos: -999, categoria: 'Lazer', origem: 'manual' },
      ],
    }
    const r = resumirMes(base, '2026-11')
    expect(r.entradas).toBe(150200)
    expect(r.saidas).toBe(1300)
    expect(r.porCategoria).toEqual([{ categoria: 'Compras', centimos: 800 }])
    expect(r.porRever.map((m) => m.id)).toEqual(['5'])
  })
})

describe('aprender com as correções', () => {
  const dois = () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', 'BURGER KING COLOMBO', '-1,00', '999,00'), ...linha(674, '04/11', 'BURGER KING AMOREIRAS 22', '-1,00', '998,00')]
    return importarExtrato(vazio(), lerExtratoBpi([TOPO, itens])).estado
  }

  it('usa as duas primeiras palavras, sem as genéricas', () => {
    expect(chavePrincipal('BURGER KING COLOMBO 123')).toBe('burger king')
    expect(chavePrincipal('TRF ANA SILVA')).toBe('ana silva')
    expect(chavePrincipal('COMPRA')).toBe('compra')
  })

  it('uma correção vale para o mesmo comerciante noutra loja', () => {
    const estado = { ...dois(), regras: {} }
    const r = classificar({ ...estado, movimentos: estado.movimentos.map((m) => ({ ...m, categoria: null, origem: null })) }, estado.movimentos[0].id, 'Lazer')
    expect(r.movimentos.map((m) => m.categoria)).toEqual(['Lazer', 'Lazer'])
    expect(r.regras).toEqual({ 'burger king': 'Lazer' })
  })

  it('num extrato seguinte, já vem classificado', () => {
    const regras = { 'loja alfa': 'Lazer' }
    const itens = [...ANTERIOR, ...linha(686, '03/12', 'LOJA ALFA PORTO 77', '-1,00', '999,00')]
    const extrato = lerExtratoBpi([[{ x: 105, y: 619, s: 'De 01/12/2026 a 31/12/2026' }], itens])
    const r = importarExtrato({ ...vazio(), regras }, extrato)
    expect(r.estado.movimentos[0]).toMatchObject({ categoria: 'Lazer', origem: 'regra' })
    expect(resumirMes(r.estado, '2026-12').porRever).toEqual([])
  })

  it('só pede revisão do que não sabe', () => {
    const base: EstadoFinancas = { regras: {}, extra: [], movimentos: [
      { id: '1', data: '2026-11-01', descricao: '', comerciante: 'A', centimos: -1, categoria: 'Comida', origem: 'ia' },
      { id: '2', data: '2026-11-01', descricao: '', comerciante: 'B', centimos: -1, categoria: 'Diversos', origem: 'ia' },
      { id: '3', data: '2026-11-01', descricao: '', comerciante: 'C', centimos: -1, categoria: null, origem: null },
      { id: '4', data: '2026-11-01', descricao: '', comerciante: 'D', centimos: -1, categoria: 'Diversos', origem: 'manual' },
    ] }
    expect(resumirMes(base, '2026-11').porRever.map((m) => m.id)).toEqual(['2', '3'])
  })

  it('envia as correções ao modelo como exemplos', async () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', 'ZETA OMEGA', '-1,00', '999,00')]
    const { estado } = importarExtrato({ ...vazio(), regras: { 'loja alfa': 'Lazer' } }, lerExtratoBpi([TOPO, itens]))
    const pedir = vi.fn().mockResolvedValue('{"sugestoes":[]}')
    await sugerirCategorias(estado, pedir)
    expect(pedir.mock.calls[0][0].systemPrompt).toContain('loja alfa => Lazer')
  })
})

describe('sugerirCategorias', () => {
  const { estado } = importarExtrato(vazio(), lerExtratoBpi(EXTRATO))

  it('envia só nomes de comerciantes, sem valores nem saldos', async () => {
    const pedir = vi.fn().mockResolvedValue('{"sugestoes":[{"i":0,"categoria":"Lazer"},{"i":1,"categoria":"Rendimento"}]}')
    const r = await sugerirCategorias(estado, pedir)
    const enviado = pedir.mock.calls[0][0].userPrompt as string
    expect(enviado).toContain('LOJA DESCONHECIDA')
    for (const proibido of ['-9', '9,75', '940', '1 500', '2 440']) expect(enviado).not.toContain(proibido)
    expect(r.sugeridos).toBe(2)
    expect(r.estado.movimentos[1]).toMatchObject({ categoria: 'Lazer', origem: 'ia' })
  })

  it('ignora categorias que não existem e respostas inválidas', async () => {
    const r = await sugerirCategorias(estado, vi.fn().mockResolvedValue('{"sugestoes":[{"i":0,"categoria":"Inventada"},{"i":9,"categoria":"Lazer"}]}'))
    expect(r.sugeridos).toBe(0)
    await expect(sugerirCategorias(estado, vi.fn().mockResolvedValue('nada'))).rejects.toThrow()
  })
})

describe('categorias', () => {
  it('classifica fast food como Comida e seguradoras como Seguro', () => {
    expect(categoriaPorRegra('BURGER KING COLOMBO', {})).toBe('Comida')
    expect(categoriaPorRegra('MCDONALDS LISBOA', {})).toBe('Comida')
    expect(categoriaPorRegra('FIDELIDADE SEGUROS', {})).toBe('Seguro')
    expect(categoriasDe(vazio())).toContain('Comida')
    expect(categoriasDe(vazio())).not.toContain('Seguro Carro')
  })

  it('não aceita contas específicas sem pista no nome', () => {
    expect(sugestaoAceitavel('burger king', 'Renda/hipoteca')).toBe(false)
    expect(sugestaoAceitavel('loja qualquer', 'Eletricidade')).toBe(false)
    expect(sugestaoAceitavel('edp comercial', 'Eletricidade')).toBe(true)
    expect(sugestaoAceitavel('loja qualquer', 'Lazer')).toBe(true)
  })

  it('deixa por classificar o que o modelo atribuir sem fundamento', async () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', 'ALFA BETA', '-1,00', '999,00')]
    const { estado } = importarExtrato(vazio(), lerExtratoBpi([TOPO, itens]))
    const r = await sugerirCategorias(estado, vi.fn().mockResolvedValue('{"sugestoes":[{"i":0,"categoria":"Renda/hipoteca"}]}'))
    expect(r.sugeridos).toBe(0)
    expect(r.estado.movimentos[0].categoria).toBeNull()
  })

  it('refazer sugestões mantém as escolhas manuais', () => {
    const base: EstadoFinancas = { regras: {}, extra: [], movimentos: [
      { id: '1', data: '2026-11-01', descricao: '', comerciante: 'A', centimos: -1, categoria: 'Lazer', origem: 'ia' },
      { id: '2', data: '2026-11-01', descricao: '', comerciante: 'B', centimos: -1, categoria: 'Compras', origem: 'manual' },
    ] }
    expect(limparSugestoes(base).movimentos.map((m) => m.categoria)).toEqual([null, 'Compras'])
  })

  it('cria categorias novas sem repetir', () => {
    const a = adicionarCategoria(vazio(), ' Saúde ')
    expect(a.extra).toEqual(['Saúde'])
    expect(categoriasDe(a)).toContain('Saúde')
    expect(adicionarCategoria(a, 'saude')).toBe(a)
    expect(adicionarCategoria(a, 'comida')).toBe(a)
    expect(adicionarCategoria(a, '   ')).toBe(a)
  })

  it('as categorias novas contam nas despesas', () => {
    const base: EstadoFinancas = { regras: {}, extra: ['Saúde'], movimentos: [{ id: '1', data: '2026-11-01', descricao: '', comerciante: 'A', centimos: -500, categoria: 'Saúde', origem: 'manual' }] }
    expect(resumirMes(base, '2026-11').porCategoria).toEqual([{ categoria: 'Saúde', centimos: 500 }])
  })

  it('migra o nome antigo e dados guardados sem categorias novas', () => {
    const s = memoria()
    s.setItem('dv2:u:financas', JSON.stringify({ movimentos: [{ id: '1', data: '2026-11-01', descricao: '', comerciante: 'A', centimos: -1, categoria: 'Seguro Carro', origem: 'manual' }], regras: { a: 'Seguro Carro' } }))
    const e = lerEstado(s, 'u')
    expect(e.movimentos[0].categoria).toBe('Seguro')
    expect(e.regras.a).toBe('Seguro')
    expect(e.extra).toEqual([])
    guardarEstado(s, 'u', e)
    expect(lerEstado(s, 'u')).toEqual(e)
  })
})

describe('FinancasPage', () => {
  const ficheiro = new File(['x'], 'extrato.pdf', { type: 'application/pdf' })
  function montar(pedirLocal = vi.fn().mockResolvedValue('{"sugestoes":[]}'), lerPdf = vi.fn().mockResolvedValue(EXTRATO)) {
    const storage = memoria()
    render(<FinancasPage uid="u" storage={storage} lerPdf={lerPdf} pedirLocal={pedirLocal} />)
    return { storage, user: userEvent.setup(), input: document.querySelector('input[type=file]') as HTMLInputElement }
  }

  it('importa, mostra o resumo e guarda só localmente', async () => {
    const { storage, user, input } = montar()
    expect(screen.getByText('Ainda não importaste nenhum extrato.')).toBeInTheDocument()
    await user.upload(input, ficheiro)
    expect(await screen.findByText(/Saldos verificados. 3 movimentos novos/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Resumo do mês' })).toHaveTextContent('1500,00')
    expect(screen.getByText('Para onde foi o dinheiro')).toBeInTheDocument()
    expect(lerEstado(storage, 'u').movimentos).toHaveLength(3)
  })

  it('não apaga nada se o extrato não bater certo', async () => {
    const mau = [TOPO, [...ANTERIOR, ...linha(686, '03/11', 'LOJA', '-1,00', '500,00')]]
    const { storage, user, input } = montar(undefined, vi.fn().mockResolvedValue(mau))
    await user.upload(input, ficheiro)
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi importado')
    expect(lerEstado(storage, 'u').movimentos).toHaveLength(0)
  })

  it('importa na mesma se o modelo local falhar, e permite classificar à mão', async () => {
    const { storage, user, input } = montar(vi.fn().mockRejectedValue(new Error('desligado')))
    await user.upload(input, ficheiro)
    expect(await screen.findByText(/modelo local não respondeu/)).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria de LOJA DESCONHECIDA 123' }), 'Lazer')
    await waitFor(() => expect(lerEstado(storage, 'u').regras['loja desconhecida']).toBe('Lazer'))
  })

  it('cria uma categoria e permite usá-la logo', async () => {
    const { storage, user, input } = montar()
    await user.upload(input, ficheiro)
    await screen.findByText(/Saldos verificados/)
    await user.type(screen.getByRole('textbox', { name: 'Nome da nova categoria' }), 'Saúde{Enter}')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria de LOJA DESCONHECIDA 123' }), 'Saúde')
    await waitFor(() => expect(lerEstado(storage, 'u').regras['loja desconhecida']).toBe('Saúde'))
  })

  it('não interpreta HTML nos nomes', async () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', '<img src=x onerror=1>', '-1,00', '999,00')]
    const { user, input } = montar(undefined, vi.fn().mockResolvedValue([TOPO, itens]))
    await user.upload(input, ficheiro)
    await screen.findByText(/Saldos verificados/)
    expect(document.querySelector('.movimento img')).toBeNull()
  })
})

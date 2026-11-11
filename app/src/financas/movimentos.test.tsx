import { useState } from 'react'
import { TodosMovimentos } from './TodosMovimentos'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FinancasPage } from './FinancasPage'
import { lerExtratoBpi, type ItemTexto } from './extratoBpi'
import {
  adicionarCategoria,
  alterarAssociacao,
  carregarEstado,
  categoriaPorRegra,
  saldoAtual,
  categoriasDe,
  chaveComerciante,
  chavePrincipal,
  SEM_CATEGORIA,
  classificar,
  classificarSoEste,
  filtrarMovimentos,
  quantosIguais,
  type FiltroMovimentos,
  exportarAssociacoes,
  importarAssociacoes,
  importarExtrato,
  limparSugestoes,
  listarAssociacoes,
  normalizarEstado,
  removerAssociacao,
  resumirMes,
  sugerirCategorias,
  sugestaoAceitavel,
  type Cofre,
  type EstadoFinancas,
  type Movimento,
} from './movimentos'

function linha(y: number, dia: string, descricao: string, valor: string, saldo: string): ItemTexto[] {
  return [{ x: 82, y, s: dia }, { x: 113, y, s: descricao }, { x: 491, y, s: valor }, { x: 551, y, s: saldo }]
}
const TOPO: ItemTexto[] = [{ x: 105, y: 619, s: 'De 01/11/2026 a 30/11/2026' }]
const ANTERIOR: ItemTexto[] = [{ x: 113, y: 698, s: 'SALDO ANTERIOR CONTABILISTICO' }, { x: 551, y: 698, s: '1 000,00' }]
const EXTRATO: ItemTexto[][] = [TOPO, [
  ...ANTERIOR,
  ...linha(686, '03/11', '03/11 COMPRA 1234567/01 CONTINENTE LISBOA', '-50,25', '949,75'),
  ...linha(674, '04/11', 'LOJA DESCONHECIDA 123', '-9,75', '940,00'),
  ...linha(662, '05/11', 'TRF ORDENADO', '1 500,00', '2 440,00'),
]]
const vazio = (): EstadoFinancas => ({ movimentos: [], regras: {}, extra: [] })
const mov = (id: string, comerciante: string, centimos: number, categoria: string | null, origem: Movimento['origem'] = 'manual'): Movimento => ({ id, data: '2026-11-01', descricao: '', comerciante, centimos, categoria, origem })
const comExtrato = (itens: ItemTexto[], regras = {}) => importarExtrato({ ...vazio(), regras }, lerExtratoBpi([TOPO, [...ANTERIOR, ...itens]]))

describe('saldo da conta', () => {
  it('lê o saldo final do último dia do extrato', () => {
    const mov = (data: string, centimos: number, saldo: number) => ({ id: `${data}|${centimos}|${saldo}|x`, data, descricao: 'x', comerciante: 'x', centimos, categoria: null, origem: null })
    // no último dia: 900 → 1100 (+200) → 1050 (−50); a ordem na lista não interessa
    const estado = { movimentos: [mov('2026-11-05', -100, 900), mov('2026-11-06', -50, 1050), mov('2026-11-06', 200, 1100)], regras: {}, extra: [] }
    expect(saldoAtual(estado)).toEqual({ data: '2026-11-06', centimos: 1050 })
    expect(saldoAtual({ movimentos: [], regras: {}, extra: [] })).toBeNull()
  })
})

describe('categorias', () => {
  it('saúde, casa, roupa, transportes e viagens têm categoria própria', () => {
    expect(categoriaPorRegra('FARMACIA ALVALADE', {})).toBe('Saúde')
    expect(categoriaPorRegra('CLINICA DENTARIA SORRISO', {})).toBe('Saúde')
    expect(categoriaPorRegra('ELEC 4518128/26 FARM PINHAL FRADES', {})).toBe('Saúde')
    expect(categoriaPorRegra('GILENAMAR CENTRO MEDFOGUETEIRO', {})).toBe('Saúde')
    expect(categoriaPorRegra('SYNLAB II SA', {})).toBe('Saúde')
    expect(categoriaPorRegra('CABELEIREIRO ANA', {})).toBe('Cuidados pessoais')
    expect(categoriaPorRegra('IKEA LOURES', {})).toBe('Casa e manutenção')
    expect(categoriaPorRegra('PRIMARK COLOMBO', {})).toBe('Roupa e calçado')
    expect(categoriaPorRegra('UBER EATS', {})).toBe('Lazer')
    expect(categoriaPorRegra('UBER TRIP', {})).toBe('Transportes públicos')
    expect(categoriaPorRegra('RYANAIR', {})).toBe('Viagens')
  })

  it('Comida deixou de existir: restaurantes e fast food vão para Lazer', () => {
    expect(categoriasDe(vazio(), 'despesa')).not.toContain('Comida')
    expect(categoriaPorRegra('BURGER KING COLOMBO', {})).toBe('Lazer')
    expect(categoriaPorRegra('MCDONALDS LISBOA', {})).toBe('Lazer')
    expect(categoriaPorRegra('FIDELIDADE SEGUROS', {})).toBe('Seguro')
  })

  it('separa as categorias de despesa e de entrada', () => {
    const despesa = categoriasDe({ ...vazio(), extra: ['Mota'] }, 'despesa')
    const entrada = categoriasDe({ ...vazio(), extra: ['Mota'] }, 'entrada')
    expect(despesa).toEqual(expect.arrayContaining(['Lazer', 'Crédito', 'Mota', 'Transferência interna']))
    expect(despesa).not.toContain('Rendimento')
    expect(entrada).toEqual(expect.arrayContaining(['Rendimento', 'Reembolso', 'Outras entradas', 'Transferência interna']))
    expect(entrada).not.toContain('Lazer')
    expect(entrada).not.toContain('Mota')
  })

  it('não aceita contas específicas sem pista no nome', () => {
    expect(sugestaoAceitavel('burger king', 'Renda/hipoteca')).toBe(false)
    expect(sugestaoAceitavel('edp comercial', 'Eletricidade')).toBe(true)
    expect(sugestaoAceitavel('loja qualquer', 'Lazer')).toBe(true)
  })

  it('cria categorias novas sem repetir', () => {
    const a = adicionarCategoria(vazio(), ' Mota ')
    expect(a.extra).toEqual(['Mota'])
    for (const repetida of ['mota', 'lazer', 'rendimento', '   ']) expect(adicionarCategoria(a, repetida)).toBe(a)
  })
})

describe('associações', () => {
  it('as transferências para a corretora seguem a mesma associação, qualquer que seja o número', () => {
    const nomes = ['TRF SEPA+ INST 165 P/ DE00 INTERACTIVE BRO', 'TRF CR SEPA+ 151 P/ DE00 INTERACTIVE', 'TRF SEPA+ INST 301 P/ DE00 INTERACTIVE BRO']
    expect(nomes.map(chavePrincipal)).toEqual(['interactive', 'interactive', 'interactive'])
    expect(categoriaPorRegra(nomes[2], { interactive: 'Stocks', 'sepa inst': 'Transferência interna' })).toBe('Stocks')
    expect(chavePrincipal('TRF SEPA+ INST 12 P/ OUTRA PESSOA')).not.toBe('interactive')
  })

  it('a chave usa as duas primeiras palavras, sem as genéricas', () => {
    expect(chaveComerciante('Café  Central 123')).toBe('cafe central')
    expect(chavePrincipal('BURGER KING COLOMBO 123')).toBe('burger king')
    expect(chavePrincipal('TRF ANA SILVA')).toBe('ana silva')
    expect(chavePrincipal('COMPRA')).toBe('compra')
  })

  it('uma correção vale para o mesmo comerciante, sem mudar escolhas manuais', () => {
    const base = { ...vazio(), movimentos: [mov('1', 'LOJA X PORTO', -1, null, null), mov('2', 'LOJA X FARO', -1, null, null), mov('3', 'LOJA X BRAGA', -1, 'Compras')] }
    const r = classificar(base, '1', 'Lazer')
    expect(r.movimentos.map((m) => m.categoria)).toEqual(['Lazer', 'Lazer', 'Compras'])
    expect(r.regras).toEqual({ 'loja x': 'Lazer' })
  })

  it('o mesmo nome pode ser despesa e entrada, com associações separadas', () => {
    const base = { ...vazio(), movimentos: [mov('1', 'TRF ANA SILVA', -100, null, null), mov('2', 'TRF ANA SILVA', 100, null, null)] }
    const a = classificar(base, '1', 'Diversos')
    expect(a.movimentos[1].categoria).toBeNull()
    const b = classificar(a, '2', 'Outras entradas')
    expect(b.regras).toEqual({ 'ana silva': 'Diversos', '+ana silva': 'Outras entradas' })
    expect(categoriaPorRegra('TRF ANA SILVA', b.regras, 'despesa')).toBe('Diversos')
    expect(categoriaPorRegra('TRF ANA SILVA', b.regras, 'entrada')).toBe('Outras entradas')
  })

  it('no extrato seguinte, já vem classificado', () => {
    const r = comExtrato(linha(686, '03/11', 'LOJA ALFA PORTO 77', '-1,00', '999,00'), { 'loja alfa': 'Lazer' })
    expect(r.estado.movimentos[0]).toMatchObject({ categoria: 'Lazer', origem: 'regra' })
    expect(resumirMes(r.estado, '2026-11').despesas.porRever).toEqual([])
  })

  it('lista, altera e apaga', () => {
    const base = { ...vazio(), regras: { 'loja x': 'Lazer', '+ana': 'Rendimento' }, movimentos: [mov('1', 'LOJA X PORTO', -1, 'Lazer', 'manual')] }
    expect(listarAssociacoes(base)).toEqual([
      { regra: '+ana', nome: 'ana', tipo: 'entrada', categoria: 'Rendimento', movimentos: 0 },
      { regra: 'loja x', nome: 'loja x', tipo: 'despesa', categoria: 'Lazer', movimentos: 1 },
    ])
    const a = alterarAssociacao(base, 'loja x', 'Compras')
    expect(a.regras['loja x']).toBe('Compras')
    expect(a.movimentos[0].categoria).toBe('Compras')
    const b = removerAssociacao(a, 'loja x')
    expect(b.regras).toEqual({ '+ana': 'Rendimento' })
    expect(b.movimentos[0].categoria).toBe('Compras')
  })

  it('exporta e importa, sem aceitar categorias inválidas nem tocar em escolhas manuais', () => {
    const origem = { ...vazio(), regras: { 'loja x': 'Mota' }, extra: ['Mota'] }
    const destino = { ...vazio(), movimentos: [mov('1', 'LOJA X', -1, null, null), mov('2', 'LOJA X', -2, 'Compras')] }
    const r = importarAssociacoes(destino, exportarAssociacoes(origem))
    expect(r.importadas).toBe(1)
    expect(r.estado.extra).toEqual(['Mota'])
    expect(r.estado.movimentos.map((m) => m.categoria)).toEqual(['Mota', 'Compras'])
    const mau = importarAssociacoes(vazio(), JSON.stringify({ versao: 1, regras: { a: 'Inventada', '+b': 'Lazer', c: 'Lazer' } }))
    expect(mau.estado.regras).toEqual({ c: 'Lazer' })
    expect(() => importarAssociacoes(vazio(), '{"versao":9}')).toThrow()
    expect(() => importarAssociacoes(vazio(), 'lixo')).toThrow()
  })
})

describe('resumo do mês', () => {
  const base: EstadoFinancas = { regras: {}, extra: [], movimentos: [
    mov('1', 'A', -1000, 'Compras'),
    mov('2', 'B', -500, null, null),
    mov('3', 'C', -5000, 'Transferência interna'),
    mov('4', 'D', 150000, 'Rendimento'),
    mov('5', 'E', 200, 'Reembolso'),
    mov('6', 'F', 700, null, null),
    mov('7', 'G', 9000, 'Ignorar'),
    { ...mov('8', 'H', -999, 'Lazer'), data: '2026-10-05' },
    mov('9', 'I', -300, 'Diversos', 'ia'),
    mov('10', 'J', -300, 'Compras', 'ia'),
  ] }

  it('separa despesas e entradas', () => {
    const r = resumirMes(base, '2026-11')
    expect(r.despesas.total).toBe(2100)
    expect(r.entradas.total).toBe(150900)
    expect(r.despesas.porCategoria).toEqual([
      { categoria: 'Compras', centimos: 1300 },
      { categoria: 'Sem categoria', centimos: 500 },
      { categoria: 'Diversos', centimos: 300 },
    ])
    expect(r.entradas.porCategoria.map((c) => c.categoria)).toEqual(['Rendimento', 'Sem categoria', 'Reembolso'])
    expect(r.despesas.movimentos.every((m) => m.centimos < 0)).toBe(true)
    expect(r.entradas.movimentos.every((m) => m.centimos > 0)).toBe(true)
  })

  it('só pede revisão do que não sabe, em cada lado', () => {
    const r = resumirMes(base, '2026-11')
    expect(r.despesas.porRever.map((m) => m.id)).toEqual(['2', '9'])
    expect(r.entradas.porRever.map((m) => m.id)).toEqual(['6'])
  })
})

describe('sugerirCategorias', () => {
  const { estado } = importarExtrato(vazio(), lerExtratoBpi(EXTRATO))

  it('envia só nomes, separados por sentido, e nunca valores', async () => {
    const pedir = vi.fn()
      .mockResolvedValueOnce('{"sugestoes":[{"i":0,"categoria":"Lazer"}]}')
      .mockResolvedValueOnce('{"sugestoes":[{"i":0,"categoria":"Rendimento"}]}')
    const r = await sugerirCategorias(estado, pedir)
    const [despesa, entrada] = pedir.mock.calls.map((c) => c[0])
    expect(despesa.userPrompt).toContain('LOJA DESCONHECIDA')
    expect(despesa.userPrompt).not.toContain('ORDENADO')
    expect(entrada.userPrompt).toContain('ORDENADO')
    expect(entrada.systemPrompt).not.toContain('Renda/hipoteca')
    for (const proibido of ['9,75', '940', '1 500', '2 440']) expect(despesa.userPrompt + entrada.userPrompt).not.toContain(proibido)
    expect(r.sugeridos).toBe(2)
    expect(r.estado.movimentos[2]).toMatchObject({ categoria: 'Rendimento', origem: 'ia' })
  })

  it('ignora categorias do lado errado, inexistentes ou sem pista', async () => {
    const pedir = vi.fn().mockResolvedValue('{"sugestoes":[{"i":0,"categoria":"Inventada"},{"i":9,"categoria":"Lazer"}]}')
    expect((await sugerirCategorias(estado, pedir)).sugeridos).toBe(0)
    const errado = await sugerirCategorias(comExtrato(linha(686, '03/11', 'ALFA BETA', '-1,00', '999,00')).estado, vi.fn().mockResolvedValue('{"sugestoes":[{"i":0,"categoria":"Rendimento"}]}'))
    expect(errado.sugeridos).toBe(0)
    const semPista = await sugerirCategorias(comExtrato(linha(686, '03/11', 'ALFA BETA', '-1,00', '999,00')).estado, vi.fn().mockResolvedValue('{"sugestoes":[{"i":0,"categoria":"Renda/hipoteca"}]}'))
    expect(semPista.sugeridos).toBe(0)
    await expect(sugerirCategorias(estado, vi.fn().mockResolvedValue('nada'))).rejects.toThrow()
  })

  it('envia as correções ao modelo como exemplos', async () => {
    const pedir = vi.fn().mockResolvedValue('{"sugestoes":[]}')
    await sugerirCategorias(comExtrato(linha(686, '03/11', 'ZETA OMEGA', '-1,00', '999,00'), { 'loja alfa': 'Lazer' }).estado, pedir)
    expect(pedir.mock.calls[0][0].systemPrompt).toContain('loja alfa => Lazer')
  })

  it('refazer sugestões mantém as escolhas manuais', () => {
    const base = { ...vazio(), movimentos: [mov('1', 'A', -1, 'Lazer', 'ia'), mov('2', 'B', -1, 'Compras')] }
    expect(limparSugestoes(base).movimentos.map((m) => m.categoria)).toEqual([null, 'Compras'])
  })
})

describe('dados de versões anteriores', () => {
  it('passa Comida para Lazer e Seguro Carro para Seguro', () => {
    const e = normalizarEstado(JSON.stringify({
      movimentos: [mov('1', 'BK', -1, 'Comida'), mov('2', 'S', -1, 'Seguro Carro')],
      regras: { 'burger king': 'Comida', fidelidade: 'Seguro Carro' },
      extra: ['Comida', 'Mota'],
    }))
    expect(e.movimentos.map((m) => m.categoria)).toEqual(['Lazer', 'Seguro'])
    expect(e.regras).toEqual({ 'burger king': 'Lazer', fidelidade: 'Seguro' })
    expect(e.extra).toEqual(['Mota'])
  })

  it('acerta movimentos e associações do lado errado', () => {
    const e = normalizarEstado(JSON.stringify({
      movimentos: [mov('1', 'A', 500, 'Compras'), mov('2', 'B', -500, 'Rendimento'), mov('3', 'C', -500, 'Crédito')],
      regras: { salario: 'Rendimento', banco: 'Crédito', conta: 'Transferência interna' },
    }))
    expect(e.movimentos.map((m) => m.categoria)).toEqual(['Reembolso', null, 'Crédito'])
    expect(e.regras).toEqual({ '+salario': 'Rendimento', banco: 'Crédito', conta: 'Transferência interna', '+conta': 'Transferência interna' })
  })
})

function cofreFalso(inicial: string | null = null) {
  const s = { dados: inicial }
  const cofre: Cofre & { guardar: ReturnType<typeof vi.fn> } = {
    ler: vi.fn(async () => s.dados),
    guardar: vi.fn(async (_u: string, d: string) => { s.dados = d }),
  }
  return { s, cofre }
}

function antigo(chave?: string, valor?: string) {
  const m = new Map<string, string>(chave ? [[chave, valor as string]] : [])
  return { getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => void m.delete(k), m }
}

describe('carregarEstado', () => {
  const copia = JSON.stringify({ movimentos: [mov('1', 'A', -1, 'Comida')], regras: {} })

  it('passa os dados antigos para o cofre e só depois apaga a cópia', async () => {
    const { s, cofre } = cofreFalso()
    const a = antigo('dv2:u:financas', copia)
    const e = await carregarEstado(cofre, a, 'u')
    expect(e.movimentos[0].categoria).toBe('Lazer')
    expect(JSON.parse(s.dados as string).movimentos[0].categoria).toBe('Lazer')
    expect(a.m.size).toBe(0)
  })

  it('não apaga a cópia antiga se o cofre falhar', async () => {
    const { cofre } = cofreFalso()
    cofre.guardar.mockRejectedValue(new Error('disco'))
    const a = antigo('dv2:u:financas', copia)
    await expect(carregarEstado(cofre, a, 'u')).rejects.toThrow()
    expect(a.m.size).toBe(1)
  })

  it('prefere o cofre e começa vazio se não houver nada', async () => {
    const { cofre } = cofreFalso(JSON.stringify(vazio()))
    expect((await carregarEstado(cofre, antigo('dv2:u:financas', copia), 'u')).movimentos).toEqual([])
    expect((await carregarEstado(cofreFalso().cofre, antigo(), 'u')).movimentos).toEqual([])
  })
})

describe('FinancasPage', () => {
  const ficheiro = new File(['x'], 'extrato.pdf', { type: 'application/pdf' })
  function montar({ pedirLocal = vi.fn().mockResolvedValue('{"sugestoes":[]}'), lerPdf = vi.fn().mockResolvedValue(EXTRATO), inicial = null as string | null } = {}) {
    const { s, cofre } = cofreFalso(inicial)
    const guardarFicheiro = vi.fn()
    render(<FinancasPage uid="u" cofre={cofre} armazemAntigo={antigo()} lerPdf={lerPdf} pedirLocal={pedirLocal} guardarFicheiro={guardarFicheiro} />)
    return { s, cofre, guardarFicheiro, user: userEvent.setup() }
  }
  const inputPdf = async () => {
    await screen.findByText('Importar extrato do BPI')
    return document.querySelector('input[accept*="pdf"]') as HTMLInputElement
  }
  const guardado = (s: { dados: string | null }) => JSON.parse(s.dados as string) as EstadoFinancas

  it('importa, separa despesas e entradas, e guarda no cofre', async () => {
    const { s, user } = montar()
    expect(await screen.findByText('Ainda não importaste nenhum extrato.')).toBeInTheDocument()
    await user.upload(await inputPdf(), ficheiro)
    expect(await screen.findByText(/Saldos verificados. 3 movimentos novos/)).toBeInTheDocument()
    const faixa = screen.getByRole('region', { name: 'Resumo do mês' })
    expect(faixa).toHaveTextContent('Despesas')
    expect(faixa).toHaveTextContent('60,00')
    expect(faixa).toHaveTextContent('1500,00')
    expect(screen.queryByText('TRF ORDENADO')).toBeNull()
    expect(screen.getByRole('complementary', { name: 'Para onde foi o dinheiro' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Entradas' }))
    expect((await screen.findAllByText('TRF ORDENADO')).length).toBeGreaterThan(0)
    expect(screen.queryByText('CONTINENTE LISBOA')).toBeNull()
    await waitFor(() => expect(guardado(s).movimentos).toHaveLength(3))
  })

  it('importa vários extratos de uma vez, sem repetir, e um inválido não trava os outros', async () => {
    const outro = [TOPO, [...ANTERIOR, ...linha(686, '10/11', 'LOJA NOVA', '-1,00', '999,00')]]
    const mau = [TOPO, [...ANTERIOR, ...linha(686, '03/11', 'LOJA', '-1,00', '500,00')]]
    const lerPdf = vi.fn().mockResolvedValueOnce(EXTRATO).mockResolvedValueOnce(outro).mockResolvedValueOnce(mau).mockResolvedValueOnce(EXTRATO)
    const pedirLocal = vi.fn().mockResolvedValue('{"sugestoes":[]}')
    const { s, user } = montar({ lerPdf, pedirLocal })
    const ficheiros = ['a', 'b', 'mau', 'a2'].map((n) => new File(['x'], `${n}.pdf`, { type: 'application/pdf' }))
    await user.upload(await inputPdf(), ficheiros)
    expect(await screen.findByText(/3 de 4 extratos importados.*4 movimentos novos e 3 já importados/)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('mau.pdf')
    await waitFor(() => expect(guardado(s).movimentos).toHaveLength(4))
    expect(pedirLocal.mock.calls.length).toBeLessThanOrEqual(2)
  })

  it('o que alteras enquanto o modelo pensa não se perde', async () => {
    let responder = (_t: string) => {}
    const pedirLocal = vi.fn().mockImplementationOnce(() => new Promise<string>((r) => { responder = r })).mockResolvedValue('{"sugestoes":[]}')
    const { s, user } = montar({ pedirLocal })
    await user.upload(await inputPdf(), ficheiro)
    await user.click(await screen.findByRole('button', { name: 'Orçamento' }))
    await user.type(await screen.findByRole('textbox', { name: 'Novo desejo' }), 'RAM{Enter}')
    await waitFor(() => expect(guardado(s).orcamento?.desejos).toHaveLength(1))
    responder('{"sugestoes":[{"i":0,"categoria":"Lazer"}]}')
    await waitFor(() => expect(guardado(s).movimentos.some((m) => m.origem === 'ia')).toBe(true))
    expect(guardado(s).orcamento?.desejos).toHaveLength(1)
  })

  it('cada lado só oferece as suas categorias', async () => {
    const { user } = montar()
    await user.upload(await inputPdf(), ficheiro)
    const seletor = await screen.findByRole('combobox', { name: 'Categoria de LOJA DESCONHECIDA 123' })
    expect(within(seletor).queryByRole('option', { name: 'Rendimento' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Entradas' }))
    const entrada = await screen.findByRole('combobox', { name: 'Categoria de TRF ORDENADO' })
    expect(within(entrada).getByRole('option', { name: 'Rendimento' })).toBeInTheDocument()
    expect(within(entrada).queryByRole('option', { name: 'Lazer' })).toBeNull()
  })

  it('não altera nada se o extrato não bater certo', async () => {
    const mau = [TOPO, [...ANTERIOR, ...linha(686, '03/11', 'LOJA', '-1,00', '500,00')]]
    const { cofre, user } = montar({ lerPdf: vi.fn().mockResolvedValue(mau) })
    await user.upload(await inputPdf(), ficheiro)
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi importado')
    expect(cofre.guardar).not.toHaveBeenCalled()
  })

  it('importa na mesma se o modelo falhar, e grava a associação ao classificar', async () => {
    const { s, user } = montar({ pedirLocal: vi.fn().mockRejectedValue(new Error('desligado')) })
    await user.upload(await inputPdf(), ficheiro)
    expect(await screen.findByText(/modelo local não respondeu/)).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria de LOJA DESCONHECIDA 123' }), 'Lazer')
    await waitFor(() => expect(guardado(s).regras['loja desconhecida']).toBe('Lazer'))
  })

  it('mostra, altera, apaga e exporta associações', async () => {
    const inicial = JSON.stringify({ movimentos: [mov('1', 'LOJA X', -100, 'Lazer')], regras: { 'loja x': 'Lazer' }, extra: [] })
    const { s, guardarFicheiro, user } = montar({ inicial })
    await user.click(await screen.findByRole('button', { name: 'Associações (1)' }))
    expect(screen.getByText('Despesa · 1 movimento')).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria associada a loja x' }), 'Compras')
    await waitFor(() => expect(guardado(s).movimentos[0].categoria).toBe('Compras'))
    await user.click(screen.getByRole('button', { name: 'Exportar cópia' }))
    expect(JSON.parse(guardarFicheiro.mock.calls[0][1]).regras['loja x']).toBe('Compras')
    await user.click(screen.getByRole('button', { name: 'Apagar associação de loja x' }))
    await waitFor(() => expect(guardado(s).regras).toEqual({}))
    expect(screen.getByRole('button', { name: 'Associações (0)' })).toBeInTheDocument()
  })

  it('importa uma cópia de associações e recusa ficheiros inválidos', async () => {
    const inicial = JSON.stringify({ movimentos: [mov('1', 'LOJA X', -100, null, null)], regras: {}, extra: [] })
    const { s, user } = montar({ inicial })
    await user.click(await screen.findByRole('button', { name: 'Associações (0)' }))
    const campo = document.querySelector('input[accept*="json"]') as HTMLInputElement
    await user.upload(campo, new File(['lixo'], 'a.json', { type: 'application/json' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi alterado')
    await user.upload(campo, new File([JSON.stringify({ versao: 1, regras: { 'loja x': 'Lazer' } })], 'a.json', { type: 'application/json' }))
    expect(await screen.findByText('1 associações importadas.')).toBeInTheDocument()
    await waitFor(() => expect(guardado(s).movimentos[0].categoria).toBe('Lazer'))
  })

  it('não escreve por cima se o cofre não abrir', async () => {
    const { cofre } = cofreFalso()
    const ler = vi.fn().mockRejectedValue(new Error('decifrar'))
    render(<FinancasPage uid="u" cofre={{ ...cofre, ler }} armazemAntigo={antigo()} lerPdf={vi.fn()} pedirLocal={vi.fn()} guardarFicheiro={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi alterado')
    expect(screen.queryByText('Importar extrato do BPI')).toBeNull()
    expect(cofre.guardar).not.toHaveBeenCalled()
  })

  it('avisa quando não consegue guardar', async () => {
    const { cofre } = cofreFalso()
    cofre.guardar.mockRejectedValue(new Error('disco'))
    render(<FinancasPage uid="u" cofre={cofre} armazemAntigo={antigo()} lerPdf={vi.fn().mockResolvedValue(EXTRATO)} pedirLocal={vi.fn().mockResolvedValue('{"sugestoes":[]}')} guardarFicheiro={vi.fn()} />)
    await userEvent.setup().upload(await inputPdf(), ficheiro)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível guardar'))
  })

  it('não interpreta HTML nos nomes', async () => {
    const itens = [...ANTERIOR, ...linha(686, '03/11', '<img src=x onerror=1>', '-1,00', '999,00')]
    const { user } = montar({ lerPdf: vi.fn().mockResolvedValue([TOPO, itens]) })
    await user.upload(await inputPdf(), ficheiro)
    await screen.findByText(/Saldos verificados/)
    expect(document.querySelector('.movimento img')).toBeNull()
  })
})

describe('todos os movimentos', () => {
  const m = (id: string, data: string, centimos: number, categoria: string | null, comerciante = id, origem: 'regra' | 'ia' | 'manual' | null = categoria ? 'regra' : null): Movimento => ({ id, data, descricao: `${comerciante} desc`, comerciante, centimos, categoria, origem })
  const base = {
    regras: { 'loja a': 'Compras' },
    extra: [],
    movimentos: [
      m('1', '2026-09-01', -1000, 'Compras', 'LOJA A'),
      m('2', '2026-10-01', -2000, 'Compras', 'LOJA A'),
      m('3', '2026-10-02', -3000, 'Lazer', 'CINEMA', 'manual'),
      m('4', '2026-10-03', -4000, 'Transferência interna', 'SEPA INST X'),
      m('5', '2026-10-04', -500, null, 'SEM NOME'),
      m('6', '2026-10-05', 90000, 'Rendimento', 'EMPRESA'),
      m('7', '2025-12-01', -700, 'Compras', 'LOJA A', 'manual'),
    ],
  } as EstadoFinancas
  const f = (p: Partial<FiltroMovimentos>): FiltroMovimentos => ({ tipo: 'despesa', categoria: '', periodo: '', texto: '', ...p })

  it('filtra por tipo, categoria, período e texto, os mais recentes primeiro', () => {
    expect(filtrarMovimentos(base, f({})).map((x) => x.id)).toEqual(['5', '4', '3', '2', '1', '7'])
    expect(filtrarMovimentos(base, f({ tipo: 'entrada' })).map((x) => x.id)).toEqual(['6'])
    expect(filtrarMovimentos(base, f({ tipo: '' }))).toHaveLength(7)
    expect(filtrarMovimentos(base, f({ categoria: 'Compras' })).map((x) => x.id)).toEqual(['2', '1', '7'])
    expect(filtrarMovimentos(base, f({ categoria: 'Transferência interna' })).map((x) => x.id)).toEqual(['4'])
    expect(filtrarMovimentos(base, f({ categoria: SEM_CATEGORIA })).map((x) => x.id)).toEqual(['5'])
    expect(filtrarMovimentos(base, f({ periodo: '2026-10' }))).toHaveLength(4)
    expect(filtrarMovimentos(base, f({ periodo: '2025' })).map((x) => x.id)).toEqual(['7'])
    expect(filtrarMovimentos(base, f({ texto: 'cinéma' })).map((x) => x.id)).toEqual(['3'])
  })

  it('mudar um movimento não mexe nos outros nem nas associações', () => {
    const r = classificarSoEste(base, '1', 'Lazer')
    expect(r.movimentos.find((x) => x.id === '1')).toMatchObject({ categoria: 'Lazer', origem: 'manual' })
    expect(r.movimentos.find((x) => x.id === '2')?.categoria).toBe('Compras')
    expect(r.regras).toBe(base.regras)
  })

  it('conta os iguais sem incluir os escolhidos à mão', () => {
    expect(quantosIguais(base, '1')).toBe(1)
    expect(quantosIguais(base, '3')).toBe(0)
    expect(quantosIguais(base, 'nada')).toBe(0)
  })

  function montar() {
    let atual = base
    function Com() {
      const [e, setE] = useState(base)
      return <TodosMovimentos estado={e} onMudar={(n) => { atual = n; setE(n) }} />
    }
    render(<Com />)
    return { user: userEvent.setup(), estado: () => atual }
  }

  it('no ecrã: filtra por categoria, com contagem e total', async () => {
    const { user } = montar()
    expect(screen.getByRole('status')).toHaveTextContent('6 movimentos')
    await user.selectOptions(screen.getByLabelText('Categoria'), 'Compras')
    expect(screen.getByRole('status')).toHaveTextContent(/3 movimentos · 37,00/)
    expect(screen.queryByText('CINEMA desc')).toBeNull()
    expect(screen.getAllByText('LOJA A desc')).toHaveLength(3)
  })

  it('no ecrã: corrige, aplica aos iguais e anula', async () => {
    const { user, estado } = montar()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria de LOJA A em 2026-10-01' }), 'Lazer')
    expect(estado().movimentos.find((x) => x.id === '2')).toMatchObject({ categoria: 'Lazer', origem: 'manual' })
    expect(estado().movimentos.find((x) => x.id === '1')?.categoria).toBe('Compras')
    await user.click(screen.getByRole('button', { name: 'Aplicar a mais 1 igual' }))
    expect(estado().movimentos.find((x) => x.id === '1')?.categoria).toBe('Lazer')
    expect(estado().movimentos.find((x) => x.id === '7')?.categoria).toBe('Compras')
    expect(estado().regras.loja).toBe('Lazer')
    await user.click(screen.getByRole('button', { name: 'Anular' }))
    expect(estado()).toBe(base)
  })
})

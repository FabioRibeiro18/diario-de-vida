import type { Orcamento } from './orcamento'
import { normalizarOrcamento } from './orcamento'
import type { PedirIa } from '../ia/ia'
import { extrairJson } from '../ia/ia'
import { nomeComerciante, type ExtratoLido } from './extratoBpi'

// Começaram nas linhas da folha Despesas; os grupos só servem para a lista se ler melhor.
export const GRUPOS_DESPESA = [
  ['Casa', ['Renda/hipoteca', 'Condomínio', 'Eletricidade', 'Água', 'NOS Telemóveis, TV e NET', 'Casa e manutenção', 'Empregada']],
  ['Dia a dia', ['Compras', 'Roupa e calçado', 'Cuidados pessoais', 'Gatos']],
  ['Saúde', ['Saúde']],
  ['Transportes', ['Despesas com automóvel', 'Transportes públicos']],
  ['Lazer', ['Lazer', 'Viagens', 'Desporto', 'Netflix+Amazon', 'Prendas']],
  ['Família', ['Educação']],
  ['Dinheiro', ['Seguro', 'Crédito', 'Impostos e taxas', 'Stocks', 'Certificados de Aforro']],
  ['Outros', ['Diversos']],
] as const

export const DESPESAS = GRUPOS_DESPESA.flatMap(([, cs]) => cs)

export const ENTRADAS = ['Rendimento', 'Reembolso', 'Outras entradas'] as const

// Não contam como despesa nem como entrada.
export const NEUTRAS = ['Transferência interna', 'Ignorar'] as const

export type Tipo = 'despesa' | 'entrada'

export type Movimento = {
  id: string
  data: string
  descricao: string
  comerciante: string
  centimos: number
  categoria: string | null
  origem: 'regra' | 'ia' | 'manual' | null
}

export type EstadoFinancas = { movimentos: Movimento[]; regras: Record<string, string>; extra: string[]; orcamento?: Orcamento }

export const ESTADO_VAZIO: EstadoFinancas = { movimentos: [], regras: {}, extra: [] }

export function tipoDe(centimos: number): Tipo {
  return centimos > 0 ? 'entrada' : 'despesa'
}

export function categoriasDe(estado: EstadoFinancas, tipo: Tipo): string[] {
  if (tipo === 'entrada') return [...ENTRADAS, ...NEUTRAS]
  const base = new Set<string>(DESPESAS)
  return [...DESPESAS, ...estado.extra.filter((c) => !base.has(c)), ...NEUTRAS]
}

const REGRAS_BASE: [RegExp, string][] = [
  [/burger king|mcdonald|\bkfc\b|pizza|telepizza|restaurante|pastelaria|padaria|tasca|taberna|sushi|uber eats|glovo|bolt food|starbucks/, 'Lazer'],
  [/continente|pingo doce|lidl|mercadona|auchan|minipreco|intermarche|aldi/, 'Compras'],
  [/seguro|fidelidade|ageas|tranquilidade|allianz|liberty|zurich/, 'Seguro'],
  [/\bedp\b|endesa|goldenergy|galp power/, 'Eletricidade'],
  [/\bnos\b.*(comunic|telem)|nos comunicacoes/, 'NOS Telemóveis, TV e NET'],
  [/netflix|prime video|amazon prime/, 'Netflix+Amazon'],
  [/\bgalp\b|\bbp\b|repsol|cepsa|via verde|\bprio\b/, 'Despesas com automóvel'],
  [/aguas? (de|do)|epal|smas/, 'Água'],
  [/condominio/, 'Condomínio'],
  [/farmacia|\bfarm\b|wells|clinica|centro med|hospital|synlab|dentist|medic|laboratorio|analises|optica|opticas|\bcuf\b|lusiadas|luz saude|trofa saude|germano de sousa|unilabs/, 'Saúde'],
  [/cabeleireiro|barbeiro|perfumaria|sephora|douglas/, 'Cuidados pessoais'],
  [/ikea|leroy merlin|\baki\b|bricomarche|maxmat|worten|conforama|jysk/, 'Casa e manutenção'],
  [/zara|primark|\bh&m\b|bershka|pull&bear|mango|lefties|\bc&a\b|sport zone|foot locker/, 'Roupa e calçado'],
  [/decathlon|ginasio|fitness|holmes place|solinca|fitness hut/, 'Desporto'],
  [/\bmetro\b|carris|\bcp\b|comboios|fertagus|navegante|\bstcp\b|bolt|uber|flixbus|rede expressos/, 'Transportes públicos'],
  [/ryanair|easyjet|\btap\b|booking|airbnb|hotel/, 'Viagens'],
  [/autoridade tributaria|portal das financas|\biuc\b|\bimi\b|seguranca social/, 'Impostos e taxas'],
  [/veterinari|zooplus|kiwoko/, 'Gatos'],
]

export function normalizar(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()
}

// Tira números variáveis, para o mesmo comerciante ter sempre a mesma chave.
export function chaveComerciante(nome: string): string {
  return normalizar(nome).replace(/[0-9]+/g, '').replace(/[^a-z& ]/g, ' ').replace(/\s+/g, ' ').trim()
}

const GENERICAS = new Set(['trf', 'transf', 'transferencia', 'pag', 'pagamento', 'pagto', 'compra', 'mb', 'way', 'dd', 'debito', 'direto', 'lev', 'levantamento', 'de', 'do', 'da', 'a', 'o', 'e'])

// As duas primeiras palavras identificam a marca: «burger king colombo» e
// «burger king amoreiras» partilham o que a app aprendeu.
export function chavePrincipal(nome: string): string {
  const palavras = chaveComerciante(nome).split(' ').filter(Boolean)
  // A descrição da corretora muda («SEPA+ INST», «CR SEPA+») e cortada varia: o nome é o que a identifica
  if (palavras.includes('interactive')) return 'interactive'
  const uteis = palavras.filter((p) => !GENERICAS.has(p))
  return (uteis.length ? uteis : palavras).slice(0, 2).join(' ')
}

// O mesmo nome pode ser uma despesa e uma entrada (uma transferência, por exemplo):
// cada sentido tem a sua associação. As de entrada começam por «+».
function chaveRegra(chave: string, tipo: Tipo): string {
  return tipo === 'entrada' ? `+${chave}` : chave
}

export function categoriaPorRegra(comerciante: string, regras: Record<string, string>, tipo: Tipo = 'despesa'): string | null {
  const aprendida = regras[chaveRegra(chaveComerciante(comerciante), tipo)] ?? regras[chaveRegra(chavePrincipal(comerciante), tipo)]
  if (aprendida) return aprendida
  if (tipo === 'entrada') return null
  const chave = chaveComerciante(comerciante)
  return REGRAS_BASE.find(([re]) => re.test(chave))?.[1] ?? null
}

// O saldo entra no identificador: distingue duas compras iguais no mesmo dia,
// e o mesmo movimento em extratos repetidos fica com o mesmo identificador.
function idDoMovimento(data: string, descricao: string, centimos: number, saldo: number): string {
  return `${data}|${centimos}|${saldo}|${normalizar(descricao)}`
}

export function importarExtrato(estado: EstadoFinancas, extrato: ExtratoLido): { estado: EstadoFinancas; novos: number; repetidos: number } {
  const existentes = new Set(estado.movimentos.map((m) => m.id))
  const novos: Movimento[] = []
  for (const l of extrato.movimentos) {
    const id = idDoMovimento(l.data, l.descricao, l.centimos, l.saldoCentimos)
    if (existentes.has(id)) continue
    existentes.add(id)
    const comerciante = nomeComerciante(l.descricao)
    const categoria = categoriaPorRegra(comerciante, estado.regras, tipoDe(l.centimos))
    novos.push({ id, data: l.data, descricao: l.descricao, comerciante, centimos: l.centimos, categoria, origem: categoria ? 'regra' : null })
  }
  return {
    estado: { ...estado, movimentos: [...estado.movimentos, ...novos].sort((a, b) => a.data.localeCompare(b.data)) },
    novos: novos.length,
    repetidos: extrato.movimentos.length - novos.length,
  }
}

export type FiltroMovimentos = { tipo: Tipo | ''; categoria: string; periodo: string; texto: string }

// Inclui as categorias neutras: é aqui que se confirma o que ficou de fora das contas
export function filtrarMovimentos(estado: EstadoFinancas, f: FiltroMovimentos): Movimento[] {
  const texto = normalizar(f.texto.trim())
  const dia = diaInicioDe(estado)
  return estado.movimentos
    .filter((m) => (!f.tipo || tipoDe(m.centimos) === f.tipo)
      && (!f.categoria || (m.categoria ?? SEM_CATEGORIA) === f.categoria)
      && (!f.periodo || mesDaData(m.data, dia).startsWith(f.periodo))
      && (!texto || normalizar(m.descricao).includes(texto) || normalizar(m.comerciante).includes(texto)))
    .sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id))
}

// Muda só este movimento, sem criar associação nem mexer noutros
export function classificarSoEste(estado: EstadoFinancas, id: string, categoria: string): EstadoFinancas {
  return { ...estado, movimentos: estado.movimentos.map((m) => (m.id === id ? { ...m, categoria, origem: 'manual' as const } : m)) }
}

// Quantos mudariam se a escolha valesse para os iguais (os escolhidos à mão ficam como estão)
export function quantosIguais(estado: EstadoFinancas, id: string): number {
  const alvo = estado.movimentos.find((m) => m.id === id)
  const chave = alvo ? chavePrincipal(alvo.comerciante) : ''
  if (!alvo || !chave) return 0
  const tipo = tipoDe(alvo.centimos)
  return estado.movimentos.filter((m) => m.id !== id && m.origem !== 'manual' && tipoDe(m.centimos) === tipo && chavePrincipal(m.comerciante) === chave).length
}

// A escolha manual grava a associação e aplica-se aos restantes do mesmo comerciante
// e do mesmo sentido, sem mexer noutras escolhas manuais.
export function classificar(estado: EstadoFinancas, id: string, categoria: string): EstadoFinancas {
  const alvo = estado.movimentos.find((m) => m.id === id)
  if (!alvo) return estado
  const chave = chavePrincipal(alvo.comerciante)
  const tipo = tipoDe(alvo.centimos)
  return {
    ...estado,
    regras: chave ? { ...estado.regras, [chaveRegra(chave, tipo)]: categoria } : estado.regras,
    movimentos: estado.movimentos.map((m) => {
      if (m.id === id) return { ...m, categoria, origem: 'manual' as const }
      if (chave && tipoDe(m.centimos) === tipo && chavePrincipal(m.comerciante) === chave && m.origem !== 'manual') return { ...m, categoria, origem: 'regra' as const }
      return m
    }),
  }
}

// ── Associações ──

export type Associacao = { regra: string; nome: string; tipo: Tipo; categoria: string; movimentos: number }

export function listarAssociacoes(estado: EstadoFinancas): Associacao[] {
  return Object.entries(estado.regras)
    .map(([regra, categoria]) => {
      const tipo: Tipo = regra.startsWith('+') ? 'entrada' : 'despesa'
      const nome = regra.replace(/^\+/, '')
      const movimentos = estado.movimentos.filter((m) => tipoDe(m.centimos) === tipo && (chavePrincipal(m.comerciante) === nome || chaveComerciante(m.comerciante) === nome)).length
      return { regra, nome, tipo, categoria, movimentos }
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-PT'))
}

// Mudar uma associação é uma decisão sobre o comerciante: aplica-se a todos os seus movimentos.
export function alterarAssociacao(estado: EstadoFinancas, regra: string, categoria: string): EstadoFinancas {
  const tipo: Tipo = regra.startsWith('+') ? 'entrada' : 'despesa'
  const nome = regra.replace(/^\+/, '')
  return {
    ...estado,
    regras: { ...estado.regras, [regra]: categoria },
    movimentos: estado.movimentos.map((m) => (
      tipoDe(m.centimos) === tipo && (chavePrincipal(m.comerciante) === nome || chaveComerciante(m.comerciante) === nome)
        ? { ...m, categoria, origem: 'regra' as const }
        : m
    )),
  }
}

// Os movimentos ficam como estão; a associação deixa de valer para os próximos extratos.
export function removerAssociacao(estado: EstadoFinancas, regra: string): EstadoFinancas {
  const regras = { ...estado.regras }
  delete regras[regra]
  return { ...estado, regras }
}

export function exportarAssociacoes(estado: EstadoFinancas): string {
  return JSON.stringify({ versao: 1, regras: estado.regras, extra: estado.extra }, null, 2)
}

// Junta a uma lista existente: o que vem no ficheiro ganha. Só muda movimentos sem escolha manual.
export function importarAssociacoes(estado: EstadoFinancas, texto: string): { estado: EstadoFinancas; importadas: number } {
  const v = JSON.parse(texto) as { versao?: unknown; regras?: unknown; extra?: unknown }
  if (v?.versao !== 1 || !v.regras || typeof v.regras !== 'object') throw new Error('Ficheiro de associações inválido.')
  const extra = [...estado.extra]
  for (const e of Array.isArray(v.extra) ? v.extra : []) {
    if (typeof e === 'string' && e.trim() && !extra.includes(e) && !categoriasDe(estado, 'despesa').includes(e)) extra.push(e.slice(0, 40))
  }
  const comExtra = { ...estado, extra }
  const novas: Record<string, string> = {}
  for (const [regra, categoria] of Object.entries(v.regras as Record<string, unknown>)) {
    const tipo: Tipo = regra.startsWith('+') ? 'entrada' : 'despesa'
    if (typeof categoria === 'string' && regra.replace(/^\+/, '') && categoriasDe(comExtra, tipo).includes(categoria)) novas[regra] = categoria
  }
  const regras = { ...estado.regras, ...novas }
  const movimentos = estado.movimentos.map((m) => {
    if (m.origem === 'manual') return m
    const c = categoriaPorRegra(m.comerciante, regras, tipoDe(m.centimos))
    return c ? { ...m, categoria: c, origem: 'regra' as const } : m
  })
  return { estado: { ...comExtra, regras, movimentos }, importadas: Object.keys(novas).length }
}

// ── Sugestões do modelo local ──

// Categorias de contas específicas: um modelo pequeno atribui-as ao acaso, por isso
// só as aceitamos se o nome do comerciante der uma pista. Sem pista, fica por classificar.
const EXIGE_PISTA: Record<string, RegExp> = {
  'Renda/hipoteca': /renda|hipotec|senhorio|habitacao/,
  Eletricidade: /edp|endesa|iberdrola|goldenergy|galp power|eletric|electric|energia/,
  'Água': /agua|epal|smas/,
  Gatos: /veterin|zoo|kiwoko|pet/,
  'NOS Telemóveis, TV e NET': /\bnos\b/,
  Seguro: /seguro|fidelidade|ageas|tranquilidade|allianz|liberty|zurich/,
  'Netflix+Amazon': /netflix|prime|amazon/,
  Empregada: /empregada|limpeza/,
  Stocks: /degiro|xtb|trading|corretora|broker|revolut/,
  'Certificados de Aforro': /aforro|igcp/,
  'Condomínio': /condomin/,
  Rendimento: /ordenado|salario|vencimento|remunera/,
  'Transferência interna': /trf|transf/,
  'Crédito': /credito|prestacao|emprest|cofidis|cetelem/,
}

export function sugestaoAceitavel(chave: string, categoria: string): boolean {
  return !EXIGE_PISTA[categoria] || EXIGE_PISTA[categoria].test(chave)
}

// As correções anteriores servem de exemplo para comerciantes parecidos.
function exemplos(estado: EstadoFinancas, tipo: Tipo): string {
  const lista = listarAssociacoes(estado).filter((a) => a.tipo === tipo).slice(-40)
  return lista.length ? `\nExemplos corrigidos por esta família, a seguir:\n${lista.map((a) => `${a.nome} => ${a.categoria}`).join('\n')}` : ''
}

function promptCategorias(estado: EstadoFinancas, tipo: Tipo): string {
  const base = 'Classificas movimentos bancários de uma família portuguesa. Responde APENAS em JSON: {"sugestoes":[{"i":0,"categoria":"..."}]}.'
  const lista = `Categorias permitidas: ${categoriasDe(estado, tipo).join('; ')}.`
  if (tipo === 'entrada') {
    return `${base} Estes movimentos são entradas de dinheiro.\n${lista}\nRendimento = ordenado ou salário. Reembolso = devolução de uma compra. Se não tiveres a certeza, usa "Outras entradas".${exemplos(estado, tipo)}`
  }
  return `${base} Estes movimentos são saídas de dinheiro.\n${lista}\nSignificado: Lazer = restaurantes, cafés, fast food, entregas de comida, cinema e saídas (por exemplo Burger King, McDonald's, pastelarias). Compras = supermercados. Despesas com automóvel = combustível, portagens, oficina. Saúde = farmácia, médico, clínica, dentista, análises, ótica. Cuidados pessoais = cabeleireiro, barbeiro, perfumaria. Casa e manutenção = móveis, bricolage, eletrodomésticos. Roupa e calçado = lojas de roupa e sapatos. Transportes públicos = metro, comboio, autocarro, TVDE. Viagens = voos, hotéis, alojamento. Desporto = ginásio, artigos de desporto. Educação = escola, cursos, livros escolares. Prendas = presentes para outras pessoas. Impostos e taxas = Finanças, IUC, IMI, Segurança Social.\nUsa Renda/hipoteca, Eletricidade, Água, Seguro, Condomínio ou Crédito só quando o nome o indicar claramente. Se não tiveres a certeza, usa "Diversos".${exemplos(estado, tipo)}`
}

// Só envia os nomes dos comerciantes, nunca valores nem saldos.
export async function sugerirCategorias(estado: EstadoFinancas, pedirLocal: PedirIa, tamanho = 25): Promise<{ estado: EstadoFinancas; sugeridos: number }> {
  const sugestoes = new Map<string, string>()
  for (const tipo of ['despesa', 'entrada'] as const) {
    const porChave = new Map<string, string>()
    for (const m of estado.movimentos) {
      if (!m.categoria && tipoDe(m.centimos) === tipo) porChave.set(chaveComerciante(m.comerciante), m.comerciante)
    }
    const chaves = [...porChave.keys()]
    for (let inicio = 0; inicio < chaves.length; inicio += tamanho) {
      const parte = chaves.slice(inicio, inicio + tamanho)
      const texto = await pedirLocal({
        systemPrompt: promptCategorias(estado, tipo),
        userPrompt: parte.map((c, i) => `${i}: ${porChave.get(c)}`).join('\n'),
        maxTokens: 1200,
        purpose: 'categorias',
      })
      const r = extrairJson(texto) as { sugestoes?: { i?: unknown; categoria?: unknown }[] }
      for (const s of Array.isArray(r?.sugestoes) ? r.sugestoes : []) {
        const chave = typeof s?.i === 'number' ? parte[s.i] : undefined
        if (chave && typeof s.categoria === 'string' && categoriasDe(estado, tipo).includes(s.categoria) && sugestaoAceitavel(chave, s.categoria)) {
          sugestoes.set(chaveRegra(chave, tipo), s.categoria)
        }
      }
    }
  }
  let sugeridos = 0
  const movimentos = estado.movimentos.map((m) => {
    const c = m.categoria ? undefined : sugestoes.get(chaveRegra(chaveComerciante(m.comerciante), tipoDe(m.centimos)))
    if (!c) return m
    sugeridos += 1
    return { ...m, categoria: c, origem: 'ia' as const }
  })
  return { estado: { ...estado, movimentos }, sugeridos }
}

// Volta a pedir sugestões: as escolhas manuais e as associações ficam como estão.
// O modelo pode demorar: as sugestões entram sobre o estado mais recente e nunca por cima do que entretanto foi escolhido.
export function aplicarSugestoes(atual: EstadoFinancas, sugerido: EstadoFinancas): EstadoFinancas {
  const porId = new Map(sugerido.movimentos.filter((m) => m.origem === 'ia' && m.categoria).map((m) => [m.id, m]))
  return {
    ...atual,
    movimentos: atual.movimentos.map((m) => {
      const s = porId.get(m.id)
      return s && !m.categoria ? { ...m, categoria: s.categoria, origem: 'ia' as const } : m
    }),
  }
}

export function limparSugestoes(estado: EstadoFinancas): EstadoFinancas {
  return { ...estado, movimentos: estado.movimentos.map((m) => (m.origem === 'ia' ? { ...m, categoria: null, origem: null } : m)) }
}

export function adicionarCategoria(estado: EstadoFinancas, nome: string): EstadoFinancas {
  const limpo = nome.replace(/\s+/g, ' ').trim().slice(0, 40)
  const todas = [...categoriasDe(estado, 'despesa'), ...ENTRADAS]
  if (!limpo || todas.some((c) => normalizar(c) === normalizar(limpo))) return estado
  return { ...estado, extra: [...estado.extra, limpo] }
}

// ── Resumo do mês ──

export const SEM_CATEGORIA = 'Sem categoria'

export type LadoDoMes = {
  total: number
  porCategoria: { categoria: string; centimos: number }[]
  porRever: Movimento[]
  movimentos: Movimento[]
}

export type ResumoMes = { entradas: LadoDoMes; despesas: LadoDoMes }

function lado(movimentos: Movimento[], tipo: Tipo): LadoDoMes {
  const proprios = movimentos.filter((m) => tipoDe(m.centimos) === tipo)
  const totais = new Map<string, number>()
  let total = 0
  for (const m of proprios) {
    if ((NEUTRAS as readonly (string | null)[]).includes(m.categoria)) continue
    const valor = Math.abs(m.centimos)
    total += valor
    const c = m.categoria ?? SEM_CATEGORIA
    totais.set(c, (totais.get(c) ?? 0) + valor)
  }
  return {
    total,
    porCategoria: [...totais].map(([categoria, centimos]) => ({ categoria, centimos })).sort((a, b) => b.centimos - a.centimos),
    // Só pede ajuda quando não sabe: as outras sugestões ficam visíveis na lista completa.
    porRever: proprios.filter((m) => !m.categoria || (m.origem === 'ia' && (m.categoria === 'Diversos' || m.categoria === 'Outras entradas'))),
    movimentos: proprios,
  }
}

// O mês das finanças começa no dia em que entra o ordenado: com início a 28,
// «2026-11» vai de 28 de outubro a 27 de novembro.
export function diaInicioDe(estado: EstadoFinancas): number {
  const d = estado.orcamento?.diaInicio ?? 1
  return d >= 2 && d <= 28 ? Math.trunc(d) : 1
}

export function mesDaData(data: string, diaInicio: number): string {
  const mes = data.slice(0, 7)
  if (diaInicio <= 1 || Number(data.slice(8, 10)) < diaInicio) return mes
  const [a, m] = mes.split('-').map(Number)
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
}

export function resumirMes(estado: EstadoFinancas, mes: string): ResumoMes {
  const dia = diaInicioDe(estado)
  const doMes = estado.movimentos.filter((m) => mesDaData(m.data, dia) === mes)
  return { entradas: lado(doMes, 'entrada'), despesas: lado(doMes, 'despesa') }
}

// O extrato traz o saldo depois de cada movimento, guardado no identificador.
// No último dia, o saldo final é o que nenhum outro movimento desse dia usou como ponto de partida.
export function saldoAtual(estado: EstadoFinancas): { data: string; centimos: number } | null {
  const comSaldo = estado.movimentos
    .map((m) => ({ m, saldo: Number(m.id.split('|')[2]) }))
    .filter((x) => temSaldo(x.m.id) && Number.isFinite(x.saldo))
  if (!comSaldo.length) return null
  const data = comSaldo.reduce((d, x) => (x.m.data > d ? x.m.data : d), '')
  const doDia = comSaldo.filter((x) => x.m.data === data)
  const partidas = new Set(doDia.map((x) => x.saldo - x.m.centimos))
  const fim = doDia.find((x) => !partidas.has(x.saldo)) ?? doDia[doDia.length - 1]
  return { data, centimos: fim.saldo }
}

function temSaldo(id: string): boolean {
  return /^\d{4}-\d{2}-\d{2}\|-?\d+\|-?\d+\|/.test(id)
}

export function mesesComDados(estado: EstadoFinancas): string[] {
  const dia = diaInicioDe(estado)
  return [...new Set(estado.movimentos.map((m) => mesDaData(m.data, dia)))].sort()
}

// ── Guardar ──

const NOMES_ANTIGOS: Record<string, string> = { 'Seguro Carro': 'Seguro', Comida: 'Lazer' }

function novoNome(c: string): string {
  return NOMES_ANTIGOS[c] ?? c
}

// Aceita dados de versões anteriores: nomes de categorias que mudaram,
// associações sem sentido e movimentos com categorias do lado errado.
export function normalizarEstado(texto: string): EstadoFinancas {
  const v = JSON.parse(texto) as Partial<EstadoFinancas> | null
  if (!v || !Array.isArray(v.movimentos)) throw new Error('Dados das Finanças inválidos.')
  const extra = (Array.isArray(v.extra) ? v.extra : []).filter((e) => !NOMES_ANTIGOS[e])
  const estado0: EstadoFinancas = { movimentos: [], regras: {}, extra }
  const regras: Record<string, string> = {}
  for (const [k, c0] of Object.entries(v.regras ?? {})) {
    const c = novoNome(c0)
    const eEntrada = k.startsWith('+') || (ENTRADAS as readonly string[]).includes(c)
    const chave = k.replace(/^\+/, '')
    if (categoriasDe(estado0, eEntrada ? 'entrada' : 'despesa').includes(c)) regras[eEntrada ? `+${chave}` : chave] = c
    if (!k.startsWith('+') && (NEUTRAS as readonly string[]).includes(c)) regras[`+${chave}`] = c
  }
  const movimentos = v.movimentos.map((m) => {
    if (!m.categoria) return m
    const c = novoNome(m.categoria)
    const tipo = tipoDe(m.centimos)
    if (categoriasDe(estado0, tipo).includes(c)) return { ...m, categoria: c }
    // Uma entrada numa categoria de despesa era uma devolução.
    return tipo === 'entrada' ? { ...m, categoria: 'Reembolso', origem: 'manual' as const } : { ...m, categoria: null, origem: null }
  })
  const orcamento = normalizarOrcamento((v as { orcamento?: unknown }).orcamento)
  return { movimentos, regras, extra, ...(orcamento ? { orcamento } : {}) }
}

// Cofre: ficheiro cifrado com a conta do Windows, gerido pela parte nativa do programa.
export type Cofre = {
  ler(uid: string): Promise<string | null>
  guardar(uid: string, dados: string): Promise<void>
}

type ArmazemAntigo = { getItem(k: string): string | null; removeItem(k: string): void }

// Se o cofre falhar, o erro sobe: nunca se trata como «sem dados», para não escrever por cima.
export async function carregarEstado(cofre: Cofre, antigo: ArmazemAntigo, uid: string): Promise<EstadoFinancas> {
  const dados = await cofre.ler(uid)
  if (dados !== null) return normalizarEstado(dados)
  const chave = `dv2:${uid}:financas`
  const copia = antigo.getItem(chave)
  if (copia === null) return ESTADO_VAZIO
  const estado = normalizarEstado(copia)
  await cofre.guardar(uid, JSON.stringify(estado))
  antigo.removeItem(chave)
  return estado
}

// Movimentos por rever em todos os meses (as mesmas regras do «Por rever» de cada mês).
export function contarPorRever(estado: EstadoFinancas): number {
  return mesesComDados(estado).reduce((total, mes) => {
    const r = resumirMes(estado, mes)
    return total + r.despesas.porRever.length + r.entradas.porRever.length
  }, 0)
}

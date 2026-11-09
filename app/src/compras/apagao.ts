import { juntarCampos, juntarPorChave } from './juntar'
import type { Lista, Novo } from './lista'

// Plano Apagão: o kit de emergência da casa, o que fazer durante um corte de luz e a revisão periódica.
// Fica dentro da lista da Casa, por isso é partilhado com quem está na casa.

export const GRUPOS_KIT = [
  { id: 'comida', nome: 'Comida e bebida' },
  { id: 'energia', nome: 'Luz e energia' },
  { id: 'saude', nome: 'Saúde' },
  { id: 'higiene', nome: 'Higiene e casa de banho' },
  { id: 'frio', nome: 'Frio e conforto' },
  { id: 'ferramentas', nome: 'Ferramentas e segurança' },
  { id: 'gato', nome: 'Gato' },
  { id: 'outros', nome: 'Outros' },
] as const
export type GrupoKit = (typeof GRUPOS_KIT)[number]['id']

/** `paraLista`: quantidade curta que segue para a lista de compras (máximo 14 caracteres). */
export type ItemKit = { id: string; nome: string; qtd: string; tem: boolean; validade?: string; grupo?: GrupoKit; paraLista?: string }
export type PlanoApagao = { kit: ItemKit[]; revistoEm?: string; mesesRevisao?: number }

export const MESES_REVISAO = 6
export const DIAS_AVISO_VALIDADE = 30

// Pensado para esta casa (respostas de 2026-11-08): 2 adultos e um gato, apartamento sem elevador,
// placa elétrica, água da rede sem bomba, frigorífico combinado, carro, medicação diária, 5 dias de reserva.
export const DIAS_RESERVA = 5

// Ids fixos: se os dois computadores começarem o plano ao mesmo tempo, os itens juntam-se em vez de duplicar.
// Comida para 2 pessoas e 5 dias, sem fogão e sem frio: 10 pequenos-almoços e 20 refeições (almoço e jantar).
// Cada refeição para os dois: 1 frasco de grão ou feijão + 2 latas de atum ou 1 de salsichas, milho e tostas.
// Há intolerância à lactose: leite e bolachas sem lactose (confirmar o rótulo das bolachas e das salsichas).
export const KIT_SUGERIDO: ItemKit[] = [
  { id: 'k-agua', grupo: 'comida', nome: 'Água engarrafada para beber', qtd: '20 L (2 L por pessoa por dia, 5 dias)', paraLista: '20 L', tem: true },
  { id: 'k-c-grao', grupo: 'comida', nome: 'Grão cozido em frasco', qtd: '10 frascos (cerca de 500 g), 1 por refeição', paraLista: '10 frascos', tem: false },
  { id: 'k-c-feijao', grupo: 'comida', nome: 'Feijão cozido em frasco', qtd: '10 frascos (cerca de 500 g), 1 por refeição', paraLista: '10 frascos', tem: false },
  { id: 'k-c-atum', grupo: 'comida', nome: 'Atum em lata', qtd: '20 latas (cerca de 120 g), 2 por refeição', paraLista: '20 latas', tem: false },
  { id: 'k-c-salsichas', grupo: 'comida', nome: 'Salsichas em lata (sem lactose)', qtd: '10 latas, 1 por refeição', paraLista: '10 latas', tem: false },
  { id: 'k-c-milho', grupo: 'comida', nome: 'Milho em lata', qtd: '10 latas pequenas, 1 a cada duas refeições', paraLista: '10 latas', tem: false },
  { id: 'k-c-tostas', grupo: 'comida', nome: 'Tostas ou pão embalado de longa duração', qtd: '4 pacotes', paraLista: '4 pacotes', tem: false },
  { id: 'k-c-aveia', grupo: 'comida', nome: 'Flocos de aveia', qtd: '1 pacote de 500 g (pequeno-almoço dela)', paraLista: '500 g', tem: false },
  { id: 'k-c-leite', grupo: 'comida', nome: 'Leite UHT sem lactose', qtd: '5 pacotes de 1 L: 1 por dia, porque aberto e sem frio não aguenta', paraLista: '5 L', tem: false },
  { id: 'k-c-bolachas', grupo: 'comida', nome: 'Bolachas sem lactose', qtd: '5 pacotes: pequeno-almoço e lanches', paraLista: '5 pacotes', tem: false },
  { id: 'k-c-ananas', grupo: 'comida', nome: 'Ananás em lata', qtd: '4 latas: sobremesa e lanche', paraLista: '4 latas', tem: false },
  { id: 'k-c-pessego', grupo: 'comida', nome: 'Pêssego em calda', qtd: '4 latas: sobremesa e lanche', paraLista: '4 latas', tem: false },
  { id: 'k-c-cafe', grupo: 'comida', nome: 'Café solúvel', qtd: '1 frasco: dissolve em água fria', paraLista: '1 frasco', tem: false },
  { id: 'k-c-descartaveis', grupo: 'comida', nome: 'Pratos, copos e talheres descartáveis', qtd: 'Para 5 dias: sem loiça para lavar à luz da lanterna', paraLista: '1 conjunto', tem: false },
  { id: 'k-c-termo', grupo: 'comida', nome: 'Garrafa térmica de 1 L', qtd: 'Enchida com água quente quando houver aviso de tempestade: dá café e chá quentes', paraLista: '1', tem: false },
  { id: 'k-c-acumuladores', grupo: 'comida', nome: 'Acumuladores de frio', qtd: '4, sempre no congelador; no apagão passam para o frigorífico', paraLista: '4', tem: false },
  { id: 'k-abre-latas', grupo: 'comida', nome: 'Abre-latas manual', qtd: '1', paraLista: '1', tem: false },
  { id: 'k-lanternas', grupo: 'energia', nome: 'Lanternas', qtd: '2 frontais e 1 de mão', tem: true },
  { id: 'k-lampiao', grupo: 'energia', nome: 'Lanterna de mesa LED (tipo campismo)', qtd: '2: sala e quarto; de preferência recarregável e também a pilhas', paraLista: '2', tem: false },
  { id: 'k-presenca', grupo: 'energia', nome: 'Luzes de presença LED a pilhas', qtd: '3: casa de banho, corredor e cozinha', paraLista: '3', tem: false },
  { id: 'k-velas-led', grupo: 'energia', nome: 'Velas LED', qtd: '4: luz suave sem risco de incêndio', paraLista: '4', tem: false },
  { id: 'k-pilhas', grupo: 'energia', nome: 'Pilhas de reserva', qtd: 'Das medidas das lanternas e do rádio', tem: false },
  { id: 'k-radio', grupo: 'energia', nome: 'Rádio a pilhas', qtd: '1', tem: true },
  { id: 'k-powerbank', grupo: 'energia', nome: 'Powerbanks atuais', qtd: 'Fracas: só para emergência', tem: true },
  { id: 'k-powerbank-forte', grupo: 'energia', nome: 'Powerbank de 20 000 mAh', qtd: '1, dá vários carregamentos aos dois telemóveis', paraLista: '1', tem: false },
  { id: 'k-solar', grupo: 'energia', nome: 'Painel solar dobrável USB de 20 a 30 W', qtd: '1, para carregar a powerbank de 20 000 mAh numa janela ao sol', paraLista: '1', tem: false },
  { id: 'k-carro-usb', grupo: 'energia', nome: 'Carregador USB para o carro', qtd: '1 (confirma se já tens): recurso para dias sem sol', paraLista: '1', tem: false },
  { id: 'k-isqueiro', grupo: 'energia', nome: 'Isqueiro ou fósforos', qtd: '1', paraLista: '1', tem: false },
  { id: 'k-medicamentos', grupo: 'saude', nome: 'Medicação diária de reserva', qtd: '1 semana além da caixa em uso', tem: false },
  { id: 'k-socorros', grupo: 'saude', nome: 'Kit de primeiros socorros', qtd: '1', paraLista: '1', tem: false },
  { id: 'k-h-papel', grupo: 'higiene', nome: 'Papel higiénico de reserva', qtd: '1 embalagem de 12 rolos', paraLista: '12 rolos', tem: false },
  { id: 'k-h-balde', grupo: 'higiene', nome: 'Balde de 10 L', qtd: '1: para o autoclismo, se a água da rede falhar', paraLista: '1', tem: false },
  { id: 'k-h-gel', grupo: 'higiene', nome: 'Gel desinfetante para as mãos', qtd: '2 frascos', paraLista: '2', tem: false },
  { id: 'k-toalhitas', grupo: 'higiene', nome: 'Toalhitas húmidas', qtd: '2 pacotes: higiene sem água quente', paraLista: '2 pacotes', tem: false },
  { id: 'k-h-champo-seco', grupo: 'higiene', nome: 'Champô seco', qtd: '1: o esquentador elétrico para sem luz', paraLista: '1', tem: false },
  { id: 'k-h-pensos', grupo: 'higiene', nome: 'Pensos higiénicos ou tampões', qtd: '1 pacote de reserva', paraLista: '1 pacote', tem: false },
  { id: 'k-h-dentes', grupo: 'higiene', nome: 'Escova e pasta de dentes de viagem', qtd: '2 conjuntos: ficam no kit', paraLista: '2', tem: false },
  { id: 'k-sacos-lixo', grupo: 'higiene', nome: 'Sacos do lixo', qtd: '1 rolo: o lixo das latas acumula', paraLista: '1 rolo', tem: false },
  { id: 'k-mantas', grupo: 'frio', nome: 'Mantas à mão', qtd: '1 por pessoa', tem: false },
  { id: 'k-f-termicas', grupo: 'frio', nome: 'Mantas térmicas de alumínio', qtd: '2: leves, por cima da manta guardam o calor', paraLista: '2', tem: false },
  { id: 'k-f-saco-cama', grupo: 'frio', nome: 'Sacos-cama', qtd: '2 (confirma se já tens): sem aquecimento, a noite é o mais difícil', paraLista: '2', tem: false },
  { id: 'k-f-maos', grupo: 'frio', nome: 'Aquecedores de mãos descartáveis', qtd: '10', paraLista: '10', tem: false },
  { id: 'k-t-fita', grupo: 'ferramentas', nome: 'Fita-cola larga', qtd: '1 rolo', paraLista: '1', tem: false },
  { id: 'k-t-multi', grupo: 'ferramentas', nome: 'Canivete multiusos', qtd: '1', paraLista: '1', tem: false },
  { id: 'k-t-extintor', grupo: 'ferramentas', nome: 'Extintor de 1 kg ou manta ignífuga', qtd: '1, perto da cozinha', paraLista: '1', tem: false },
  { id: 'k-t-detetor', grupo: 'ferramentas', nome: 'Detetor de fumo a pilhas', qtd: '1, no corredor', paraLista: '1', tem: false },
  { id: 'k-gato-racao', grupo: 'gato', nome: 'Ração extra do gato', qtd: '5 dias além da do dia a dia', tem: true },
  { id: 'k-gato-agua', grupo: 'gato', nome: 'Água para o gato', qtd: '2 L', paraLista: '2 L', tem: false },
  { id: 'k-gato-areia', grupo: 'gato', nome: 'Areia do gato de reserva', qtd: '1 saco (confirma se já tens)', paraLista: '1 saco', tem: false },
  { id: 'k-jogos', grupo: 'outros', nome: 'Baralho de cartas ou jogo de tabuleiro', qtd: '1: para passar o tempo sem ecrãs', paraLista: '1', tem: false },
  { id: 'k-gato-transportadora', grupo: 'gato', nome: 'Transportadora do gato', qtd: '1 (confirma se já tens): se tiverem de sair de casa', paraLista: '1', tem: false },
  { id: 'k-dinheiro', grupo: 'outros', nome: 'Dinheiro em notas e moedas', qtd: 'Para 5 dias', tem: true },
  { id: 'k-documentos', grupo: 'outros', nome: 'Saco à prova de água para documentos', qtd: 'Com cópia dos documentos e da lista da medicação', paraLista: '1', tem: false },
]

export const PASSOS_APAGAO: { titulo: string; detalhe: string }[] = [
  { titulo: 'Confirma se é só em casa', detalhe: 'Vê o quadro elétrico e se os vizinhos e a rua também estão sem luz.' },
  { titulo: 'Enche a banheira ou baldes de água', detalhe: 'Logo no início. Se o apagão durar, a água da rede pode falhar; serve para o autoclismo e para lavar.' },
  { titulo: 'Liga o rádio a pilhas', detalhe: 'É por aí que chegam as indicações oficiais (Antena 1 e Proteção Civil).' },
  { titulo: 'Desliga os aparelhos da tomada', detalhe: 'Evita estragos quando a luz voltar. Deixa uma luz ligada para saberes quando volta.' },
  { titulo: 'Mantém o frigorífico fechado', detalhe: 'O frigorífico aguenta cerca de 4 horas e o congelador do combinado cerca de 24, se não os abrires. Come primeiro o que está no frigorífico.' },
  { titulo: 'Come o que não precisa de fogão', detalhe: 'A placa é elétrica: grão ou feijão com atum ou salsichas, milho e tostas. Lata aberta e sem frio come-se no próprio dia. Nada de fogareiros ou grelhadores dentro de casa: libertam monóxido de carbono.' },
  { titulo: 'Toma a medicação à hora de sempre', detalhe: 'Usa a reserva do kit se a farmácia estiver fechada. Sem luz, as farmácias podem não conseguir vender.' },
  { titulo: 'Poupa a bateria do telemóvel', detalhe: 'Modo de poupança, só chamadas essenciais, um telemóvel de cada vez. Liga o 112 só em emergência.' },
  { titulo: 'Carrega com o sol, e o carro como recurso', detalhe: 'De dia, o painel solar numa janela virada a sul carrega a powerbank, e a powerbank carrega os telemóveis à noite. Em dias de nuvens, usa o carro, ao ar livre e nunca com o motor ligado numa garagem fechada.' },
  { titulo: 'Luz em casa e nas escadas', detalhe: 'Lanternas de mesa na sala e no quarto, luzes de presença na casa de banho e no corredor. Nas escadas, a frontal deixa as mãos livres para o corrimão. Prefere velas LED a velas.' },
  { titulo: 'Guarda o calor', detalhe: 'Fechem portas e estores e fiquem numa só divisão. Camadas de roupa, gorro e meias; à noite, saco-cama com a manta térmica por cima.' },
  { titulo: 'Cuida do gato', detalhe: 'Água fresca à mão e um sítio calmo; a areia de reserva evita sair à procura.' },
  { titulo: 'Quando a luz voltar, liga os aparelhos aos poucos', detalhe: 'Deita fora a comida do frigorífico que tenha aquecido durante horas.' },
]

export function planoDe(lista: Lista): PlanoApagao {
  return lista.apagao ?? { kit: KIT_SUGERIDO }
}

function comPlano(lista: Lista, f: (p: PlanoApagao) => PlanoApagao): Lista {
  return { ...lista, apagao: f(planoDe(lista)) }
}

export function alterarItemKit(lista: Lista, id: string, mudanca: Partial<Omit<ItemKit, 'id'>>): Lista {
  return comPlano(lista, (p) => ({
    ...p,
    kit: p.kit.map((x) => {
      if (x.id !== id) return x
      const novo = { ...x, ...mudanca }
      if (!novo.validade) delete novo.validade
      return novo
    }),
  }))
}

export function adicionarItemKit(lista: Lista, nome: string, qtd: string, novo: Novo): Lista {
  const limpo = nome.trim()
  if (!limpo) return lista
  return comPlano(lista, (p) => ({ ...p, kit: [...p.kit, { id: novo.id, nome: limpo, qtd: qtd.trim(), tem: false, grupo: 'outros' }] }))
}

export function removerItemKit(lista: Lista, id: string): Lista {
  return comPlano(lista, (p) => ({ ...p, kit: p.kit.filter((x) => x.id !== id) }))
}

export function marcarRevisto(lista: Lista, hoje: string): Lista {
  return comPlano(lista, (p) => ({ ...p, revistoEm: hoje }))
}

export function definirMesesRevisao(lista: Lista, meses: number): Lista {
  return comPlano(lista, (p) => ({ ...p, mesesRevisao: Math.min(24, Math.max(1, Math.round(meses))) }))
}

export function porGrupo(kit: ItemKit[]): { id: GrupoKit; nome: string; itens: ItemKit[] }[] {
  return GRUPOS_KIT.map((g) => ({ ...g, itens: kit.filter((x) => (x.grupo ?? 'outros') === g.id) })).filter((g) => g.itens.length)
}

export function emFalta(p: PlanoApagao): ItemKit[] {
  return p.kit.filter((x) => !x.tem)
}

// Datas em AAAA-MM-DD; o dia mantém-se, ou passa para o último do mês se não existir (31 de agosto + 6 meses → 28 de fevereiro).
export function somarMeses(data: string, meses: number): string {
  const [a, m, d] = data.split('-').map(Number)
  const total = a * 12 + (m - 1) + meses
  const ano = Math.floor(total / 12)
  const mes = (total % 12) + 1
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  return `${ano}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000)
}

export function proximaRevisao(p: PlanoApagao): string | null {
  return p.revistoEm ? somarMeses(p.revistoEm, p.mesesRevisao ?? MESES_REVISAO) : null
}

export type EstadoValidade = 'passou' | 'a-acabar'

export function estadoValidade(x: ItemKit, hoje: string): EstadoValidade | null {
  if (!x.validade) return null
  const dias = diasEntre(hoje, x.validade)
  if (dias < 0) return 'passou'
  return dias <= DIAS_AVISO_VALIDADE ? 'a-acabar' : null
}

export type AvisosApagao = { revisao: 'nunca' | 'em-atraso' | null; validades: { item: ItemKit; estado: EstadoValidade }[]; emFalta: number }

export function avisosApagao(p: PlanoApagao, hoje: string): AvisosApagao {
  const proxima = proximaRevisao(p)
  const validades = p.kit.flatMap((item) => {
    const estado = estadoValidade(item, hoje)
    return estado ? [{ item, estado }] : []
  })
  return {
    revisao: !proxima ? 'nunca' : proxima <= hoje ? 'em-atraso' : null,
    validades,
    emFalta: p.kit.filter((x) => !x.tem).length,
  }
}

const DATA = /^\d{4}-\d{2}-\d{2}$/

export function validarApagao(v: unknown): PlanoApagao | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { kit, revistoEm, mesesRevisao } = v as Partial<PlanoApagao>
  if (!Array.isArray(kit)) return undefined
  return {
    kit: kit.filter((x) => x && typeof x.id === 'string' && typeof x.nome === 'string').map((x) => ({
      id: x.id,
      nome: x.nome,
      qtd: typeof x.qtd === 'string' ? x.qtd : '',
      tem: x.tem === true,
      ...(typeof x.validade === 'string' && DATA.test(x.validade) ? { validade: x.validade } : {}),
      ...(GRUPOS_KIT.some((g) => g.id === x.grupo) ? { grupo: x.grupo } : {}),
      ...(typeof x.paraLista === 'string' && x.paraLista ? { paraLista: x.paraLista.slice(0, 14) } : {}),
    })),
    ...(typeof revistoEm === 'string' && DATA.test(revistoEm) ? { revistoEm } : {}),
    ...(Number(mesesRevisao) >= 1 ? { mesesRevisao: Number(mesesRevisao) } : {}),
  }
}

export function juntarApagao(base: PlanoApagao | undefined, local: PlanoApagao | undefined, remota: PlanoApagao | undefined): PlanoApagao | undefined {
  if (!local) return remota
  if (!remota) return local
  const kit = juntarPorChave(base?.kit ?? [], local.kit, remota.kit, (x) => x.id)
  const resto = juntarCampos(
    base ? { revistoEm: base.revistoEm, mesesRevisao: base.mesesRevisao } : undefined,
    { revistoEm: local.revistoEm, mesesRevisao: local.mesesRevisao },
    { revistoEm: remota.revistoEm, mesesRevisao: remota.mesesRevisao },
  )
  // os dois reviram: vale a revisão mais recente
  const revistoEm = [local.revistoEm, remota.revistoEm].filter(Boolean).sort().pop()
  return {
    kit,
    ...(revistoEm ? { revistoEm } : {}),
    ...(resto.mesesRevisao ? { mesesRevisao: resto.mesesRevisao } : {}),
  }
}

// ── Ativar nas definições (por computador) ──

const CHAVE_ATIVO = 'dv2:apagao-ativo'
type KeyValue = { getItem(k: string): string | null; setItem(k: string, v: string): void }

export function lerApagaoAtivo(s: KeyValue): boolean {
  try {
    return s.getItem(CHAVE_ATIVO) === '1'
  } catch {
    return false
  }
}

export function guardarApagaoAtivo(s: KeyValue, ativo: boolean): void {
  try {
    s.setItem(CHAVE_ATIVO, ativo ? '1' : '0')
  } catch {
    // sem armazenamento, a escolha vale só até fechar a app
  }
}

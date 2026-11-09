import type { DayData, KeyValue } from '../dados/dayStore'

// Gato-robot: mesmo desenho e mesmas opções da app do telemóvel (PWA).

export const NOME_PADRAO = 'Byte'
const CHAVE = 'dv2:mascote'

export const CORES = { body: 'Corpo', accent: 'Detalhes', eyes: 'Olhos (luz)', screen: 'Ecrã', cheeks: 'Bochechas', heart: 'Coração' } as const
export type CampoCor = keyof typeof CORES
export type Cores = Record<CampoCor, string>

type Tema = Cores & { label: string }
export const TEMAS: Record<string, Tema> = {
  teal:  { label: 'Turquesa', body: '#2dd4bf', accent: '#99f6e4', eyes: '#99f6e4', screen: '#0b1220', cheeks: '#f472b6', heart: '#f472b6' },
  lima:  { label: 'Lima',     body: '#d4f53c', accent: '#f4ffc2', eyes: '#d4f53c', screen: '#0d0f10', cheeks: '#fb7185', heart: '#fb7185' },
  amber: { label: 'Âmbar',    body: '#f59e0b', accent: '#fde68a', eyes: '#fde68a', screen: '#0b1220', cheeks: '#fb7185', heart: '#fb7185' },
  rose:  { label: 'Rosa',     body: '#f472b6', accent: '#fbcfe8', eyes: '#fbcfe8', screen: '#0b1220', cheeks: '#fda4af', heart: '#fde047' },
  sky:   { label: 'Azul',     body: '#60a5fa', accent: '#bfdbfe', eyes: '#bfdbfe', screen: '#0b1220', cheeks: '#f472b6', heart: '#f472b6' },
  moss:  { label: 'Verde',    body: '#84cc16', accent: '#d9f99d', eyes: '#d9f99d', screen: '#0b1220', cheeks: '#f59e0b', heart: '#f59e0b' },
  grape: { label: 'Lavanda',  body: '#a78bfa', accent: '#ddd6fe', eyes: '#ddd6fe', screen: '#0b1220', cheeks: '#f472b6', heart: '#f472b6' },
  night: { label: 'Noite',    body: '#475569', accent: '#94a3b8', eyes: '#f472b6', screen: '#020617', cheeks: '#f472b6', heart: '#22d3ee' },
  snow:  { label: 'Neve',     body: '#e2e8f0', accent: '#bae6fd', eyes: '#38bdf8', screen: '#0f172a', cheeks: '#fda4af', heart: '#38bdf8' },
  gold:  { label: 'Ouro',     body: '#fbbf24', accent: '#fef3c7', eyes: '#f97316', screen: '#1c1917', cheeks: '#fb7185', heart: '#ef4444' },
}

export const PECAS = {
  head:    { label: 'Forma da cabeça', opts: { round: 'Redonda', soft: 'Suave', square: 'Quadrada' } },
  ears:    { label: 'Orelhas', opts: { pointy: 'Bicudas', round: 'Redondas', folded: 'Dobradas', small: 'Pequenas' } },
  eyes:    { label: 'Olhos', opts: { pill: 'Cápsula', round: 'Redondos', square: 'Pixel', big: 'Grandes', visor: 'Visor' } },
  mouth:   { label: 'Boca', opts: { cat: 'Gato ω', smile: 'Sorriso', fang: 'Dentinho', flat: 'Reta' } },
  tail:    { label: 'Cauda', opts: { segmented: 'Articulada', smooth: 'Lisa', bolt: 'Raio', none: 'Sem cauda' } },
  antenna: { label: 'Antena', opts: { ball: 'Bola', heart: 'Coração', bolt: 'Raio', double: 'Dupla', none: 'Nenhuma' } },
  pattern: { label: 'Padrão', opts: { none: 'Liso', stripes: 'Riscas', spots: 'Manchas', bolts: 'Parafusos' } },
  hat:     { label: 'Acessório na cabeça', opts: { none: 'Nada', crown: '👑 Coroa', tophat: '🎩 Cartola', cap: '🧢 Boné', headphones: '🎧 Auscultadores', earbow: '🎀 Laço', flower: '🌸 Flor' } },
  face:    { label: 'Acessório na cara', opts: { none: 'Nada', glasses: '👓 Óculos', sunglasses: '🕶 Óculos de sol', monocle: '🧐 Monóculo' } },
  neck:    { label: 'Acessório no pescoço', opts: { none: 'Nada', bow: '🎀 Laço', scarf: '🧣 Cachecol', collar: '🔔 Coleira', tie: '👔 Gravata' } },
  speed:   { label: 'Velocidade das animações', opts: { calm: 'Calma', normal: 'Normal', hyper: 'Agitada' } },
} as const
export type Peca = keyof typeof PECAS

export const OPCOES = { animate: 'Animações', glow: 'Brilho à volta', tips: 'Dicas ao clicar' } as const
export type Opcao = keyof typeof OPCOES

export type Config = { name: string; colors: Cores } & { [K in Peca]: string } & { [K in Opcao]: boolean }

export const PADRAO: Config = {
  name: NOME_PADRAO, animate: true, glow: true, tips: true, speed: 'normal',
  colors: coresDoTema('lima'),
  head: 'round', ears: 'pointy', eyes: 'pill', mouth: 'cat', tail: 'segmented', antenna: 'ball',
  pattern: 'none', hat: 'none', face: 'none', neck: 'none',
}

const HEX = /^#[0-9a-f]{6}$/i

export function coresDoTema(id: string): Cores {
  const t = TEMAS[id] ?? TEMAS.teal
  return { body: t.body, accent: t.accent, eyes: t.eyes, screen: t.screen, cheeks: t.cheeks, heart: t.heart }
}

// Aceita qualquer coisa guardada e devolve sempre uma configuração válida.
export function normalizar(bruto: unknown): Config {
  const r = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>
  const cfg: Config = { ...PADRAO, colors: { ...PADRAO.colors } }
  const cores = (r.colors && typeof r.colors === 'object' ? r.colors : {}) as Record<string, unknown>
  for (const k of Object.keys(CORES) as CampoCor[]) {
    const v = cores[k]
    if (typeof v === 'string' && HEX.test(v)) cfg.colors[k] = v
  }
  for (const k of Object.keys(PECAS) as Peca[]) {
    const v = r[k]
    if (typeof v === 'string' && v in PECAS[k].opts) cfg[k] = v
  }
  for (const k of Object.keys(OPCOES) as Opcao[]) cfg[k] = r[k] !== false
  if (typeof r.name === 'string' && r.name.trim()) cfg.name = r.name.trim().slice(0, 20)
  return cfg
}

// ── guardado neste computador, com aviso a quem estiver a mostrar o mascote ──

const ouvintes = new Set<() => void>()
let cache: { bruto: string | null; cfg: Config } | null = null

export function lerConfig(s: KeyValue): Config {
  const bruto = s.getItem(CHAVE)
  if (cache && cache.bruto === bruto) return cache.cfg
  let cfg: Config
  try { cfg = normalizar(bruto ? JSON.parse(bruto) : {}) } catch { cfg = normalizar({}) }
  cache = { bruto, cfg }
  return cfg
}

export function guardarConfig(s: KeyValue, cfg: Config): void {
  s.setItem(CHAVE, JSON.stringify(cfg))
  ouvintes.forEach((f) => f())
}

export function reporConfig(s: KeyValue): void {
  guardarConfig(s, normalizar({}))
}

export function subscrever(f: () => void): () => void {
  ouvintes.add(f)
  return () => { ouvintes.delete(f) }
}

// ── reação ao dia ──

export const EXPRESSOES = {
  neutral: 'em espera', happy: 'contente', excited: 'animado', sad: 'preocupado contigo',
  sleepy: 'com sono', thirsty: 'com sede', proud: 'orgulhoso',
} as const
export type Expressao = keyof typeof EXPRESSOES

export type Estado = { humor: number | null; sono: number | null; copos: number; metaCopos: number; sequencia: number; hora: number }

export function reagir(e: Estado): { expressao: Expressao; texto: string } {
  const { humor, sono, copos, metaCopos: meta, sequencia, hora } = e
  if (humor !== null && humor <= 2) {
    return {
      expressao: 'sad',
      texto: humor === 1
        ? 'Dia pesado, não foi? Estou aqui contigo. Faz uma pausa, bebe água e respira fundo. Amanhã é outro dia. 🤖💙'
        : 'Parece que hoje custou um bocadinho. Já conseguiste muito. Que tal uma pausa curta só para ti?',
    }
  }
  if (sono !== null && sono > 0 && sono < 6.5) {
    return { expressao: 'sleepy', texto: `Dormiste só ${sono.toFixed(1).replace('.', ',')} h… as minhas baterias também estão em baixo. Hoje vamos com calma.` }
  }
  if (humor === 5) return { expressao: 'excited', texto: 'Dia excelente! Os meus circuitos estão a brilhar. 🚀 Aponta o que correu bem para repetires.' }
  if (hora >= 10 && copos < Math.ceil(meta * 0.5)) {
    return { expressao: 'thirsty', texto: `Preciso de óleo… quer dizer, de água! Só ${copos} de ${meta} copos. Bebes um comigo? 💧` }
  }
  if (sequencia >= 7) return { expressao: 'proud', texto: `${sequencia} dias seguidos a registar! Sistema a 100%. Continua assim. ⚡` }
  if (humor === 4) return { expressao: 'happy', texto: 'Dia bom! Ronrono de satisfação ativado. 😺' }
  if (copos >= meta) return { expressao: 'happy', texto: `Meta de água batida (${copos}/${meta})! Estou orgulhoso.` }
  if (sono !== null && sono >= 7) return { expressao: 'happy', texto: `Dormiste ${sono.toFixed(1).replace('.', ',')} h. Bem! Hoje rende mais.` }
  return {
    expressao: 'neutral',
    texto: humor === 3 ? 'Dia normal, e está tudo bem com isso. Clica em mim para uma dica.' : 'Olá! Como te sentes hoje? Clica em mim para uma dica.',
  }
}

function temRegisto(d: DayData): boolean {
  const meals = d.meals
  return Number(d.waterCount) > 0 || !!d.weight || !!d.moodCheckin || !!d.bedtime
    || (Array.isArray(meals) ? meals.length > 0 : !!meals && typeof meals === 'object' && Object.keys(meals).length > 0)
}

// Dias seguidos com registo; até 2 dias de pausa não quebram a sequência, como no telemóvel.
export function sequencia(getDay: (data: string) => DayData, hoje: string, somarDias: (d: string, n: number) => string): number {
  let inicio = hoje
  if (!temRegisto(getDay(hoje))) inicio = somarDias(hoje, -1)
  let n = 0
  let falhas = 0
  for (let i = 0; i < 400; i++) {
    if (temRegisto(getDay(somarDias(inicio, -i)))) { n++; falhas = 0 }
    else if (++falhas >= 3) break
  }
  return n
}

export const DICAS = [
  'Bebe um copo de água antes de cada refeição. É o truque mais fácil para chegar à meta.',
  'Uma caminhada de 10 minutos depois de comer ajuda a digestão e o humor.',
  'Deita-te à mesma hora todos os dias. O corpo agradece mais do que dormir até tarde ao fim de semana.',
  'Escreve uma coisa boa do dia, por pequena que seja. Treina o cérebro a reparar nelas.',
  'Telemóvel fora do quarto 30 minutos antes de dormir: adormeces mais depressa.',
  'Dia difícil? Respira fundo 4 segundos, segura 4, solta 4. Repete três vezes.',
  'Divide tarefas grandes em passos de 15 minutos. Começar é a parte mais difícil.',
  'Luz do sol de manhã acerta o relógio interno e dá mais energia à tarde.',
  'Levanta-te e alonga-te a cada hora de ecrã. Os teus olhos e as costas agradecem.',
  'Prepara a roupa e a lancheira à noite: menos decisões de manhã.',
  'Registar o dia, mesmo pouco, mantém a sequência viva. Até 2 dias de pausa não contam.',
  'Fala com alguém de quem gostas hoje. Uma mensagem curta já conta.',
]

export function proximaDica(atual: number, aleatorio: () => number = Math.random): number {
  return (atual + 1 + Math.floor(aleatorio() * (DICAS.length - 1))) % DICAS.length
}

export function aleatoria(aleatorio: () => number = Math.random): Config {
  const escolher = (o: object) => { const k = Object.keys(o); return k[Math.floor(aleatorio() * k.length)] }
  const hsl = (h: number, s: number, l: number) => {
    const S = s / 100, L = l / 100
    const f = (n: number) => {
      const k = (n + h / 30) % 12
      const a = S * Math.min(L, 1 - L)
      return Math.round(255 * (L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0')
    }
    return `#${f(0)}${f(8)}${f(4)}`
  }
  const h = Math.floor(aleatorio() * 360)
  const cfg: Config = { ...PADRAO }
  cfg.colors = { body: hsl(h, 70, 58), accent: hsl(h, 80, 85), eyes: hsl((h + 150 + aleatorio() * 60) % 360, 90, 72), screen: '#0b1220', cheeks: hsl(340, 85, 72), heart: hsl((h + 180) % 360, 85, 65) }
  for (const k of ['head', 'ears', 'eyes', 'mouth', 'tail', 'antenna', 'pattern'] as const) cfg[k] = escolher(PECAS[k].opts)
  for (const k of ['hat', 'face', 'neck'] as const) cfg[k] = aleatorio() < 0.45 ? escolher(PECAS[k].opts) : 'none'
  return cfg
}

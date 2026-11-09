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
  head:      { label: 'Forma da cabeça', opts: { round: 'Redonda', soft: 'Suave', square: 'Quadrada' } },
  ears:      { label: 'Orelhas', opts: { pointy: 'Bicudas', round: 'Redondas', folded: 'Dobradas', small: 'Pequenas', tall: 'Compridas', tufted: 'Com tufos' } },
  eyes:      { label: 'Olhos', opts: { pill: 'Cápsula', round: 'Redondos', square: 'Pixel', big: 'Grandes', visor: 'Visor', heart: 'Corações', cyclops: 'Um só', half: 'Sonolentos' } },
  mouth:     { label: 'Boca', opts: { cat: 'Gato ω', smile: 'Sorriso', fang: 'Dentinho', flat: 'Reta', tongue: 'Língua de fora', grin: 'Sorrisão', o: 'Espantada' } },
  tail:      { label: 'Cauda', opts: { segmented: 'Articulada', smooth: 'Lisa', bolt: 'Raio', fluffy: 'Fofa', curl: 'Caracol', double: 'Dupla', none: 'Sem cauda' } },
  antenna:   { label: 'Antena', opts: { ball: 'Bola', heart: 'Coração', bolt: 'Raio', star: 'Estrela', flower: 'Flor', propeller: 'Hélice', double: 'Dupla', none: 'Nenhuma' } },
  pattern:   { label: 'Padrão', opts: { none: 'Liso', stripes: 'Riscas', spots: 'Manchas', bolts: 'Parafusos', tuxedo: 'Peito branco', circuit: 'Circuitos', stars: 'Estrelas' } },
  hat:       { label: 'Na cabeça', opts: { none: 'Nada', crown: '👑 Coroa', tophat: '🎩 Cartola', cap: '🧢 Boné', beanie: '🧶 Gorro', wizard: '🧙 Feiticeiro', party: '🥳 Festa', chef: '👨‍🍳 Chef', halo: '😇 Auréola', horns: '😈 Corninhos', headphones: '🎧 Auscultadores', earbow: '🎀 Laço', flower: '🌸 Flor' } },
  face:      { label: 'Na cara', opts: { none: 'Nada', glasses: '👓 Óculos', sunglasses: '🕶 Óculos de sol', heartglasses: '😍 Óculos coração', goggles: '🥽 Óculos de aviador', monocle: '🧐 Monóculo', eyepatch: '🏴‍☠️ Pala de pirata', mustache: '🥸 Bigode' } },
  neck:      { label: 'No pescoço', opts: { none: 'Nada', bow: '🎀 Laço', scarf: '🧣 Cachecol', bandana: '🔺 Lenço', collar: '🔔 Coleira', tie: '👔 Gravata', necklace: '📿 Colar', medal: '🏅 Medalha' } },
  back:      { label: 'Nas costas', opts: { none: 'Nada', wings: '🪽 Asas de anjo', batwings: '🦇 Asas de morcego', cape: '🦸 Capa', backpack: '🎒 Mochila', jetpack: '🚀 Jetpack' } },
  hand:      { label: 'Na mão', opts: { none: 'Nada', balloon: '🎈 Balão', coffee: '☕ Café', flower: '🌷 Flor', heart: '💖 Coração', wand: '🪄 Varinha', book: '📘 Livro', icecream: '🍦 Gelado' } },
  scene:     { label: 'Cenário', opts: { none: 'Sem fundo', auto: '🕒 Muda com a hora', room: '🛋 Quarto', garden: '🌼 Jardim', beach: '🏖 Praia', night: '🌙 Noite', city: '🌃 Cidade', space: '🪐 Espaço', rain: '🌧 Chuva', snow: '❄️ Neve', sunset: '🌅 Pôr do sol' } },
  headSize:  { label: 'Tamanho da cabeça', opts: { small: 'Pequena', normal: 'Normal', big: 'Grande' } },
  bodySize:  { label: 'Corpo', opts: { thin: 'Magrinho', normal: 'Normal', chubby: 'Gordinho' } },
  legs:      { label: 'Pernas', opts: { short: 'Curtas', normal: 'Normais', long: 'Compridas' } },
  whiskers:  { label: 'Bigodes de gato', opts: { none: 'Sem', short: 'Curtos', normal: 'Normais', long: 'Compridos' } },
  outline:   { label: 'Contorno', opts: { thin: 'Fino', normal: 'Normal', thick: 'Grosso' } },
  cardSize:  { label: 'Tamanho do gato', opts: { small: 'Pequeno', normal: 'Normal', big: 'Grande' } },
  tone:      { label: 'Personalidade', opts: { fofo: '🥰 Fofo', brincalhao: '😜 Brincalhão', serio: '🧐 Sério', resmungao: '😾 Resmungão' } },
  companion: { label: 'Mostrar o gato', opts: { all: 'Sim, em todas as páginas', off: 'Não, esconder' } },
  corner:    { label: 'Canto do ecrã', opts: { right: 'Direito', left: 'Esquerdo' } },
  chatter:   { label: 'Quanto fala sozinho', opts: { off: 'Calado', low: 'Pouco (2 min)', normal: 'Normal (45 s)', high: 'Tagarela (15 s)' } },
  speed:     { label: 'Velocidade das animações', opts: { calm: 'Calma', normal: 'Normal', hyper: 'Agitada' } },
} as const
export type Peca = keyof typeof PECAS

export const OPCOES = { animate: 'Animações', glow: 'Brilho à volta (sem cenário)', tips: 'Dicas ao clicar', bubble: 'Mostrar balão de fala', onlyMine: 'Só as minhas frases nas dicas' } as const
export type Opcao = keyof typeof OPCOES

export type Config = { name: string; nick: string; phrases: string; colors: Cores } & { [K in Peca]: string } & { [K in Opcao]: boolean }

export const PADRAO: Config = {
  name: NOME_PADRAO, nick: '', phrases: '', animate: true, glow: true, tips: true, bubble: true, onlyMine: false, speed: 'normal',
  back: 'none', hand: 'none', scene: 'none', headSize: 'normal', bodySize: 'normal', legs: 'normal', whiskers: 'normal',
  outline: 'normal', cardSize: 'normal', tone: 'fofo', companion: 'all', corner: 'right', chatter: 'normal',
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
  for (const k of Object.keys(OPCOES) as Opcao[]) cfg[k] = typeof r[k] === 'boolean' ? r[k] as boolean : PADRAO[k]
  if (typeof r.nick === 'string') cfg.nick = r.nick.trim().slice(0, 20)
  if (typeof r.phrases === 'string') cfg.phrases = r.phrases.slice(0, 4000)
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

type Motivo = 'sad1' | 'sad2' | 'sleepy' | 'excited' | 'thirsty' | 'proud' | 'humor4' | 'agua' | 'dormiu' | 'normal' | 'ola'
export type Tom = 'fofo' | 'brincalhao' | 'serio' | 'resmungao'
type Valores = { sono: string; copos: number; meta: number; seq: number; tu: string }

const virgula = (tu: string) => (tu ? `, ${tu}` : '')

// Uma frase por motivo e por personalidade; "tu" é o nome por que o gato te trata.
const FALAS: Record<Tom, Record<Motivo, (v: Valores) => string>> = {
  fofo: {
    sad1: (v) => `Dia pesado, não foi${virgula(v.tu)}? Estou aqui contigo. Faz uma pausa, bebe água e respira fundo. Amanhã é outro dia. 🤖💙`,
    sad2: () => 'Parece que hoje custou um bocadinho. Já conseguiste muito. Que tal uma pausa curta só para ti?',
    sleepy: (v) => `Dormiste só ${v.sono} h… as minhas baterias também estão em baixo. Hoje vamos com calma.`,
    excited: () => 'Dia excelente! Os meus circuitos estão a brilhar. 🚀 Aponta o que correu bem para repetires.',
    thirsty: (v) => `Preciso de óleo… quer dizer, de água! Só ${v.copos} de ${v.meta} copos. Bebes um comigo? 💧`,
    proud: (v) => `${v.seq} dias seguidos a registar! Sistema a 100%. Continua assim. ⚡`,
    humor4: () => 'Dia bom! Ronrono de satisfação ativado. 😺',
    agua: (v) => `Meta de água batida (${v.copos}/${v.meta})! Estou orgulhoso.`,
    dormiu: (v) => `Dormiste ${v.sono} h. Bem! Hoje rende mais.`,
    normal: () => 'Dia normal, e está tudo bem com isso. Clica em mim para uma dica.',
    ola: (v) => `Olá${virgula(v.tu)}! Como te sentes hoje? Clica em mim para uma dica.`,
  },
  brincalhao: {
    sad1: (v) => `Ei${virgula(v.tu)}, dia de chuva por dentro? Empresto-te um guarda-chuva de lata. ☂️ Pausa, água e amanhã damos a volta.`,
    sad2: () => 'Hmm, dia meio torto. Vou dar-te uma festinha virtual. *bip* Pronto, já está melhor?',
    sleepy: (v) => `${v.sono} h de sono?! Até eu, que sou uma torradeira com orelhas, durmo mais. 😴`,
    excited: () => 'UAU! Dia de campeão! Vou fazer uma dança robótica. 🕺🤖 bip-bop-bip!',
    thirsty: (v) => `Alerta, alerta: humano a secar! ${v.copos}/${v.meta} copos. Rega-te já! 🌵💧`,
    proud: (v) => `${v.seq} dias seguidos! Se isto fosse um jogo, já tinhas desbloqueado o chapéu dourado. 🏆`,
    humor4: () => 'Bom dia detetado! Os meus bigodes estão a abanar de alegria. 😸',
    agua: (v) => `${v.copos} copos! És praticamente um aquário. 🐟 Bem jogado!`,
    dormiu: (v) => `${v.sono} h de sono: bateria cheia! Vamos partir isto tudo (no bom sentido).`,
    normal: () => 'Dia normal: nem chuva nem sol, só um gato-robot a olhar para ti. 👀',
    ola: (v) => `Bip bip${virgula(v.tu)}! Carrega em mim, que eu tenho dicas e não tenho medo de as usar.`,
  },
  serio: {
    sad1: () => 'Registaste um dia difícil. Reduz as exigências de hoje, hidrata-te e faz uma pausa de 10 minutos.',
    sad2: () => 'Humor abaixo do habitual. Escolhe uma tarefa pequena e conclui-a; ajuda a recuperar o controlo.',
    sleepy: (v) => `Sono: ${v.sono} h, abaixo das 7 h recomendadas. Evita cafeína depois das 15 h e deita-te mais cedo.`,
    excited: () => 'Dia muito positivo. Regista o que contribuiu para isso, para o poderes repetir.',
    thirsty: (v) => `Água: ${v.copos} de ${v.meta} copos. Bebe um agora e outro na próxima hora.`,
    proud: (v) => `Sequência: ${v.seq} dias consecutivos de registo. A consistência é o fator mais importante.`,
    humor4: () => 'Humor positivo registado. Mantém as rotinas de hoje.',
    agua: (v) => `Meta de água cumprida: ${v.copos}/${v.meta}.`,
    dormiu: (v) => `Sono adequado: ${v.sono} h.`,
    normal: () => 'Dia estável. Mantém o registo para teres dados fiáveis.',
    ola: (v) => `Bom dia${virgula(v.tu)}. Ainda não registaste o humor de hoje.`,
  },
  resmungao: {
    sad1: () => 'Pff, dia horrível, já percebi. Vá, senta-te, bebe água e não faças mais nada hoje. Eu fico de guarda. 😾',
    sad2: () => 'Dia meh. Pelo menos não és tu que tens um ecrã na cara. Faz uma pausa, anda.',
    sleepy: (v) => `${v.sono} h de sono. Fantástico. Agora andamos os dois a arrastar os pés. Hoje à noite, cama cedo, ouviste?`,
    excited: () => 'Pronto, pronto, estás contente. Também estou… um bocadinho. Não contes a ninguém. 😼',
    thirsty: (v) => `${v.copos} de ${v.meta} copos? A sério? Vai beber água antes que eu enferruje de desgosto.`,
    proud: (v) => `${v.seq} dias seguidos. Não estou impressionado. (Estou um pouco impressionado.)`,
    humor4: () => 'Dia bom, ok. Não te habitues.',
    agua: (v) => `${v.copos} copos. Finalmente alguém nesta casa que se hidrata.`,
    dormiu: (v) => `${v.sono} h de sono. Pelo menos um de nós descansou.`,
    normal: () => 'Dia normal. Nada a reportar. Posso voltar a dormir?',
    ola: (v) => `Ainda não disseste como estás${virgula(v.tu)}. Eu espero. Com muita paciência. Pouca, na verdade.`,
  },
}

export function reagir(e: Estado, tom: string = 'fofo', tu = ''): { expressao: Expressao; texto: string } {
  const { humor, sono, copos, metaCopos: meta, sequencia, hora } = e
  const v: Valores = { sono: (sono ?? 0).toFixed(1).replace('.', ','), copos, meta, seq: sequencia, tu }
  const falas = FALAS[tom as Tom] ?? FALAS.fofo
  const r = (expressao: Expressao, m: Motivo) => ({ expressao, texto: falas[m](v) })
  if (humor !== null && humor <= 2) return r('sad', humor === 1 ? 'sad1' : 'sad2')
  if (sono !== null && sono > 0 && sono < 6.5) return r('sleepy', 'sleepy')
  if (humor === 5) return r('excited', 'excited')
  if (hora >= 10 && copos < Math.ceil(meta * 0.5)) return r('thirsty', 'thirsty')
  if (sequencia >= 7) return r('proud', 'proud')
  if (humor === 4) return r('happy', 'humor4')
  if (copos >= meta) return r('happy', 'agua')
  if (sono !== null && sono >= 7) return r('happy', 'dormiu')
  return r('neutral', humor === 3 ? 'normal' : 'ola')
}

function frasesProprias(texto: string): string[] {
  return texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 50)
}

// As frases do utilizador (uma por linha) juntam-se às dicas, ou substituem-nas.
export function listaDeDicas(cfg: Pick<Config, 'phrases' | 'onlyMine'>): string[] {
  const minhas = frasesProprias(cfg.phrases)
  if (cfg.onlyMine && minhas.length) return minhas
  return [...DICAS, ...minhas]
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

export function proximaDica(atual: number, total: number = DICAS.length, aleatorio: () => number = Math.random): number {
  if (total <= 1) return 0
  return (atual + 1 + Math.floor(aleatorio() * (total - 1))) % total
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
  for (const k of ['headSize', 'bodySize', 'legs', 'whiskers'] as const) cfg[k] = escolher(PECAS[k].opts)
  for (const k of ['hat', 'face', 'neck', 'back', 'hand'] as const) cfg[k] = aleatorio() < 0.45 ? escolher(PECAS[k].opts) : 'none'
  return cfg
}

// ── falas por página (o mascote acompanha a navegação) ──

export const INTERVALO_FALA: Record<string, number> = { off: 0, low: 120_000, normal: 45_000, high: 15_000 }

const FALAS_PAGINA: Record<string, string[]> = {
  dia: ['Bem-vindo de volta ao teu dia!', 'Já registaste a água de hoje?', 'Um registo pequeno vale mais do que nenhum.'],
  trabalho: ['Hora de trabalhar? Eu fico a vigiar o banco de horas. ⏱', 'Não te esqueças da pausa para almoço!', 'Levanta-te e estica as pernas de hora a hora.', 'Um passo de cada vez, uma tarefa de cada vez.'],
  temas: ['Que tema vamos explorar hoje? 🧠', 'Escrever ajuda a arrumar as ideias.', 'Gosto quando aprendes coisas novas. Eu também aprendo contigo!'],
  passadeira: ['Bora mexer essas pernas! 🏃', 'Aquece 5 minutos antes de acelerar.', 'Água ao lado da passadeira, combinado?', 'Cada passo conta. Literalmente: eu estou a contar.'],
  estatisticas: ['Gráficos! Os meus circuitos adoram números. 📊', 'Olha a tendência, não o dia isolado.', 'Pequenas melhorias somam-se ao longo do tempo.'],
  financas: ['Vamos ver as contas com calma. 💶', 'Cada euro poupado é um euro com futuro.', 'Já viste os avisos deste mês?', 'Gastar menos não é viver pior: é escolher melhor.'],
  compras: ['Lista de compras? Não te esqueças do leite! 🥛', 'Vê a despensa antes de ires às compras.', 'Comprar com lista poupa dinheiro e tempo.', 'Fruta da época é mais barata e sabe melhor.'],
  calendario: ['O que temos marcado? 📅', 'Deixa espaço livre na agenda para descansar.', 'Um dia de cada vez, mas com plano.'],
  chat: ['Pergunta o que quiseres à IA. Eu fico a ouvir. 🤖', 'Tenho um primo que fala muito: é este chat.'],
  ranking: ['Quem treinou mais esta semana? 🏆', 'Competir é bom, mas o importante é mexer-se.', 'Força! Ainda dá tempo de subir no ranking.'],
  conta: ['Estás a mudar o meu visual? Fico todo vaidoso. 😸', 'Experimenta o botão Surpresa!', 'Gostava de uma capa. Só a dizer.'],
}

export function falasDaPagina(pagina: string, cfg: Pick<Config, 'phrases' | 'onlyMine'>): string[] {
  const proprias = frasesProprias(cfg.phrases)
  if (cfg.onlyMine && proprias.length) return proprias
  return [...(FALAS_PAGINA[pagina] ?? ['Estou aqui contigo. 🤖']), ...proprias]
}

// ── guardar na conta ──

// Cada conta tem o seu gato, mesmo quando duas contas usam o mesmo computador.
// A primeira vez, aproveita o gato que já estava guardado só neste computador.
export function armazemDaConta(s: KeyValue, uid: string): KeyValue {
  const chave = (k: string) => `${k}:${uid}`
  return {
    getItem: (k) => s.getItem(chave(k)) ?? (k === CHAVE ? s.getItem(k) : null),
    setItem: (k, v) => s.setItem(chave(k), v),
  }
}

// Ao entrar: o gato guardado na conta tem prioridade; se a conta ainda não tem nenhum,
// envia-se o deste computador. Depois, cada mudança é enviada pouco depois de feita.
export function ligarConta(
  s: KeyValue,
  remoto: unknown,
  gravar: (cfg: Config) => Promise<unknown>,
  esperar = 1500,
  temporizador: { set: typeof setTimeout; clear: typeof clearTimeout } = { set: setTimeout, clear: clearTimeout },
): () => void {
  let aplicar = false
  if (remoto && typeof remoto === 'object') {
    aplicar = true
    guardarConfig(s, normalizar(remoto))
    aplicar = false
  } else if (s.getItem(CHAVE)) {
    void gravar(lerConfig(s)).catch(() => {})
  }
  let t: ReturnType<typeof setTimeout> | undefined
  const parar = subscrever(() => {
    if (aplicar) return
    if (t !== undefined) temporizador.clear(t)
    t = temporizador.set(() => { void gravar(lerConfig(s)).catch(() => {}) }, esperar)
  })
  return () => {
    parar()
    if (t !== undefined) temporizador.clear(t)
  }
}

// ── esconder só por hoje ──

const CHAVE_ESCONDIDO = 'dv2:mascote-escondido'
const ouvintesEscondido = new Set<() => void>()

// devolve a data (AAAA-MM-DD) em que o gato foi escondido, ou '' se está visível
export function lerEscondido(s: KeyValue): string {
  return s.getItem(CHAVE_ESCONDIDO) ?? ''
}

export function esconderNoDia(s: KeyValue, data: string): void {
  s.setItem(CHAVE_ESCONDIDO, data)
  ouvintesEscondido.forEach((f) => f())
}

export function subscreverEscondido(f: () => void): () => void {
  ouvintesEscondido.add(f)
  return () => { ouvintesEscondido.delete(f) }
}

import type { Config, Cores, Expressao } from './mascote'

// Desenha o gato-robot como SVG (viewBox 0 0 120 120). Só usa valores validados pela configuração.

export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function misturar(hex: string, para: string, t: number): string {
  const a = rgb(hex), b = rgb(para)
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

const L = 47, R = 73, Y = 53

function olhosNormais(estilo: string, c: string, triste: boolean): string {
  const ambos = (f: (x: number) => string) => f(L) + f(R)
  switch (estilo) {
    case 'round': return ambos((x) => `<circle cx="${x}" cy="${Y}" r="${triste ? 4.5 : 5.5}" fill="${c}"/>`)
    case 'square': return ambos((x) => `<rect x="${x - 4.5}" y="${Y - 4.5}" width="9" height="${triste ? 7 : 9}" fill="${c}"/>`)
    case 'big': return ambos((x) => `<circle cx="${x}" cy="${Y}" r="${triste ? 6 : 7.5}" fill="${c}"/><circle cx="${x + 2.5}" cy="${Y - 2.5}" r="2.4" fill="#ffffff" opacity="0.9"/>`)
    case 'visor': return `<rect x="38" y="${Y - (triste ? 3 : 4)}" width="44" height="${triste ? 6 : 8}" rx="4" fill="${c}"/>`
    default: return ambos((x) => `<rect x="${x - 4}" y="${Y - (triste ? 4.5 : 6)}" width="8" height="${triste ? 9 : 12}" rx="4" fill="${c}"/>`)
  }
}

function olhos(e: Expressao, c: string, estilo: string): string {
  const arco = (x: number) => `<path d="M${x - 6} ${Y + 3} Q${x} ${Y - 5} ${x + 6} ${Y + 3}" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
  const estrela = (x: number) => `<path d="M${x} ${Y - 7} L${x + 2} ${Y - 2} L${x + 7} ${Y} L${x + 2} ${Y + 2} L${x} ${Y + 7} L${x - 2} ${Y + 2} L${x - 7} ${Y} L${x - 2} ${Y - 2}Z" fill="${c}"/>`
  switch (e) {
    case 'happy':
    case 'proud': return arco(L) + arco(R)
    case 'excited': return `<g class="m-twinkle">${estrela(L)}${estrela(R)}</g>`
    case 'sleepy': return `<path d="M${L - 6} ${Y + 1} Q${L} ${Y + 5} ${L + 6} ${Y + 1}M${R - 6} ${Y + 1} Q${R} ${Y + 5} ${R + 6} ${Y + 1}" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`
    case 'thirsty': return `<circle cx="${L}" cy="${Y}" r="4.5" stroke="${c}" stroke-width="3" fill="none"/><circle cx="${R}" cy="${Y}" r="4.5" stroke="${c}" stroke-width="3" fill="none"/>`
    case 'sad':
      return `<g class="m-eyes">${olhosNormais(estilo, c, true)}</g>`
        + `<path d="M${L - 7} ${Y - 6} L${L + 4} ${Y - 10}M${R + 7} ${Y - 6} L${R - 4} ${Y - 10}" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`
        + `<path class="m-tear" d="M${L - 2} ${Y + 7} q2 4 0 6 q-2 -2 0 -6Z" fill="#7dd3fc"/>`
    default: return `<g class="m-eyes">${olhosNormais(estilo, c, false)}</g>`
  }
}

function boca(e: Expressao, c: string, estilo: string): string {
  const t = `stroke="${c}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"`
  switch (e) {
    case 'excited': return `<path d="M53 62 Q60 71 67 62Z" fill="${c}"/>`
    case 'sad': return `<path d="M54 67 Q60 62 66 67" ${t}/>`
    case 'thirsty': return `<ellipse cx="60" cy="65" rx="3" ry="3.5" fill="${c}"/>`
    case 'sleepy': return `<path d="M56 65 L64 65" ${t}/>`
  }
  switch (estilo) {
    case 'smile': return `<path d="M53 63 Q60 69 67 63" ${t}/>`
    case 'fang': return `<path d="M53 63 Q60 69 67 63" ${t}/><path d="M56.5 65.2 L59.5 66 L57.6 69Z" fill="#ffffff"/>`
    case 'flat': return `<path d="M55 65 H65" ${t}/>`
    default: return `<path d="M53 63 Q56.5 67 60 63 Q63.5 67 67 63" ${t}/>`
  }
}

function orelhas(estilo: string, corpo: string, dentro: string, linha: string): string {
  let l: string, r: string
  switch (estilo) {
    case 'round':
      l = `<circle cx="34" cy="30" r="12" fill="${corpo}" ${linha}/><circle cx="34" cy="30" r="6" fill="${dentro}" opacity="0.75"/>`
      r = `<circle cx="86" cy="30" r="12" fill="${corpo}" ${linha}/><circle cx="86" cy="30" r="6" fill="${dentro}" opacity="0.75"/>`
      break
    case 'folded':
      l = `<path d="M27 40 L33 14 L53 28Z" fill="${corpo}" ${linha}/><path d="M33 14 L44 21 L35 26Z" fill="${dentro}" ${linha}/>`
      r = `<path d="M93 40 L87 14 L67 28Z" fill="${corpo}" ${linha}/><path d="M87 14 L76 21 L85 26Z" fill="${dentro}" ${linha}/>`
      break
    case 'small':
      l = `<path d="M30 36 L35 20 L48 30Z" fill="${corpo}" ${linha}/><path d="M34 32 L36 25 L42 30Z" fill="${dentro}" opacity="0.75"/>`
      r = `<path d="M90 36 L85 20 L72 30Z" fill="${corpo}" ${linha}/><path d="M86 32 L84 25 L78 30Z" fill="${dentro}" opacity="0.75"/>`
      break
    default:
      l = `<path d="M27 40 L33 10 L53 28Z" fill="${corpo}" ${linha}/><path d="M32 33 L35 18 L46 28Z" fill="${dentro}" opacity="0.75"/>`
      r = `<path d="M93 40 L87 10 L67 28Z" fill="${corpo}" ${linha}/><path d="M88 33 L85 18 L74 28Z" fill="${dentro}" opacity="0.75"/>`
  }
  return `<g class="m-ear-l">${l}</g><g class="m-ear-r">${r}</g>`
}

function cauda(estilo: string, corpo: string, escuro: string, luz: string): string {
  if (estilo === 'none') return ''
  const raio = estilo === 'bolt'
  const d = raio ? 'M80 96 L96 95 L90 85 L104 82 L98 72 L108 68' : 'M80 96 Q100 98 100 84 Q100 72 108 70'
  const junta = raio ? ' stroke-linejoin="round"' : ''
  return `<g class="m-tail"><path d="${d}" stroke="${escuro}" stroke-width="9" fill="none" stroke-linecap="round"${junta}/>`
    + `<path d="${d}" stroke="${corpo}" stroke-width="4.5" fill="none" stroke-linecap="round"${junta}${estilo === 'segmented' ? ' stroke-dasharray="5 3"' : ''}/>`
    + `<circle cx="108" cy="${raio ? 68 : 70}" r="4" fill="${luz}" class="m-led"/></g>`
}

function antena(estilo: string, escuro: string, luz: string): string {
  const haste = (x1: number, x2: number, y2: number) => `<path d="M${x1} 26 L${x2} ${y2}" stroke="${escuro}" stroke-width="3" stroke-linecap="round"/>`
  switch (estilo) {
    case 'none': return ''
    case 'heart': return haste(60, 60, 16) + `<path class="m-led" d="M60 16 L54.5 10.5 Q52.5 7 56 6 Q58.5 5.5 60 8.5 Q61.5 5.5 64 6 Q67.5 7 65.5 10.5Z" fill="${luz}"/>`
    case 'bolt': return haste(60, 60, 18) + `<path class="m-led" d="M62 3 L55 12 L60 12 L57 19 L65 9 L60 9Z" fill="${luz}"/>`
    case 'double': return haste(50, 45, 15) + haste(70, 75, 15) + `<circle cx="44" cy="12" r="3.5" fill="${luz}" class="m-led"/><circle cx="76" cy="12" r="3.5" fill="${luz}" class="m-led"/>`
    default: return haste(60, 60, 15) + `<circle cx="60" cy="12" r="4" fill="${luz}" class="m-led"/>`
  }
}

function padrao(estilo: string, escuro: string, detalhe: string): string {
  switch (estilo) {
    case 'stripes': return `<path d="M50 29 V35M60 28 V35M70 29 V35M40 84 H46M40 91 H46M74 84 H80M74 91 H80" stroke="${escuro}" stroke-width="3" stroke-linecap="round" opacity="0.45"/>`
    case 'spots': return `<g fill="${detalhe}" opacity="0.75"><circle cx="27" cy="68" r="3"/><circle cx="93" cy="44" r="3.5"/><circle cx="44" cy="99" r="3"/><circle cx="77" cy="81" r="2.5"/><circle cx="72" cy="31" r="2.5"/></g>`
    case 'bolts': return ([[28, 33], [92, 33], [28, 74], [92, 74]] as const).map(([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="2.4" fill="${detalhe}" stroke="${escuro}" stroke-width="1"/><path d="M${x - 1.4} ${y} H${x + 1.4}" stroke="${escuro}" stroke-width="1"/>`).join('')
    default: return ''
  }
}

function chapeu(estilo: string, c: Cores): string {
  switch (estilo) {
    case 'crown': return '<path d="M45 25 L45 11 L52.5 18 L60 7 L67.5 18 L75 11 L75 25Z" fill="#fbbf24" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/><circle cx="60" cy="19" r="2.5" fill="#ef4444"/>'
    case 'tophat': return '<rect x="46" y="1" width="28" height="23" rx="3" fill="#1f2937" stroke="#0b1220" stroke-width="2"/><rect x="46" y="16" width="28" height="4" fill="#b91c1c"/><rect x="38" y="22" width="44" height="6" rx="3" fill="#1f2937" stroke="#0b1220" stroke-width="2"/>'
    case 'cap': return '<path d="M36 31 Q37 9 60 9 Q83 9 84 31Z" fill="#ef4444" stroke="#991b1b" stroke-width="2" stroke-linejoin="round"/><path d="M80 27 Q101 25 104 31 Q92 34 80 32Z" fill="#dc2626" stroke="#991b1b" stroke-width="2" stroke-linejoin="round"/><circle cx="60" cy="10" r="2.5" fill="#991b1b"/>'
    case 'headphones': return '<rect x="12" y="42" width="12" height="22" rx="5" fill="#334155" stroke="#1f2937" stroke-width="2.5"/><rect x="96" y="42" width="12" height="22" rx="5" fill="#334155" stroke="#1f2937" stroke-width="2.5"/>'
      + `<circle cx="18" cy="53" r="2.5" fill="${c.eyes}" class="m-led"/><circle cx="102" cy="53" r="2.5" fill="${c.eyes}" class="m-led"/>`
    case 'earbow': return '<g transform="translate(36 22) rotate(-20)"><path d="M0 0 L-9 -5 Q-11 0 -9 5Z M0 0 L9 -5 Q11 0 9 5Z" fill="#ec4899" stroke="#9d174d" stroke-width="1.5" stroke-linejoin="round"/><circle r="2.6" fill="#db2777" stroke="#9d174d" stroke-width="1.2"/></g>'
    case 'flower': return '<g transform="translate(85 22)">'
      + [0, 72, 144, 216, 288].map((a) => `<circle cx="${(Math.cos(a * Math.PI / 180) * 4.5).toFixed(2)}" cy="${(Math.sin(a * Math.PI / 180) * 4.5).toFixed(2)}" r="3.6" fill="#f9a8d4" stroke="#db2777" stroke-width="0.8"/>`).join('')
      + '<circle r="2.8" fill="#fbbf24"/></g>'
    default: return ''
  }
}

function cara(estilo: string): string {
  switch (estilo) {
    case 'glasses': return '<g fill="rgba(186,230,253,0.12)" stroke="#e2e8f0" stroke-width="2.2"><circle cx="47" cy="53" r="10"/><circle cx="73" cy="53" r="10"/></g><path d="M57 52 Q60 49 63 52" stroke="#e2e8f0" stroke-width="2.2" fill="none"/>'
    case 'sunglasses': return '<g fill="#0f172a" stroke="#64748b" stroke-width="1.8"><rect x="36" y="46" width="21" height="13" rx="5"/><rect x="63" y="46" width="21" height="13" rx="5"/></g><path d="M57 50 H63" stroke="#64748b" stroke-width="2"/><path d="M39 49 L44 49M66 49 L71 49" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>'
    case 'monocle': return '<circle cx="73" cy="53" r="10" fill="rgba(254,243,199,0.12)" stroke="#fbbf24" stroke-width="2.2"/><path d="M83 56 Q92 68 85 80" stroke="#fbbf24" stroke-width="1.2" fill="none"/>'
    default: return ''
  }
}

function pescoco(estilo: string): string {
  switch (estilo) {
    case 'bow': return '<g transform="translate(60 80)"><path d="M0 0 L-13 -7 Q-16 0 -13 7Z M0 0 L13 -7 Q16 0 13 7Z" fill="#ef4444" stroke="#991b1b" stroke-width="1.5" stroke-linejoin="round"/><circle r="3.5" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/></g>'
    case 'scarf': return '<rect x="34" y="75" width="52" height="9" rx="4.5" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/><path d="M72 80 L80 98 L71 99 L66 82Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5" stroke-linejoin="round"/><path d="M38 79 H82" stroke="#fca5a5" stroke-width="1.2" stroke-dasharray="3 3"/>'
    case 'collar': return '<rect x="36" y="75" width="48" height="6" rx="3" fill="#dc2626" stroke="#991b1b" stroke-width="1.2"/><circle cx="60" cy="84" r="4.5" fill="#fbbf24" stroke="#b45309" stroke-width="1.4"/><path d="M58 85.5 H62" stroke="#b45309" stroke-width="1.2"/>'
    case 'tie': return '<path d="M56 76 H64 L62.5 81 H57.5Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.2" stroke-linejoin="round"/><path d="M57.5 81 H62.5 L65 95 L60 100 L55 95Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.2" stroke-linejoin="round"/>'
    default: return ''
  }
}

function efeitos(e: Expressao): string {
  if (e === 'sleepy') return '<g class="m-zzz" fill="#94a3b8" font-family="IBM Plex Mono, monospace" font-weight="700"><text x="96" y="26" font-size="11">z</text><text x="104" y="16" font-size="8">z</text></g>'
  if (e === 'proud' || e === 'excited') {
    const b = (x: number, y: number, s: number) => `<path d="M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3}Z" fill="#fcd34d"/>`
    return `<g class="m-spark">${b(12, 22, 6)}${b(108, 34, 5)}${b(102, 92, 4)}</g>`
  }
  if (e === 'thirsty') return '<path class="m-drop" d="M104 24 q6 9 0 13 q-6 -4 0 -13Z" fill="#60a5fa"/>'
  return ''
}

const VELOCIDADE: Record<string, number> = { calm: 1.7, normal: 1, hyper: 0.5 }
const CANTOS: Record<string, number> = { round: 24, soft: 16, square: 7 }

export function desenhar(cfg: Config, e: Expressao, animar = cfg.animate): string {
  const c = cfg.colors
  const escuro = misturar(c.body, '#000000', 0.55)
  const brilho = misturar(c.body, '#ffffff', 0.55)
  const linha = `stroke="${escuro}" stroke-width="3" stroke-linejoin="round"`
  const tapada = cfg.hat === 'crown' || cfg.hat === 'tophat' || cfg.hat === 'cap'
  const canto = CANTOS[cfg.head] ?? 24

  const corpo = `<rect x="38" y="76" width="44" height="30" rx="13" fill="${c.body}" ${linha}/>`
    + `<rect x="49" y="84" width="22" height="14" rx="5" fill="${c.screen}" opacity="0.9"/>`
    + `<path class="m-heart" d="M60 95 L55 90 Q53 87 56 86 Q58.5 85.5 60 88 Q61.5 85.5 64 86 Q67 87 65 90Z" fill="${c.heart}"/>`
    + `<ellipse cx="34" cy="90" rx="5" ry="8" fill="${c.body}" ${linha}/><ellipse cx="86" cy="90" rx="5" ry="8" fill="${c.body}" ${linha}/>`
    + `<rect x="42" y="102" width="14" height="8" rx="4" fill="${escuro}"/><rect x="64" y="102" width="14" height="8" rx="4" fill="${escuro}"/>`
  const cabeca = `<rect x="22" y="26" width="76" height="54" rx="${canto}" fill="${c.body}" ${linha}/>`
    + `<path d="M34 32 Q60 27 86 32" stroke="${brilho}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.6"/>`
    + `<rect x="32" y="38" width="56" height="34" rx="${Math.min(12, canto - 4)}" fill="${c.screen}"/>`
    + '<rect x="35" y="40" width="50" height="3" rx="1.5" fill="#ffffff" opacity="0.06"/>'
  const bigodes = `<g stroke="${escuro}" stroke-width="2" stroke-linecap="round"><path d="M22 58 L9 54M22 64 L9 66M98 58 L111 54M98 64 L111 66"/></g>`
  const bochechas = `<ellipse cx="38" cy="64" rx="3.5" ry="2.2" fill="${c.cheeks}" opacity="0.65"/><ellipse cx="82" cy="64" rx="3.5" ry="2.2" fill="${c.cheeks}" opacity="0.65"/>`

  const arte = (cfg.hat === 'headphones' ? '<path d="M20 50 Q18 6 60 6 Q102 6 100 50" stroke="#1f2937" stroke-width="6" fill="none" stroke-linecap="round"/>' : '')
    + cauda(cfg.tail, c.body, escuro, c.eyes) + corpo + orelhas(cfg.ears, c.body, c.accent, linha)
    + (tapada ? '' : antena(cfg.antenna, escuro, c.eyes))
    + cabeca + padrao(cfg.pattern, escuro, c.accent) + bigodes
    + `<g class="m-face">${olhos(e, c.eyes, cfg.eyes)}${boca(e, c.eyes, cfg.mouth)}</g>` + bochechas
    + cara(cfg.face) + pescoco(cfg.neck) + chapeu(cfg.hat, c)

  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" class="mascote-svg m-${e}${animar ? ' m-anim' : ''}" style="--ms:${VELOCIDADE[cfg.speed] ?? 1}" aria-hidden="true">`
    + `<g class="m-bob">${arte}</g>${efeitos(e)}</svg>`
}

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

function coracao(x: number, y: number, s: number, cor: string, extra = ''): string {
  return `<path${extra} d="M${x} ${y + s * 0.9} L${x - s} ${y - s * 0.05} Q${x - s * 1.3} ${y - s * 0.75} ${x - s * 0.55} ${y - s * 0.9} Q${x - s * 0.1} ${y - s} ${x} ${y - s * 0.4} Q${x + s * 0.1} ${y - s} ${x + s * 0.55} ${y - s * 0.9} Q${x + s * 1.3} ${y - s * 0.75} ${x + s} ${y - s * 0.05}Z" fill="${cor}"/>`
}

function estrela(x: number, y: number, r: number, cor: string, extra = ''): string {
  const p: string[] = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.45 : r
    p.push(`${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr).toFixed(1)}`)
  }
  return `<path${extra} d="M${p.join(' L')}Z" fill="${cor}"/>`
}

function brilho4(x: number, y: number, s: number, cor = '#fcd34d'): string {
  return `<path d="M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3}Z" fill="${cor}"/>`
}

// ── cara ──

function olhosNormais(estilo: string, c: string, ecra: string, triste: boolean): string {
  const ambos = (f: (x: number) => string) => f(L) + f(R)
  switch (estilo) {
    case 'round': return ambos((x) => `<circle cx="${x}" cy="${Y}" r="${triste ? 4.5 : 5.5}" fill="${c}"/>`)
    case 'square': return ambos((x) => `<rect x="${x - 4.5}" y="${Y - 4.5}" width="9" height="${triste ? 7 : 9}" fill="${c}"/>`)
    case 'big': return ambos((x) => `<circle cx="${x}" cy="${Y}" r="${triste ? 6 : 7.5}" fill="${c}"/><circle cx="${x + 2.5}" cy="${Y - 2.5}" r="2.4" fill="#ffffff" opacity="0.9"/>`)
    case 'visor': return `<rect x="38" y="${Y - (triste ? 3 : 4)}" width="44" height="${triste ? 6 : 8}" rx="4" fill="${c}"/>`
    case 'heart': return ambos((x) => coracao(x, Y, triste ? 4.5 : 6, c))
    case 'cyclops': return `<circle cx="60" cy="${Y}" r="${triste ? 7.5 : 9.5}" fill="${c}"/><circle cx="60" cy="${Y}" r="${triste ? 3 : 4}" fill="${ecra}"/><circle cx="63" cy="${Y - 3}" r="2" fill="#ffffff" opacity="0.9"/>`
    case 'half': return ambos((x) => `<rect x="${x - 5}" y="${Y - 6}" width="10" height="12" rx="5" fill="${c}"/><rect x="${x - 6}" y="${Y - 7}" width="12" height="${triste ? 8 : 6.5}" fill="${ecra}"/><path d="M${x - 6} ${Y - 0.5 + (triste ? 1.5 : 0)} H${x + 6}" stroke="${c}" stroke-width="1.6"/>`)
    default: return ambos((x) => `<rect x="${x - 4}" y="${Y - (triste ? 4.5 : 6)}" width="8" height="${triste ? 9 : 12}" rx="4" fill="${c}"/>`)
  }
}

function olhos(e: Expressao, c: string, estilo: string, ecra: string): string {
  const arco = (x: number) => `<path d="M${x - 6} ${Y + 3} Q${x} ${Y - 5} ${x + 6} ${Y + 3}" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`
  const est = (x: number) => brilho4(x, Y, 7, c)
  const unico = estilo === 'cyclops'
  switch (e) {
    case 'happy':
    case 'proud': return unico ? `<path d="M51 ${Y + 3} Q60 ${Y - 8} 69 ${Y + 3}" stroke="${c}" stroke-width="4" fill="none" stroke-linecap="round"/>` : arco(L) + arco(R)
    case 'excited': return `<g class="m-twinkle">${unico ? brilho4(60, Y, 10, c) : est(L) + est(R)}</g>`
    case 'sleepy': return unico
      ? `<path d="M51 ${Y + 1} Q60 ${Y + 7} 69 ${Y + 1}" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`
      : `<path d="M${L - 6} ${Y + 1} Q${L} ${Y + 5} ${L + 6} ${Y + 1}M${R - 6} ${Y + 1} Q${R} ${Y + 5} ${R + 6} ${Y + 1}" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`
    case 'thirsty': return unico
      ? `<circle cx="60" cy="${Y}" r="7" stroke="${c}" stroke-width="3" fill="none"/>`
      : `<circle cx="${L}" cy="${Y}" r="4.5" stroke="${c}" stroke-width="3" fill="none"/><circle cx="${R}" cy="${Y}" r="4.5" stroke="${c}" stroke-width="3" fill="none"/>`
    case 'sad':
      return `<g class="m-eyes">${olhosNormais(estilo, c, ecra, true)}</g>`
        + `<path d="M${L - 7} ${Y - 6} L${L + 4} ${Y - 10}M${R + 7} ${Y - 6} L${R - 4} ${Y - 10}" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`
        + `<path class="m-tear" d="M${L - 2} ${Y + 7} q2 4 0 6 q-2 -2 0 -6Z" fill="#7dd3fc"/>`
    default: return `<g class="m-eyes">${olhosNormais(estilo, c, ecra, false)}</g>`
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
  const gato = `<path d="M53 63 Q56.5 67 60 63 Q63.5 67 67 63" ${t}/>`
  switch (estilo) {
    case 'smile': return `<path d="M53 63 Q60 69 67 63" ${t}/>`
    case 'fang': return `<path d="M53 63 Q60 69 67 63" ${t}/><path d="M56.5 65.2 L59.5 66 L57.6 69Z" fill="#ffffff"/>`
    case 'flat': return `<path d="M55 65 H65" ${t}/>`
    case 'tongue': return `<ellipse cx="60" cy="67.5" rx="3" ry="3.6" fill="#fb7185"/>${gato}`
    case 'grin': return `<path d="M51 62 Q60 72 69 62Z" fill="${c}"/><path d="M53 62.6 H67 L66 65 H54Z" fill="#ffffff"/>`
    case 'o': return `<circle cx="60" cy="65" r="2.6" ${t}/>`
    default: return gato
  }
}

function orelhas(estilo: string, corpo: string, dentro: string, linha: string, escuro: string): string {
  const par = (l: string, r: string) => `<g class="m-ear-l">${l}</g><g class="m-ear-r">${r}</g>`
  switch (estilo) {
    case 'round':
      return par(`<circle cx="34" cy="30" r="12" fill="${corpo}" ${linha}/><circle cx="34" cy="30" r="6" fill="${dentro}" opacity="0.75"/>`,
        `<circle cx="86" cy="30" r="12" fill="${corpo}" ${linha}/><circle cx="86" cy="30" r="6" fill="${dentro}" opacity="0.75"/>`)
    case 'folded':
      return par(`<path d="M27 40 L33 14 L53 28Z" fill="${corpo}" ${linha}/><path d="M33 14 L44 21 L35 26Z" fill="${dentro}" ${linha}/>`,
        `<path d="M93 40 L87 14 L67 28Z" fill="${corpo}" ${linha}/><path d="M87 14 L76 21 L85 26Z" fill="${dentro}" ${linha}/>`)
    case 'small':
      return par(`<path d="M30 36 L35 20 L48 30Z" fill="${corpo}" ${linha}/><path d="M34 32 L36 25 L42 30Z" fill="${dentro}" opacity="0.75"/>`,
        `<path d="M90 36 L85 20 L72 30Z" fill="${corpo}" ${linha}/><path d="M86 32 L84 25 L78 30Z" fill="${dentro}" opacity="0.75"/>`)
    case 'tall':
      return par(`<path d="M27 40 L29 0 L52 28Z" fill="${corpo}" ${linha}/><path d="M32 33 L32 10 L45 28Z" fill="${dentro}" opacity="0.75"/>`,
        `<path d="M93 40 L91 0 L68 28Z" fill="${corpo}" ${linha}/><path d="M88 33 L88 10 L75 28Z" fill="${dentro}" opacity="0.75"/>`)
    case 'tufted': {
      const tufo = (x: number, d: number) => `<path d="M${x} 10 L${x + d * 2} 2 M${x} 10 L${x - d * 1} 1 M${x} 10 L${x + d * 5} 5" stroke="${escuro}" stroke-width="2" stroke-linecap="round"/>`
      return par(`<path d="M27 40 L33 10 L53 28Z" fill="${corpo}" ${linha}/><path d="M32 33 L35 18 L46 28Z" fill="${dentro}" opacity="0.75"/>${tufo(33, 1)}`,
        `<path d="M93 40 L87 10 L67 28Z" fill="${corpo}" ${linha}/><path d="M88 33 L85 18 L74 28Z" fill="${dentro}" opacity="0.75"/>${tufo(87, -1)}`)
    }
    default:
      return par(`<path d="M27 40 L33 10 L53 28Z" fill="${corpo}" ${linha}/><path d="M32 33 L35 18 L46 28Z" fill="${dentro}" opacity="0.75"/>`,
        `<path d="M93 40 L87 10 L67 28Z" fill="${corpo}" ${linha}/><path d="M88 33 L85 18 L74 28Z" fill="${dentro}" opacity="0.75"/>`)
  }
}

function cauda(estilo: string, corpo: string, escuro: string, luz: string, detalhe: string): string {
  if (estilo === 'none') return ''
  const traco = (d: string, tracejado: boolean, larg = 9) => `<path d="${d}" stroke="${escuro}" stroke-width="${larg}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path d="${d}" stroke="${corpo}" stroke-width="${larg / 2}" fill="none" stroke-linecap="round" stroke-linejoin="round"${tracejado ? ' stroke-dasharray="5 3"' : ''}/>`
  const ponta = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="4" fill="${luz}" class="m-led"/>`
  const normal = 'M80 96 Q100 98 100 84 Q100 72 108 70'
  switch (estilo) {
    case 'bolt': return `<g class="m-tail">${traco('M80 96 L96 95 L90 85 L104 82 L98 72 L108 68', false)}${ponta(108, 68)}</g>`
    case 'smooth': return `<g class="m-tail">${traco(normal, false)}${ponta(108, 70)}</g>`
    case 'fluffy': return `<g class="m-tail"><path d="${normal}" stroke="${escuro}" stroke-width="15" fill="none" stroke-linecap="round"/><path d="${normal}" stroke="${corpo}" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="108" cy="70" r="6" fill="${detalhe}"/></g>`
    case 'curl': return `<g class="m-tail">${traco('M80 96 Q104 100 103 84 Q102 70 91 73 Q84 78 92 83', false)}${ponta(92, 83)}</g>`
    case 'double': return `<g class="m-tail">${traco(normal, true)}${ponta(108, 70)}${traco('M80 98 Q104 106 108 92 Q111 82 116 82', true)}${ponta(116, 82)}</g>`
    default: return `<g class="m-tail">${traco(normal, true)}${ponta(108, 70)}</g>`
  }
}

function antena(estilo: string, escuro: string, luz: string): string {
  const haste = (x1: number, x2: number, y2: number) => `<path d="M${x1} 26 L${x2} ${y2}" stroke="${escuro}" stroke-width="3" stroke-linecap="round"/>`
  switch (estilo) {
    case 'none': return ''
    case 'heart': return haste(60, 60, 16) + coracao(60, 11, 5.5, luz, ' class="m-led"')
    case 'bolt': return haste(60, 60, 18) + `<path class="m-led" d="M62 3 L55 12 L60 12 L57 19 L65 9 L60 9Z" fill="${luz}"/>`
    case 'double': return haste(50, 45, 15) + haste(70, 75, 15) + `<circle cx="44" cy="12" r="3.5" fill="${luz}" class="m-led"/><circle cx="76" cy="12" r="3.5" fill="${luz}" class="m-led"/>`
    case 'star': return haste(60, 60, 16) + estrela(60, 10, 6.5, luz, ' class="m-led"')
    case 'propeller': return haste(60, 60, 14)
      + `<g class="m-prop"><ellipse cx="52" cy="12" rx="8" ry="2.6" fill="${luz}"/><ellipse cx="68" cy="12" rx="8" ry="2.6" fill="${luz}"/></g><circle cx="60" cy="12" r="2.4" fill="${escuro}"/>`
    case 'flower': return haste(60, 60, 15)
      + [0, 72, 144, 216, 288].map((a) => `<circle cx="${(60 + Math.cos(a * Math.PI / 180) * 4).toFixed(1)}" cy="${(11 + Math.sin(a * Math.PI / 180) * 4).toFixed(1)}" r="3.2" fill="${luz}"/>`).join('')
      + '<circle cx="60" cy="11" r="2.4" fill="#fbbf24"/>'
    default: return haste(60, 60, 15) + `<circle cx="60" cy="12" r="4" fill="${luz}" class="m-led"/>`
  }
}

function padraoCabeca(estilo: string, escuro: string, detalhe: string): string {
  switch (estilo) {
    case 'stripes': return `<path d="M50 29 V35M60 28 V35M70 29 V35" stroke="${escuro}" stroke-width="3" stroke-linecap="round" opacity="0.45"/>`
    case 'spots': return `<g fill="${detalhe}" opacity="0.75"><circle cx="27" cy="68" r="3"/><circle cx="93" cy="44" r="3.5"/><circle cx="72" cy="31" r="2.5"/></g>`
    case 'bolts': return ([[28, 33], [92, 33], [28, 74], [92, 74]] as const).map(([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="2.4" fill="${detalhe}" stroke="${escuro}" stroke-width="1"/><path d="M${x - 1.4} ${y} H${x + 1.4}" stroke="${escuro}" stroke-width="1"/>`).join('')
    case 'circuit': return `<g stroke="${detalhe}" stroke-width="1.4" fill="none" opacity="0.85"><path d="M25 46 H29 V56 M95 60 H91 V70 M44 30 V34 H52"/></g><g fill="${detalhe}"><circle cx="29" cy="57" r="1.6"/><circle cx="91" cy="71" r="1.6"/><circle cx="53" cy="34" r="1.6"/></g>`
    case 'stars': return estrela(27, 70, 3, detalhe) + estrela(92, 45, 3.5, detalhe) + estrela(74, 31, 2.5, detalhe)
    default: return ''
  }
}

function padraoCorpo(estilo: string, escuro: string, detalhe: string): string {
  switch (estilo) {
    case 'stripes': return `<path d="M40 84 H46M40 91 H46M74 84 H80M74 91 H80" stroke="${escuro}" stroke-width="3" stroke-linecap="round" opacity="0.45"/>`
    case 'spots': return `<g fill="${detalhe}" opacity="0.75"><circle cx="44" cy="99" r="3"/><circle cx="77" cy="81" r="2.5"/></g>`
    case 'tuxedo': return '<ellipse cx="60" cy="92" rx="15" ry="13" fill="#f8fafc" opacity="0.9"/>'
    case 'circuit': return `<path d="M42 82 H46 V96 M78 86 H74 V100" stroke="${detalhe}" stroke-width="1.4" fill="none" opacity="0.85"/>`
    case 'stars': return estrela(43, 98, 2.6, detalhe) + estrela(78, 82, 2.6, detalhe)
    default: return ''
  }
}

// ── acessórios ──

const TAPAM_ANTENA = new Set(['crown', 'tophat', 'cap', 'wizard', 'beanie', 'party', 'chef'])

function chapeuAtras(estilo: string): string {
  return estilo === 'headphones' ? '<path d="M20 50 Q18 6 60 6 Q102 6 100 50" stroke="#1f2937" stroke-width="6" fill="none" stroke-linecap="round"/>' : ''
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
    case 'wizard': return '<path d="M42 28 L63 -6 L78 28Z" fill="#6d28d9" stroke="#3b0764" stroke-width="2" stroke-linejoin="round"/><ellipse cx="60" cy="28" rx="26" ry="4.5" fill="#5b21b6" stroke="#3b0764" stroke-width="2"/>'
      + estrela(58, 14, 3.5, '#fde047') + estrela(67, 21, 2.4, '#fde047')
    case 'beanie': return '<path d="M30 36 Q29 10 60 10 Q91 10 90 36Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="2"/><rect x="28" y="28" width="64" height="9" rx="4.5" fill="#1d4ed8" stroke="#1e3a8a" stroke-width="2"/>'
      + '<path d="M36 30 V35M44 30 V35M52 30 V35M60 30 V35M68 30 V35M76 30 V35M84 30 V35" stroke="#93c5fd" stroke-width="1.2"/><circle cx="60" cy="8" r="5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>'
    case 'party': return '<path d="M48 27 L60 0 L72 27Z" fill="#ec4899" stroke="#9d174d" stroke-width="2" stroke-linejoin="round"/><circle cx="56" cy="20" r="1.8" fill="#fde047"/><circle cx="63" cy="14" r="1.8" fill="#22d3ee"/><circle cx="60" cy="23" r="1.6" fill="#a3e635"/><circle cx="60" cy="0" r="3.5" fill="#fde047"/>'
    case 'halo': return '<ellipse class="m-led" cx="60" cy="8" rx="17" ry="4.5" fill="none" stroke="#fde047" stroke-width="3"/>'
    case 'horns': return '<path d="M40 30 Q34 14 44 8 Q41 18 48 27Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.5"/><path d="M80 30 Q86 14 76 8 Q79 18 72 27Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.5"/>'
    case 'chef': return '<rect x="42" y="18" width="36" height="11" rx="2" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/><circle cx="48" cy="12" r="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/><circle cx="60" cy="7" r="9" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/><circle cx="72" cy="12" r="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/><rect x="43" y="14" width="34" height="8" fill="#f8fafc"/>'
    default: return ''
  }
}

function cara(estilo: string): string {
  switch (estilo) {
    case 'glasses': return '<g fill="rgba(186,230,253,0.12)" stroke="#e2e8f0" stroke-width="2.2"><circle cx="47" cy="53" r="10"/><circle cx="73" cy="53" r="10"/></g><path d="M57 52 Q60 49 63 52" stroke="#e2e8f0" stroke-width="2.2" fill="none"/>'
    case 'sunglasses': return '<g fill="#0f172a" stroke="#64748b" stroke-width="1.8"><rect x="36" y="46" width="21" height="13" rx="5"/><rect x="63" y="46" width="21" height="13" rx="5"/></g><path d="M57 50 H63" stroke="#64748b" stroke-width="2"/><path d="M39 49 L44 49M66 49 L71 49" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>'
    case 'monocle': return '<circle cx="73" cy="53" r="10" fill="rgba(254,243,199,0.12)" stroke="#fbbf24" stroke-width="2.2"/><path d="M83 56 Q92 68 85 80" stroke="#fbbf24" stroke-width="1.2" fill="none"/>'
    case 'goggles': return '<path d="M22 53 H98" stroke="#78350f" stroke-width="5"/><g fill="rgba(125,211,252,0.25)" stroke="#92400e" stroke-width="3"><circle cx="47" cy="53" r="9.5"/><circle cx="73" cy="53" r="9.5"/></g><path d="M42 49 L45 47M68 49 L71 47" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>'
    case 'mustache': return '<path d="M60 61 Q54 57 49 60 Q45 63 42 60 Q45 67 52 65 Q57 64 60 62 Q63 64 68 65 Q75 67 78 60 Q75 63 71 60 Q66 57 60 61Z" fill="#d6b48a" stroke="#78350f" stroke-width="0.8"/>'
    case 'eyepatch': return '<path d="M30 40 L90 66" stroke="#111827" stroke-width="2"/><ellipse cx="47" cy="53" rx="9" ry="8" fill="#111827"/>'
    case 'heartglasses': return coracao(47, 53, 10, 'rgba(244,63,94,0.85)') + coracao(73, 53, 10, 'rgba(244,63,94,0.85)') + '<path d="M56 50 Q60 47 64 50" stroke="#be123c" stroke-width="2" fill="none"/>'
    default: return ''
  }
}

function pescoco(estilo: string): string {
  switch (estilo) {
    case 'bow': return '<g transform="translate(60 80)"><path d="M0 0 L-13 -7 Q-16 0 -13 7Z M0 0 L13 -7 Q16 0 13 7Z" fill="#ef4444" stroke="#991b1b" stroke-width="1.5" stroke-linejoin="round"/><circle r="3.5" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/></g>'
    case 'scarf': return '<rect x="34" y="75" width="52" height="9" rx="4.5" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/><path d="M72 80 L80 98 L71 99 L66 82Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5" stroke-linejoin="round"/><path d="M38 79 H82" stroke="#fca5a5" stroke-width="1.2" stroke-dasharray="3 3"/>'
    case 'collar': return '<rect x="36" y="75" width="48" height="6" rx="3" fill="#dc2626" stroke="#991b1b" stroke-width="1.2"/><circle cx="60" cy="84" r="4.5" fill="#fbbf24" stroke="#b45309" stroke-width="1.4"/><path d="M58 85.5 H62" stroke="#b45309" stroke-width="1.2"/>'
    case 'tie': return '<path d="M56 76 H64 L62.5 81 H57.5Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.2" stroke-linejoin="round"/><path d="M57.5 81 H62.5 L65 95 L60 100 L55 95Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.2" stroke-linejoin="round"/>'
    case 'necklace': return [40, 45, 50, 55, 60, 65, 70, 75, 80].map((x) => `<circle cx="${x}" cy="${(78 + 5 * (1 - ((x - 60) / 20) ** 2)).toFixed(1)}" r="2.3" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.6"/>`).join('')
    case 'medal': return '<path d="M52 76 L58 90 M68 76 L62 90" stroke="#2563eb" stroke-width="4"/><circle cx="60" cy="93" r="6" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"/>' + estrela(60, 93, 3, '#b45309')
    case 'bandana': return '<path d="M38 76 H82 L60 95Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5" stroke-linejoin="round"/><g fill="#fecaca"><circle cx="52" cy="80" r="1.3"/><circle cx="60" cy="86" r="1.3"/><circle cx="68" cy="80" r="1.3"/><circle cx="60" cy="79" r="1.3"/></g>'
    default: return ''
  }
}

function costasAtras(estilo: string): string {
  switch (estilo) {
    case 'wings': return '<g class="m-wing-l"><path d="M38 86 Q18 70 8 80 Q16 84 12 90 Q22 90 20 96 Q30 94 38 94Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/></g>'
      + '<g class="m-wing-r"><path d="M82 86 Q102 70 112 80 Q104 84 108 90 Q98 90 100 96 Q90 94 82 94Z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/></g>'
    case 'batwings': return '<g class="m-wing-l"><path d="M38 84 L10 74 Q14 84 8 90 Q16 88 18 96 Q24 90 30 96 Q32 90 38 94Z" fill="#3b0764" stroke="#1e1b4b" stroke-width="1.5"/></g>'
      + '<g class="m-wing-r"><path d="M82 84 L110 74 Q106 84 112 90 Q104 88 102 96 Q96 90 90 96 Q88 90 82 94Z" fill="#3b0764" stroke="#1e1b4b" stroke-width="1.5"/></g>'
    case 'cape': return '<path class="m-cape" d="M40 78 Q60 74 80 78 L92 116 Q60 110 28 116Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="2" stroke-linejoin="round"/>'
    case 'backpack': return '<rect x="31" y="80" width="58" height="26" rx="7" fill="#b45309" stroke="#78350f" stroke-width="2"/>'
    case 'jetpack': return '<rect x="24" y="78" width="11" height="24" rx="4" fill="#94a3b8" stroke="#475569" stroke-width="2"/><rect x="85" y="78" width="11" height="24" rx="4" fill="#94a3b8" stroke="#475569" stroke-width="2"/>'
      + `<g class="m-flame"><path d="M26 102 Q29.5 114 33 102Z" fill="#f97316"/><path d="M87 102 Q90.5 114 94 102Z" fill="#f97316"/><path d="M28 102 Q29.5 108 31 102Z" fill="#fde047"/><path d="M89 102 Q90.5 108 92 102Z" fill="#fde047"/></g>`
    default: return ''
  }
}

function costasFrente(estilo: string): string {
  return estilo === 'backpack' ? '<path d="M47 77 V101 M73 77 V101" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>' : ''
}

function mao(estilo: string, hx: number): string {
  const y = 90
  switch (estilo) {
    case 'balloon': return `<path d="M${hx} ${y} Q${hx + 10} 68 ${hx + 12} 44" stroke="#e2e8f0" stroke-width="1" fill="none"/><g class="m-balloon"><ellipse cx="${hx + 12}" cy="34" rx="9" ry="11" fill="#ef4444"/><path d="M${hx + 9} 28 Q${hx + 10} 26 ${hx + 12} 26" stroke="#fecaca" stroke-width="1.6" fill="none"/><path d="M${hx + 10.5} 45 L${hx + 13.5} 45 L${hx + 12} 43Z" fill="#b91c1c"/></g>`
    case 'coffee': return `<rect x="${hx - 1}" y="${y - 7}" width="10" height="11" rx="2" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.2"/><path d="M${hx + 9} ${y - 4} Q${hx + 13} ${y - 2} ${hx + 9} ${y + 1}" stroke="#94a3b8" stroke-width="1.5" fill="none"/><rect x="${hx}" y="${y - 6}" width="8" height="3" fill="#78350f"/><path class="m-steam" d="M${hx + 2} ${y - 9} q-2 -3 0 -6 M${hx + 6} ${y - 9} q-2 -3 0 -6" stroke="#cbd5e1" stroke-width="1.2" fill="none" stroke-linecap="round"/>`
    case 'flower': return `<path d="M${hx + 2} ${y} V${y - 18}" stroke="#16a34a" stroke-width="2"/><ellipse cx="${hx + 5}" cy="${y - 9}" rx="3" ry="1.6" fill="#22c55e"/>`
      + [0, 72, 144, 216, 288].map((a) => `<circle cx="${(hx + 2 + Math.cos(a * Math.PI / 180) * 3.6).toFixed(1)}" cy="${(y - 21 + Math.sin(a * Math.PI / 180) * 3.6).toFixed(1)}" r="3" fill="#f472b6"/>`).join('') + `<circle cx="${hx + 2}" cy="${y - 21}" r="2.2" fill="#fde047"/>`
    case 'wand': return `<path d="M${hx} ${y + 2} L${hx + 12} ${y - 16}" stroke="#1f2937" stroke-width="2.5" stroke-linecap="round"/><g class="m-twinkle">${estrela(hx + 13, y - 18, 5, '#fde047')}</g>`
    case 'book': return `<rect x="${hx - 3}" y="${y - 8}" width="13" height="16" rx="1.5" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.2"/><path d="M${hx} ${y - 4} H${hx + 7} M${hx} ${y - 1} H${hx + 7}" stroke="#bfdbfe" stroke-width="1"/>`
    case 'heart': return `<path d="M${hx + 2} ${y} V${y - 12}" stroke="#78350f" stroke-width="2"/>${coracao(hx + 2, y - 17, 6.5, '#f43f5e', ' class="m-heart"')}`
    case 'icecream': return `<path d="M${hx - 2} ${y - 8} L${hx + 4} ${y + 6} L${hx + 10} ${y - 8}Z" fill="#d97706" stroke="#92400e" stroke-width="1"/><circle cx="${hx + 4}" cy="${y - 11}" r="6" fill="#f9a8d4"/><circle cx="${hx + 2}" cy="${y - 13}" r="1.2" fill="#fde047"/>`
    default: return ''
  }
}

// ── cenários ──

function cenario(estilo: string, hora: number): string {
  let e = estilo
  if (e === 'auto') e = hora >= 7 && hora < 17 ? 'garden' : hora >= 17 && hora < 20 ? 'sunset' : 'night'
  const chao = (cor: string, y = 104) => `<rect x="0" y="${y}" width="120" height="${120 - y}" fill="${cor}"/>`
  const estrelas = '<g class="m-twinkle" fill="#f8fafc">' + [[12, 14], [30, 8], [96, 12], [108, 30], [16, 44], [104, 52], [84, 6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1"/>`).join('') + '</g>'
  switch (e) {
    case 'room': return '<rect width="120" height="120" fill="#3b2f4a"/>' + chao('#6b4f3a') + '<path d="M0 104 H120" stroke="#4a3628" stroke-width="2"/>'
      + '<rect x="8" y="14" width="26" height="22" rx="2" fill="#7dd3fc" stroke="#e7e5e4" stroke-width="2.5"/><path d="M21 14 V36 M8 25 H34" stroke="#e7e5e4" stroke-width="2"/>'
      + '<rect x="92" y="30" width="20" height="3" fill="#a16207"/><rect x="95" y="22" width="4" height="8" fill="#f87171"/><rect x="100" y="24" width="4" height="6" fill="#60a5fa"/><circle cx="108" cy="27" r="3" fill="#4ade80"/>'
    case 'garden': return '<rect width="120" height="120" fill="#7dd3fc"/><circle cx="102" cy="16" r="9" fill="#fde047"/><ellipse cx="22" cy="20" rx="12" ry="5" fill="#f8fafc"/><ellipse cx="30" cy="17" rx="8" ry="5" fill="#f8fafc"/>'
      + chao('#4ade80', 100) + '<path d="M0 100 Q30 96 60 100 T120 100" fill="#22c55e"/>'
      + [[10, 108, '#f472b6'], [22, 113, '#fde047'], [100, 109, '#f472b6'], [112, 114, '#a78bfa']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${c}"/>`).join('')
    case 'sunset': return '<rect width="120" height="120" fill="#fb923c"/><rect width="120" height="50" fill="#f472b6" opacity="0.55"/><circle cx="96" cy="78" r="14" fill="#fde047" opacity="0.9"/>' + chao('#65a30d', 100)
    case 'night': return '<rect width="120" height="120" fill="#1e1b4b"/>' + estrelas + '<circle cx="98" cy="22" r="9" fill="#fef9c3"/><circle cx="94" cy="19" r="8" fill="#1e1b4b"/>' + chao('#14532d', 102)
    case 'space': return '<rect width="120" height="120" fill="#0b1026"/>' + estrelas
      + '<circle cx="100" cy="98" r="12" fill="#a78bfa"/><ellipse cx="100" cy="98" rx="20" ry="4" fill="none" stroke="#ddd6fe" stroke-width="2" transform="rotate(-18 100 98)"/><circle cx="16" cy="96" r="5" fill="#f97316"/>'
    case 'beach': return '<rect width="120" height="120" fill="#93c5fd"/><circle cx="100" cy="18" r="9" fill="#fde047"/><rect x="0" y="84" width="120" height="18" fill="#0ea5e9"/><path d="M0 86 Q10 83 20 86 T40 86 T60 86 T80 86 T100 86 T120 86" stroke="#e0f2fe" stroke-width="1.5" fill="none"/>' + chao('#fcd34d', 100)
      + '<path d="M14 100 L16 70" stroke="#92400e" stroke-width="3"/><path d="M16 70 Q4 66 2 74 M16 70 Q26 64 30 72 M16 70 Q12 60 4 62 M16 70 Q22 60 28 62" stroke="#16a34a" stroke-width="3" fill="none"/>'
    case 'rain': return '<rect width="120" height="120" fill="#475569"/><ellipse cx="30" cy="16" rx="20" ry="8" fill="#94a3b8"/><ellipse cx="88" cy="12" rx="24" ry="9" fill="#94a3b8"/>' + chao('#334155')
      + '<g class="m-rain" stroke="#bae6fd" stroke-width="1.4" stroke-linecap="round" opacity="0.8">' + [[10, 30], [24, 50], [40, 28], [80, 34], [96, 54], [110, 26], [16, 74], [104, 80], [56, 20]].map(([x, y]) => `<path d="M${x} ${y} l-2 6"/>`).join('') + '</g>'
    case 'snow': return '<rect width="120" height="120" fill="#1e3a5f"/>' + chao('#f1f5f9', 102)
      + '<g class="m-snow" fill="#f8fafc">' + [[10, 20], [26, 44], [40, 10], [84, 30], [98, 52], [110, 16], [18, 70], [104, 78], [62, 6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join('') + '</g>'
    case 'city': return '<rect width="120" height="120" fill="#1e1b4b"/>' + estrelas
      + [[0, 60, 18], [16, 44, 14], [92, 50, 16], [106, 66, 14], [30, 76, 12], [80, 72, 12]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${120 - y}" fill="#312e81"/>`).join('')
      + '<g fill="#fde047" opacity="0.85">' + [[4, 66], [10, 74], [20, 50], [26, 60], [96, 56], [102, 64], [110, 72], [33, 82]].map(([x, y]) => `<rect x="${x}" y="${y}" width="3" height="3"/>`).join('') + '</g>' + chao('#1f2937', 106)
    default: return ''
  }
}

// ── composição ──

const VELOCIDADE: Record<string, number> = { calm: 1.7, normal: 1, hyper: 0.5 }
const CANTOS: Record<string, number> = { round: 24, soft: 16, square: 7 }
const CABECA: Record<string, number> = { small: 0.86, normal: 1, big: 1.14 }
const CORPO: Record<string, number> = { thin: 0.8, normal: 1, chubby: 1.22 }
const CONTORNO: Record<string, number> = { thin: 2, normal: 3, thick: 4.5 }
const BIGODES: Record<string, string> = {
  none: '', short: 'M22 58 L15 56M22 64 L15 65M98 58 L105 56M98 64 L105 65',
  normal: 'M22 58 L9 54M22 64 L9 66M98 58 L111 54M98 64 L111 66', long: 'M22 58 L2 51M22 64 L2 68M98 58 L118 51M98 64 L118 68',
}

export function temCenario(cfg: Config): boolean {
  return cfg.scene !== 'none'
}

export function desenhar(cfg: Config, e: Expressao, opcoes: { animar?: boolean; hora?: number } = {}): string {
  const animar = opcoes.animar ?? cfg.animate
  const c = cfg.colors
  const escuro = misturar(c.body, '#000000', 0.55)
  const realce = misturar(c.body, '#ffffff', 0.55)
  const linha = `stroke="${escuro}" stroke-width="${CONTORNO[cfg.outline] ?? 3}" stroke-linejoin="round"`
  const canto = CANTOS[cfg.head] ?? 24
  const sx = CORPO[cfg.bodySize] ?? 1
  const sc = CABECA[cfg.headSize] ?? 1
  const tCorpo = sx === 1 ? '' : ` transform="translate(60 0) scale(${sx} 1) translate(-60 0)"`
  const tCabeca = sc === 1 ? '' : ` transform="translate(60 80) scale(${sc}) translate(-60 -80)"`

  const pes = cfg.legs === 'long'
    ? `<rect x="45" y="98" width="8" height="14" fill="${escuro}"/><rect x="67" y="98" width="8" height="14" fill="${escuro}"/><rect x="42" y="110" width="14" height="8" rx="4" fill="${escuro}"/><rect x="64" y="110" width="14" height="8" rx="4" fill="${escuro}"/>`
    : `<rect x="42" y="${cfg.legs === 'short' ? 99 : 102}" width="14" height="8" rx="4" fill="${escuro}"/><rect x="64" y="${cfg.legs === 'short' ? 99 : 102}" width="14" height="8" rx="4" fill="${escuro}"/>`

  const corpo = `<g${tCorpo}>${costasAtras(cfg.back)}`
    + `<rect x="38" y="76" width="44" height="30" rx="13" fill="${c.body}" ${linha}/>`
    + padraoCorpo(cfg.pattern, escuro, c.accent)
    + `<rect x="49" y="84" width="22" height="14" rx="5" fill="${c.screen}" opacity="0.9"/>`
    + coracao(60, 91, 5, c.heart, ' class="m-heart"')
    + `<ellipse cx="34" cy="90" rx="5" ry="8" fill="${c.body}" ${linha}/><ellipse cx="86" cy="90" rx="5" ry="8" fill="${c.body}" ${linha}/>`
    + costasFrente(cfg.back) + '</g>'

  const bigodes = BIGODES[cfg.whiskers] ? `<path d="${BIGODES[cfg.whiskers]}" stroke="${escuro}" stroke-width="2" stroke-linecap="round"/>` : ''
  const cabeca = `<g${tCabeca}>` + chapeuAtras(cfg.hat) + orelhas(cfg.ears, c.body, c.accent, linha, escuro)
    + (TAPAM_ANTENA.has(cfg.hat) ? '' : antena(cfg.antenna, escuro, c.eyes))
    + `<rect x="22" y="26" width="76" height="54" rx="${canto}" fill="${c.body}" ${linha}/>`
    + `<path d="M34 32 Q60 27 86 32" stroke="${realce}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.6"/>`
    + `<rect x="32" y="38" width="56" height="34" rx="${Math.min(12, canto - 4)}" fill="${c.screen}"/>`
    + '<rect x="35" y="40" width="50" height="3" rx="1.5" fill="#ffffff" opacity="0.06"/>'
    + padraoCabeca(cfg.pattern, escuro, c.accent) + bigodes
    + `<g class="m-face">${olhos(e, c.eyes, cfg.eyes, c.screen)}${boca(e, c.eyes, cfg.mouth)}</g>`
    + `<ellipse cx="38" cy="64" rx="3.5" ry="2.2" fill="${c.cheeks}" opacity="0.65"/><ellipse cx="82" cy="64" rx="3.5" ry="2.2" fill="${c.cheeks}" opacity="0.65"/>`
    + cara(cfg.face) + chapeu(cfg.hat, c) + '</g>'

  const arte = cauda(cfg.tail, c.body, escuro, c.eyes, c.accent) + pes + corpo + cabeca
    + `<g${tCorpo}>${pescoco(cfg.neck)}</g>` + mao(cfg.hand, 60 + 26 * sx)

  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" class="mascote-svg m-${e}${animar ? ' m-anim' : ''}" style="--ms:${VELOCIDADE[cfg.speed] ?? 1}" aria-hidden="true">`
    + cenario(cfg.scene, opcoes.hora ?? 12) + `<g class="m-bob">${arte}</g>${efeitos(e)}</svg>`
}

function efeitos(e: Expressao): string {
  if (e === 'sleepy') return '<g class="m-zzz" fill="#94a3b8" font-family="IBM Plex Mono, monospace" font-weight="700"><text x="96" y="26" font-size="11">z</text><text x="104" y="16" font-size="8">z</text></g>'
  if (e === 'proud' || e === 'excited') return `<g class="m-spark">${brilho4(12, 22, 6)}${brilho4(108, 34, 5)}${brilho4(102, 92, 4)}</g>`
  if (e === 'thirsty') return '<path class="m-drop" d="M104 24 q6 9 0 13 q-6 -4 0 -13Z" fill="#60a5fa"/>'
  return ''
}

import { emFalta, necessidades, type ItemKit, type PlanoApagao } from './apagao'

// Produto sugerido para cada item do kit: o mais barato que cumpre o que o plano pede, nas lojas que a
// casa escolheu (Continente, Decathlon, Worten). Preços vistos nos sites a 2026-11-10: mudam sem aviso,
// por isso o link vai para a lista de compras, onde a app relê o preço todos os meses.
// `embalagem`: quanto traz uma embalagem, na unidade de `necessidades()` (garrafões, latas, gramas, pilhas…).

export type Recomendacao = { produto: string; loja: string; centimos: number; embalagem: number; link: string; nota?: string }

export const PRECOS_VISTOS_EM = '2026-11-10'

const C = 'https://www.continente.pt/produto/'
const D = 'https://www.decathlon.pt/p/'
const W = 'https://www.worten.pt/produtos/'

export const RECOMENDACOES: Record<string, Recomendacao> = {
  'k-agua': { produto: 'Água sem Gás Garrafão Caldas de Penacova 5 L', loja: 'Continente', centimos: 108, embalagem: 1, link: `${C}agua-sem-gas-garrafao-caldas-de-penacova-4028645.html` },
  'k-c-grao': { produto: 'Grão de Bico Cozido sem Glúten Continente 540 g', loja: 'Continente', centimos: 84, embalagem: 1, link: `${C}grao-de-bico-cozido-sem-gluten-continente-7466560.html` },
  'k-c-feijao': { produto: 'Feijão Frade Cozido Continente 540 g', loja: 'Continente', centimos: 84, embalagem: 1, link: `${C}feijao-frade-cozido-continente-6592536.html` },
  'k-c-atum': { produto: 'Atum Posta ao Natural Continente Equilíbrio 120 g', loja: 'Continente', centimos: 94, embalagem: 1, link: `${C}atum-posta-ao-natural-continente-equilibrio-7241155.html` },
  'k-c-salsichas': { produto: 'Salsichas Frankfurt em Lata 6 un sem Glúten Continente', loja: 'Continente', centimos: 79, embalagem: 1, link: `${C}salsichas-frankfurt-em-lata-6-un-sem-gluten-continente-2027104.html`, nota: 'confirma no rótulo que não tem leite' },
  'k-c-milho': { produto: 'Milho Doce em Lata sem Glúten Continente 300 g', loja: 'Continente', centimos: 104, embalagem: 1, link: `${C}milho-doce-em-lata-sem-gluten-continente-6445104.html` },
  'k-c-tostas': { produto: 'Tostas de Trigo Continente 225 g', loja: 'Continente', centimos: 99, embalagem: 225, link: `${C}tostas-de-trigo-continente-5128353.html`, nota: 'confirma no rótulo que não têm leite' },
  'k-c-bolachas': { produto: 'Bolachas Maria sem Lactose Vieira 150 g', loja: 'Continente', centimos: 189, embalagem: 150, link: `${C}bolachas-maria-sem-lactose-vieira-7938919.html` },
  'k-c-aveia': { produto: 'Flocos de Aveia Integral Grossos Continente Equilíbrio 400 g', loja: 'Continente', centimos: 79, embalagem: 400, link: `${C}flocos-de-aveia-integral-grossos-continente-equilibrio-8070073.html` },
  'k-c-leite': { produto: 'Leite UHT Meio Gordo sem Lactose Parmalat 1 L', loja: 'Continente', centimos: 114, embalagem: 1, link: `${C}leite-uht-meio-gordo-sem-lactose-parmalat-8198772.html` },
  'k-c-pessego': { produto: 'Pêssego em Calda Continente 840 g', loja: 'Continente', centimos: 199, embalagem: 1, link: `${C}pessego-em-calda-continente-7143700.html` },
  'k-c-ananas': { produto: 'Pedaços de Ananás em Sumo Natural Continente 565 g', loja: 'Continente', centimos: 149, embalagem: 1, link: `${C}pedacos-de-ananas-em-caldo-de-sumo-natural-continente-8470440.html` },
  'k-c-cafe': { produto: 'Café Solúvel Clássico Nescafé 100 g', loja: 'Continente', centimos: 399, embalagem: 1, link: `${C}cafe-soluvel-classico-nescafe-2004675.html` },
  'k-c-descartaveis': { produto: 'Conjunto 10 Pratos de Papel 23 cm Kasa', loja: 'Continente', centimos: 100, embalagem: 10, link: `${C}conjunto-10-pratos-refeicao-papel-branco-23cm-kasa-7835363.html`, nota: 'só os pratos; copos e talheres à parte' },
  'k-c-termo': { produto: 'Garrafa Térmica 1 L Note!', loja: 'Continente', centimos: 1199, embalagem: 1, link: `${C}garrafa-termica-1l-xadrez-neon-rosa-note-8743467.html` },
  'k-abre-latas': { produto: 'Abre-latas Aço Inoxidável Groove Kasa', loja: 'Continente', centimos: 200, embalagem: 1, link: `${C}abre-latas-aco-inoxidavel-cinza-e-preto-groove-kasa-2876892.html` },

  'k-lampiao': { produto: 'Lanterna de Campismo a Pilhas BL40 Quechua', loja: 'Decathlon', centimos: 595, embalagem: 1, link: `${D}lanterna-de-campismo-a-pilhas-bl40-40-lumens/326465/c11m8797565`, nota: 'confirma que pilhas usa' },
  'k-pilhas': { produto: 'Pilhas AA Boost, 20 unidades', loja: 'Continente', centimos: 399, embalagem: 20, link: `${C}pilhas-aa-boost-7825564.html` },
  'k-pilhas-aaa': { produto: 'Pilhas AAA Boost, 20 unidades', loja: 'Continente', centimos: 399, embalagem: 20, link: `${C}pilhas-aaa-boost-7825565.html` },
  'k-powerbank-forte': { produto: 'Powerbank GOODIS 20 000 mAh PD 20 W', loja: 'Worten', centimos: 2999, embalagem: 1, link: `${W}powerbank-pd20w-goodis-20000mah-a-a-c-preto-8212685` },
  'k-solar': { produto: 'Painel solar dobrável 30 W USB-C e USB-A KOL Outdoor', loja: 'Decathlon', centimos: 4900, embalagem: 1, link: `${D}mp/painel-solar-dobravel-campismo-30w-portatil-usb-c-e-usb-a-ntc-30w/60bc9cb4-3808-4734-9ac3-e843a4aaaa89/c1`, nota: 'vendido por um parceiro da Decathlon' },

  'k-socorros': { produto: 'Estojo de primeiros socorros 100, 41 itens', loja: 'Decathlon', centimos: 1295, embalagem: 1, link: `${D}estojo-de-primeiros-socorros-100-41-itens/324531/c354m8581562` },

  'k-h-papel': { produto: 'Papel Higiénico 2 Folhas Suave Continente, 12 rolos', loja: 'Continente', centimos: 259, embalagem: 12, link: `${C}papel-higienico-2-folhas-suave-continente-8540751.html` },
  'k-h-balde': { produto: 'Balde de Plástico 10 L Redxark', loja: 'Continente', centimos: 149, embalagem: 1, link: `${C}balde-de-plastico-10l-redxark-6563540.html` },
  'k-toalhitas': { produto: 'Toalhitas Cara e Mãos Continente, 20 un', loja: 'Continente', centimos: 59, embalagem: 1, link: `${C}toalhitas-cara-e-maos-continente-8903141.html` },
  'k-h-champo-seco': { produto: 'Champô Seco Viagem MyLabel 100 ml', loja: 'Continente', centimos: 159, embalagem: 1, link: `${C}champo-seco-viagem-mylabel-8650260.html` },
  'k-sacos-lixo': { produto: 'Sacos Lixo Fecho Fácil 30 L Continente, 20 un', loja: 'Continente', centimos: 139, embalagem: 1, link: `${C}sacos-lixo-fecho-facil-30-lt-continente-8532135.html` },

  'k-f-termicas': { produto: 'Manta de sobrevivência de uso único', loja: 'Decathlon', centimos: 295, embalagem: 1, link: `${D}manta-de-sobrevivencia-de-trekking-uso-unico/12837/c250c249m8572360` },
  'k-f-saco-cama': { produto: 'Saco-cama de Campismo 10 ºC Comfort Quechua', loja: 'Decathlon', centimos: 2495, embalagem: 1, link: `${D}saco-cama-de-campismo-10c-comfort-azul/354559/c328c193m8881983` },
  'k-f-maos': { produto: 'Escalfeta de mãos Quechua, 10 un', loja: 'Decathlon', centimos: 695, embalagem: 10, link: `${D}escalfeta-de-maos-x10/161196/c344m8827988` },

  'k-l-acendalhas': { produto: 'Acendalhas de Madeira e Parafina Continente, 32 un', loja: 'Continente', centimos: 115, embalagem: 1, link: `${C}acendalhas-de-madeira-e-parafina-continente-2625730.html` },

  'k-t-multi': { produto: 'Canivete Opinel n.º 7 Inox', loja: 'Decathlon', centimos: 995, embalagem: 1, link: `${D}canivete-dobravel-de-caca-ndeg-7-em-inox-8cm/X8661029/m8661029` },
  'k-t-extintor': { produto: 'Extintor Pó Químico JFO 1 kg', loja: 'Continente', centimos: 1999, embalagem: 1, link: `${C}extintor-po-quimico-jfo-2942704.html` },

  'k-gato-areia': { produto: 'Areia para Gato É Continente 5 kg', loja: 'Continente', centimos: 139, embalagem: 1, link: `${C}areia-para-gato-e-continente-2934856.html` },
  'k-documentos': { produto: 'Saco Tubo Estanque IPX6 5 L', loja: 'Decathlon', centimos: 795, embalagem: 1, link: `${D}saco-tubo-estanque-ipx6-5l-amarelo/349390/m9045189` },
}

export type Sugestao = Recomendacao & { embalagens: number; total: number }

/** Produto sugerido para um item, com quantas embalagens comprar para os dias do plano. */
export function sugestao(item: ItemKit, dias: number): Sugestao | null {
  const r = RECOMENDACOES[item.id]
  if (!r) return null
  const precisa = necessidades(dias)[item.id] ?? 1
  if (precisa <= 0) return null
  const embalagens = Math.ceil(precisa / r.embalagem)
  return { ...r, embalagens, total: embalagens * r.centimos }
}

export type Orcamento = { total: number; porLoja: { loja: string; total: number; itens: number }[]; semSugestao: number }

/** Quanto custa, mais ou menos, o que falta comprar, e onde. */
export function orcamentoEmFalta(p: PlanoApagao, dias: number): Orcamento {
  const porLoja = new Map<string, { total: number; itens: number }>()
  let semSugestao = 0
  for (const x of emFalta(p)) {
    const s = sugestao(x, dias)
    if (!s) {
      semSugestao++
      continue
    }
    const l = porLoja.get(s.loja) ?? { total: 0, itens: 0 }
    porLoja.set(s.loja, { total: l.total + s.total, itens: l.itens + 1 })
  }
  const lojas = [...porLoja.entries()].map(([loja, v]) => ({ loja, ...v })).sort((a, b) => b.total - a.total)
  return { total: lojas.reduce((t, l) => t + l.total, 0), porLoja: lojas, semSugestao }
}

export function euros(centimos: number): string {
  return `${(centimos / 100).toFixed(2).replace('.', ',')} €`
}

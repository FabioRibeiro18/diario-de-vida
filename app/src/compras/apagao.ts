import { juntarCampos, juntarPorChave } from './juntar'
import type { Lista, Novo } from './lista'

// Plano Apagão: o kit de emergência da casa, a ementa, as contas, o que fazer em cada fase e a revisão.
// Fica dentro da lista da Casa, por isso é partilhado com quem está na casa.

export const GRUPOS_KIT = [
  { id: 'comida', nome: 'Comida e bebida' },
  { id: 'energia', nome: 'Luz e energia' },
  { id: 'saude', nome: 'Saúde' },
  { id: 'higiene', nome: 'Higiene e casa de banho' },
  { id: 'frio', nome: 'Frio e conforto' },
  { id: 'lareira', nome: 'Lareira' },
  { id: 'ferramentas', nome: 'Ferramentas e segurança' },
  { id: 'gato', nome: 'Gato' },
  { id: 'outros', nome: 'Outros' },
] as const
export type GrupoKit = (typeof GRUPOS_KIT)[number]['id']

/**
 * `paraLista`: quantidade curta que segue para a lista de compras (máximo 14 caracteres).
 * `preparar`: não se compra, prepara-se (por exemplo, a lista da medicação em papel).
 */
export type ItemKit = { id: string; nome: string; qtd: string; tem: boolean; validade?: string; grupo?: GrupoKit; paraLista?: string; preparar?: boolean }
/** `retirados`: itens sugeridos que a casa tirou do kit e que não devem voltar. */
export type PlanoApagao = { kit: ItemKit[]; revistoEm?: string; mesesRevisao?: number; retirados?: string[] }

export const MESES_REVISAO = 6
export const DIAS_AVISO_VALIDADE = 30

// Pensado para esta casa (respostas de 2026-11-08): 2 adultos e um gato, apartamento sem elevador,
// placa elétrica, água da rede sem bomba, frigorífico combinado, carro, medicação diária, intolerância
// à lactose, 5 dias de reserva. As quantidades saem de EMENTA_APAGAO e CONTAS_APAGAO.
export const DIAS_RESERVA = 5

// Ids fixos começados por "k-": se os dois computadores começarem o plano ao mesmo tempo, os itens
// juntam-se em vez de duplicar, e uma versão nova da app atualiza-os sem perder o que já foi marcado.
export const KIT_SUGERIDO: ItemKit[] = [
  { id: 'k-agua', grupo: 'comida', nome: 'Água engarrafada', qtd: '30 L, ou seja 6 garrafões de 5 L: para beber e comer, e a do gato', paraLista: '6 garrafões', tem: true },
  { id: 'k-c-grao', grupo: 'comida', nome: 'Grão cozido em frasco (cerca de 540 g)', qtd: '5 frascos: 1 por dia', paraLista: '5 frascos', tem: false },
  { id: 'k-c-feijao', grupo: 'comida', nome: 'Feijão cozido em frasco (cerca de 540 g)', qtd: '5 frascos: 1 por dia', paraLista: '5 frascos', tem: false },
  { id: 'k-c-atum', grupo: 'comida', nome: 'Atum em lata (cerca de 120 g)', qtd: '10 latas: 2 por dia', paraLista: '10 latas', tem: false },
  { id: 'k-c-salsichas', grupo: 'comida', nome: 'Salsichas em lata, sem lactose', qtd: '5 latas: 1 por dia (confirma o rótulo)', paraLista: '5 latas', tem: false },
  { id: 'k-c-milho', grupo: 'comida', nome: 'Milho em lata pequena', qtd: '5 latas: 1 por dia', paraLista: '5 latas', tem: false },
  { id: 'k-c-tostas', grupo: 'comida', nome: 'Tostas', qtd: '1,25 kg: 200 g por dia para os dois, com margem (por exemplo 5 pacotes de 250 g)', paraLista: '1,25 kg', tem: false },
  { id: 'k-c-bolachas', grupo: 'comida', nome: 'Bolachas sem lactose', qtd: '1 kg: 150 g por dia para os dois, com margem (por exemplo 5 pacotes de 200 g)', paraLista: '1 kg', tem: false },
  { id: 'k-c-aveia', grupo: 'comida', nome: 'Flocos de aveia', qtd: '500 g: 50 g por dia para o pequeno-almoço dela, com margem', paraLista: '500 g', tem: false },
  { id: 'k-c-leite', grupo: 'comida', nome: 'Leite UHT sem lactose', qtd: '5 pacotes de 1 L: 1 por dia, porque aberto e sem frio não aguenta para o dia seguinte', paraLista: '5 L', tem: false },
  { id: 'k-c-pessego', grupo: 'comida', nome: 'Pêssego em calda', qtd: '2 latas: sobremesa dos dias 1 e 4', paraLista: '2 latas', tem: false },
  { id: 'k-c-ananas', grupo: 'comida', nome: 'Ananás em lata', qtd: '3 latas: sobremesa dos dias 2, 3 e 5', paraLista: '3 latas', tem: false },
  { id: 'k-c-cafe', grupo: 'comida', nome: 'Café solúvel', qtd: '1 frasco de 100 g: dissolve em água fria', paraLista: '1 frasco', tem: false },
  { id: 'k-c-descartaveis', grupo: 'comida', nome: 'Pratos, copos e talheres descartáveis', qtd: 'Para 5 dias: sem loiça para lavar à luz da lanterna', paraLista: '1 conjunto', tem: false },
  { id: 'k-c-termo', grupo: 'comida', nome: 'Garrafa térmica de 1 L', qtd: 'Enchida com água quente quando houver aviso de tempestade: dá café e chá quentes', paraLista: '1', tem: false },
  { id: 'k-c-acumuladores', grupo: 'comida', nome: 'Acumuladores de frio', qtd: '4, sempre no congelador: no apagão passam para o frigorífico', paraLista: '4', tem: false },
  { id: 'k-abre-latas', grupo: 'comida', nome: 'Abre-latas manual', qtd: '1, mesmo que as latas tenham abertura fácil', paraLista: '1', tem: false },

  { id: 'k-lanternas', grupo: 'energia', nome: 'Lanternas', qtd: '2 frontais e 1 de mão', tem: true },
  { id: 'k-lampiao', grupo: 'energia', nome: 'Lanterna de mesa LED a pilhas AA', qtd: '2, sala e quarto. A pilhas e não por USB, para a powerbank ficar para os telemóveis', paraLista: '2', tem: false },
  { id: 'k-presenca', grupo: 'energia', nome: 'Luzes de presença LED com sensor, a pilhas AAA', qtd: '3, casa de banho, corredor e cozinha: só acendem quando passas', paraLista: '3', tem: false },
  { id: 'k-velas-led', grupo: 'energia', nome: 'Velas LED', qtd: '4, luz suave na mesa: a pilha de botão dura cerca de 100 horas', paraLista: '4', tem: false },
  { id: 'k-pilhas', grupo: 'energia', nome: 'Pilhas alcalinas AA', qtd: '20: 12 para as lanternas de mesa, 4 para o rádio e 4 de margem (confirma as medidas)', paraLista: '20', tem: false },
  { id: 'k-pilhas-aaa', grupo: 'energia', nome: 'Pilhas alcalinas AAA', qtd: '16: 6 para as frontais, 9 para as luzes de presença e 1 de margem', paraLista: '16', tem: false },
  { id: 'k-radio', grupo: 'energia', nome: 'Rádio a pilhas', qtd: '1: confirma que pilhas usa', tem: true },
  { id: 'k-powerbank', grupo: 'energia', nome: 'Powerbanks atuais', qtd: 'Fracas: só para emergência', tem: true },
  { id: 'k-powerbank-forte', grupo: 'energia', nome: 'Powerbank de 20 000 mAh', qtd: '1: dá cerca de 3 cargas completas de telemóvel', paraLista: '1', tem: false },
  { id: 'k-solar', grupo: 'energia', nome: 'Painel solar dobrável USB de 20 a 30 W', qtd: '1: num dia de sol de novembro, cerca de meia carga da powerbank', paraLista: '1', tem: false },
  { id: 'k-carro-usb', grupo: 'energia', nome: 'Carregador USB para o carro', qtd: '1 (confirma se já tens): para os dias sem sol', paraLista: '1', tem: false },
  { id: 'k-isqueiro', grupo: 'energia', nome: 'Isqueiro ou fósforos', qtd: '1', paraLista: '1', tem: false },

  { id: 'k-medicamentos', grupo: 'saude', nome: 'Medicação diária de reserva', qtd: '7 dias além da caixa em uso: gasta sempre a mais antiga primeiro', tem: false },
  { id: 'k-medicacao-lista', grupo: 'saude', nome: 'Lista da medicação em papel', qtd: 'Nome, dose e hora: fica no saco dos documentos', preparar: true, tem: false },
  { id: 'k-socorros', grupo: 'saude', nome: 'Kit de primeiros socorros', qtd: '1: pensos, compressas, desinfetante, paracetamol e termómetro', paraLista: '1', tem: false },

  { id: 'k-h-papel', grupo: 'higiene', nome: 'Papel higiénico de reserva', qtd: '12 rolos: 5 chegam para 5 dias, o resto é margem', paraLista: '12 rolos', tem: false },
  { id: 'k-h-balde', grupo: 'higiene', nome: 'Balde de 10 L', qtd: '1: para o autoclismo com a água da banheira, se a rede falhar', paraLista: '1', tem: false },
  { id: 'k-h-gel', grupo: 'higiene', nome: 'Gel desinfetante para as mãos', qtd: '2 frascos: antes de comer, sem água quente', paraLista: '2', tem: false },
  { id: 'k-toalhitas', grupo: 'higiene', nome: 'Toalhitas húmidas', qtd: '2 pacotes: 1 a cada 2 ou 3 dias', paraLista: '2 pacotes', tem: false },
  { id: 'k-h-champo-seco', grupo: 'higiene', nome: 'Champô seco', qtd: '1: o esquentador elétrico para sem luz', paraLista: '1', tem: false },
  { id: 'k-h-pensos', grupo: 'higiene', nome: 'Pensos higiénicos ou tampões', qtd: '1 pacote de reserva', paraLista: '1 pacote', tem: false },
  { id: 'k-h-dentes', grupo: 'higiene', nome: 'Escova e pasta de dentes de viagem', qtd: '2 conjuntos: ficam no kit', paraLista: '2', tem: false },
  { id: 'k-sacos-lixo', grupo: 'higiene', nome: 'Sacos do lixo', qtd: '1 rolo: as latas passadas por água e o saco bem fechado', paraLista: '1 rolo', tem: false },

  { id: 'k-mantas', grupo: 'frio', nome: 'Mantas à mão', qtd: '1 por pessoa', tem: false },
  { id: 'k-f-termicas', grupo: 'frio', nome: 'Mantas térmicas de alumínio', qtd: '2: por cima da manta, guardam o calor', paraLista: '2', tem: false },
  { id: 'k-f-saco-cama', grupo: 'frio', nome: 'Sacos-cama', qtd: '2 (confirma se já tens): conforto entre 5 e 10 °C chega para dentro de casa', paraLista: '2', tem: false },
  { id: 'k-f-maos', grupo: 'frio', nome: 'Aquecedores de mãos descartáveis', qtd: '10: 1 por pessoa por noite', paraLista: '10', tem: false },

  { id: 'k-l-inspecao', grupo: 'lareira', nome: 'Limpeza e inspeção da chaminé', qtd: 'Por um limpa-chaminés, antes do primeiro uso. Perguntem ao condomínio se a chaminé é partilhada', preparar: true, tem: false },
  { id: 'k-l-teste', grupo: 'lareira', nome: 'Testar a lareira com um fogo pequeno', qtd: 'Num dia normal, depois da limpeza: o fumo tem de subir pela chaminé, sem entrar na sala', preparar: true, tem: false },
  { id: 'k-l-co', grupo: 'lareira', nome: 'Detetor de monóxido de carbono a pilhas', qtd: '1, na sala: indispensável com a lareira acesa', paraLista: '1', tem: false },
  { id: 'k-l-lenha', grupo: 'lareira', nome: 'Lenha seca', qtd: '60 kg (por exemplo 3 sacos de 20 kg), guardada num sítio seco', paraLista: '60 kg', tem: false },
  { id: 'k-l-acendalhas', grupo: 'lareira', nome: 'Acendalhas', qtd: '1 caixa', paraLista: '1 caixa', tem: false },
  { id: 'k-l-fosforos', grupo: 'lareira', nome: 'Fósforos longos de lareira', qtd: '1 caixa', paraLista: '1 caixa', tem: false },
  { id: 'k-l-guarda', grupo: 'lareira', nome: 'Guarda-fogo (rede de proteção)', qtd: '1: segura as faúlhas e afasta o gato', paraLista: '1', tem: false },
  { id: 'k-l-ferros', grupo: 'lareira', nome: 'Atiçador e pá', qtd: '1 conjunto (confirma se já tens)', paraLista: '1', tem: false },
  { id: 'k-l-luvas', grupo: 'lareira', nome: 'Luvas resistentes ao calor', qtd: '1 par', paraLista: '1 par', tem: false },
  { id: 'k-l-grelha', grupo: 'lareira', nome: 'Grelha ou tripé de lareira', qtd: '1: para pôr o tacho e a chaleira sobre as brasas', paraLista: '1', tem: false },
  { id: 'k-l-chaleira', grupo: 'lareira', nome: 'Chaleira e tacho de ferro', qtd: '1 de cada: água quente e jantar aquecido', paraLista: '2', tem: false },
  { id: 'k-l-cinzas', grupo: 'lareira', nome: 'Balde de metal com tampa para as cinzas', qtd: '1: as cinzas ficam quentes durante dias; guardá-lo na varanda', paraLista: '1', tem: false },

  { id: 'k-t-fita', grupo: 'ferramentas', nome: 'Fita-cola larga', qtd: '1 rolo', paraLista: '1', tem: false },
  { id: 'k-t-multi', grupo: 'ferramentas', nome: 'Canivete multiusos', qtd: '1', paraLista: '1', tem: false },
  { id: 'k-t-extintor', grupo: 'ferramentas', nome: 'Extintor de 1 kg ou manta ignífuga', qtd: '1, perto da cozinha', paraLista: '1', tem: false },
  { id: 'k-t-detetor', grupo: 'ferramentas', nome: 'Detetor de fumo a pilhas', qtd: '1, no corredor', paraLista: '1', tem: false },

  { id: 'k-gato-racao', grupo: 'gato', nome: 'Ração extra do gato', qtd: '300 g além da do dia a dia: cerca de 60 g por dia para um gato de 4 a 5 kg (confirma no saco)', tem: true },
  { id: 'k-gato-areia', grupo: 'gato', nome: 'Areia do gato de reserva', qtd: '1 saco (confirma se já tens)', paraLista: '1 saco', tem: false },
  { id: 'k-gato-transportadora', grupo: 'gato', nome: 'Transportadora do gato', qtd: '1 (confirma se já tens): se tiverem de sair de casa', paraLista: '1', tem: false },

  { id: 'k-dinheiro', grupo: 'outros', nome: 'Dinheiro em notas e moedas', qtd: '200 € em notas de 5, 10 e 20 e algumas moedas', tem: true },
  { id: 'k-documentos', grupo: 'outros', nome: 'Saco à prova de água para documentos', qtd: '1', paraLista: '1', tem: false },
  { id: 'k-documentos-copias', grupo: 'outros', nome: 'Cópias dos documentos em papel', qtd: 'Cartões de cidadão, seguros e contactos importantes: ficam no saco', preparar: true, tem: false },
  { id: 'k-jogos', grupo: 'outros', nome: 'Baralho de cartas ou jogo de tabuleiro', qtd: '1: para passar o tempo sem ecrãs', paraLista: '1', tem: false },
]

// ── Ementa: 2 pessoas, sem fogão e sem frio ──
// Por dia, para os dois: 1 frasco de grão, 1 de feijão, 2 latas de atum, 1 de salsichas, 1 de milho,
// 200 g de tostas, 150 g de bolachas, 50 g de aveia, 1 L de leite e 1 lata de fruta.
// Por pessoa: cerca de 2000 kcal e 70 g de proteína.

export type RefeicaoApagao = { momento: string; texto: string }

const PEQUENO_ALMOCO = 'Ela: 50 g de aveia com 250 ml de leite. Ele: 250 ml de leite com 50 g de bolachas. Café solúvel em água fria.'
const LANCHE = 'Cada um: 50 g de bolachas e 250 ml de leite.'
const DIA_A = { almoco: 'Salada de grão (1 frasco) com 2 latas de atum e 1 lata de milho, com 100 g de tostas.', jantar: 'Feijão (1 frasco) com 1 lata de salsichas, com 100 g de tostas.' }
const DIA_B = { almoco: 'Salada de feijão (1 frasco) com 2 latas de atum e 1 lata de milho, com 100 g de tostas.', jantar: 'Grão (1 frasco) com 1 lata de salsichas, com 100 g de tostas.' }

function dia(base: { almoco: string; jantar: string }, fruta: string): RefeicaoApagao[] {
  return [
    { momento: 'Pequeno-almoço', texto: PEQUENO_ALMOCO },
    { momento: 'Almoço', texto: base.almoco },
    { momento: 'Lanche', texto: LANCHE },
    { momento: 'Jantar', texto: `${base.jantar} Sobremesa: ${fruta} (1 lata para os dois).` },
  ]
}

export const EMENTA_APAGAO: { dia: number; refeicoes: RefeicaoApagao[] }[] = [
  { dia: 1, refeicoes: dia(DIA_A, 'pêssego') },
  { dia: 2, refeicoes: dia(DIA_B, 'ananás') },
  { dia: 3, refeicoes: dia(DIA_A, 'ananás') },
  { dia: 4, refeicoes: dia(DIA_B, 'pêssego') },
  { dia: 5, refeicoes: dia(DIA_A, 'ananás') },
]

export const NOTA_LAREIRA = 'Com a lareira acesa (só depois de a chaminé estar inspecionada e testada): ao jantar, o feijão ou o grão com as salsichas aquecem no tacho de ferro sobre as brasas, e a chaleira dá água quente para o café e para lavar. Sem lareira, come-se tudo frio.'

export const NOTA_EMENTA = 'No primeiro dia comam primeiro o que está no frigorífico (aguenta cerca de 4 horas fechado) e depois o do congelador (cerca de 24 horas). O kit fica para quando isso acabar, e assim dura mais de 5 dias. Lata aberta come-se no próprio dia.'

// ── As contas por trás das quantidades ──

export const CONTAS_APAGAO: { titulo: string; texto: string }[] = [
  { titulo: 'Comida', texto: 'A ementa dá cerca de 2000 kcal e 70 g de proteína por pessoa por dia, o que chega para dias parados em casa. Tostas e bolachas têm margem, se tiverem mais fome. Tudo sem lactose e sem precisar de fogão nem de frio.' },
  { titulo: 'Água', texto: '2,5 L por pessoa por dia para beber e comer, × 2 pessoas × 5 dias = 25 L. Mais cerca de 250 ml por dia para o gato. Com margem: 30 L, ou seja 6 garrafões de 5 L. A água para o autoclismo e para lavar vem da banheira cheia no início (cada descarga gasta 6 a 9 L).' },
  { titulo: 'Telemóveis', texto: 'Em modo de poupança, cada telemóvel gasta cerca de meia carga por dia: os dois, em 5 dias, cerca de 5 cargas. A powerbank de 20 000 mAh dá cerca de 3 (perde-se cerca de um terço na passagem). O resto vem do painel solar, que dá meia carga da powerbank num dia de sol, ou do carro.' },
  { titulo: 'Luz e pilhas', texto: 'Em novembro está escuro das 18h às 7h30. Com 5 horas de luz por noite, as 2 lanternas de mesa somam 50 horas em 5 noites. Cada uma gasta um jogo de 3 pilhas AA a cada 25 horas, mais ou menos: 4 jogos, 12 pilhas AA. O rádio, umas 4 horas por dia, precisa de um jogo extra. As frontais e as luzes com sensor gastam pouco: um jogo de reserva para cada. Pilhas alcalinas guardadas duram cerca de 10 anos.' },
  { titulo: 'Gato', texto: 'Um gato de 4 a 5 kg come cerca de 60 g de ração seca por dia: 300 g de reserva para 5 dias. Bebe cerca de 250 ml de água por dia, já contada nos garrafões.' },
  { titulo: 'Dinheiro', texto: 'Sem luz, o multibanco e os terminais de pagamento não funcionam. 200 € chegam para farmácia, combustível ou um táxi. Em notas pequenas, porque ninguém vai ter troco.' },
  { titulo: 'Frio', texto: 'Sem aquecimento, a casa arrefece um pouco cada dia. Numa só divisão, com portas e estores fechados, o calor dos dois e do gato ajuda. À noite, o saco-cama com a manta térmica por cima.' },
  { titulo: 'Lareira e lenha', texto: 'Uma lareira aberta aquece sobretudo a sala: passem lá o fim do dia, com as portas fechadas. Gasta cerca de 3 kg de lenha por hora. Acesa 4 horas por noite durante 5 noites: 60 kg. Lenha seca (abaixo de 20 % de humidade) aquece mais e faz menos fumo; lenha verde suja a chaminé. A lareira não fica acesa enquanto dormem.' },
]

// ── O que fazer, por fases ──

export const FASES_APAGAO: { fase: string; passos: { titulo: string; detalhe: string }[] }[] = [
  {
    fase: 'Já, para estarem preparados',
    passos: [
      { titulo: 'Comprem o que falta', detalhe: 'Usa «Falta comprar» para pôr tudo na lista de compras. Quando estiver em casa, marca-o no kit.' },
      { titulo: 'Guardem o kit num só armário', detalhe: 'Comida com a validade mais curta à frente. Ao rever, o que está a acabar passa para a despensa e repõe-se.' },
      { titulo: 'Uma frontal em cada mesa de cabeceira', detalhe: 'É o que vão procurar às escuras.' },
      { titulo: 'Acumuladores sempre no congelador e depósito do carro acima de metade', detalhe: 'Num apagão grande, as bombas de gasolina também param.' },
      { titulo: 'Ponham a lareira a funcionar antes de precisarem dela', detalhe: 'Nunca foi usada: limpeza e inspeção por um limpa-chaminés, detetor de monóxido de carbono na sala e um teste com um fogo pequeno. Até lá, não contem com ela.' },
      { titulo: 'Combinem o que fazer se estiverem separados', detalhe: 'Sem rede, não contem com o telemóvel. Cada um vem para casa, a pé se for preciso, e quem chega primeiro espera.' },
    ],
  },
  {
    fase: 'Na primeira hora',
    passos: [
      { titulo: 'Confirma se é só em casa', detalhe: 'Vê o quadro elétrico e se os vizinhos e a rua também estão sem luz.' },
      { titulo: 'Liga o rádio a pilhas', detalhe: 'É por aí que chegam as indicações oficiais (Antena 1 e Proteção Civil).' },
      { titulo: 'Enche a banheira e o balde', detalhe: 'Hoje a água corre sem luz, mas num apagão longo a rede pode falhar. Serve para o autoclismo e para lavar.' },
      { titulo: 'Desliga os aparelhos da tomada', detalhe: 'Evita estragos quando a luz voltar. Deixa uma luz ligada para saberes quando volta.' },
      { titulo: 'Poupa os telemóveis', detalhe: 'Modo de poupança num, o outro desligado; trocam a meio do dia. Liga o 112 só em emergência.' },
      { titulo: 'Não abras o frigorífico nem o congelador', detalhe: 'Cada vez que abres, perde frio. Passa os acumuladores do congelador para o frigorífico de uma só vez.' },
    ],
  },
  {
    fase: 'No primeiro dia',
    passos: [
      { titulo: 'Come primeiro o que se estraga', detalhe: 'Primeiro o frigorífico, depois o congelador. O kit fica para depois.' },
      { titulo: 'Toma a medicação à hora de sempre', detalhe: 'Usa a reserva se a farmácia estiver fechada: sem luz, as farmácias podem não conseguir vender.' },
      { titulo: 'Luz em casa e nas escadas', detalhe: 'Lanternas de mesa na sala e no quarto, luzes de presença na casa de banho, no corredor e na cozinha. Nas escadas, a frontal deixa as mãos livres para o corrimão. Velas LED em vez de velas.' },
      { titulo: 'Guarda o calor', detalhe: 'Fechem portas e estores e fiquem numa só divisão: a sala, se a lareira estiver pronta. Camadas de roupa, gorro e meias.' },
      { titulo: 'Acende a lareira ao fim da tarde', detalhe: 'Abre o registo da chaminé antes de acender e deixa uma janela com uma frincha aberta. Guarda-fogo sempre posto, com o gato longe. Apaga-a antes de irem dormir.' },
    ],
  },
  {
    fase: 'Nos dias seguintes',
    passos: [
      { titulo: 'Segue a ementa do kit', detalhe: 'Lata aberta come-se no próprio dia. Latas vazias passadas por água e o saco do lixo bem fechado.' },
      { titulo: 'Carrega com o sol, e o carro como recurso', detalhe: 'Painel solar numa janela virada a sul, ou na varanda, das 10h às 16h; a powerbank carrega os telemóveis à noite. Sem sol, o carro, ao ar livre e nunca com o motor ligado numa garagem fechada.' },
      { titulo: 'Ouve o rádio às horas certas', detalhe: 'Os noticiários são de hora a hora: não é preciso tê-lo sempre ligado.' },
      { titulo: 'Nada de fogareiros ou grelhadores dentro de casa', detalhe: 'Libertam monóxido de carbono, que não se vê nem se cheira. Para cozinhar, só a lareira, que tem chaminé.' },
      { titulo: 'Lareira com cuidado', detalhe: 'Se o detetor de monóxido de carbono apitar, ou se tiverem dor de cabeça, tonturas ou náuseas: apaguem, abram as janelas e saiam da sala. O registo da chaminé só se fecha com as cinzas totalmente frias. Cinzas no balde de metal com tampa, na varanda.' },
      { titulo: 'Cuida do gato', detalhe: 'Água fresca à mão, a ração de sempre e um sítio calmo.' },
      { titulo: 'Vê como estão os vizinhos', detalhe: 'Sobretudo pessoas idosas ou que vivem sozinhas. Sem elevador, quem vive mais acima pode precisar de ajuda com a água.' },
    ],
  },
  {
    fase: 'Quando a luz voltar',
    passos: [
      { titulo: 'Liga os aparelhos aos poucos', detalhe: 'Primeiro o frigorífico, depois o resto.' },
      { titulo: 'Vê a comida do congelador', detalhe: 'O que descongelou come-se nesse dia ou deita-se fora: não se volta a congelar.' },
      { titulo: 'Repõe o kit', detalhe: 'Desmarca no kit o que se gastou e põe-no na lista com «Falta comprar». Carrega as powerbanks e volta a congelar os acumuladores.' },
    ],
  },
]

// ── O plano guardado ──

const SUGERIDOS = new Set(KIT_SUGERIDO.map((x) => x.id))
const ehSugerido = (id: string) => id.startsWith('k-')

/**
 * Plano com o kit sugerido desta versão da app: os textos e as quantidades vêm sempre daqui,
 * o que a casa marcou (tem, validade) vem do guardado. Sugestões antigas que já não existem saem;
 * as que a casa retirou não voltam; os itens próprios ficam no fim.
 */
export function planoDe(lista: Lista): PlanoApagao {
  const guardado = lista.apagao
  if (!guardado) return { kit: KIT_SUGERIDO }
  const retirados = new Set(guardado.retirados ?? [])
  const porId = new Map(guardado.kit.map((x) => [x.id, x]))
  const sugeridos = KIT_SUGERIDO.filter((s) => !retirados.has(s.id)).map((s) => {
    const g = porId.get(s.id)
    return g ? { ...s, tem: g.tem, ...(g.validade ? { validade: g.validade } : {}) } : s
  })
  const proprios = guardado.kit.filter((x) => !ehSugerido(x.id))
  return { ...guardado, kit: [...sugeridos, ...proprios] }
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
  return comPlano(lista, (p) => ({
    ...p,
    kit: p.kit.filter((x) => x.id !== id),
    ...(SUGERIDOS.has(id) ? { retirados: [...new Set([...(p.retirados ?? []), id])] } : {}),
  }))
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

/** O que falta comprar (sem o que só se prepara). */
export function emFalta(p: PlanoApagao): ItemKit[] {
  return p.kit.filter((x) => !x.tem && !x.preparar)
}

export function porPreparar(p: PlanoApagao): ItemKit[] {
  return p.kit.filter((x) => !x.tem && x.preparar)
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
  const { kit, revistoEm, mesesRevisao, retirados } = v as Partial<PlanoApagao>
  if (!Array.isArray(kit)) return undefined
  const fora = Array.isArray(retirados) ? retirados.filter((x) => typeof x === 'string') : []
  return {
    kit: kit.filter((x) => x && typeof x.id === 'string' && typeof x.nome === 'string').map((x) => ({
      id: x.id,
      nome: x.nome,
      qtd: typeof x.qtd === 'string' ? x.qtd : '',
      tem: x.tem === true,
      ...(typeof x.validade === 'string' && DATA.test(x.validade) ? { validade: x.validade } : {}),
      ...(GRUPOS_KIT.some((g) => g.id === x.grupo) ? { grupo: x.grupo } : {}),
      ...(typeof x.paraLista === 'string' && x.paraLista ? { paraLista: x.paraLista.slice(0, 14) } : {}),
      ...(x.preparar === true ? { preparar: true } : {}),
    })),
    ...(typeof revistoEm === 'string' && DATA.test(revistoEm) ? { revistoEm } : {}),
    ...(Number(mesesRevisao) >= 1 ? { mesesRevisao: Number(mesesRevisao) } : {}),
    ...(fora.length ? { retirados: fora } : {}),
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
  // o que um dos dois tirou do kit não volta
  const retirados = [...new Set([...(local.retirados ?? []), ...(remota.retirados ?? [])])]
  return {
    kit: retirados.length ? kit.filter((x) => !retirados.includes(x.id)) : kit,
    ...(revistoEm ? { revistoEm } : {}),
    ...(resto.mesesRevisao ? { mesesRevisao: resto.mesesRevisao } : {}),
    ...(retirados.length ? { retirados } : {}),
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

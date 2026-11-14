#!/usr/bin/env node
// Servidor MCP do Diário de Vida: expõe os registos da tua conta (Supabase, com RLS)
// ao Hermes e, através dele, ao Claude. Entra com o teu email/palavra-passe.
//
// Variáveis de ambiente:
//   DIARIO_EMAIL, DIARIO_PASSWORD   (obrigatórias)
//   DIARIO_READONLY=1               (opcional: desativa as ferramentas de escrita)
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';

const SUPABASE_URL = 'https://nocafjkyiaigxttwdkei.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JemTyDpY6iPhrpSAemaQDg_ws94_aBm'; // chave pública da app
const READONLY = process.env.DIARIO_READONLY === '1';

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: true },
});

let userId = null;
async function login() {
  if (userId) return userId;
  const email = process.env.DIARIO_EMAIL;
  const password = process.env.DIARIO_PASSWORD;
  if (!email || !password) throw new Error('Define DIARIO_EMAIL e DIARIO_PASSWORD.');
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error('Login falhou: ' + error.message);
  userId = data.user.id;
  return userId;
}

const ok = (obj) => ({ content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }] });
const fail = (e) => ({ isError: true, content: [{ type: 'text', text: String(e.message || e) }] });
const wrap = (fn) => async (args) => { try { await login(); return ok(await fn(args)); } catch (e) { return fail(e); } };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'formato AAAA-MM-DD');

const server = new McpServer({ name: 'diario-de-vida', version: '1.0.0' });

server.registerTool('listar_registos', {
  description: 'Lista os registos diários (sono, refeições, água, exercício, trabalho, diário) entre duas datas.',
  inputSchema: { de: date.optional(), ate: date.optional(), limite: z.number().int().min(1).max(366).default(31) },
}, wrap(async ({ de, ate, limite }) => {
  let q = sb.from('diario_registos').select('data, dados').order('data', { ascending: false }).limit(limite);
  if (de) q = q.gte('data', de);
  if (ate) q = q.lte('data', ate);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}));

server.registerTool('ler_registo', {
  description: 'Lê o registo completo de um dia.',
  inputSchema: { data: date },
}, wrap(async ({ data: dia }) => {
  const { data, error } = await sb.from('diario_registos').select('data, dados').eq('data', dia).maybeSingle();
  if (error) throw error;
  return data || { data: dia, dados: null };
}));

server.registerTool('listar_humor', {
  description: 'Lista os check-ins de humor mais recentes.',
  inputSchema: { limite: z.number().int().min(1).max(200).default(30) },
}, wrap(async ({ limite }) => {
  const { data, error } = await sb.from('mood_checkins').select('id, mood, trigger, note, created_at')
    .order('created_at', { ascending: false }).limit(limite);
  if (error) throw error;
  return data;
}));

server.registerTool('ler_despensa', {
  description: 'Lê a despensa da casa (produto, quantidade, unidade, mínimo). Usa a lista partilhada da casa se existir; senão a lista da própria conta. Só leitura.',
  inputSchema: { procurar: z.string().optional().describe('Filtra por parte do nome do produto, sem distinguir maiúsculas.') },
}, wrap(async ({ procurar }) => {
  const uid = await login();
  let lista = null, origem = 'conta';
  const casa = await sb.rpc('ler_casa');
  if (!casa.error && casa.data?.[0]?.dados) { lista = casa.data[0].dados; origem = 'casa partilhada'; }
  if (!lista) {
    const { data, error } = await sb.from('diario_perfil').select('config').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    lista = data?.config?.shopping ?? null;
  }
  const n = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let itens = (lista?.despensa ?? []).map((x) => ({
    nome: x.name, quantidade: x.qtd ?? null, unidade: x.unidade ?? null, minimo: x.minimo ?? null, tem: x.tem ?? null, categoria: x.cat ?? null,
  }));
  if (procurar) itens = itens.filter((x) => n(x.nome).includes(n(procurar)));
  return { origem, total: itens.length, itens };
}));

// ── Leitura alargada (só leitura; nada de segredos) ─────────────────────────────
const SEGREDO = /key|token|secret|password|senha|apikey|authorization|cookie|sheets_url|webhook/i;
const limpar = (v) => {
  if (Array.isArray(v)) return v.map(limpar);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SEGREDO.test(k) ? '«oculto»' : limpar(x)]));
  }
  return v;
};
const secao = (obj, nome) => (nome ? { [nome]: obj?.[nome] ?? null } : obj);
const SECOES = 'Sem «secao» devolve só os nomes das secoes e o tamanho de cada uma; com «secao» devolve essa parte.';
// Secoes pequenas vem completas (ex.: «evitar», «lojas»); as grandes so resumidas, com a forma de as abrir.
const resumo = (obj, limite = 1500) => Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => {
  if (JSON.stringify(v ?? null).length <= limite) return [k, v];
  const tam = Array.isArray(v) ? `${v.length} itens` : `${Object.keys(v || {}).length} chaves`;
  return [k, `«${tam}, grande: pede esta secao com secao="${k}"»`];
}));

server.registerTool('ler_casa', {
  description: 'Lê a casa partilhada (lista de compras por mes, despensa, ementa, receitas, lojas, apagao, prendas, produtos a evitar). ' + SECOES,
  inputSchema: { secao: z.string().optional().describe('despensa | months | ementa | receitas | lojas | apagao | evitar | prendas | produtos') },
}, wrap(async ({ secao: s }) => {
  const uid = await login();
  let lista = null, origem = 'conta';
  const casa = await sb.rpc('ler_casa');
  if (!casa.error && casa.data?.[0]?.dados) { lista = casa.data[0].dados; origem = 'casa partilhada'; }
  if (!lista) {
    const { data, error } = await sb.from('diario_perfil').select('config').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    lista = data?.config?.shopping ?? null;
  }
  if (!lista) return { origem, vazio: true };
  return { origem, ...(s ? secao(limpar(lista), s) : { secoes: resumo(lista) }) };
}));

server.registerTool('ler_perfil', {
  description: 'Lê o perfil e a configuração da app (nome do avatar, preferencias, metas). Valores sensiveis aparecem ocultos. ' + SECOES,
  inputSchema: { secao: z.string().optional() },
}, wrap(async ({ secao: s }) => {
  const { data, error } = await sb.from('diario_perfil').select('avatar_nome, avatar_genero, config, atualizado_em').maybeSingle();
  if (error) throw error;
  const cfg = limpar(data?.config || {});
  delete cfg.shopping; // a lista de compras le-se com ler_casa
  return { avatar_nome: data?.avatar_nome, avatar_genero: data?.avatar_genero, atualizado_em: data?.atualizado_em,
    ...(s ? secao(cfg, s) : { secoes: resumo(cfg) }) };
}));

server.registerTool('listar_temas', {
  description: 'Lista os temas (assuntos a acompanhar): titulo, estado, descricao, proxima verificacao.',
  inputSchema: { estado: z.enum(['ativo', 'pausado', 'resolvido']).optional() },
}, wrap(async ({ estado }) => {
  let q = sb.from('temas').select('id, titulo, descricao, estado, frequencia_dias, proxima_verificacao, partilhado, atualizado_em').order('atualizado_em', { ascending: false });
  if (estado) q = q.eq('estado', estado);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}));

server.registerTool('ler_notas_tema', {
  description: 'Lê as notas de um tema.',
  inputSchema: { tema_id: z.string().uuid(), limite: z.number().int().min(1).max(200).default(50) },
}, wrap(async ({ tema_id, limite }) => {
  const { data, error } = await sb.from('temas_notas').select('data, texto, origem').eq('tema_id', tema_id)
    .order('data', { ascending: false }).limit(limite);
  if (error) throw error;
  return data;
}));

server.registerTool('listar_receitas', {
  description: 'Lista as receitas guardadas, com ingredientes e notas.',
  inputSchema: { procurar: z.string().optional() },
}, wrap(async ({ procurar }) => {
  let q = sb.from('receitas').select('nome, ingredientes, notas, nota_dono, nota_par').order('nome');
  if (procurar) q = q.ilike('nome', `%${procurar}%`);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}));

server.registerTool('ler_lembretes', {
  description: 'Lê as horas dos lembretes configurados.',
  inputSchema: {},
}, wrap(async () => {
  const { data, error } = await sb.from('reminder_settings').select('enabled, manha, almoco, noite, peso_enabled, peso_dia, peso_hora, treino_enabled, treino_hora, max_dia, tz').maybeSingle();
  if (error) throw error;
  return data;
}));

// ── Escrita na lista de compras e despensa (mesmas regras da app) ───────────────
const CATS = ['frescos', 'padaria', 'mercearia', 'congelados', 'higiene', 'casa', 'outros'];
const PALAVRAS = [
  ['congelados', ['congelad', 'gelado', 'gelados', 'pizza']],
  ['padaria', ['pao', 'broa', 'croissant', 'bolo', 'tosta', 'baguete', 'bolachas']],
  ['higiene', ['champu', 'sabao', 'gel de banho', 'pasta de dentes', 'escova', 'desodorizante', 'papel higienico', 'fralda', 'creme', 'absorvente']],
  ['casa', ['detergente', 'lixivia', 'sacos', 'esponja', 'papel de cozinha', 'velas', 'pilhas', 'toalhas de papel']],
  ['mercearia', ['arroz', 'massa', 'esparguete', 'atum', 'grao', 'feijao', 'azeite', 'oleo', 'sal', 'acucar', 'cafe', 'cha', 'cereais', 'farinha', 'mel', 'manteiga de amendoim', 'molho', 'vinagre']],
  ['frescos', ['leite', 'iogurte', 'queijo', 'manteiga', 'ovos', 'ovo', 'frango', 'carne', 'peixe', 'fruta', 'maca', 'banana', 'tomate', 'alface', 'cebola', 'batata', 'cenoura', 'legumes', 'salada', 'sumo', 'agua']],
];
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const adivinhar = (nome) => PALAVRAS.find(([, ps]) => ps.some((p) => norm(nome).includes(p)))?.[0] ?? 'outros';
const limparTxt = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const chaveMes = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}`;
};
const novoId = () => 'bot-' + randomUUID().slice(0, 8);

async function carregarLista(uid) {
  const casa = await sb.rpc('ler_casa');
  if (!casa.error && casa.data?.[0]?.dados) return { lista: casa.data[0].dados, versao: casa.data[0].versao, modo: 'casa' };
  const { data, error } = await sb.from('diario_perfil').select('config').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  return { lista: data?.config?.shopping ?? { months: {}, updatedAt: 0 }, versao: null, modo: 'conta' };
}
async function guardarLista(estado, lista) {
  const nova = { ...lista, updatedAt: Date.now() };
  if (estado.modo === 'casa') {
    const { data, error } = await sb.rpc('gravar_casa', { p_dados: nova, p_versao: estado.versao });
    if (error) throw error;
    return data !== null; // null = alguém gravou entretanto
  }
  const { error } = await sb.rpc('merge_config', { p_patch: { shopping: nova } });
  if (error) throw error;
  return true;
}
// Lê, aplica a alteração, grava com controlo de versão; repete se houver conflito.
async function alterarLista(aplicar, dry) {
  const uid = await login();
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const estado = await carregarLista(uid);
    const lista = structuredClone(estado.lista);
    const r = aplicar(lista);
    if (r.semAlteracao || dry) return { ...r.info, gravado: false, ...(dry ? { dry_run: true } : {}) };
    if (await guardarLista(estado, lista)) return { ...r.info, gravado: true, onde: estado.modo };
  }
  throw new Error('A lista foi alterada por outra pessoa durante a gravacao. Tenta outra vez.');
}

function inserirNaLista(lista, { nome, quantidade, categoria, loja }) {
  const limpo = limparTxt(nome, 60);
  if (!limpo) throw new Error('Nome vazio.');
  const chave = chaveMes();
  lista.months ??= {};
  const mes = lista.months[chave] ?? { items: [], buys: [] };
  const existente = mes.items.find((x) => !x.done && norm(x.name) === norm(limpo));
  if (existente) return { repetido: existente.name };
  const conhecido = (lista.produtos ?? []).find((p) => norm(p.name) === norm(limpo));
  const cat = CATS.includes(categoria) ? categoria : conhecido?.cat ?? adivinhar(limpo);
  const store = limparTxt(loja, 30) || conhecido?.store || '';
  const item = { id: novoId(), name: limpo, qty: limparTxt(quantidade, 14) || conhecido?.qty || '', cat, store, done: false, at: Date.now(), doneAt: 0 };
  mes.items.push(item);
  lista.months[chave] = mes;
  lista.produtos = [
    { name: limpo, qty: item.qty, cat, store, vezes: (conhecido?.vezes ?? 0) + 1, at: item.at, ...(conhecido?.link ? { link: conhecido.link } : {}) },
    ...(lista.produtos ?? []).filter((p) => norm(p.name) !== norm(limpo)),
  ];
  return { repetido: null, item };
}

if (!READONLY) {
  server.registerTool('adicionar_a_lista', {
    description: 'Acrescenta um produto à lista de compras do mes atual (partilhada com a casa). Nao duplica o que ja esta por comprar. Usa dry_run=true para ver o resultado sem gravar.',
    inputSchema: {
      nome: z.string().min(1).max(60), quantidade: z.string().max(14).optional(),
      categoria: z.enum(CATS).optional(), loja: z.string().max(30).optional(), dry_run: z.boolean().default(false),
    },
  }, wrap(({ dry_run, ...p }) => alterarLista((lista) => {
    const r = inserirNaLista(lista, p);
    return r.repetido
      ? { semAlteracao: true, info: { resultado: 'ja_estava_na_lista', nome: r.repetido } }
      : { info: { resultado: 'adicionado', nome: r.item.name, quantidade: r.item.qty, categoria: r.item.cat, loja: r.item.store } };
  }, dry_run)));

  server.registerTool('definir_despensa', {
    description: 'Cria ou atualiza um produto da despensa (partilhada com a casa). Passa «quantidade» (valor final) OU «variacao» (ex.: -2 se gastaram 2, +6 se compraram 6). Se a quantidade descer ate ao minimo, o produto vai para a lista de compras, como na app. Usa dry_run=true para ver sem gravar.',
    inputSchema: {
      nome: z.string().min(1).max(60), quantidade: z.number().min(0).optional(), variacao: z.number().optional(),
      minimo: z.number().min(0).optional(), unidade: z.string().max(15).optional(), categoria: z.enum(CATS).optional(),
      dry_run: z.boolean().default(false),
    },
  }, wrap(({ nome, quantidade, variacao, minimo, unidade, categoria, dry_run }) => alterarLista((lista) => {
    if (quantidade !== undefined && variacao !== undefined) throw new Error('Usa «quantidade» ou «variacao», nao os dois.');
    const limpo = limparTxt(nome, 60);
    if (!limpo) throw new Error('Nome vazio.');
    lista.despensa ??= [];
    let item = lista.despensa.find((x) => norm(x.name) === norm(limpo));
    const criado = !item;
    if (!item) {
      const conhecido = (lista.produtos ?? []).find((p) => norm(p.name) === norm(limpo));
      item = { id: novoId(), name: limpo, cat: CATS.includes(categoria) ? categoria : conhecido?.cat ?? adivinhar(limpo), tem: true, at: Date.now() };
      lista.despensa.push(item);
    }
    const antes = item.qtd;
    if (categoria && CATS.includes(categoria)) item.cat = categoria;
    if (minimo !== undefined) item.minimo = Math.floor(minimo);
    if (unidade !== undefined) { const u = limparTxt(unidade, 15); if (u) item.unidade = u; else delete item.unidade; }
    let novaQtd = antes;
    if (quantidade !== undefined) novaQtd = Math.max(0, Math.floor(quantidade));
    if (variacao !== undefined) {
      if (antes === undefined) throw new Error(`«${item.name}» ainda nao tem quantidade; usa «quantidade».`);
      novaQtd = Math.max(0, Math.floor(antes + variacao));
    }
    if (novaQtd !== undefined) { item.qtd = novaQtd; item.tem = novaQtd > 0; }
    let foiParaLista = false;
    const baixou = novaQtd !== undefined && (antes === undefined || novaQtd < antes);
    if (novaQtd !== undefined && baixou && novaQtd <= (item.minimo ?? 0)) {
      foiParaLista = !inserirNaLista(lista, { nome: item.name, categoria: item.cat }).repetido;
    }
    return { info: { resultado: criado ? 'criado' : 'atualizado', nome: item.name, quantidade_antes: antes ?? null, quantidade_agora: item.qtd ?? null, minimo: item.minimo ?? null, foi_para_lista: foiParaLista } };
  }, dry_run)));

  server.registerTool('marcar_comprado', {
    description: 'Marca um item da lista de compras do mes atual como comprado (ou volta a por por comprar). Quando e marcado como comprado, soma a quantidade a despensa, como na app. Usa dry_run=true para ver sem gravar.',
    inputSchema: { nome: z.string().min(1).max(60), comprado: z.boolean().default(true), dry_run: z.boolean().default(false) },
  }, wrap(({ nome, comprado, dry_run }) => alterarLista((lista) => {
    const mes = lista.months?.[chaveMes()];
    const alvo = mes?.items.find((x) => norm(x.name) === norm(nome) && x.done === comprado);
    if (!alvo) return { semAlteracao: true, info: { resultado: comprado ? 'nao_ha_item_por_comprar_com_esse_nome' : 'nao_ha_item_comprado_com_esse_nome', nome } };
    const agora = Date.now();
    alvo.done = comprado; alvo.doneAt = comprado ? agora : 0;
    lista.despensa ??= [];
    const d = lista.despensa.find((x) => norm(x.name) === norm(alvo.name));
    const unidades = /^\d+$/.test(alvo.qty) ? Number(alvo.qty) : 1;
    if (d) {
      if (d.qtd === undefined) d.tem = comprado;
      else { d.qtd = Math.max(0, d.qtd + (comprado ? unidades : -unidades)); d.tem = d.qtd > 0; }
    } else if (comprado) {
      lista.despensa.push({ id: `d-${alvo.id}`, name: alvo.name, cat: alvo.cat, tem: true, at: agora });
    }
    return { info: { resultado: comprado ? 'marcado_como_comprado' : 'voltou_a_por_comprar', nome: alvo.name } };
  }, dry_run)));

  server.registerTool('criar_tema', {
    description: 'Cria um tema (assunto a acompanhar, por exemplo «ligar ao hospital»). Fica so para a tua conta. Usa dry_run=true para ver sem gravar.',
    inputSchema: {
      titulo: z.string().min(1).max(200), descricao: z.string().max(4000).optional(), contacto: z.string().max(1000).optional(),
      frequencia_dias: z.number().int().min(1).max(366).optional().describe('de quantos em quantos dias voltar a ver o tema; por defeito 30'),
      proxima_verificacao: date.optional(), dry_run: z.boolean().default(false),
    },
  }, wrap(async ({ titulo, descricao, contacto, frequencia_dias, proxima_verificacao, dry_run }) => {
    const uid = await login();
    const linha = { user_id: uid, titulo: titulo.trim(), descricao: descricao ?? '', contacto: contacto ?? '', estado: 'ativo',
      ...(frequencia_dias ? { frequencia_dias } : {}), ...(proxima_verificacao ? { proxima_verificacao } : {}) };
    if (dry_run) return { dry_run: true, gravado: false, tema: { ...linha, user_id: undefined } };
    const { data, error } = await sb.from('temas').insert(linha).select('id, titulo, estado, proxima_verificacao').maybeSingle();
    if (error) throw error;
    return { gravado: true, tema: data };
  }));

  server.registerTool('adicionar_nota_tema', {
    description: 'Acrescenta uma nota a um tema existente (usa listar_temas para obter o id). Usa dry_run=true para ver sem gravar.',
    inputSchema: { tema_id: z.string().uuid(), texto: z.string().min(1).max(4000), dry_run: z.boolean().default(false) },
  }, wrap(async ({ tema_id, texto, dry_run }) => {
    const uid = await login();
    const { data: tema, error: e1 } = await sb.from('temas').select('id, titulo').eq('id', tema_id).maybeSingle();
    if (e1) throw e1;
    if (!tema) throw new Error('Tema nao encontrado.');
    if (dry_run) return { dry_run: true, gravado: false, tema: tema.titulo, texto };
    // «origem» so aceita 'app' ou 'hermes'; 'hermes' marca as notas escritas pelo bot
    const { data, error } = await sb.from('temas_notas').insert({ tema_id, user_id: uid, texto: texto.trim(), origem: 'hermes' }).select('id, data').maybeSingle();
    if (error) throw error;
    return { gravado: true, tema: tema.titulo, nota: data };
  }));

  server.registerTool('mudar_estado_tema', {
    description: 'Muda o estado de um tema: ativo, pausado ou resolvido. Usa dry_run=true para ver sem gravar.',
    inputSchema: { tema_id: z.string().uuid(), estado: z.enum(['ativo', 'pausado', 'resolvido']), dry_run: z.boolean().default(false) },
  }, wrap(async ({ tema_id, estado, dry_run }) => {
    const { data: tema, error: e1 } = await sb.from('temas').select('id, titulo, estado').eq('id', tema_id).maybeSingle();
    if (e1) throw e1;
    if (!tema) throw new Error('Tema nao encontrado.');
    if (dry_run) return { dry_run: true, gravado: false, tema: tema.titulo, de: tema.estado, para: estado };
    const { error } = await sb.from('temas').update({ estado, atualizado_em: new Date().toISOString() }).eq('id', tema_id);
    if (error) throw error;
    return { gravado: true, tema: tema.titulo, de: tema.estado, para: estado };
  }));

  server.registerTool('atualizar_registo', {
    description: 'Atualiza campos de um dia. Faz merge ao nível superior: só substitui as chaves enviadas e mantém as restantes. Consulta primeiro ler_registo para usar os nomes de campos existentes.',
    inputSchema: { data: date, campos: z.record(z.any()).describe('Chaves de topo a escrever em «dados».') },
  }, wrap(async ({ data: dia, campos }) => {
    const uid = await login();
    const { data: atual, error: e1 } = await sb.from('diario_registos').select('dados, versao').eq('data', dia).maybeSingle();
    if (e1 && !/versao/.test(e1.message)) throw e1;
    const row = {
      user_id: uid, data: dia,
      dados: { ...(atual?.dados || {}), ...campos },
      atualizado_em: new Date().toISOString(),
    };
    if (atual && typeof atual.versao === 'number') row.versao = atual.versao + 1;
    const { error } = await sb.from('diario_registos').upsert(row, { onConflict: 'user_id,data' });
    if (error) throw error;
    return { ok: true, data: dia, chaves_escritas: Object.keys(campos) };
  }));

  server.registerTool('registar_humor', {
    description: 'Cria um check-in de humor.',
    inputSchema: { mood: z.number().int().min(1).max(5).describe('1 em baixo, 2 assim assim, 3 neutro, 4 bem, 5 muito bem'), trigger: z.string().optional(), note: z.string().optional() },
  }, wrap(async ({ mood, trigger, note }) => {
    const uid = await login();
    const { data, error } = await sb.from('mood_checkins')
      .insert({ user_id: uid, mood, trigger: trigger || null, note: note || null }).select('id').maybeSingle();
    if (error) throw error;
    return { ok: true, id: data?.id };
  }));
}

await server.connect(new StdioServerTransport());

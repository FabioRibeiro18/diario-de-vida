#!/usr/bin/env node
// Exporta o Diário de Vida para um cofre do Obsidian e recebe notas escritas no Obsidian.
//
//  Supabase → cofre: temas e notas, registos diários (com humor, ementa e notas dos temas do dia),
//                    resumos semanais e mensais, painel com gráficos, despensa e receitas.
//  Cofre → Supabase: notas em «Para a app/» com «enviar: true» passam a notas do tema indicado.
//
// Os ficheiros gerados levam «gerado: diario-de-vida» e são reescritos a cada exportação;
// tudo o resto do cofre nunca é tocado.
//
// Uso:  node mcp/exportar-obsidian.mjs [pasta-do-cofre]
// Cofre por defeito: %USERPROFILE%\Documents\Diario-Obsidian (ou DIARIO_COFRE).
// Credenciais: DIARIO_EMAIL / DIARIO_PASSWORD; se faltarem, usa as do servidor MCP «diario» em ~/.claude.json.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const SUPABASE_URL = 'https://nocafjkyiaigxttwdkei.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JemTyDpY6iPhrpSAemaQDg_ws94_aBm'; // chave pública da app
const MARCA = 'gerado: diario-de-vida';
const COFRE = path.resolve(process.argv[2] || process.env.DIARIO_COFRE || path.join(os.homedir(), 'Documents', 'Diario-Obsidian'));
const CAIXA = 'Para a app';
const PASTAS_GERIDAS = ['Temas', 'Registos', 'Resumos', 'Receitas', '_anexos'];

// Só uma exportação de cada vez (a tarefa de hora a hora e o duplo clique podem coincidir).
const TRINCO = path.join(path.dirname(fileURLToPath(import.meta.url)), '.exportar.lock');
try { fs.writeFileSync(TRINCO, String(process.pid), { flag: 'wx' }); } catch {
  if (Date.now() - fs.statSync(TRINCO).mtimeMs < 10 * 60e3) { console.log('Outra exportação está a correr; saio.'); process.exit(0); }
  fs.writeFileSync(TRINCO, String(process.pid));
}
process.on('exit', () => { try { fs.rmSync(TRINCO); } catch { /* já saiu */ } });

function credenciais() {
  let { DIARIO_EMAIL: email, DIARIO_PASSWORD: password } = process.env;
  if (!email || !password) {
    try {
      const env = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude.json'), 'utf8'))?.mcpServers?.diario?.env ?? {};
      email ||= env.DIARIO_EMAIL; password ||= env.DIARIO_PASSWORD;
    } catch { /* sem ficheiro */ }
  }
  if (!email || !password) throw new Error('Define DIARIO_EMAIL e DIARIO_PASSWORD.');
  return { email, password };
}

// ── Utilitários ───────────────────────────────────────────────────────────────
const nomeFicheiro = (s) => String(s).replace(/[\\/:*?"<>|#^[\]]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 100) || 'sem titulo';
const link = (ficheiro, titulo) => (!titulo || ficheiro === titulo ? `[[${ficheiro}]]` : `[[${ficheiro}|${titulo}]]`);
const yaml = (v) => (typeof v === 'number' || typeof v === 'boolean') ? String(v) : JSON.stringify(String(v));
const cabecalho = (campos) => ['---', MARCA, ...Object.entries(campos)
  .filter(([, v]) => v !== null && v !== undefined && v !== '' && !Number.isNaN(v))
  .map(([k, v]) => Array.isArray(v) ? `${k}: [${v.map(yaml).join(', ')}]` : `${k}: ${yaml(v)}`), '---', ''].join('\n');
const vazio = (v) => v === null || v === undefined || v === '' || v === 0 || (Array.isArray(v) && !v.length)
  || (typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(vazio));
const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const media = (xs) => { xs = xs.filter((x) => x != null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
const soma = (xs) => xs.reduce((a, b) => a + (b || 0), 0);
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-PT', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit' });
const diaLisboa = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date(iso));
const HOJE = diaLisboa(new Date());
const somarDias = (dia, n) => { const d = new Date(dia + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diasEntre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
function semanaIso(dia) {
  const d = new Date(dia + 'T12:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow + 3);
  const ano = d.getUTCFullYear();
  const sem = 1 + Math.floor((d - Date.UTC(ano, 0, 1)) / 864e5 / 7); // d é a quinta-feira dessa semana
  return `${ano}-W${String(sem).padStart(2, '0')}`;
}
const segundaDe = (dia) => somarDias(dia, -((new Date(dia + 'T12:00:00Z').getUTCDay() + 6) % 7));
const minutos = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || ''); return m ? +m[1] * 60 + +m[2] : null; };
const hm = (mins) => (mins == null ? '—' : `${Math.floor(mins / 60)}h${String(Math.round(mins % 60)).padStart(2, '0')}`);
const fmt = (v, casas = 1) => (v == null ? '—' : Number(v).toLocaleString('pt-PT', { maximumFractionDigits: casas }));
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = (m) => `${MESES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
const HUMOR = { 1: 'em baixo', 2: 'assim assim', 3: 'neutro', 4: 'bem', 5: 'muito bem' };
const ESTADOS = { ativo: 'Ativos', pausado: 'Pausados', resolvido: 'Resolvidos' };

// ── Métricas de um dia ────────────────────────────────────────────────────────
function metricas(d) {
  const ini = minutos(d.workStart), fim = minutos(d.workEnd);
  let almoco = d.lunchBreak || 0;
  const la = minutos(d.lunchStart), lb = minutos(d.lunchEnd);
  if (la != null && lb != null && lb > la) almoco = lb - la;
  const deitar = minutos(d.bedtime), acordar = minutos(d.waketime);
  return {
    peso: num(d.weight), agua: num(d.waterCount) || null, meta_agua: num(d.waterGoal),
    kcal: soma(Object.values(d.meals ?? {}).flat().map((m) => Number(m?.cal) || 0)) || null,
    tapete_km: num(d.treadmillDistance) || null, tapete_min: num(d.treadmillTime) || null,
    trabalho_min: ini != null && fim != null && fim > ini ? fim - ini - almoco : null,
    sono_min: deitar != null && acordar != null ? ((acordar - deitar + 1440) % 1440) || null : null,
    extra: d.extraWork ?? [], folga: d.workOff || null,
  };
}

// ── Gráficos SVG (ficheiros em _anexos, mostrados com ![[x.svg]]) ─────────────
const COR = '#7c6cf0', COR_META = '#e0803c', COR_TXT = '#8a8a8a';
function grafico({ pontos, tipo = 'linha', meta = null, unidade = '', de = null, ate = null }) {
  const L = 680, A = 230, m = { e: 44, d: 14, t: 14, b: 30 };
  const w = L - m.e - m.d, h = A - m.t - m.b;
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${A}" width="${L}" height="${A}" font-family="sans-serif" font-size="11">`,
    `<!-- ${MARCA} -->`];
  if (!pontos.length) {
    svg.push(`<text x="${L / 2}" y="${A / 2}" text-anchor="middle" fill="${COR_TXT}">Sem dados neste período</text></svg>`);
    return svg.join('\n');
  }
  de ??= pontos[0].x; ate ??= pontos.at(-1).x;
  const ys = pontos.map((p) => p.y).concat(meta != null ? [meta] : []);
  let min = tipo === 'barras' ? 0 : Math.min(...ys), max = Math.max(...ys);
  if (max === min) { max += 1; min = Math.max(0, min - 1); }
  const folga = (max - min) * 0.08; if (tipo !== 'barras') min -= folga; max += folga;
  const total = Math.max(1, diasEntre(de, ate));
  const X = (dia) => m.e + (diasEntre(de, dia) / total) * w;
  const Y = (v) => m.t + h - ((v - min) / (max - min)) * h;
  for (let i = 0; i <= 4; i++) {
    const v = min + ((max - min) * i) / 4, y = Y(v);
    svg.push(`<line x1="${m.e}" x2="${L - m.d}" y1="${y}" y2="${y}" stroke="${COR_TXT}" stroke-opacity=".25"/>`,
      `<text x="${m.e - 6}" y="${y + 4}" text-anchor="end" fill="${COR_TXT}">${fmt(v, max - min < 10 ? 1 : 0)}</text>`);
  }
  const rotulos = 5;
  for (let i = 0; i <= rotulos; i++) {
    const dia = somarDias(de, Math.round((total * i) / rotulos));
    svg.push(`<text x="${X(dia)}" y="${A - 8}" text-anchor="middle" fill="${COR_TXT}">${dia.slice(8, 10)}/${dia.slice(5, 7)}</text>`);
  }
  if (meta != null) svg.push(`<line x1="${m.e}" x2="${L - m.d}" y1="${Y(meta)}" y2="${Y(meta)}" stroke="${COR_META}" stroke-dasharray="5 4"/>`,
    `<text x="${L - m.d}" y="${Y(meta) - 5}" text-anchor="end" fill="${COR_META}">meta ${fmt(meta)}${unidade}</text>`);
  if (tipo === 'barras') {
    const bw = Math.max(3, Math.min(26, (w / (total + 1)) * 0.7));
    for (const p of pontos) svg.push(`<rect x="${X(p.x) - bw / 2}" y="${Y(p.y)}" width="${bw}" height="${Y(min) - Y(p.y)}" rx="2" fill="${COR}"><title>${p.x}: ${fmt(p.y)}${unidade}</title></rect>`);
  } else {
    svg.push(`<polyline fill="none" stroke="${COR}" stroke-width="2.2" stroke-linejoin="round" points="${pontos.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}"/>`);
    for (const p of pontos) svg.push(`<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3" fill="${COR}"><title>${p.x}: ${fmt(p.y)}${unidade}</title></circle>`);
  }
  svg.push('</svg>');
  return svg.join('\n');
}

// ── Escrita no cofre (só ficheiros com a marca) ───────────────────────────────
const escritos = new Set();
let novos = 0, alterados = 0;
function gravar(rel, conteudo) {
  const abs = path.join(COFRE, rel);
  escritos.add(path.normalize(abs).toLowerCase());
  let antigo = null;
  try { antigo = fs.readFileSync(abs, 'utf8'); } catch { /* novo */ }
  if (antigo !== null && !antigo.includes(MARCA)) { console.warn(`! não reescrevo ${rel} (não foi gerado pela exportação)`); return; }
  if (antigo === conteudo) return;
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, conteudo, 'utf8');
  antigo === null ? novos++ : alterados++;
}
function limparOrfaos(dir) {
  let apagados = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) { apagados += limparOrfaos(abs); if (!fs.readdirSync(abs).length) fs.rmdirSync(abs); }
    else if (/\.(md|svg)$/.test(e.name) && !escritos.has(path.normalize(abs).toLowerCase()) && fs.readFileSync(abs, 'utf8').includes(MARCA)) {
      fs.rmSync(abs); apagados++;
    }
  }
  return apagados;
}

// ── Ligação ao Supabase ───────────────────────────────────────────────────────
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { email, password } = credenciais();
const { data: sessao, error: eLogin } = await sb.auth.signInWithPassword({ email, password });
if (eLogin) throw new Error('Login falhou: ' + eLogin.message);
const UID = sessao.user.id;

async function todos(tabela, colunas, ordem) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from(tabela).select(colunas).order(ordem).range(de, de + 999);
    if (error) throw error;
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
}

// ── Caixa «Para a app»: notas escritas no Obsidian → notas dos temas ──────────
function lerFrontmatter(txt) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(txt);
  if (!m) return { fm: {}, corpo: txt, bruto: '' };
  const fm = {};
  for (const l of m[1].split(/\r?\n/)) {
    const k = /^([\w_]+):\s*(.*)$/.exec(l);
    if (k) fm[k[1]] = k[2].replace(/^["']|["']$/g, '').trim();
  }
  return { fm, corpo: txt.slice(m[0].length), bruto: m[1] };
}
const verdade = (v) => /^(true|sim|yes|1)$/i.test(String(v ?? ''));
function marcarErro(abs, txt, erro) {
  const { bruto, corpo } = lerFrontmatter(txt);
  const linhas = bruto ? bruto.split(/\r?\n/).filter((l) => !/^erro:/.test(l)) : [];
  linhas.push(`erro: ${JSON.stringify(erro)}`);
  fs.writeFileSync(abs, `---\n${linhas.join('\n')}\n---\n${corpo}`, 'utf8');
}
async function processarCaixa(temas) {
  const dir = path.join(COFRE, CAIXA);
  if (!fs.existsSync(dir)) return 0;
  let enviadas = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isFile() || !e.name.endsWith('.md') || e.name === 'LEIA-ME.md') continue;
    const abs = path.join(dir, e.name);
    const txt = fs.readFileSync(abs, 'utf8');
    const { fm, corpo } = lerFrontmatter(txt);
    if (!verdade(fm.enviar)) continue;
    const texto = corpo.trim();
    const nomeTema = fm.tema || e.name.replace(/\.md$/, '');
    if (!texto) { marcarErro(abs, txt, 'a nota está vazia'); continue; }
    if (texto.length > 4000) { marcarErro(abs, txt, `a nota tem ${texto.length} caracteres; o máximo é 4000`); continue; }
    let tema = temas.find((t) => norm(t.titulo) === norm(nomeTema) || norm(nomeFicheiro(t.titulo)) === norm(nomeTema));
    if (!tema && verdade(fm.novo_tema)) {
      const { data, error } = await sb.from('temas').insert({ user_id: UID, titulo: nomeTema.trim(), descricao: '', contacto: '', estado: 'ativo' }).select('*').single();
      if (error) { marcarErro(abs, txt, 'não consegui criar o tema: ' + error.message); continue; }
      temas.push(tema = data);
      console.log(`+ tema criado: ${tema.titulo}`);
    }
    if (!tema) { marcarErro(abs, txt, `não há nenhum tema «${nomeTema}»; corrige o nome ou acrescenta novo_tema: true`); continue; }
    const { error } = await sb.from('temas_notas').insert({ tema_id: tema.id, user_id: UID, texto, origem: 'app' });
    if (error) { marcarErro(abs, txt, 'não consegui gravar: ' + error.message); continue; }
    await sb.from('temas').update({ atualizado_em: new Date().toISOString() }).eq('id', tema.id);
    const agora = new Date();
    const destino = path.join(dir, 'Enviadas', `${diaLisboa(agora)} ${hora(agora).replace(':', 'h')} ${e.name}`);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.writeFileSync(destino, `---\ntema: ${JSON.stringify(tema.titulo)}\nenviado: ${JSON.stringify(agora.toISOString())}\n---\n${texto}\n`, 'utf8');
    fs.rmSync(abs);
    enviadas++;
    console.log(`→ nota enviada para «${tema.titulo}»`);
  }
  return enviadas;
}

// ── Dados ─────────────────────────────────────────────────────────────────────
const temas = await todos('temas', '*', 'titulo');
const enviadas = await processarCaixa(temas);
const notas = await todos('temas_notas', 'tema_id, data, texto, origem', 'data');
const registos = await todos('diario_registos', 'data, dados', 'data');
const checkins = await todos('mood_checkins', 'mood, trigger, note, created_at', 'created_at');
const receitas = await todos('receitas', '*', 'nome').catch(() => []);
let casa = null;
{
  const r = await sb.rpc('ler_casa');
  if (!r.error && r.data?.[0]?.dados) casa = r.data[0].dados;
  else {
    const { data } = await sb.from('diario_perfil').select('config').eq('user_id', UID).maybeSingle();
    casa = data?.config?.shopping ?? null;
  }
}

// ── Índices auxiliares ────────────────────────────────────────────────────────
const ficheiroTema = new Map();
{
  const usados = new Set();
  for (const t of temas) {
    let nome = nomeFicheiro(t.titulo);
    if (usados.has(nome.toLowerCase())) nome += ` (${t.id.slice(0, 4)})`;
    usados.add(nome.toLowerCase());
    ficheiroTema.set(t.id, nome);
  }
}
const porDia = (lista, chaveDia) => {
  const m = new Map();
  for (const x of lista) { const d = chaveDia(x); if (!m.has(d)) m.set(d, []); m.get(d).push(x); }
  return m;
};
const notasPorDia = porDia(notas, (n) => diaLisboa(n.data));
const checkinsPorDia = porDia(checkins, (c) => diaLisboa(c.created_at));
const ementaPorDia = porDia(casa?.ementa ?? [], (x) => x.data);
const registoDe = new Map(registos.map((r) => [r.data, r.dados || {}]));
const humorDoDia = (dia) => {
  const cs = checkinsPorDia.get(dia);
  if (cs?.length) return r1(media(cs.map((c) => c.mood)));
  const d = registoDe.get(dia);
  return d?.moodCheckin?.mood ?? num(d?.selectedMood);
};
const todosOsDias = [...new Set([...registoDe.keys(), ...notasPorDia.keys(), ...checkinsPorDia.keys(), ...ementaPorDia.keys(), HOJE])].sort();
const pastaDia = (dia) => path.join('Registos', dia.slice(0, 4), dia.slice(0, 7), dia + '.md');
const met = new Map(todosOsDias.map((dia) => [dia, { ...metricas(registoDe.get(dia) || {}), humor: humorDoDia(dia) }]));

// ── Registos diários ──────────────────────────────────────────────────────────
const ROTULOS = {
  journalEntry: 'Diário', gratitude: 'Gratidão', bestMoment: 'Melhor momento', dreams: 'Sonhos',
  sleepNotes: 'Notas do sono', workNotes: 'Notas do trabalho', workFocus: 'Foco no trabalho', workMood: 'Humor no trabalho',
  bathroomNotes: 'Notas (casa de banho)', intimacyNotes: 'Notas (intimidade)',
};
const TRATADOS = new Set(['savedAt', 'workOff', 'workStart', 'workEnd', 'lunchStart', 'lunchEnd', 'lunchBreak', 'extraWork',
  'waterCount', 'waterGoal', 'weight', 'weightGoal', 'weightTime', 'weightDeadline', 'height', 'bedtime', 'waketime', 'sleepQual',
  'treadmillTime', 'treadmillIncline', 'treadmillDistance', 'meals', 'exercises', 'moodCheckin', 'selectedMood',
  'energyLevel', 'stressLevel', 'anxietyLevel', 'counters', 'lightAt', ...Object.keys(ROTULOS)]);
const REFEICOES = { breakfast: 'Pequeno-almoço', lunch: 'Almoço', snacks: 'Lanches', dinner: 'Jantar' };
const MOMENTOS = { pequeno: 'Pequeno-almoço', almoco: 'Almoço', lanche: 'Lanche', jantar: 'Jantar' };

function registoMd(dia) {
  const d = registoDe.get(dia) || {};
  const x = met.get(dia);
  const meta = {
    data: dia, tipo: 'registo', semana: semanaIso(dia), peso: x.peso, agua: x.agua, humor: x.humor,
    energia: num(d.energyLevel), stress: num(d.stressLevel), ansiedade: num(d.anxietyLevel),
    deitar: d.bedtime, acordar: d.waketime, sono_h: x.sono_min ? r1(x.sono_min / 60) : null, qualidade_sono: num(d.sleepQual),
    trabalho: d.workOff || (d.workStart ? `${d.workStart}–${d.workEnd || '?'}` : null),
    trabalho_h: x.trabalho_min ? r1(x.trabalho_min / 60) : null, kcal: x.kcal,
    tapete_km: x.tapete_km, tapete_min: x.tapete_min, tags: ['diario/registo'],
  };
  // Só liga a dias que existem no cofre (um link para um dia sem ficheiro criaria uma nota vazia ao clicar).
  const i = todosOsDias.indexOf(dia), antes = todosOsDias[i - 1], depois = todosOsDias[i + 1];
  const nav = [antes && `[[${antes}|← ${antes}]]`, dia <= HOJE && link(semanaIso(dia)), dia <= HOJE && link(dia.slice(0, 7), nomeMes(dia.slice(0, 7))), depois && `[[${depois}|${depois} →]]`];
  const out = [cabecalho(meta), `# ${dia}`, '', nav.filter(Boolean).join(' · '), ''];
  const sec = (titulo, linhas) => { linhas = linhas.filter(Boolean); if (linhas.length) out.push(`## ${titulo}`, ...linhas, ''); };

  const cs = checkinsPorDia.get(dia) ?? (d.moodCheckin ? [{ ...d.moodCheckin, created_at: d.moodCheckin.at }] : []);
  sec('Humor', cs.map((c) => `- ${c.mood} (${HUMOR[c.mood] ?? '?'}) às ${hora(c.created_at)}`
    + (c.trigger ? ` — ${c.trigger}` : '') + (c.note ? `: ${c.note}` : '')));
  sec('Trabalho', [
    d.workOff && `- Folga: ${d.workOff}`,
    d.workStart && `- ${d.workStart} → ${d.workEnd || '?'}` + (d.lunchStart ? ` (almoço ${d.lunchStart}–${d.lunchEnd || '?'})` : '') + (x.trabalho_min ? ` · ${hm(x.trabalho_min)}` : ''),
    ...x.extra.map((e) => `- Extra: ${hm(e.mins)} · ${e.tipo || ''} ${e.nome || ''}${e.nota ? ` — ${e.nota}` : ''}`.replace(/\s+/g, ' ')),
  ]);
  sec('Sono', [(d.bedtime || d.waketime) && `- ${d.bedtime || '?'} → ${d.waketime || '?'}` + (x.sono_min ? ` (${hm(x.sono_min)})` : '') + (d.sleepQual ? ` · qualidade ${d.sleepQual}` : '')]);
  sec('Corpo', [
    d.weight && `- Peso: ${d.weight} kg` + (d.weightTime ? ` às ${d.weightTime}` : '') + (d.weightGoal ? ` (meta ${d.weightGoal})` : ''),
    x.agua ? `- Água: ${x.agua}/${x.meta_agua ?? '?'} copos` : null,
    x.tapete_km ? `- Tapete: ${d.treadmillDistance} km em ${d.treadmillTime || '?'} min` + (d.treadmillIncline ? `, inclinação ${d.treadmillIncline}` : '') : null,
    ...(d.exercises ?? []).map((e) => `- Exercício: ${typeof e === 'string' ? e : JSON.stringify(e)}`),
  ]);
  sec('Refeições', [...Object.entries(REFEICOES).flatMap(([k, rot]) => (d.meals?.[k] ?? [])
    .map((m) => `- ${rot}: ${m.name}${m.cal ? ` (${m.cal} kcal)` : ''}`)), x.kcal ? `- **Total: ${x.kcal} kcal**` : null]);
  sec('Ementa planeada', (ementaPorDia.get(dia) ?? []).map((e) => `- ${MOMENTOS[e.momento] ?? e.momento}: ${e.texto}`));
  for (const [k, rot] of Object.entries(ROTULOS)) if (!vazio(d[k])) sec(rot, [String(d[k])]);
  sec('Outros', Object.entries(d).filter(([k, v]) => !TRATADOS.has(k) && !vazio(v))
    .map(([k, v]) => `- ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`));
  sec('Temas neste dia', (notasPorDia.get(dia) ?? []).map((n) => {
    const t = temas.find((tt) => tt.id === n.tema_id);
    return t && `- ${link(ficheiroTema.get(t.id), t.titulo)}: ${n.texto.split('\n')[0].slice(0, 140)}`;
  }));
  return out.join('\n');
}
for (const dia of todosOsDias) gravar(pastaDia(dia), registoMd(dia));

// ── Temas ─────────────────────────────────────────────────────────────────────
for (const t of temas) {
  const doTema = notas.filter((n) => n.tema_id === t.id).sort((a, b) => b.data.localeCompare(a.data));
  const out = [cabecalho({
    tipo: 'tema', estado: t.estado, partilhado: t.partilhado, frequencia_dias: t.frequencia_dias,
    proxima_verificacao: t.proxima_verificacao, criado: t.criado_em && diaLisboa(t.criado_em),
    atualizado: t.atualizado_em && diaLisboa(t.atualizado_em), notas: doTema.length,
    tags: ['diario/tema', `diario/tema/${t.estado}`],
  }), `# ${t.titulo}`, ''];
  if (t.descricao) out.push(t.descricao, '');
  if (t.contacto) out.push('## Contacto', t.contacto, '');
  out.push(`> Para acrescentar uma nota a partir do Obsidian, cria um ficheiro em [[${CAIXA}/LEIA-ME|${CAIXA}]] com \`tema: ${t.titulo}\`.`, '', '## Notas', '');
  if (!doTema.length) out.push('_Ainda sem notas._', '');
  for (const n of doTema) {
    const temHora = /T/.test(n.data) && hora(n.data) !== '00:00';
    out.push(`### [[${diaLisboa(n.data)}]]${temHora ? ` · ${hora(n.data)}` : ''}${n.origem === 'hermes' ? ' · via Telegram' : ''}`, n.texto, '');
  }
  gravar(path.join('Temas', ficheiroTema.get(t.id) + '.md'), out.join('\n'));
}

// ── Resumos semanais e mensais ────────────────────────────────────────────────
function resumo(titulo, dias, meta, navegacao) {
  const ms = dias.map((d) => [d, met.get(d)]);
  const pesos = ms.filter(([, x]) => x.peso).map(([d, x]) => ({ d, v: x.peso }));
  const comRegisto = dias.filter((d) => registoDe.has(d));
  const extras = {};
  for (const [, x] of ms) for (const e of x.extra) { const k = `${e.tipo || 'extra'} · ${e.nome || 'sem nome'}`; extras[k] = (extras[k] || 0) + (e.mins || 0); }
  const folgas = {};
  for (const [, x] of ms) if (x.folga) folgas[x.folga] = (folgas[x.folga] || 0) + 1;
  const notasPeriodo = dias.flatMap((d) => (notasPorDia.get(d) ?? []).map((n) => ({ d, n })));
  const linha = (rot, v) => `| ${rot} | ${v} |`;
  const pesoTxt = pesos.length ? `${fmt(pesos[0].v)} → ${fmt(pesos.at(-1).v)} kg` + (pesos.length > 1 && pesos.at(-1).v !== pesos[0].v ? ` (${pesos.at(-1).v - pesos[0].v > 0 ? '+' : ''}${fmt(pesos.at(-1).v - pesos[0].v)})` : '') : '—';
  const out = [cabecalho({ tipo: 'resumo', ...meta, dias_registados: comRegisto.length, tags: ['diario/resumo'] }), `# ${titulo}`, '', navegacao, '',
    '| | |', '|---|---|',
    linha('Dias com registo', comRegisto.length),
    linha('Peso', pesoTxt),
    linha('Água (média)', `${fmt(media(ms.map(([, x]) => x.agua)))} copos`),
    linha('Humor (média)', fmt(media(ms.map(([, x]) => x.humor)))),
    linha('Sono (média)', hm(media(ms.map(([, x]) => x.sono_min)))),
    linha('Calorias (média nos dias registados)', `${fmt(media(ms.map(([, x]) => x.kcal)), 0)} kcal`),
    linha('Tapete', `${fmt(soma(ms.map(([, x]) => x.tapete_km)), 2)} km · ${fmt(soma(ms.map(([, x]) => x.tapete_min)), 0)} min · ${ms.filter(([, x]) => x.tapete_km).length} dias`),
    linha('Trabalho registado', hm(soma(ms.map(([, x]) => x.trabalho_min)))),
    linha('Folgas', Object.entries(folgas).map(([k, v]) => `${k}: ${v}`).join(', ') || '—'), ''];
  if (Object.keys(extras).length) out.push('## Horas extra', '', '| Projeto | Tempo |', '|---|---|', ...Object.entries(extras).map(([k, v]) => `| ${k} | ${hm(v)} |`), `| **Total** | **${hm(soma(Object.values(extras)))}** |`, '');
  if (notasPeriodo.length) out.push('## Notas dos temas', '', ...notasPeriodo.map(({ d, n }) => {
    const t = temas.find((tt) => tt.id === n.tema_id);
    return `- [[${d}]] · ${t ? link(ficheiroTema.get(t.id), t.titulo) : '?'}: ${n.texto.split('\n')[0].slice(0, 120)}`;
  }), '');
  out.push('## Dias', '', '| Dia | Peso | Água | Humor | kcal | Tapete | Trabalho |', '|---|---|---|---|---|---|---|',
    ...ms.map(([d, x]) => `| [[${d}]] | ${fmt(x.peso)} | ${x.agua ?? '—'} | ${x.humor ?? '—'} | ${x.kcal ?? '—'} | ${x.tapete_km ? fmt(x.tapete_km, 2) + ' km' : '—'} | ${x.folga ?? hm(x.trabalho_min)} |`), '');
  return out.join('\n');
}
const diasPassados = todosOsDias.filter((d) => d <= HOJE);
const semanas = [...new Set(diasPassados.map(semanaIso))];
for (const s of semanas) {
  const ini = segundaDe(diasPassados.find((d) => semanaIso(d) === s));
  const dias = [...Array(7)].map((_, i) => somarDias(ini, i)).filter((d) => met.has(d) && d <= HOJE);
  const fimSem = somarDias(ini, 6);
  gravar(path.join('Resumos', 'Semanas', s + '.md'), resumo(`Semana ${s.slice(6)} de ${s.slice(0, 4)} (${ini.slice(8)}/${ini.slice(5, 7)} a ${fimSem.slice(8)}/${fimSem.slice(5, 7)})`,
    dias, { semana: s, inicio: ini, fim: fimSem },
    [semanas[semanas.indexOf(s) - 1] && `[[${semanas[semanas.indexOf(s) - 1]}|← ${semanas[semanas.indexOf(s) - 1]}]]`,
      link(ini.slice(0, 7), nomeMes(ini.slice(0, 7))),
      semanas[semanas.indexOf(s) + 1] && `[[${semanas[semanas.indexOf(s) + 1]}|${semanas[semanas.indexOf(s) + 1]} →]]`].filter(Boolean).join(' · ')));
}
const meses = [...new Set(diasPassados.map((d) => d.slice(0, 7)))];
for (const mes of meses) {
  const dias = diasPassados.filter((d) => d.startsWith(mes));
  const semanasMes = [...new Set(dias.map(semanaIso))];
  gravar(path.join('Resumos', 'Meses', mes + '.md'), resumo(nomeMes(mes).replace(/^./, (c) => c.toUpperCase()), dias, { mes },
    `Semanas: ${semanasMes.map((s) => link(s)).join(' · ')}`));
}

// ── Painel ────────────────────────────────────────────────────────────────────
const serie = (desde, campo) => diasPassados.filter((d) => d >= desde && met.get(d)[campo] != null).map((d) => ({ x: d, y: met.get(d)[campo] }));
const ultimoRegisto = [...registos].reverse().find((r) => r.data <= HOJE)?.dados ?? {};
const metaPeso = num(ultimoRegisto.weightGoal) ?? num([...registos].reverse().find((r) => r.dados?.weightGoal)?.dados.weightGoal);
const metaAgua = num(ultimoRegisto.waterGoal) ?? 8;
const d120 = somarDias(HOJE, -120), d30 = somarDias(HOJE, -29), d60 = somarDias(HOJE, -59);
gravar('_anexos/peso.svg', grafico({ pontos: serie(d120, 'peso'), meta: metaPeso, unidade: ' kg', ate: HOJE }));
gravar('_anexos/agua.svg', grafico({ pontos: serie(d30, 'agua'), tipo: 'barras', meta: metaAgua, unidade: ' copos', de: d30, ate: HOJE }));
gravar('_anexos/humor.svg', grafico({ pontos: serie(d60, 'humor'), unidade: '', de: d60, ate: HOJE }));
gravar('_anexos/calorias.svg', grafico({ pontos: serie(d30, 'kcal'), tipo: 'barras', unidade: ' kcal', de: d30, ate: HOJE }));
{
  const semanasTapete = [...Array(12)].map((_, i) => segundaDe(somarDias(HOJE, -7 * (11 - i))));
  const pontos = semanasTapete.map((s) => ({ x: s, y: r1(soma([...Array(7)].map((_, i) => met.get(somarDias(s, i))?.tapete_km))) })).filter((p) => p.y);
  gravar('_anexos/tapete.svg', grafico({ pontos, tipo: 'barras', unidade: ' km', de: semanasTapete[0], ate: semanasTapete.at(-1) }));
}

const pesos = diasPassados.filter((d) => met.get(d).peso).map((d) => ({ d, v: met.get(d).peso }));
const pesoAtual = pesos.at(-1);
const peso30 = pesos.find((p) => p.d >= d30);
const ativosAtrasados = temas.filter((t) => t.estado === 'ativo' && t.proxima_verificacao && t.proxima_verificacao <= HOJE)
  .sort((a, b) => a.proxima_verificacao.localeCompare(b.proxima_verificacao));
const ultimos14 = [...Array(14)].map((_, i) => somarDias(HOJE, -i));
const poucaAgua = ultimos14.filter((d) => registoDe.has(d) && (met.get(d).agua ?? 0) < metaAgua / 2);
const humorBaixo = ultimos14.filter((d) => (met.get(d)?.humor ?? 5) <= 2);
const despensa = casa?.despensa ?? [];
const emFalta = despensa.filter((p) => p.tem === false || (p.qtd != null && p.minimo > 0 && p.qtd <= p.minimo));
const mesAtual = HOJE.slice(0, 7);
const extrasMes = {};
for (const d of diasPassados.filter((x) => x.startsWith(mesAtual))) for (const e of met.get(d).extra) {
  const k = `${e.tipo || 'extra'} · ${e.nome || 'sem nome'}`; extrasMes[k] = (extrasMes[k] || 0) + (e.mins || 0);
}
const ult7 = [...Array(7)].map((_, i) => somarDias(HOJE, -i)).filter((d) => met.has(d));
// Água de hoje: copos de 200 ml desenhados e o ritmo (meta espalhada das 9h às 22h, como o alerta do Windows).
const aguaHoje = (() => {
  const copos = met.get(HOJE)?.agua ?? 0;
  const meta = num(registos.find((r) => r.data === HOJE)?.dados?.waterGoal) ?? metaAgua;
  const cheios = Math.min(meta, Math.floor(copos));
  const desenho = '🥛'.repeat(cheios) + (copos % 1 && cheios < meta ? '◐' : '') + '▫️'.repeat(Math.max(0, meta - Math.ceil(copos)));
  const litros = (c) => `${fmt(c * 0.2, 1)} L`;
  const [h, m] = new Date().toLocaleTimeString('pt-PT', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
  const esperado = meta * Math.min(1, Math.max(0, (h + m / 60 - 9) / 13));
  const dif = copos - esperado;
  const ritmo = copos >= meta ? '✅ meta cumprida'
    : dif >= 1 ? `à frente do ritmo (+${litros(dif)})`
    : dif <= -1 ? `⚠️ atrás do ritmo (−${litros(-dif)})` : 'no ritmo';
  // Hora do próximo copo (o painel é uma fotografia, por isso mostra a hora e não uma contagem).
  const devido = Math.round(9 * 60 + (13 * 60 * copos) / meta);
  const proximo = copos >= meta ? null
    : devido <= h * 60 + m ? '⏰ Próximo copo: agora'
    : `⏰ Próximo copo às ${String(Math.floor(devido / 60)).padStart(2, '0')}:${String(devido % 60).padStart(2, '0')}`;
  return ['## Água hoje', '', desenho, '', `**${fmt(copos, 1)} de ${meta} copos** · ${litros(copos)} de ${litros(meta)} · ${ritmo}`, '',
    ...(proximo ? [proximo, ''] : [])];
})();
gravar('Painel.md', [cabecalho({ tipo: 'painel', tags: ['diario/painel'] }), '# Painel', '',
  `Atualizado a ${new Date().toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'short' })} · ${link(semanaIso(HOJE), 'esta semana')} · ${link(mesAtual, 'este mês')} · [[Despensa]]`, '',
  '## A pedir atenção', '',
  ...(ativosAtrasados.length ? ativosAtrasados.map((t) => `- 🔔 Rever ${link(ficheiroTema.get(t.id), t.titulo)}: ${diasEntre(t.proxima_verificacao, HOJE) === 0 ? 'hoje' : `há ${diasEntre(t.proxima_verificacao, HOJE)} dias`}`) : ['- Nenhum tema por rever.']),
  ...(emFalta.length ? [`- 🛒 ${emFalta.length} produtos da despensa acabaram ou estão no mínimo: ${emFalta.slice(0, 8).map((p) => p.name).join(', ')}${emFalta.length > 8 ? '…' : ''}`] : []),
  ...(poucaAgua.length ? [`- 💧 Pouca água (menos de ${metaAgua / 2} copos) em ${poucaAgua.length} dos últimos 14 dias: ${poucaAgua.map((d) => `[[${d}|${d.slice(8)}/${d.slice(5, 7)}]]`).join(', ')}`] : []),
  ...(humorBaixo.length ? [`- 🌧️ Humor em baixo nos últimos 14 dias: ${humorBaixo.map((d) => `[[${d}|${d.slice(8)}/${d.slice(5, 7)}]]`).join(', ')}`] : []),
  '',
  ...aguaHoje,
  '## Peso', '',
  pesoAtual ? `**${fmt(pesoAtual.v)} kg** a ${pesoAtual.d}` + (metaPeso ? ` · meta ${fmt(metaPeso)} kg (faltam ${fmt(pesoAtual.v - metaPeso)})` : '')
    + (peso30 && peso30 !== pesoAtual ? ` · últimos 30 dias: ${pesoAtual.v - peso30.v >= 0 ? '+' : ''}${fmt(pesoAtual.v - peso30.v)} kg` : '') : '_Sem pesagens._', '',
  '![[peso.svg]]', '',
  '## Água (30 dias)', '', `Média: ${fmt(media(serie(d30, 'agua').map((p) => p.y)))} de ${metaAgua} copos`, '', '![[agua.svg]]', '',
  '## Humor (60 dias)', '', `Média: ${fmt(media(serie(d60, 'humor').map((p) => p.y)))} (1 em baixo · 5 muito bem)`, '', '![[humor.svg]]', '',
  '## Calorias (30 dias)', '', `Média nos dias registados: ${fmt(media(serie(d30, 'kcal').map((p) => p.y)), 0)} kcal`, '', '![[calorias.svg]]', '',
  '## Tapete por semana (12 semanas)', '', '![[tapete.svg]]', '',
  ...(Object.keys(extrasMes).length ? ['## Horas extra este mês', '', '| Projeto | Tempo |', '|---|---|',
    ...Object.entries(extrasMes).map(([k, v]) => `| ${k} | ${hm(v)} |`), `| **Total** | **${hm(soma(Object.values(extrasMes)))}** |`, ''] : []),
  '## Últimos 7 dias', '', '| Dia | Peso | Água | Humor | kcal | Tapete | Sono |', '|---|---|---|---|---|---|---|',
  ...ult7.map((d) => { const x = met.get(d); return `| [[${d}]] | ${fmt(x.peso)} | ${x.agua ?? '—'} | ${x.humor ?? '—'} | ${x.kcal ?? '—'} | ${x.tapete_km ? fmt(x.tapete_km, 2) + ' km' : '—'} | ${hm(x.sono_min)} |`; }),
  ''].join('\n'));

// ── Despensa e receitas ───────────────────────────────────────────────────────
{
  const CATS = { frescos: 'Frescos', padaria: 'Padaria', mercearia: 'Mercearia', congelados: 'Congelados', higiene: 'Higiene', casa: 'Casa', outros: 'Outros' };
  const estado = (p) => (p.tem === false || p.qtd === 0 ? '❌ acabou' : p.qtd != null && p.minimo > 0 && p.qtd <= p.minimo ? '⚠️ no mínimo' : '✅');
  const out = [cabecalho({ tipo: 'despensa', produtos: despensa.length, em_falta: emFalta.length, tags: ['diario/despensa'] }), '# Despensa', '',
    '_Da casa partilhada. Para alterar, usa a app ou o bot._', ''];
  if (emFalta.length) out.push('## Em falta ou no mínimo', '', ...emFalta.map((p) => `- ${p.name}${p.qtd != null ? ` (${p.qtd}${p.unidade ? ' ' + p.unidade : ''}, mín. ${p.minimo ?? 0})` : ''}`), '');
  const grupos = porDia(despensa, (p) => p.cat || 'outros');
  for (const [cat, rot] of Object.entries(CATS)) {
    const ps = (grupos.get(cat) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
    if (!ps.length) continue;
    out.push(`## ${rot}`, '', '| Produto | Qtd | Mín. | Estado |', '|---|---|---|---|',
      ...ps.map((p) => `| ${p.name.replace(/\|/g, '/')} | ${p.qtd ?? '—'}${p.unidade ? ' ' + p.unidade : ''} | ${p.minimo ?? '—'} | ${estado(p)} |`), '');
  }
  if (casa?.evitar?.length) out.push('## A evitar', '', ...casa.evitar.map((e) => `- ${e.nome}${e.quem ? ` (${e.quem})` : ''}`), '');
  gravar('Despensa.md', out.join('\n'));
}
const ficheiroReceita = new Map(receitas.map((r) => [r, nomeFicheiro(r.nome)]));
for (const r of receitas) {
  const ing = Array.isArray(r.ingredientes) ? r.ingredientes.map((i) => `- ${typeof i === 'string' ? i : i.nome ?? JSON.stringify(i)}`) : r.ingredientes ? [String(r.ingredientes)] : [];
  const out = [cabecalho({ tipo: 'receita', nota_dono: r.nota_dono, nota_par: r.nota_par, tags: ['diario/receita'] }), `# ${r.nome}`, ''];
  if (ing.length) out.push('## Ingredientes', '', ...ing, '');
  if (r.notas) out.push('## Notas', '', String(r.notas), '');
  gravar(path.join('Receitas', ficheiroReceita.get(r) + '.md'), out.join('\n'));
}

// ── Caixa «Para a app» e índice ───────────────────────────────────────────────
gravar(path.join(CAIXA, 'LEIA-ME.md'), [cabecalho({ tipo: 'ajuda' }), '# Para a app', '',
  'Escreve aqui notas para os teus temas. Na exportação seguinte (de hora a hora, ou com duplo clique em `exportar-obsidian.cmd`) passam para a app e o ficheiro vai para `Enviadas/`.', '',
  '1. Cria uma nota nova nesta pasta.',
  '2. No topo, põe as propriedades:', '', '```', '---', 'tema: Nutricionista', 'enviar: false', '---', 'O texto da nota…', '```', '',
  '3. Quando estiver pronta, muda `enviar` para `true` (no Obsidian é uma caixa de verificação).', '',
  '- Sem `tema`, usa o nome do ficheiro como nome do tema.',
  '- Para criar um tema novo, acrescenta `novo_tema: true`.',
  '- Se algo correr mal, a nota fica aqui com uma propriedade `erro` a explicar porquê.',
  '- Enquanto `enviar` não for `true`, nada sai daqui: podes escrever à vontade.', '',
  '## Temas existentes', '', ...temas.filter((t) => t.estado !== 'resolvido').map((t) => `- ${t.titulo}`), ''].join('\n'));

const linhasEstado = Object.entries(ESTADOS).flatMap(([estado, rot]) => {
  const ts = temas.filter((t) => t.estado === estado);
  return ts.length ? [`### ${rot}`, ...ts.map((t) => `- ${link(ficheiroTema.get(t.id), t.titulo)}`
    + (t.proxima_verificacao && estado === 'ativo' ? ` · rever a ${t.proxima_verificacao}` : '')), ''] : [];
});
gravar('Diário de Vida.md', [cabecalho({ tipo: 'indice' }), '# Diário de Vida', '',
  '> Gerado pela exportação da app. Os ficheiros com `gerado: diario-de-vida` são reescritos a cada exportação:',
  '> edita na app, ou cria as tuas próprias notas noutros ficheiros (essas nunca são tocadas).', '',
  `- 📊 [[Painel]]: gráficos, alertas e últimos dias`,
  `- 🗓️ Resumos: ${link(semanaIso(HOJE), 'esta semana')} · ${link(mesAtual, 'este mês')} · ${meses.slice().reverse().map((m) => link(m, nomeMes(m))).join(' · ')}`,
  `- 🛒 [[Despensa]] (${despensa.length} produtos, ${emFalta.length} em falta)`,
  `- 🍲 Receitas: ${receitas.length ? receitas.map((r) => link(ficheiroReceita.get(r), r.nome)).join(' · ') : '_ainda nenhuma na app_'}`,
  `- ✍️ [[${CAIXA}/LEIA-ME|${CAIXA}]]: escrever notas para os temas a partir do Obsidian`, '',
  '## Temas', '', ...linhasEstado,
  '## Últimos registos', '', ...[...registos].reverse().filter((r) => r.data <= HOJE).slice(0, 14).map((r) => `- [[${r.data}]]`), ''].join('\n'));

const apagados = PASTAS_GERIDAS.reduce((n, p) => n + limparOrfaos(path.join(COFRE, p)), 0);
console.log(`Cofre: ${COFRE}`);
console.log(`${temas.length} temas, ${notas.length} notas, ${todosOsDias.length} dias, ${semanas.length} semanas, ${meses.length} meses, ${despensa.length} produtos, ${receitas.length} receitas`
  + ` · ${novos} novos, ${alterados} alterados, ${apagados} apagados` + (enviadas ? ` · ${enviadas} notas enviadas para a app` : ''));

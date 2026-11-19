#!/usr/bin/env node
// Exporta temas, notas dos temas e registos diários do Diário de Vida para um cofre do Obsidian.
// Só num sentido (Supabase → ficheiros .md). Os ficheiros gerados levam «gerado: diario-de-vida»
// no cabeçalho e são reescritos a cada exportação; o resto do cofre nunca é tocado.
//
// Uso:  node mcp/exportar-obsidian.mjs [pasta-do-cofre]
// Cofre por defeito: %USERPROFILE%\Documents\Diario-Obsidian (ou DIARIO_COFRE).
// Credenciais: DIARIO_EMAIL / DIARIO_PASSWORD; se faltarem, usa as do servidor MCP «diario» em ~/.claude.json.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const SUPABASE_URL = 'https://nocafjkyiaigxttwdkei.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JemTyDpY6iPhrpSAemaQDg_ws94_aBm'; // chave pública da app
const MARCA = 'gerado: diario-de-vida';
const COFRE = path.resolve(process.argv[2] || process.env.DIARIO_COFRE || path.join(os.homedir(), 'Documents', 'Diario-Obsidian'));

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

// ── Formatação ──────────────────────────────────────────────────────────────────
const nomeFicheiro = (s) => String(s).replace(/[\\/:*?"<>|#^[\]]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 100) || 'sem titulo';
const link = (ficheiro, titulo) => (ficheiro === titulo ? `[[${ficheiro}]]` : `[[${ficheiro}|${titulo}]]`);
const yaml =(v) => (typeof v === 'number' || typeof v === 'boolean') ? String(v) : JSON.stringify(String(v));
const cabecalho = (campos) => ['---', MARCA.replace(': ', ': '), ...Object.entries(campos)
  .filter(([, v]) => v !== null && v !== undefined && v !== '')
  .map(([k, v]) => Array.isArray(v) ? `${k}: [${v.map(yaml).join(', ')}]` : `${k}: ${yaml(v)}`), '---', ''].join('\n');
const vazio = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)
  || (typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(vazio)) || v === 0;
const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-PT', { timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit' });
const diaLisboa = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date(iso));
const HUMOR = { 1: 'em baixo', 2: 'assim assim', 3: 'neutro', 4: 'bem', 5: 'muito bem' };
const ESTADOS = { ativo: 'Ativos', pausado: 'Pausados', resolvido: 'Resolvidos' };

const ROTULOS = {
  journalEntry: 'Diário', gratitude: 'Gratidão', bestMoment: 'Melhor momento', dreams: 'Sonhos',
  sleepNotes: 'Notas do sono', workNotes: 'Notas do trabalho', workFocus: 'Foco no trabalho', workMood: 'Humor no trabalho',
  bathroomNotes: 'Notas (casa de banho)', intimacyNotes: 'Notas (intimidade)',
};
// Campos tratados à parte ou que não interessam no cofre.
const TRATADOS = new Set(['savedAt', 'workOff', 'workStart', 'workEnd', 'lunchStart', 'lunchEnd', 'lunchBreak', 'extraWork',
  'waterCount', 'waterGoal', 'weight', 'weightGoal', 'weightTime', 'weightDeadline', 'height', 'bedtime', 'waketime', 'sleepQual',
  'treadmillTime', 'treadmillIncline', 'treadmillDistance', 'meals', 'exercises', 'moodCheckin', 'selectedMood',
  'energyLevel', 'stressLevel', 'anxietyLevel', 'counters', 'lightAt', ...Object.keys(ROTULOS)]);
const REFEICOES = { breakfast: 'Pequeno-almoço', lunch: 'Almoço', snacks: 'Lanches', dinner: 'Jantar' };

function registoMd(dia, d, notasDoDia) {
  const humor = d.moodCheckin?.mood ?? num(d.selectedMood);
  const meta = {
    data: dia, tipo: 'registo', peso: num(d.weight), agua: num(d.waterCount) || null, humor,
    energia: num(d.energyLevel), stress: num(d.stressLevel), ansiedade: num(d.anxietyLevel),
    deitar: d.bedtime, acordar: d.waketime, qualidade_sono: num(d.sleepQual),
    trabalho: d.workOff || (d.workStart ? `${d.workStart}–${d.workEnd || '?'}` : null),
    tapete_km: num(d.treadmillDistance) || null, tapete_min: num(d.treadmillTime) || null, tags: ['diario/registo'],
  };
  const out = [cabecalho(meta), `# ${dia}`, ''];
  const sec = (titulo, linhas) => { linhas = linhas.filter(Boolean); if (linhas.length) out.push(`## ${titulo}`, ...linhas, ''); };

  sec('Humor', [d.moodCheckin && `- ${d.moodCheckin.mood} (${HUMOR[d.moodCheckin.mood] ?? '?'}) às ${hora(d.moodCheckin.at)}`
    + (d.moodCheckin.trigger ? ` — ${d.moodCheckin.trigger}` : '') + (d.moodCheckin.note ? `: ${d.moodCheckin.note}` : '')]);
  sec('Trabalho', [
    d.workOff && `- Folga: ${d.workOff}`,
    d.workStart && `- ${d.workStart} → ${d.workEnd || '?'}` + (d.lunchStart ? ` (almoço ${d.lunchStart}–${d.lunchEnd || '?'})` : ''),
    ...(d.extraWork ?? []).map((x) => `- Extra: ${x.mins} min · ${x.tipo || ''} ${x.nome || ''}${x.nota ? ` — ${x.nota}` : ''}`.replace(/\s+/g, ' ')),
  ]);
  sec('Sono', [(d.bedtime || d.waketime) && `- ${d.bedtime || '?'} → ${d.waketime || '?'}` + (d.sleepQual ? ` · qualidade ${d.sleepQual}` : '')]);
  sec('Corpo', [
    d.weight && `- Peso: ${d.weight} kg` + (d.weightTime ? ` às ${d.weightTime}` : '') + (d.weightGoal ? ` (meta ${d.weightGoal})` : ''),
    num(d.waterCount) ? `- Água: ${d.waterCount}/${d.waterGoal ?? '?'} copos` : null,
    num(d.treadmillDistance) ? `- Tapete: ${d.treadmillDistance} km em ${d.treadmillTime || '?'} min` + (d.treadmillIncline ? `, inclinação ${d.treadmillIncline}` : '') : null,
    ...(d.exercises ?? []).map((x) => `- Exercício: ${typeof x === 'string' ? x : JSON.stringify(x)}`),
  ]);
  const refeicoes = Object.entries(REFEICOES).flatMap(([k, rot]) => (d.meals?.[k] ?? [])
    .map((m) => `- ${rot}: ${m.name}${m.cal ? ` (${m.cal} kcal)` : ''}`));
  const totalCal = Object.values(d.meals ?? {}).flat().reduce((s, m) => s + (Number(m?.cal) || 0), 0);
  sec('Refeições', [...refeicoes, totalCal ? `- **Total: ${totalCal} kcal**` : null]);
  for (const [k, rot] of Object.entries(ROTULOS)) if (!vazio(d[k])) sec(rot, [String(d[k])]);
  const outros = Object.entries(d).filter(([k, v]) => !TRATADOS.has(k) && !vazio(v));
  sec('Outros', outros.map(([k, v]) => `- ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`));
  sec('Temas neste dia', notasDoDia.map((n) => `- ${link(n.ficheiro, n.titulo)}: ${n.texto.split('\n')[0].slice(0, 140)}`));
  return out.join('\n');
}

function temaMd(t, notas) {
  const meta = {
    tipo: 'tema', estado: t.estado, partilhado: t.partilhado, frequencia_dias: t.frequencia_dias,
    proxima_verificacao: t.proxima_verificacao, criado: t.criado_em && diaLisboa(t.criado_em),
    atualizado: t.atualizado_em && diaLisboa(t.atualizado_em), tags: ['diario/tema', `diario/tema/${t.estado}`],
  };
  const out = [cabecalho(meta), `# ${t.titulo}`, ''];
  if (t.descricao) out.push(t.descricao, '');
  if (t.contacto) out.push('## Contacto', t.contacto, '');
  out.push('## Notas', '');
  if (!notas.length) out.push('_Ainda sem notas._', '');
  for (const n of notas) {
    const dia = diaLisboa(n.data);
    const temHora = /T/.test(n.data) && hora(n.data) !== '00:00';
    out.push(`### [[${dia}]]${temHora ? ` · ${hora(n.data)}` : ''}${n.origem === 'hermes' ? ' · via Telegram' : ''}`, n.texto, '');
  }
  return out.join('\n');
}

// ── Escrita no cofre (só ficheiros com a marca) ───────────────────────────────
const escritos = new Set();
let novos = 0, alterados = 0;
function gravar(rel, conteudo) {
  const abs = path.join(COFRE, rel);
  escritos.add(path.normalize(abs));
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
    if (e.isDirectory()) apagados += limparOrfaos(abs);
    else if (e.name.endsWith('.md') && !escritos.has(path.normalize(abs)) && fs.readFileSync(abs, 'utf8').includes(MARCA)) {
      fs.rmSync(abs); apagados++;
    }
  }
  return apagados;
}

// ── Principal ─────────────────────────────────────────────────────────────────
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { email, password } = credenciais();
const { error: eLogin } = await sb.auth.signInWithPassword({ email, password });
if (eLogin) throw new Error('Login falhou: ' + eLogin.message);

async function todos(tabela, colunas, ordem) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from(tabela).select(colunas).order(ordem).range(de, de + 999);
    if (error) throw error;
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
}
const temas = await todos('temas', '*', 'titulo');
const notas = await todos('temas_notas', 'tema_id, data, texto, origem', 'data');
const registos = await todos('diario_registos', 'data, dados', 'data');

const ficheiroTema = new Map();
const usados = new Set();
for (const t of temas) {
  let nome = nomeFicheiro(t.titulo);
  if (usados.has(nome.toLowerCase())) nome += ` (${t.id.slice(0, 4)})`;
  usados.add(nome.toLowerCase());
  ficheiroTema.set(t.id, nome);
}

const notasPorDia = new Map();
for (const t of temas) {
  const doTema = notas.filter((n) => n.tema_id === t.id).sort((a, b) => b.data.localeCompare(a.data));
  gravar(path.join('Temas', ficheiroTema.get(t.id) + '.md'), temaMd(t, doTema));
  for (const n of doTema) {
    const dia = diaLisboa(n.data);
    if (!notasPorDia.has(dia)) notasPorDia.set(dia, []);
    notasPorDia.get(dia).push({ ficheiro: ficheiroTema.get(t.id), titulo: t.titulo, texto: n.texto });
  }
}

const diasComRegisto = new Set();
for (const r of registos) {
  diasComRegisto.add(r.data);
  gravar(path.join('Registos', r.data.slice(0, 4), r.data.slice(0, 7), r.data + '.md'), registoMd(r.data, r.dados || {}, notasPorDia.get(r.data) ?? []));
}
// Dias com notas de temas mas sem registo: nota curta para os links [[AAAA-MM-DD]] não ficarem vazios.
for (const [dia, ns] of notasPorDia) if (!diasComRegisto.has(dia)) {
  gravar(path.join('Registos', dia.slice(0, 4), dia.slice(0, 7), dia + '.md'), registoMd(dia, {}, ns));
}

const linhasEstado = Object.entries(ESTADOS).flatMap(([estado, rot]) => {
  const ts = temas.filter((t) => t.estado === estado);
  return ts.length ? [`### ${rot}`, ...ts.map((t) => `- ${link(ficheiroTema.get(t.id), t.titulo)}`
    + (t.proxima_verificacao && estado === 'ativo' ? ` · rever a ${t.proxima_verificacao}` : '')), ''] : [];
});
const ultimos = [...registos].reverse().slice(0, 14).map((r) => `- [[${r.data}]]`);
gravar('Diário de Vida.md', [cabecalho({ tipo: 'indice' }), '# Diário de Vida', '',
  '> Gerado pela exportação da app. Os ficheiros com `gerado: diario-de-vida` são reescritos a cada exportação:',
  '> edita na app, ou cria as tuas próprias notas noutros ficheiros (essas nunca são tocadas).', '',
  `Última exportação: ${new Date().toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon' })}`, '',
  '## Temas', '', ...linhasEstado, '## Últimos registos', '', ...ultimos, ''].join('\n'));

const apagados = limparOrfaos(path.join(COFRE, 'Temas')) + limparOrfaos(path.join(COFRE, 'Registos'));
console.log(`Cofre: ${COFRE}`);
console.log(`${temas.length} temas, ${notas.length} notas, ${registos.length} registos · ${novos} novos, ${alterados} alterados, ${apagados} apagados`);

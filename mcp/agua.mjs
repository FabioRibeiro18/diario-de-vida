// Água do dia, usada pelo alerta do Windows (Documents\Lembretes\agua.ps1).
// Uso:  node mcp/agua.mjs ler            → {"copos":3,"meta":15}
//       node mcp/agua.mjs somar <copos>  → soma copos de 200 ml ao registo de hoje (aceita meios, ex.: 2.5)
// Credenciais: DIARIO_EMAIL / DIARIO_PASSWORD; se faltarem, usa as do servidor MCP «diario» em ~/.claude.json.
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const META = 15; // 15 copos de 200 ml = 3 L
const sb = createClient('https://nocafjkyiaigxttwdkei.supabase.co', 'sb_publishable_JemTyDpY6iPhrpSAemaQDg_ws94_aBm', {
  auth: { persistSession: false, autoRefreshToken: false },
});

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

const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10); };

const [acao, quant] = process.argv.slice(2);
try {
  const { data: s, error: eLogin } = await sb.auth.signInWithPassword(credenciais());
  if (eLogin) throw eLogin;
  const dia = hoje();
  const { data: atual, error: e1 } = await sb.from('diario_registos').select('dados, versao').eq('data', dia).maybeSingle();
  if (e1) throw e1;
  const dados = atual?.dados || {};
  let copos = Number(dados.waterCount) || 0;

  if (acao === 'somar') {
    const n = Number(quant);
    if (!Number.isFinite(n) || n === 0) throw new Error('Quantidade inválida: ' + quant);
    copos = Math.max(0, copos + n); // negativo serve para corrigir um copo a mais
    // Mesmo caminho que a app do computador (função merge_dia), para a versão do dia avançar como lá.
    const patch = { waterCount: copos, waterGoal: Math.max(Number(dados.waterGoal) || 0, META), savedAt: new Date().toISOString() };
    const { error } = await sb.rpc('merge_dia', { p_data: dia, p_patch: patch, p_base_versao: atual?.versao ?? null });
    if (error) throw error;
  } else if (acao !== 'ler') {
    throw new Error('Uso: node agua.mjs ler | somar <copos>');
  }
  console.log(JSON.stringify({ copos, meta: Math.max(Number(dados.waterGoal) || 0, META) }));
} catch (e) {
  console.error(String(e.message || e));
  process.exit(1);
}

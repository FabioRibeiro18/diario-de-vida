// Recebe uma versão nova da app (instalador, assinatura ou latest.json) e grava-a no espaço privado 'versoes'.
// Só aceita quem apresentar o segredo de envio; aqui só se guarda o resumo SHA-256 dele.
// Publicada com verify_jwt = false: a autenticação é o segredo.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const NOME = /^[A-Za-z0-9._ -]{1,120}$/

async function sha256(texto: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('método', { status: 405 })
  const segredo = req.headers.get('x-segredo') ?? ''
  const nome = new URL(req.url).searchParams.get('nome') ?? ''
  if (!segredo || !NOME.test(nome) || nome.includes('..')) return new Response('pedido inválido', { status: 400 })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data, error } = await admin.from('versoes_envio').select('segredo_hash').eq('id', true).maybeSingle()
  if (error || !data) return new Response('sem configuração', { status: 500 })
  if (!iguais(await sha256(segredo), data.segredo_hash)) return new Response('recusado', { status: 403 })
  const corpo = new Uint8Array(await req.arrayBuffer())
  if (!corpo.length) return new Response('vazio', { status: 400 })
  const tipo = nome.endsWith('.json') ? 'application/json' : nome.endsWith('.exe') ? 'application/vnd.microsoft.portable-executable' : 'text/plain'
  const up = await admin.storage.from('versoes').upload(nome, corpo, { upsert: true, contentType: tipo, cacheControl: '0' })
  if (up.error) return new Response(up.error.message, { status: 500 })
  return new Response(JSON.stringify({ ok: true, nome, bytes: corpo.length }), { headers: { 'content-type': 'application/json' } })
})

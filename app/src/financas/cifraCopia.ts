import { normalizarEstado, type EstadoFinancas } from './movimentos'

// Cópia das Finanças protegida por uma palavra-passe que só a pessoa conhece. Ao contrário do
// cofre do Windows, abre noutro computador. A palavra-passe nunca é guardada: sem ela não há cópia.

const ITERACOES = 600_000
export const PASSE_MINIMA = 12

type Ficheiro = { app: 'diario-de-vida-financas'; v: 1; iteracoes: number; sal: string; iv: string; dados: string }

const paraB64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(''))
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function chave(passe: string, sal: Uint8Array<ArrayBuffer>, iteracoes: number) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passe), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteracoes }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function cifrarCopia(estado: EstadoFinancas, passe: string, iteracoes = ITERACOES): Promise<string> {
  if (passe.length < PASSE_MINIMA) throw new Error(`A palavra-passe tem de ter pelo menos ${PASSE_MINIMA} caracteres.`)
  const sal = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chave(passe, sal, iteracoes), new TextEncoder().encode(JSON.stringify(estado)))
  const ficheiro: Ficheiro = { app: 'diario-de-vida-financas', v: 1, iteracoes, sal: paraB64(sal), iv: paraB64(iv), dados: paraB64(new Uint8Array(cifrado)) }
  return JSON.stringify(ficheiro)
}

export async function decifrarCopia(texto: string, passe: string): Promise<EstadoFinancas> {
  let f: Partial<Ficheiro>
  try {
    f = JSON.parse(texto) as Partial<Ficheiro>
  } catch {
    throw new Error('Este ficheiro não é uma cópia das Finanças.')
  }
  // o limite impede que um ficheiro alterado bloqueie a app com um número enorme
  if (f.app !== 'diario-de-vida-financas' || f.v !== 1 || !f.sal || !f.iv || !f.dados || !Number.isInteger(f.iteracoes) || f.iteracoes! < 1 || f.iteracoes! > 5_000_000) {
    throw new Error('Este ficheiro não é uma cópia das Finanças.')
  }
  let claro: ArrayBuffer
  try {
    claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(f.iv) }, await chave(passe, deB64(f.sal), f.iteracoes!), deB64(f.dados))
  } catch {
    throw new Error('A palavra-passe está errada, ou o ficheiro foi alterado.')
  }
  return normalizarEstado(new TextDecoder().decode(claro))
}

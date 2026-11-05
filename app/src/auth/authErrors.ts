export function mensagemDeErro(erro: unknown): string {
  const msg = erro instanceof Error ? erro.message : String(erro ?? '')
  if (msg.includes('Invalid login credentials')) return 'Email ou palavra-passe incorretos. Confirma e tenta de novo.'
  if (msg.includes('Email not confirmed')) return 'Confirma primeiro o teu email.'
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'Sem ligação. Verifica a internet e tenta de novo.'
  return 'Não foi possível entrar. Tenta de novo.'
}

export function mensagemDeErro(erro: unknown): string {
  const msg = erro instanceof Error ? erro.message : String(erro ?? '')
  if (msg.includes('Invalid login credentials')) return 'Email ou palavra-passe incorretos. Confirma e tenta de novo.'
  if (msg.includes('Email not confirmed')) return 'Confirma primeiro o teu email.'
  if (msg.includes('User already registered')) return 'Este email já está registado. Tenta entrar.'
  if (/rate limit/i.test(msg)) return 'Foram pedidos demasiados emails. Tenta de novo daqui a cerca de uma hora.'
  if (/different from the old/i.test(msg)) return 'Escolhe uma palavra-passe diferente da atual.'
  if (/password/i.test(msg) && /(weak|short|least)/i.test(msg)) return 'Escolhe uma palavra-passe mais forte, com pelo menos 6 caracteres.'
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return 'Sem ligação. Verifica a internet e tenta de novo.'
  return 'Não foi possível concluir. Tenta de novo.'
}

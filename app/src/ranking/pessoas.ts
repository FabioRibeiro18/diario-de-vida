export type LinhaRanking = { pos: number; nome: string; valor: number; eu: boolean }
export type Pessoa = { nome: string; eu: boolean; km: number; min: number; dias: number }

// Junta as três listas numa ficha por pessoa, a pessoa da sessão primeiro.
export function juntarPessoas(km: LinhaRanking[], min: LinhaRanking[], dias: LinhaRanking[]): Pessoa[] {
  const pessoas = new Map<string, Pessoa>()
  const ficha = (l: LinhaRanking) => {
    const p = pessoas.get(l.nome) ?? { nome: l.nome, eu: l.eu, km: 0, min: 0, dias: 0 }
    pessoas.set(l.nome, p)
    return p
  }
  km.forEach((l) => { ficha(l).km = l.valor })
  min.forEach((l) => { ficha(l).min = l.valor })
  dias.forEach((l) => { ficha(l).dias = l.valor })
  return [...pessoas.values()].sort((a, b) => Number(b.eu) - Number(a.eu) || a.nome.localeCompare(b.nome))
}

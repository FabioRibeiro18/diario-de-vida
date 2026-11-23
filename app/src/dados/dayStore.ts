// Guarda os registos diários: mostra logo as alterações, envia-as por fila
// e sobrevive a falhas de rede e a fechar a app.
//
// Envia só os campos alterados. O merge_dia junta-os no servidor, por isso esta
// app pode conviver com a app antiga sem apagar campos que ainda não conhece.

export type DayData = Record<string, unknown>

export type RemoteDay = { date: string; dados: DayData; versao: number }

export type RemoteDays = {
  fetchRange(from: string, to: string): Promise<RemoteDay[]>
  mergeDay(date: string, patch: DayData, baseVersao: number | null): Promise<{ versao: number; dados: DayData }>
}

export type KeyValue = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error'

export type DayStore = {
  getDay(date: string): DayData
  daysBetween(from: string, to: string): { data: string; dados: DayData }[]
  update(date: string, patch: DayData): void
  // Soma ao valor que estiver na nuvem quando o envio sair (ex.: +1 copo), em vez de
  // gravar um total que pode já estar desatualizado se outro sítio gravou entretanto.
  add(date: string, campo: string, delta: number): void
  refresh(from: string, to: string): Promise<void>
  retry(): Promise<void>
  status(): SyncStatus
  pendingCount(): number
  // a razão real da última falha de envio, para não dizer "sem ligação" quando é outra coisa
  lastError(): string | null
  subscribe(listener: () => void): () => void
  // muda sempre que há algo novo para mostrar
  version(): number
}

type Job = { date: string; patch: DayData; soma?: Record<string, number> }
type Estado = { days: Record<string, { dados: DayData; versao: number | null }>; queue: Job[] }

type Options = {
  remote: RemoteDays
  storage: KeyValue
  uid: string
  now?: () => Date
  setTimer?: (fn: () => void, ms: number) => void
}

export function isNetworkError(erro: unknown): boolean {
  const msg = erro instanceof Error ? erro.message : String(erro)
  return /failed to fetch|networkerror|network request failed|load failed|timeout/i.test(msg)
}

export function createDayStore({ remote, storage, uid, now = () => new Date(), setTimer = setTimeout }: Options): DayStore {
  const chave = `dv2:${uid}:dias`
  const estado = carregar()
  const listeners = new Set<() => void>()
  let aEnviar: Job | null = null
  let drenagem: Promise<void> | null = null
  let falha: 'offline' | 'error' | null = null
  let ultimoErro: string | null = null
  let tentativas = 0
  let temporizador = false
  let versao = 0

  function carregar(): Estado {
    try {
      const v = JSON.parse(storage.getItem(chave) ?? 'null') as Partial<Estado> | null
      if (v && typeof v === 'object') return { days: v.days ?? {}, queue: Array.isArray(v.queue) ? v.queue : [] }
    } catch {
      // cópia local corrompida: a nuvem repõe os dados no próximo refresh
    }
    return { days: {}, queue: [] }
  }

  function guardar() {
    try {
      storage.setItem(chave, JSON.stringify(estado))
    } catch (e) {
      console.error('Não foi possível guardar a cópia local', e)
    }
  }

  function avisar() {
    versao += 1
    listeners.forEach((f) => f())
  }

  const numero = (v: unknown) => Number(v) || 0

  // Aplica por ordem os envios ainda por fazer deste dia sobre os dados de base.
  function comPendentes(date: string, base: DayData): DayData {
    const r = { ...base }
    for (const j of estado.queue) {
      if (j.date !== date) continue
      Object.assign(r, j.patch)
      for (const [k, d] of Object.entries(j.soma ?? {})) r[k] = Math.max(0, numero(r[k]) + d)
    }
    return r
  }

  // Junta o job b ao a (a vem antes): um valor fixo em b anula as somas de a para esse campo.
  function juntar(a: Job, b: Job) {
    const soma = { ...(a.soma ?? {}) }
    for (const k of Object.keys(b.patch)) delete soma[k]
    for (const [k, d] of Object.entries(b.soma ?? {})) soma[k] = (soma[k] ?? 0) + d
    a.patch = { ...a.patch, ...b.patch }
    if (Object.keys(soma).length) a.soma = soma
    else delete a.soma
  }

  function enfileirar(job: Job) {
    const ultimo = estado.queue[estado.queue.length - 1]
    if (ultimo && ultimo.date === job.date && ultimo !== aEnviar) juntar(ultimo, job)
    else estado.queue.push(job)
  }

  // As somas são resolvidas contra o valor atual da nuvem, mesmo antes de enviar.
  async function resolver(job: Job): Promise<DayData> {
    if (!job.soma || !Object.keys(job.soma).length) return job.patch
    const [atual] = await remote.fetchRange(job.date, job.date)
    const patch = { ...job.patch }
    for (const [k, d] of Object.entries(job.soma)) {
      const base = k in job.patch ? job.patch[k] : atual?.dados[k]
      patch[k] = Math.max(0, numero(base) + d)
    }
    return patch
  }

  // Alterações feitas durante um envio que falhou seguem juntas na próxima tentativa.
  function juntarEnviosDoMesmoDia() {
    estado.queue = estado.queue.reduce<Job[]>((fila, job) => {
      const anterior = fila[fila.length - 1]
      if (anterior?.date === job.date) juntar(anterior, job)
      else fila.push(job)
      return fila
    }, [])
  }

  function registarFalha(erro: unknown) {
    falha = isNetworkError(erro) ? 'offline' : 'error'
    ultimoErro = erro instanceof Error ? erro.message : String(erro)
    console.error('Envio do dia falhou:', erro)
    try {
      storage.setItem(`${chave}-erro`, JSON.stringify({ em: now().toISOString(), erro: ultimoErro }))
    } catch {
      // só serve para diagnóstico
    }
  }

  function agendarNovaTentativa() {
    if (temporizador) return
    temporizador = true
    tentativas += 1
    const espera = Math.min(300_000, 1000 * 2 ** Math.min(tentativas, 9))
    setTimer(() => {
      temporizador = false
      void drenar()
    }, espera)
  }

  function drenar(): Promise<void> {
    if (drenagem) return drenagem
    drenagem = (async () => {
      try {
        while (estado.queue.length) {
          const job = estado.queue[0]
          aEnviar = job
          avisar()
          try {
            const patch = await resolver(job)
            const r = await remote.mergeDay(job.date, patch, estado.days[job.date]?.versao ?? null)
            estado.queue.shift()
            estado.days[job.date] = { dados: comPendentes(job.date, r.dados), versao: r.versao }
            falha = null
            ultimoErro = null
            tentativas = 0
            guardar()
          } catch (e) {
            aEnviar = null
            juntarEnviosDoMesmoDia()
            guardar()
            registarFalha(e)
            agendarNovaTentativa()
            return
          } finally {
            aEnviar = null
          }
        }
      } finally {
        drenagem = null
        avisar()
      }
    })()
    return drenagem
  }

  return {
    getDay(date) {
      return estado.days[date]?.dados ?? {}
    },

    daysBetween(from, to) {
      return Object.keys(estado.days)
        .filter((d) => d >= from && d <= to)
        .sort()
        .map((d) => ({ data: d, dados: estado.days[d].dados }))
    },

    update(date, patch) {
      const completo = { ...patch, savedAt: now().toISOString() }
      const dia = estado.days[date] ?? { dados: {}, versao: null }
      estado.days[date] = { ...dia, dados: { ...dia.dados, ...completo } }
      enfileirar({ date, patch: completo })
      guardar()
      avisar()
      void drenar()
    },

    add(date, campo, delta) {
      const dia = estado.days[date] ?? { dados: {}, versao: null }
      const savedAt = now().toISOString()
      estado.days[date] = { ...dia, dados: { ...dia.dados, [campo]: Math.max(0, numero(dia.dados[campo]) + delta), savedAt } }
      enfileirar({ date, patch: { savedAt }, soma: { [campo]: delta } })
      guardar()
      avisar()
      void drenar()
    },

    async refresh(from, to) {
      try {
        const dias = await remote.fetchRange(from, to)
        for (const d of dias) {
          estado.days[d.date] = { dados: comPendentes(d.date, d.dados), versao: d.versao }
        }
        if (!estado.queue.length) falha = null
        guardar()
      } catch (e) {
        registarFalha(e)
      }
      avisar()
    },

    retry() {
      return drenar()
    },

    status() {
      if (aEnviar) return 'syncing'
      if (falha) return falha
      return estado.queue.length ? 'syncing' : 'synced'
    },

    pendingCount() {
      return estado.queue.length
    },

    lastError() {
      return ultimoErro
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    version() {
      return versao
    },
  }
}

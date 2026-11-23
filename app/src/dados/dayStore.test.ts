import { describe, expect, it, vi } from 'vitest'
import { createDayStore, type DayData, type KeyValue, type RemoteDays } from './dayStore'

const DIA = '2026-11-05'
const AGORA = new Date('2026-11-05T10:00:00.000Z')

function memoria(): KeyValue {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }
}

// Faz o mesmo que o merge_dia: junta os campos e sobe a versão.
function servidor(inicial: DayData = {}, versao = 3) {
  const s = { dados: { ...inicial }, versao, offline: false, erro: null as Error | null }
  const mergeDay = vi.fn<RemoteDays['mergeDay']>(async (_d, patch) => {
    if (s.offline) throw new TypeError('Failed to fetch')
    if (s.erro) throw s.erro
    s.dados = { ...s.dados, ...patch }
    s.versao += 1
    return { versao: s.versao, dados: { ...s.dados } }
  })
  const fetchRange = vi.fn<RemoteDays['fetchRange']>(async () => {
    if (s.offline) throw new TypeError('Failed to fetch')
    return [{ date: DIA, dados: { ...s.dados }, versao: s.versao }]
  })
  return { s, remote: { mergeDay, fetchRange } }
}

function criar(remote: RemoteDays, storage = memoria(), uid = 'u1') {
  return createDayStore({ remote, storage, uid, now: () => AGORA, setTimer: () => {} })
}

describe('createDayStore', () => {
  it('envia só os campos alterados, com a versão conhecida', async () => {
    const { remote } = servidor({ waterCount: 1, journalEntry: 'antigo' })
    const store = criar(remote)
    await store.refresh(DIA, DIA)
    store.update(DIA, { waterCount: 2 })
    await store.retry()
    expect(remote.mergeDay).toHaveBeenCalledWith(DIA, { waterCount: 2, savedAt: AGORA.toISOString() }, 3)
  })

  it('não perde campos que a app ainda não conhece', async () => {
    const { s, remote } = servidor({ campoDaAppAntiga: 'manter' })
    const store = criar(remote)
    await store.refresh(DIA, DIA)
    store.update(DIA, { waterCount: 2 })
    await store.retry()
    expect(s.dados.campoDaAppAntiga).toBe('manter')
    expect(store.getDay(DIA).campoDaAppAntiga).toBe('manter')
    expect(store.status()).toBe('synced')
  })

  it('adota o que outra app gravou entretanto', async () => {
    const { s, remote } = servidor({ waterCount: 1 })
    const store = criar(remote)
    await store.refresh(DIA, DIA)
    s.dados.weight = '80'
    store.update(DIA, { waterCount: 2 })
    await store.retry()
    expect(store.getDay(DIA)).toMatchObject({ weight: '80', waterCount: 2 })
  })

  it('mostra a alteração logo e mantém-na sem rede', async () => {
    const { s, remote } = servidor()
    s.offline = true
    const store = criar(remote)
    store.update(DIA, { waterCount: 5 })
    expect(store.getDay(DIA).waterCount).toBe(5)
    await store.retry()
    expect(store.status()).toBe('offline')
    expect(store.pendingCount()).toBe(1)
  })

  it('guarda a razão real de uma falha que não é de rede e esquece-a quando envia', async () => {
    const { s, remote } = servidor()
    s.erro = new Error('sem sessão')
    const storage = memoria()
    const store = criar(remote, storage)
    store.update(DIA, { waterCount: 5 })
    await store.retry()
    expect(store.status()).toBe('error')
    expect(store.lastError()).toBe('sem sessão')
    expect(storage.getItem('dv2:u1:dias-erro')).toContain('sem sessão')
    s.erro = null
    await store.retry()
    expect(store.lastError()).toBeNull()
    expect(store.pendingCount()).toBe(0)
  })

  it('envia o que ficou pendente depois de fechar e voltar a abrir', async () => {
    const { s, remote } = servidor()
    const storage = memoria()
    s.offline = true
    const primeira = criar(remote, storage)
    primeira.update(DIA, { waterCount: 5 })
    await primeira.retry()
    s.offline = false
    const segunda = criar(remote, storage)
    expect(segunda.getDay(DIA).waterCount).toBe(5)
    await segunda.retry()
    expect(s.dados.waterCount).toBe(5)
    expect(segunda.pendingCount()).toBe(0)
  })

  it('junta várias alterações offline do mesmo dia num só envio', async () => {
    const { s, remote } = servidor()
    s.offline = true
    const store = criar(remote)
    store.update(DIA, { waterCount: 1 })
    await store.retry()
    store.update(DIA, { waterCount: 2 })
    store.update(DIA, { weight: '80' })
    await store.retry()
    remote.mergeDay.mockClear()
    s.offline = false
    await store.retry()
    expect(remote.mergeDay).toHaveBeenCalledTimes(1)
    expect(s.dados).toMatchObject({ waterCount: 2, weight: '80' })
  })

  it('não perde uma alteração feita enquanto outra está a ser enviada', async () => {
    const { s, remote } = servidor()
    const store = criar(remote)
    store.update(DIA, { waterCount: 1 })
    store.update(DIA, { waterCount: 2 })
    await store.retry()
    expect(s.dados.waterCount).toBe(2)
    expect(store.getDay(DIA).waterCount).toBe(2)
    expect(store.pendingCount()).toBe(0)
  })

  it('o refresh não apaga alterações por enviar', async () => {
    const { s, remote } = servidor({ waterCount: 1, weight: '80' })
    const store = criar(remote)
    s.offline = true
    store.update(DIA, { waterCount: 9 })
    await store.retry()
    s.offline = false
    remote.mergeDay.mockImplementationOnce(() => new Promise(() => {}))
    await store.refresh(DIA, DIA)
    expect(store.getDay(DIA)).toMatchObject({ waterCount: 9, weight: '80' })
  })

  it('distingue erro do servidor de falta de rede e mantém o pedido', async () => {
    const { s, remote } = servidor()
    s.erro = new Error('permission denied')
    const store = criar(remote)
    store.update(DIA, { waterCount: 1 })
    await store.retry()
    expect(store.status()).toBe('error')
    expect(store.pendingCount()).toBe(1)
  })

  it('lista os dias de um intervalo por ordem', async () => {
    const { remote } = servidor()
    const store = criar({ ...remote, mergeDay: () => new Promise(() => {}) })
    store.update('2026-03-02', { a: 1 })
    store.update('2026-03-01', { a: 2 })
    store.update('2026-02-01', { a: 3 })
    expect(store.daysBetween('2026-03-01', '2026-03-31').map((d) => d.data)).toEqual(['2026-03-01', '2026-03-02'])
  })

  it('mantém os dados de cada conta separados', () => {
    const { remote } = servidor()
    const storage = memoria()
    criar({ ...remote, mergeDay: () => new Promise(() => {}) }, storage, 'u1').update(DIA, { waterCount: 7 })
    expect(criar(remote, storage, 'u2').getDay(DIA)).toEqual({})
  })

  it('recupera de uma cópia local corrompida', () => {
    const { remote } = servidor()
    const storage = memoria()
    storage.setItem('dv2:u1:dias', '{partido')
    expect(criar(remote, storage).getDay(DIA)).toEqual({})
  })

  it('soma copos à água que está na nuvem, mesmo se outro sítio gravou entretanto', async () => {
    const { s, remote } = servidor({ waterCount: 1 })
    const store = criar(remote)
    await store.refresh(DIA, DIA)
    s.offline = true
    store.add(DIA, 'waterCount', 1)
    await store.retry()
    expect(store.getDay(DIA).waterCount).toBe(2)
    // o alerta do Windows grava 2 copos enquanto a app está sem rede
    s.offline = false
    s.dados.waterCount = 3
    await store.retry()
    expect(s.dados.waterCount).toBe(4)
    expect(store.getDay(DIA).waterCount).toBe(4)
  })

  it('junta somas seguidas e respeita um valor fixo posterior', async () => {
    const { s, remote } = servidor({ waterCount: 5 })
    const store = criar(remote)
    s.offline = true
    store.add(DIA, 'waterCount', 1)
    await store.retry()
    store.add(DIA, 'waterCount', 2)
    await store.retry()
    s.offline = false
    await store.retry()
    expect(s.dados.waterCount).toBe(8)
    s.offline = true
    store.add(DIA, 'waterCount', 1)
    store.update(DIA, { waterCount: 0 })
    await store.retry()
    s.offline = false
    await store.retry()
    expect(s.dados.waterCount).toBe(0)
  })

  it('nunca desce a água abaixo de zero', async () => {
    const { s, remote } = servidor({ waterCount: 0 })
    const store = criar(remote)
    store.add(DIA, 'waterCount', -1)
    await store.retry()
    expect(s.dados.waterCount).toBe(0)
  })
})

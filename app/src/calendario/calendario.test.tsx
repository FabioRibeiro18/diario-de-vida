import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CalendarioPage } from './CalendarioPage'
import { MesCalendario } from './MesCalendario'
import { avisosDevidos, diasDoMes, guardarAvisados, guardarMinutosAviso, lerAvisados, lerMinutosAviso } from './avisosEventos'
import { lerEventosGoogle, type ApiGoogle } from './googleCalendar'
import { fimDoEvento, gerarIcs, novoEventoPessoal, recolherEventos, urlGoogle, validarPessoais } from './calendario'

const HOJE = '2026-11-05' // quinta-feira

describe('eventos', () => {
  it('cria treinos do plano, sem descansos nem dias passados', () => {
    const plano = '2026-11-04: 30 min\n2026-11-05: 40 min, 5 km\n2026-11-06: Descanso\n2026-11-07: 20 min'
    const r = recolherEventos(plano, { treino: { hora: '07:30' } }, HOJE)
    expect(r.map((e) => e.data)).toEqual([HOJE, '2026-11-07'])
    expect(r[0]).toMatchObject({ titulo: 'Treino · 5 km', inicio: '07:30', fim: '08:10' })
  })

  it('usa pelo menos 10 min e 18:00 por defeito', () => {
    expect(recolherEventos('2026-11-05: 5 min', null, HOJE)[0]).toMatchObject({ inicio: '18:00', fim: '18:10' })
  })

  it('cria pesagens no dia configurado, nas duas semanas seguintes', () => {
    const r = recolherEventos(null, { pesoSemana: { dia: 0, hora: '09:00' } }, HOJE)
    expect(r.map((e) => e.data)).toEqual(['2026-11-08', '2026-11-15'])
    expect(recolherEventos(null, { pesoSemana: { enabled: false, dia: 0 } }, HOJE)).toEqual([])
  })

  it('atravessa a meia-noite', () => {
    expect(fimDoEvento(HOJE, '23:50', 30)).toEqual({ data: '2026-11-06', hora: '00:20' })
  })

  it('cria o link do Google com datas no formato certo', () => {
    const url = new URL(urlGoogle(recolherEventos('2026-11-05: 30 min', null, HOJE)[0]))
    expect(url.hostname).toBe('calendar.google.com')
    expect(url.searchParams.get('dates')).toBe('20261105T180000/20261105T183000')
    expect(url.searchParams.get('ctz')).toBe('Europe/Lisbon')
  })
})

describe('gerarIcs', () => {
  const ev = recolherEventos('2026-11-05: 30 min, 5 km', null, HOJE)
  const ics = gerarIcs(ev, new Date('2026-11-05T10:00:00.000Z'))

  it('gera um calendário válido', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics).toContain('DTSTART;TZID=Europe/Lisbon:20261105T180000')
    expect(ics).toContain('DTSTAMP:20261105T100000Z')
    expect(ics).toContain('UID:dv-treino-2026-11-05@diariodevida.local')
  })

  it('escapa carateres especiais', () => {
    expect(gerarIcs([{ ...ev[0], titulo: 'a,b;c' }], new Date())).toContain('SUMMARY:a\\,b\\;c')
  })

  it('não tem linhas com mais de 75 bytes', () => {
    const longo = gerarIcs([{ ...ev[0], detalhes: 'ção '.repeat(60) }], new Date())
    const enc = new TextEncoder()
    for (const l of longo.split('\r\n')) expect(enc.encode(l).length).toBeLessThanOrEqual(75)
    expect(longo.replace(/\r\n /g, '')).toContain('ção '.repeat(60).trim())
  })
})

describe('CalendarioPage', () => {
  it('abre o Google e guarda o ficheiro', async () => {
    const abrir = vi.fn(async () => {})
    const guardar = vi.fn()
    const carregar = vi.fn(async () => ({ plano: '2026-11-05: 30 min', preferencias: null }))
    render(<CalendarioPage hoje={HOJE} carregar={carregar} abrirExterno={abrir} guardarFicheiro={guardar} guardarPessoais={vi.fn()} />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /ao Google Calendar/ }))
    expect(abrir.mock.calls[0]).toEqual([expect.stringContaining('calendar.google.com')])
    await user.click(screen.getByRole('button', { name: /Descarregar/ }))
    expect(guardar.mock.calls[0][0]).toBe('diario-de-vida.ics')
  })

  it('explica falhas e ausência de eventos', async () => {
    render(<CalendarioPage hoje={HOJE} carregar={vi.fn().mockRejectedValue(new Error('x'))} abrirExterno={vi.fn()} guardarFicheiro={vi.fn()} guardarPessoais={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('internet')
  })

  it('mostra quando não há eventos', async () => {
    render(<CalendarioPage hoje={HOJE} carregar={async () => ({ plano: null, preferencias: null })} abrirExterno={vi.fn()} guardarFicheiro={vi.fn()} guardarPessoais={vi.fn()} />)
    expect(await screen.findByText(/Ainda não há eventos/)).toBeInTheDocument()
  })

  it('cria e apaga um evento, e guarda na conta', async () => {
    const guardar = vi.fn(async () => {})
    render(<CalendarioPage hoje={HOJE} carregar={async () => ({ plano: null, preferencias: null })} abrirExterno={vi.fn()} guardarFicheiro={vi.fn()} guardarPessoais={guardar} />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Título'), 'Consulta')
    await user.click(screen.getByRole('button', { name: 'Criar evento' }))
    expect(await screen.findByText('Consulta')).toBeInTheDocument()
    expect(guardar).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Apagar Consulta' }))
    expect(await screen.findByText(/Ainda não há eventos/)).toBeInTheDocument()
  })

  it('não cria sem título e avisa se não conseguir guardar', async () => {
    const guardar = vi.fn().mockRejectedValue(new Error('rede'))
    render(<CalendarioPage hoje={HOJE} carregar={async () => ({ plano: null, preferencias: null })} abrirExterno={vi.fn()} guardarFicheiro={vi.fn()} guardarPessoais={guardar} />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Criar evento' }))
    expect(screen.getByRole('alert')).toHaveTextContent('título')
    await user.type(screen.getByLabelText('Título'), 'Consulta')
    await user.click(screen.getByRole('button', { name: 'Criar evento' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('internet')
    expect(screen.getByLabelText('Título')).toHaveValue('Consulta')
  })
})

describe('eventos pessoais', () => {
  const evento = { id: 'a', titulo: 'Dentista', data: '2026-11-06', inicio: '10:00', minutos: 30, notas: '' }

  it('entram na lista e no ficheiro, sem os passados', () => {
    const r = recolherEventos(null, null, HOJE, [evento, { ...evento, id: 'b', data: '2026-11-01' }])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ tipo: 'pessoal', fim: '10:30' })
    expect(gerarIcs(r, new Date())).toContain('UID:dv-pessoal-a@')
  })

  it('valida o que é escrito e o que vem da conta', () => {
    const base = { titulo: 'X', data: HOJE, inicio: '10:00', minutos: '30', notas: '' }
    expect(novoEventoPessoal(base, HOJE, 'i')).toHaveProperty('evento')
    expect(novoEventoPessoal({ ...base, titulo: ' ' }, HOJE, 'i')).toHaveProperty('erro')
    expect(novoEventoPessoal({ ...base, data: '2026-11-01' }, HOJE, 'i')).toHaveProperty('erro')
    expect(novoEventoPessoal({ ...base, minutos: '0' }, HOJE, 'i')).toHaveProperty('erro')
    expect(validarPessoais([evento, { id: 1 }, null])).toEqual([evento])
    expect(validarPessoais('x')).toEqual([])
  })
})

describe('Google Calendar', () => {
  const RESPOSTA = JSON.stringify({ items: [
    { id: 'a1', status: 'confirmed', summary: 'Dentista', description: '<b>Levar</b> exames', start: { dateTime: '2026-11-07T10:00:00Z', timeZone: 'Europe/Lisbon' }, end: { dateTime: '2026-11-07T10:30:00Z' } },
    { id: 'a2', summary: 'Feriado', start: { date: '2026-12-01' }, end: { date: '2026-12-02' } },
    { id: 'a3', status: 'cancelled', summary: 'Cancelado', start: { date: '2026-12-03' }, end: { date: '2026-12-04' } },
    { id: 'a4', start: { dateTime: '2026-11-08T09:00:00+00:00' }, end: { dateTime: '2026-11-08T09:30:00+00:00' } },
    { summary: 'Sem id' },
  ] })

  it('lê eventos com hora, de dia inteiro e sem título, e ignora cancelados', () => {
    const e = lerEventosGoogle(RESPOSTA)
    expect(e.map((x) => x.id)).toEqual(['a1', 'a2', 'a4'])
    expect(e[0]).toMatchObject({ tipo: 'google', titulo: 'Dentista', data: '2026-11-07', inicio: '10:00', fim: '10:30', detalhes: 'Levar exames' })
    expect(e[1]).toMatchObject({ inicio: '', data: '2026-12-01' })
    expect(e[2].titulo).toBe('(Sem título)')
    expect(lerEventosGoogle('lixo')).toEqual([])
  })

  const api = (ligado: boolean, extra: Partial<ApiGoogle> = {}): ApiGoogle => ({
    estado: vi.fn(async () => ligado),
    ligar: vi.fn(async () => {}),
    desligar: vi.fn(async () => {}),
    eventos: vi.fn(async () => RESPOSTA),
    criar: vi.fn(async () => 'novo'),
    apagar: vi.fn(async () => {}),
    ...extra,
  })
  const montar = (g: ApiGoogle, pessoais: { id: string; titulo: string; data: string; inicio: string; minutos: number; notas: string }[] = []) => {
    const guardarPessoais = vi.fn(async () => {})
    render(<CalendarioPage hoje={HOJE} carregar={async () => ({ plano: null, preferencias: null, pessoais })} abrirExterno={vi.fn(async () => {})} guardarFicheiro={vi.fn()} guardarPessoais={guardarPessoais} google={g} />)
    return { user: userEvent.setup(), guardarPessoais }
  }

  it('sem ligação, pede as credenciais e passa-as à parte nativa', async () => {
    const g = api(false)
    const { user } = montar(g)
    const ligar = await screen.findByRole('button', { name: 'Ligar' })
    expect(ligar).toBeDisabled()
    await user.type(screen.getByLabelText('ID do cliente'), 'x.apps.googleusercontent.com')
    await user.type(screen.getByLabelText('Segredo do cliente'), 'segredo')
    expect(screen.getByLabelText('Segredo do cliente')).toHaveAttribute('type', 'password')
    await user.click(ligar)
    expect(g.ligar).toHaveBeenCalledWith('x.apps.googleusercontent.com', 'segredo')
    expect(await screen.findByText('Dentista')).toBeInTheDocument()
    expect(g.eventos).toHaveBeenCalledWith('2026-10-26', '2027-01-04')
  })

  it('um erro do Google aparece e não finge que ligou', async () => {
    const g = api(false, { ligar: vi.fn(async () => { throw 'O Google recusou a ligação (invalid_client).' }) })
    const { user } = montar(g)
    await user.type(await screen.findByLabelText('ID do cliente'), 'x')
    await user.type(screen.getByLabelText('Segredo do cliente'), 'y')
    await user.click(screen.getByRole('button', { name: 'Ligar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid_client/)
    expect(screen.getByRole('button', { name: 'Ligar' })).toBeInTheDocument()
  })

  it('ligado, um evento novo vai para o Google e não fica duplicado aqui', async () => {
    const g = api(true)
    const { user, guardarPessoais } = montar(g)
    await screen.findByText('Dentista')
    await user.type(screen.getByLabelText('Título'), 'Reunião')
    await user.click(screen.getByRole('button', { name: 'Criar evento' }))
    expect(g.criar).toHaveBeenCalledWith('Reunião', `${HOJE}T09:00`, `${HOJE}T10:00`, '')
    expect(guardarPessoais).not.toHaveBeenCalled()
  })

  it('um evento local que já está no Google não oferece adicionar de novo; apagar pede confirmação', async () => {
    const g = api(true)
    const { user } = montar(g, [{ id: 'p', titulo: 'dentista', data: '2026-11-07', inicio: '10:00', minutos: 30, notas: '' }, { id: 'q', titulo: 'Outro', data: '2026-11-09', inicio: '11:00', minutos: 30, notas: '' }])
    expect(await screen.findByText('Já no Google')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Adicionar Outro/ }))
    expect(g.criar).toHaveBeenCalledWith('Outro', '2026-11-09T11:00', '2026-11-09T11:30', expect.any(String))
    await user.click(screen.getByRole('button', { name: 'Apagar Dentista do Google Calendar' }))
    expect(g.apagar).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Apagar do Google' }))
    expect(g.apagar).toHaveBeenCalledWith('a1')
  })
})

describe('grelha do mês', () => {
  it('começa à segunda e termina em semanas completas', () => {
    const d = diasDoMes(2026, 10) // novembro de 2026 começa a um domingo
    expect(d[0]).toEqual({ data: '2026-10-26', doMes: false })
    expect(d[6]).toEqual({ data: '2026-11-01', doMes: true })
    expect(d.length % 7).toBe(0)
    expect(d[d.length - 1].data).toBe('2026-12-06')
    expect(d.filter((x) => x.doMes)).toHaveLength(30)
  })
  it('funciona num fevereiro certo e na viragem do ano', () => {
    expect(diasDoMes(2027, 1).filter((x) => x.doMes)).toHaveLength(28)
    expect(diasDoMes(2026, 11).filter((x) => x.doMes).pop()?.data).toBe('2026-12-31')
  })
})

describe('avisos dos eventos', () => {
  const ev = (p: object) => ({ tipo: 'google' as const, id: 'a', data: '2026-11-07', inicio: '10:00', dataFim: '2026-11-07', fim: '11:00', titulo: 'Dentista', detalhes: '', ...p })
  const em = (h: number, m: number, d = 7) => new Date(2026, 10, d, h, m)

  it('avisa dentro do período e não antes nem depois de começar', () => {
    expect(avisosDevidos([ev({})], em(9, 29), 30, [])).toEqual([])
    expect(avisosDevidos([ev({})], em(9, 30), 30, [])[0]).toMatchObject({ titulo: 'Dentista', corpo: 'Daqui a 30 min, às 10:00.' })
    expect(avisosDevidos([ev({})], em(9, 59), 30, [])[0].corpo).toBe('Daqui a 1 min, às 10:00.')
    expect(avisosDevidos([ev({})], em(10, 1), 30, [])).toEqual([])
  })
  it('não repete, e volta a avisar se o evento mudar de hora', () => {
    const [a] = avisosDevidos([ev({})], em(9, 45), 30, [])
    expect(avisosDevidos([ev({})], em(9, 46), 30, [a.id])).toEqual([])
    expect(avisosDevidos([ev({ inicio: '10:15' })], em(9, 46), 30, [a.id])).toHaveLength(1)
  })
  it('desligado não avisa, e treinos e pesagens têm os seus próprios lembretes', () => {
    expect(avisosDevidos([ev({})], em(9, 45), 0, [])).toEqual([])
    expect(avisosDevidos([ev({ tipo: 'treino' }), ev({ tipo: 'pesagem' })], em(9, 45), 30, [])).toEqual([])
    expect(avisosDevidos([ev({ tipo: 'pessoal' })], em(9, 45), 30, [])).toHaveLength(1)
  })
  it('um dia antes usa horas, e o dia inteiro avisa de manhã', () => {
    expect(avisosDevidos([ev({})], em(10, 0, 6), 1440, [])[0].corpo).toBe('Daqui a 24 h, às 10:00.')
    expect(avisosDevidos([ev({})], em(9, 0, 7), 120, [])[0].corpo).toBe('Daqui a 1 h, às 10:00.')
    const diaInteiro = ev({ inicio: '', fim: '' })
    expect(avisosDevidos([diaInteiro], em(8, 59), 30, [])).toEqual([])
    expect(avisosDevidos([diaInteiro], em(9, 0), 30, [])[0].corpo).toMatch(/Hoje/)
    expect(avisosDevidos([diaInteiro], em(9, 0, 6), 30, [])).toEqual([])
  })
  it('guarda a escolha, recusa lixo e limita o histórico', () => {
    const d = new Map<string, string>()
    const s = { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v) }
    expect(lerMinutosAviso(s, 'u')).toBe(30)
    guardarMinutosAviso(s, 'u', 0)
    expect(lerMinutosAviso(s, 'u')).toBe(0)
    guardarMinutosAviso(s, 'u', 7)
    expect(lerMinutosAviso(s, 'u')).toBe(30)
    guardarAvisados(s, 'u', Array.from({ length: 300 }, (_, i) => String(i)))
    expect(lerAvisados(s, 'u')).toHaveLength(200)
    d.set('dv2:u:avisos-enviados', 'lixo')
    expect(lerAvisados(s, 'u')).toEqual([])
  })

  it('no ecrã: mostra o mês, escolhe um dia, muda de mês e pede permissão', async () => {
    const d = new Map<string, string>()
    const armazem = { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v) }
    const eventos = vi.fn(async () => JSON.stringify({ items: [{ id: 'a1', summary: 'Dentista', start: { dateTime: '2026-11-07T10:00:00Z' }, end: { dateTime: '2026-11-07T10:30:00Z' } }] }))
    const g: ApiGoogle = { estado: async () => true, ligar: vi.fn(), desligar: vi.fn(), eventos, criar: vi.fn(), apagar: vi.fn() }
    const pedir = vi.fn(async () => false)
    const onMudou = vi.fn()
    render(<CalendarioPage hoje={HOJE} carregar={async () => ({ plano: null, preferencias: null, pessoais: [{ id: 'p', titulo: 'Passado', data: '2026-11-01', inicio: '09:00', minutos: 30, notas: '' }] })} abrirExterno={vi.fn(async () => {})} guardarFicheiro={vi.fn()} guardarPessoais={vi.fn(async () => {})} google={g} uid="u" armazem={armazem} pedirPermissao={pedir} onMudou={onMudou} />)
    const user = userEvent.setup()
    const dia = await screen.findByRole('button', { name: /^7 de novembro, Descanso, 1 evento/ })
    expect(screen.getByRole('button', { name: /^1 de novembro, Feriado, Todos os Santos, 1 evento/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^5 de novembro/ })).toHaveAttribute('aria-current', 'date')
    expect(screen.getByText('Sem eventos neste dia.')).toBeInTheDocument()
    await user.click(dia)
    expect(screen.getByText('Dentista')).toBeInTheDocument()
    expect(screen.queryByText('Sem eventos neste dia.')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Mês seguinte' }))
    expect(screen.getByText(/dezembro de 2026/i)).toBeInTheDocument()
    await screen.findByRole('button', { name: /^25 de dezembro/ })
    expect((eventos.mock.calls.at(-1) as unknown as string[])[1] >= '2026-12-31').toBe(true)
    await user.selectOptions(screen.getByLabelText('Avisar antes de cada evento'), '60')
    expect(d.get('dv2:u:aviso-eventos')).toBe('60')
    expect(onMudou).toHaveBeenCalled()
    expect(await screen.findByRole('alert')).toHaveTextContent(/não autorizou/)
  })
})

describe('feriados e descanso na grelha', () => {
  const grelha = (eventos: Parameters<typeof MesCalendario>[0]['eventos'] = []) =>
    render(<MesCalendario ano={2026} mes={11} hoje={HOJE} escolhido={HOJE} eventos={eventos} onEscolher={vi.fn()} onMudarMes={vi.fn()} onHoje={vi.fn()} />)

  it('marca o fim de semana como Descanso', () => {
    grelha()
    const sabado = screen.getByRole('button', { name: /^5 de dezembro/ })
    expect(sabado).toHaveAccessibleName('5 de dezembro, Descanso')
    expect(sabado).toHaveTextContent('Descanso')
  })
  it('marca o feriado com o nome, mesmo a meio da semana', () => {
    grelha()
    const imaculada = screen.getByRole('button', { name: /^8 de dezembro/ })
    expect(imaculada).toHaveAccessibleName('8 de dezembro, Feriado, Imaculada Conceição')
    expect(imaculada).toHaveTextContent('Feriado')
    expect(imaculada).toHaveTextContent('Imaculada Conceição')
  })
  it('deixa os dias úteis sem marca e junta-a aos eventos', () => {
    grelha([{ tipo: 'pessoal', id: 'a', titulo: 'Jantar', data: '2026-12-25', inicio: '20:00' } as never])
    expect(screen.getByRole('button', { name: /^9 de dezembro/ })).toHaveAccessibleName('9 de dezembro')
    const natal = screen.getByRole('button', { name: /^25 de dezembro/ })
    expect(natal).toHaveAccessibleName('25 de dezembro, Feriado, Natal, 1 evento')
    expect(natal).toHaveTextContent('Jantar')
  })
  it('mostra as férias e folgas da página Trabalho', () => {
    render(<MesCalendario ano={2026} mes={11} hoje={HOJE} escolhido={HOJE} eventos={[]} ausencias={new Map([['2026-12-09', 'ferias'], ['2026-12-10', 'folga']])} onEscolher={vi.fn()} onMudarMes={vi.fn()} onHoje={vi.fn()} />)
    expect(screen.getByRole('button', { name: /^9 de dezembro/ })).toHaveAccessibleName('9 de dezembro, Férias')
    expect(screen.getByRole('button', { name: /^10 de dezembro/ })).toHaveAccessibleName('10 de dezembro, Folga')
  })
})

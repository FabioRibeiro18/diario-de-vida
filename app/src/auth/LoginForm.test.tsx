import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LoginForm } from './LoginForm'

async function preencherESubmeter() {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), 'eu@exemplo.pt')
  await user.type(screen.getByLabelText('Palavra-passe'), 'segredo123')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('LoginForm', () => {
  it('envia o email e a palavra-passe', async () => {
    const onEntrar = vi.fn().mockResolvedValue(undefined)
    render(<LoginForm onEntrar={onEntrar} />)
    await preencherESubmeter()
    expect(onEntrar).toHaveBeenCalledWith('eu@exemplo.pt', 'segredo123')
  })

  it('mostra um erro em português quando as credenciais estão erradas', async () => {
    const onEntrar = vi.fn().mockRejectedValue(new Error('Invalid login credentials'))
    render(<LoginForm onEntrar={onEntrar} />)
    await preencherESubmeter()
    expect(await screen.findByRole('alert')).toHaveTextContent('Email ou palavra-passe incorretos.')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  })

  it('avisa quando não há ligação', async () => {
    const onEntrar = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    render(<LoginForm onEntrar={onEntrar} />)
    await preencherESubmeter()
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem ligação')
  })
})

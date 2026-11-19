import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import { definirInicioBanco } from '../dados/trabalho'

// Os testes do banco de horas foram escritos com o início antigo.
beforeEach(() => definirInicioBanco('2026-03-04'))

afterEach(cleanup)

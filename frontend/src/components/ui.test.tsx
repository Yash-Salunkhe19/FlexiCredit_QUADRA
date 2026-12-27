import type { UseQueryResult } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { Button, Loaded, StatusBadge } from './ui'

const query = (q: object) => q as UseQueryResult<{ n: string }>

it('Loaded shows each state', async () => {
  const refetch = vi.fn()
  const { rerender } = render(<Loaded query={query({ isPending: true })}>{(d) => d.n}</Loaded>)
  expect(screen.getByRole('status')).toBeVisible()
  rerender(<Loaded query={query({ isPending: false, isError: true, error: new ApiError('Broken pipe', 'x', 500), refetch })}>{(d) => d.n}</Loaded>)
  expect(screen.getByRole('alert')).toHaveTextContent('Broken pipe')
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(refetch).toHaveBeenCalledOnce()
  rerender(<Loaded query={query({ isPending: false, isError: false, data: { n: 'ready' } })}>{(d) => d.n}</Loaded>)
  expect(screen.getByText('ready')).toBeVisible()
})
it('a busy button cannot be pressed twice', () => {
  render(<Button busy>Run</Button>)
  expect(screen.getByRole('button')).toBeDisabled()
})
it('status is worded, not colour alone', () => {
  render(<StatusBadge tone="risk">Liquidity shortfall</StatusBadge>)
  expect(screen.getByText('Liquidity shortfall')).toBeVisible()
})

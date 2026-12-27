import { expect, test } from 'vitest'
import { amountError, noErrors, numberError } from './validate'

test('amounts', () => {
  for (const ok of ['1', '4500', '4500.5', '4500.55', '999999999']) expect(amountError(ok)).toBeUndefined()
  for (const bad of ['', '-5', '1,000', '1.234', 'abc', '1e5', '0', '0.00', '1234567890']) expect(amountError(bad), bad).toBeTruthy()
  expect(amountError('0', { zero: true })).toBeUndefined()
})

test('numbers', () => {
  for (const ok of ['0', '26']) expect(numberError(ok, 26)).toBeUndefined()
  for (const bad of ['27', '-1', '2.5', '']) expect(numberError(bad, 26), bad).toBeTruthy()
  expect(numberError('12.5', 100, { decimals: true })).toBeUndefined()
  expect(numberError('100.01', 100, { decimals: true })).toBeTruthy()
  expect(noErrors({ a: undefined })).toBe(true)
  expect(noErrors({ a: undefined, b: 'x' })).toBe(false)
})

import { describe, expect, it } from 'vitest'
import { axisInr, change, formatInr, formatMonth, humanise, isNegative, withRupees } from './format'

describe('formatInr', () => {
  it.each([
    ['25500.00', '₹25,500'], ['0.00', '₹0'], ['999', '₹999'], ['1234567.50', '₹12,34,567.50'],
    ['99999999999.99', '₹99,99,99,99,999.99'], ['-10300.00', '−₹10,300'], ['100000', '₹1,00,000'],
  ])('%s -> %s', (value, text) => expect(formatInr(value)).toBe(text))
  it('shows a sign only when asked, never on zero', () => {
    expect(formatInr('4200.00', { sign: true })).toBe('+₹4,200')
    expect(formatInr('0.00', { sign: true })).toBe('₹0')
  })
  it('never turns missing data into a number', () => {
    for (const v of [null, undefined, '', 'NaN', 'abc']) expect(formatInr(v)).toBe('—')
  })
})

describe('change', () => {
  it('is exact', () => {
    expect(change('29000.00', '17846.15')).toBe('-11153.85')
    expect(change('0.10', '0.30')).toBe('0.20')
    expect(change('-2800.00', '-7200.00')).toBe('-4400.00')
    expect(change('5.00', '5.00')).toBe('0.00')
    expect(change(null, '5.00')).toBeNull()
  })
})

it('rewrites backend amounts inside sentences', () => {
  expect(withRupees('Income is Rs 17846.15 and flow Rs -4453.85.')).toBe('Income is ₹17,846.15 and flow −₹4,453.85.')
})
it('formats months, axes and codes', () => {
  expect(formatMonth('2026-11-01')).toMatch(/Nov 2026/)
  expect(formatMonth('2026-11-01', 'hi-IN')).toMatch(/2026/)
  expect([axisInr(45000), axisInr(150000), axisInr(-5000), axisInr(0)]).toEqual(['₹45K', '₹1.5L', '−₹5K', '₹0'])
  expect(humanise('earned_income')).toBe('Earned income')
  expect([isNegative('-1.00'), isNegative('-0.00'), isNegative('1')]).toEqual([true, false, false])
})

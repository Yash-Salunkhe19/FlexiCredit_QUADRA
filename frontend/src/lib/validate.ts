/** Input checks only: shape and range of what was typed. Financial rules stay in the backend. */
export function amountError(value: string, { zero = false }: { zero?: boolean } = {}): string | undefined {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value) || (!zero && !/[1-9]/.test(value)))
    return `Enter an amount ${zero ? 'of zero or more' : 'above zero'}, with at most two decimals.`
}

export function numberError(value: string, max: number, { decimals = false }: { decimals?: boolean } = {}): string | undefined {
  const shape = decimals ? /^\d{1,3}(\.\d{1,2})?$/ : /^\d{1,3}$/
  if (!shape.test(value) || Number(value) > max) return `Enter a ${decimals ? '' : 'whole '}number from 0 to ${max}.`
}

export const noErrors = (errors: Record<string, string | undefined>) => Object.values(errors).every((e) => !e)

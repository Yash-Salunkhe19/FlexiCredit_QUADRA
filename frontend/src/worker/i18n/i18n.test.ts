import { expect, test } from 'vitest'
import { STRINGS } from '.'

type Node = string | ((...a: never[]) => string) | { [key: string]: Node }
/** Every text by its path. Texts that take figures are filled with recognisable samples. */
function flat(node: Node, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]]
  if (typeof node === 'function') return [[path, (node as (...a: string[]) => string)('11', '22', '33', '44')]]
  return Object.entries(node).flatMap(([k, v]) => flat(v, path ? `${path}.${k}` : k))
}
const en = new Map(flat(STRINGS.en as never))

test.each(['hi', 'mr'] as const)('%s has every text, in Devanagari, with the same figures', (language) => {
  const other = flat(STRINGS[language] as never)
  expect(other.map(([k]) => k).sort()).toEqual([...en.keys()].sort())
  for (const [key, text] of other) {
    expect(text, key).toMatch(/[\u0900-\u097F]/)
    for (const sample of ['11', '22', '33', '44']) expect(text.includes(sample), `${key} uses ${sample}`).toBe(en.get(key)!.includes(sample))
  }
})

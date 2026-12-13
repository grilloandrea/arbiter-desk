/**
 * Deterministic seeded PRNG. The engine never calls Math.random().
 */

export type RandomSource = () => number

function hashSeed(seed: string): number {
  let hash = 0x811c9dc5

  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }

  return hash >>> 0
}

/** Mulberry32: small, fast and stable across Node/Electron versions. */
export function createSeededRandom(seed: string): RandomSource {
  let state = hashSeed(seed)

  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffleDeterministic<T>(
  values: readonly T[],
  random: RandomSource
): T[] {
  const result = [...values]

  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    const current = result[index]
    const replacement = result[swapIndex]

    if (current === undefined || replacement === undefined) {
      throw new Error('Deterministic shuffle encountered an invalid index')
    }

    result[index] = replacement
    result[swapIndex] = current
  }

  return result
}

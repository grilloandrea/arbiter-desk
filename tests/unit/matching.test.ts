import { describe, expect, it } from 'vitest'
import {
  solveMinCostPerfectMatching,
  type MatchingEdge,
  type MatchingPair
} from '../../src/core/pairing/matching'

interface BruteForceResult {
  readonly cost: number
  readonly pairs: readonly MatchingPair[]
}

function bruteForcePerfectMatching(
  vertexCount: number,
  edges: readonly MatchingEdge[]
): BruteForceResult | null {
  const edgeMap = new Map<string, number>()

  for (const edge of edges) {
    edgeMap.set(`${edge.a}:${edge.b}`, edge.cost)
  }

  let best: BruteForceResult | null = null

  const search = (
    remaining: readonly number[],
    pairs: readonly MatchingPair[],
    cost: number
  ): void => {
    if (remaining.length === 0) {
      if (best === null || cost < best.cost) {
        best = { cost, pairs: [...pairs] }
      }
      return
    }

    const first = remaining[0]

    if (first === undefined) {
      return
    }

    for (let index = 1; index < remaining.length; index += 1) {
      const second = remaining[index]

      if (second === undefined) {
        continue
      }

      const edgeCost = edgeMap.get(`${Math.min(first, second)}:${Math.max(first, second)}`)

      if (edgeCost === undefined) {
        continue
      }

      search(
        remaining.filter((vertex) => vertex !== first && vertex !== second),
        [...pairs, { a: Math.min(first, second), b: Math.max(first, second), cost: edgeCost }],
        cost + edgeCost
      )
    }
  }

  search(
    Array.from({ length: vertexCount }, (_value, index) => index),
    [],
    0
  )

  return best
}

describe('weighted Blossom wrapper', () => {
  it('matches a single pair', () => {
    const result = solveMinCostPerfectMatching(2, [{ a: 0, b: 1, cost: 7 }])

    expect(result.ok).toBe(true)

    if (result.ok) {
      expect(result.pairs).toEqual([{ a: 0, b: 1, cost: 7 }])
      expect(result.totalCost).toBe(7)
    }
  })

  it('minimises total cost on a small complete graph', () => {
    const edges: MatchingEdge[] = [
      { a: 0, b: 1, cost: 9 },
      { a: 0, b: 2, cost: 1 },
      { a: 0, b: 3, cost: 9 },
      { a: 1, b: 2, cost: 9 },
      { a: 1, b: 3, cost: 1 },
      { a: 2, b: 3, cost: 9 }
    ]

    const result = solveMinCostPerfectMatching(4, edges)
    const oracle = bruteForcePerfectMatching(4, edges)

    expect(result.ok).toBe(true)
    expect(oracle).not.toBeNull()

    if (result.ok && oracle !== null) {
      expect(result.totalCost).toBe(oracle.cost)
      expect(result.totalCost).toBe(2)
    }
  })

  it('reports no perfect matching when a vertex is isolated', () => {
    const result = solveMinCostPerfectMatching(4, [
      { a: 0, b: 1, cost: 1 },
      { a: 1, b: 2, cost: 1 },
      { a: 0, b: 2, cost: 1 }
    ])

    expect(result.ok).toBe(false)

    if (!result.ok) {
      expect(result.reason).toBe('NO_PERFECT_MATCHING')
      expect(result.unmatchedVertices).toContain(3)
    }
  })

  it('uses maximum cardinality before weight quality', () => {
    const result = solveMinCostPerfectMatching(4, [
      { a: 0, b: 1, cost: 0 },
      { a: 2, b: 3, cost: 0 },
      { a: 0, b: 3, cost: 1000 },
      { a: 1, b: 2, cost: 1000 }
    ])

    expect(result.ok).toBe(true)

    if (result.ok) {
      expect(result.pairs.map((pair) => `${pair.a}-${pair.b}`)).toEqual(['0-1', '2-3'])
      expect(result.totalCost).toBe(0)
    }
  })

  it('is deterministic for permuted edge input', () => {
    const edges: MatchingEdge[] = [
      { a: 0, b: 1, cost: 4 },
      { a: 0, b: 2, cost: 2 },
      { a: 0, b: 3, cost: 8 },
      { a: 1, b: 2, cost: 2 },
      { a: 1, b: 3, cost: 4 },
      { a: 2, b: 3, cost: 8 }
    ]

    const first = solveMinCostPerfectMatching(4, edges)
    const second = solveMinCostPerfectMatching(4, [...edges].reverse())

    expect(first).toEqual(second)
  })

  it('rejects invalid graphs', () => {
    expect(solveMinCostPerfectMatching(3, [])).toMatchObject({ ok: false })
    expect(
      solveMinCostPerfectMatching(4, [
        { a: 1, b: 0, cost: 1 }
      ])
    ).toMatchObject({ ok: false })
    expect(
      solveMinCostPerfectMatching(4, [
        { a: 0, b: 1, cost: 1 },
        { a: 0, b: 1, cost: 2 }
      ])
    ).toMatchObject({ ok: false })
  })

  it('reports cost overflow instead of losing integer precision', () => {
    const result = solveMinCostPerfectMatching(4, [
      { a: 0, b: 1, cost: Number.MAX_SAFE_INTEGER - 1 },
      { a: 0, b: 2, cost: Number.MAX_SAFE_INTEGER - 1 },
      { a: 0, b: 3, cost: Number.MAX_SAFE_INTEGER - 1 },
      { a: 1, b: 2, cost: Number.MAX_SAFE_INTEGER - 1 },
      { a: 1, b: 3, cost: Number.MAX_SAFE_INTEGER - 1 },
      { a: 2, b: 3, cost: Number.MAX_SAFE_INTEGER - 1 }
    ])

    expect(result).toMatchObject({ ok: false, reason: 'COST_OVERFLOW' })
  })

  it('matches the brute-force oracle on several graphs up to eight vertices', () => {
    let seed = 42

    const random = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }

    for (const vertexCount of [2, 4, 6, 8]) {
      for (let trial = 0; trial < 25; trial += 1) {
        const edges: MatchingEdge[] = []

        for (let a = 0; a < vertexCount; a += 1) {
          for (let b = a + 1; b < vertexCount; b += 1) {
            edges.push({
              a,
              b,
              cost: Math.floor(random() * 21)
            })
          }
        }

        const result = solveMinCostPerfectMatching(vertexCount, edges)
        const oracle = bruteForcePerfectMatching(vertexCount, edges)

        expect(result.ok).toBe(oracle !== null)

        if (result.ok && oracle !== null) {
          expect(result.totalCost).toBe(oracle.cost)
        }
      }
    }
  })
})

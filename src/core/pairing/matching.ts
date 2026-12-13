import blossom from 'edmonds-blossom'

export interface MatchingEdge {
  readonly a: number
  readonly b: number
  readonly cost: number
}

export interface MatchingPair {
  readonly a: number
  readonly b: number
  readonly cost: number
}

export type MatchingFailureReason =
  | 'INVALID_GRAPH'
  | 'NO_PERFECT_MATCHING'
  | 'COST_OVERFLOW'
  | 'LIBRARY_ERROR'

export type MatchingResult =
  | {
      readonly ok: true
      readonly pairs: readonly MatchingPair[]
      readonly totalCost: number
    }
  | {
      readonly ok: false
      readonly reason: MatchingFailureReason
      readonly message: string
      readonly unmatchedVertices: readonly number[]
    }

function failure(
  reason: MatchingFailureReason,
  message: string,
  unmatchedVertices: readonly number[] = []
): MatchingResult {
  return { ok: false, reason, message, unmatchedVertices }
}

/**
 * Minimum-cost perfect matching on a general graph.
 *
 * Hard-forbidden pairs must be omitted from `edges`. The wrapper converts costs
 * to positive weights and uses weighted Blossom with maximum cardinality, so a
 * perfect matching is returned whenever one exists. The constant offset is
 * applied to every edge, therefore among matchings with the same cardinality it
 * maximises weight, i.e. minimises total cost.
 */
export function solveMinCostPerfectMatching(
  vertexCount: number,
  edges: readonly MatchingEdge[]
): MatchingResult {
  if (!Number.isInteger(vertexCount) || vertexCount < 0) {
    return failure('INVALID_GRAPH', 'vertexCount must be a non-negative integer')
  }

  if (vertexCount % 2 !== 0) {
    return failure('INVALID_GRAPH', 'vertexCount must be even after bye selection')
  }

  if (vertexCount === 0) {
    return { ok: true, pairs: [], totalCost: 0 }
  }

  const sortedEdges = [...edges].sort((left, right) => {
    if (left.a !== right.a) {
      return left.a - right.a
    }

    if (left.b !== right.b) {
      return left.b - right.b
    }

    return left.cost - right.cost
  })

  const edgeByPair = new Map<string, MatchingEdge>()
  const degrees = new Array<number>(vertexCount).fill(0)
  let maxCost = 0

  for (const edge of sortedEdges) {
    if (
      !Number.isInteger(edge.a) ||
      !Number.isInteger(edge.b) ||
      edge.a < 0 ||
      edge.b >= vertexCount ||
      edge.a >= edge.b
    ) {
      return failure('INVALID_GRAPH', 'edge endpoints must satisfy 0 <= a < b < vertexCount')
    }

    if (!Number.isSafeInteger(edge.cost) || edge.cost < 0) {
      return failure(
        'INVALID_GRAPH',
        'edge costs must be non-negative safe integers'
      )
    }

    const key = `${edge.a}:${edge.b}`

    if (edgeByPair.has(key)) {
      return failure('INVALID_GRAPH', `duplicate edge ${key}`)
    }

    edgeByPair.set(key, edge)
    degrees[edge.a] = (degrees[edge.a] ?? 0) + 1
    degrees[edge.b] = (degrees[edge.b] ?? 0) + 1
    maxCost = Math.max(maxCost, edge.cost)
  }

  const isolated = degrees.flatMap((degree, vertex) => (degree === 0 ? [vertex] : []))

  if (isolated.length > 0) {
    return failure(
      'NO_PERFECT_MATCHING',
      'At least one participant has no legal opponent',
      isolated
    )
  }

  if (maxCost >= Number.MAX_SAFE_INTEGER) {
    return failure('COST_OVERFLOW', 'Matching cost is too large to encode safely')
  }

  const offset = maxCost + 1
  const maxTotalWeight = offset * (vertexCount / 2)

  if (!Number.isSafeInteger(maxTotalWeight)) {
    return failure('COST_OVERFLOW', 'Total matching weight is too large to encode safely')
  }

  const weightedEdges = sortedEdges.map((edge) => [
    edge.a,
    edge.b,
    offset - edge.cost
  ])

  let mates: number[]

  try {
    mates = blossom(weightedEdges, true)
  } catch (error: unknown) {
    return failure(
      'LIBRARY_ERROR',
      error instanceof Error ? error.message : 'Weighted Blossom failed'
    )
  }

  if (mates.length !== vertexCount) {
    const missing = Array.from(
      { length: vertexCount },
      (_value, vertex) => vertex
    ).filter((vertex) => mates[vertex] === undefined || mates[vertex] === -1)

    return failure(
      'NO_PERFECT_MATCHING',
      'Weighted Blossom did not cover every participant',
      missing
    )
  }

  const unmatched = mates.flatMap((mate, vertex) => (mate < 0 ? [vertex] : []))

  if (unmatched.length > 0) {
    return failure(
      'NO_PERFECT_MATCHING',
      'No perfect matching satisfies the hard constraints',
      unmatched
    )
  }

  const pairs: MatchingPair[] = []
  const seen = new Set<number>()

  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    const mate = mates[vertex]

    if (mate === undefined || mate < 0 || mate >= vertexCount) {
      return failure('LIBRARY_ERROR', 'Weighted Blossom returned an invalid mate', [vertex])
    }

    if (mates[mate] !== vertex) {
      return failure('LIBRARY_ERROR', 'Weighted Blossom returned an asymmetric matching', [vertex])
    }

    if (seen.has(vertex)) {
      continue
    }

    seen.add(vertex)
    seen.add(mate)

    const a = Math.min(vertex, mate)
    const b = Math.max(vertex, mate)
    const edge = edgeByPair.get(`${a}:${b}`)

    if (edge === undefined) {
      return failure(
        'LIBRARY_ERROR',
        `Weighted Blossom returned a pair that is not a legal edge: ${a}:${b}`,
        [a, b]
      )
    }

    pairs.push({ a, b, cost: edge.cost })
  }

  pairs.sort((left, right) => (left.a === right.a ? left.b - right.b : left.a - right.a))

  const totalCost = pairs.reduce((total, pair) => total + pair.cost, 0)

  if (!Number.isSafeInteger(totalCost)) {
    return failure('COST_OVERFLOW', 'Total matching cost exceeds the safe integer range')
  }

  return {
    ok: true,
    pairs,
    totalCost
  }
}

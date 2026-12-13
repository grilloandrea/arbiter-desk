/**
 * Deterministic JSON serialisation and hashing.
 *
 * The round manager stores a canonical input hash so a later calculation can
 * prove whether a stored pairing still corresponds to the current source data.
 * This module is pure: it does not import Node, Electron or crypto.
 */

function canonicalValue(value: unknown, seen: Set<object>): string {
  if (value === null) {
    return 'null'
  }

  switch (typeof value) {
    case 'undefined':
      return 'null'
    case 'boolean':
      return value ? 'true' : 'false'
    case 'number':
      if (!Number.isFinite(value)) {
        throw new RangeError('Canonical JSON does not accept non-finite numbers')
      }
      return JSON.stringify(value)
    case 'bigint':
      return JSON.stringify(value.toString())
    case 'string':
      return JSON.stringify(value)
    case 'object':
      break
    default:
      throw new TypeError(`Unsupported value in canonical JSON: ${typeof value}`)
  }

  if (seen.has(value)) {
    throw new TypeError('Canonical JSON cannot serialise cyclic structures')
  }

  seen.add(value)

  let result: string

  if (Array.isArray(value)) {
    result = `[${value.map((entry) => canonicalValue(entry, seen)).join(',')}]`
  } else {
    const record = value as Record<string, unknown>
    const keys = Object.keys(record).sort()
    result = `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonicalValue(record[key], seen)}`)
      .join(',')}}`
  }

  seen.delete(value)
  return result
}

export function canonicalJson(value: unknown): string {
  return canonicalValue(value, new Set<object>())
}

const encoder = new TextEncoder()

/**
 * 64-bit FNV-1a over the canonical UTF-8 representation, rendered as 16 hex
 * characters. It is stable across processes and does not depend on a runtime
 * crypto module, which keeps the engines testable without Electron.
 */
export function hashCanonical(value: unknown): string {
  const bytes = encoder.encode(canonicalJson(value))
  let hash = 0xcbf29ce484222325n

  for (const byte of bytes) {
    hash ^= BigInt(byte)
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn
  }

  return hash.toString(16).padStart(16, '0')
}

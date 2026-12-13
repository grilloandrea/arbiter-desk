import { describe, expect, it } from 'vitest'
import { isAllowedNetworkRequest } from '../../src/main/security/networkPolicy'

describe('offline network policy', () => {
  it('denies every HTTP request when no development host is configured', () => {
    expect(isAllowedNetworkRequest('https://example.com/data', null)).toBe(false)
    expect(isAllowedNetworkRequest('http://127.0.0.1:5173/', null)).toBe(false)
    expect(isAllowedNetworkRequest('wss://example.com/socket', null)).toBe(false)
  })

  it('allows only the exact local Vite host in development', () => {
    const developmentHost = 'localhost:5173'

    expect(isAllowedNetworkRequest('http://localhost:5173/', developmentHost)).toBe(true)
    expect(isAllowedNetworkRequest('ws://localhost:5173/', developmentHost)).toBe(true)
  })

  it('denies remote and lookalike hosts in development', () => {
    const developmentHost = 'localhost:5173'

    expect(isAllowedNetworkRequest('https://example.com/', developmentHost)).toBe(false)
    expect(isAllowedNetworkRequest('http://localhost:5174/', developmentHost)).toBe(false)
    expect(isAllowedNetworkRequest('http://localhost:5173.evil.test/', developmentHost)).toBe(false)
  })

  it('denies malformed URLs', () => {
    expect(isAllowedNetworkRequest('not a url', 'localhost:5173')).toBe(false)
  })

  it('does not classify non-network schemes as remote requests', () => {
    expect(isAllowedNetworkRequest('file:///C:/tournament.db', null)).toBe(true)
    expect(isAllowedNetworkRequest('devtools://devtools/bundled/inspector.html', null)).toBe(true)
  })
})

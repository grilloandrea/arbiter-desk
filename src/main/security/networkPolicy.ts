const NETWORK_PROTOCOLS = new Set(['http:', 'https:', 'ws:', 'wss:'])

/**
 * Network policy for the Electron session.
 *
 * Production denies every HTTP(S)/WebSocket request. Development permits only
 * the exact host serving the Vite renderer, so HMR works locally while any
 * remote request remains blocked.
 */
export function isAllowedNetworkRequest(rawUrl: string, developmentHost: string | null): boolean {
  let url: URL

  try {
    url = new URL(rawUrl)
  } catch {
    return false
  }

  if (!NETWORK_PROTOCOLS.has(url.protocol)) {
    return true
  }

  return developmentHost !== null && url.host === developmentHost
}

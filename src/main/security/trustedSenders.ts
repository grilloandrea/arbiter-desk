import type { WebContents } from 'electron'

const trustedWebContents = new Set<number>()

/**
 * Registers a window that is allowed to invoke privileged IPC handlers.
 * Projector windows will deliberately not be registered for mutating channels.
 */
export function trustSender(contents: WebContents): void {
  trustedWebContents.add(contents.id)

  contents.once('destroyed', () => {
    trustedWebContents.delete(contents.id)
  })
}

export function isTrustedSender(contents: WebContents): boolean {
  return trustedWebContents.has(contents.id)
}

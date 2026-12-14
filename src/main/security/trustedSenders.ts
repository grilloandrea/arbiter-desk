import type { WebContents } from 'electron'

export type SenderRole = 'ADMIN' | 'PROJECTOR' | 'PRINT'

const trustedWebContents = new Map<number, SenderRole>()

/**
 * Registers a window that is allowed to invoke privileged IPC handlers.
 * Projector windows will be trusted for read-only channels only.
 */
export function trustSender(contents: WebContents, role: SenderRole = 'ADMIN'): void {
  trustedWebContents.set(contents.id, role)

  contents.once('destroyed', () => {
    trustedWebContents.delete(contents.id)
  })
}

export function isTrustedSender(contents: WebContents): boolean {
  return trustedWebContents.has(contents.id)
}

export function isAdminSender(contents: WebContents): boolean {
  return trustedWebContents.get(contents.id) === 'ADMIN'
}

export function isProjectorSender(contents: WebContents): boolean {
  return trustedWebContents.get(contents.id) === 'PROJECTOR'
}

export function isPrintSender(contents: WebContents): boolean {
  return trustedWebContents.get(contents.id) === 'PRINT'
}

export function senderRole(contents: WebContents): SenderRole | null {
  return trustedWebContents.get(contents.id) ?? null
}

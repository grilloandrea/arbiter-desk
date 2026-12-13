import { describe, expect, it, vi } from 'vitest'
import type { WebContents } from 'electron'
import {
  isAdminSender,
  isTrustedSender,
  senderRole,
  trustSender
} from '../../src/main/security/trustedSenders'

function fakeWebContents(id: number): WebContents {
  return {
    id,
    once: vi.fn()
  } as unknown as WebContents
}

describe('trusted sender roles', () => {
  it('distinguishes admin and projector roles', () => {
    const admin = fakeWebContents(10)
    const projector = fakeWebContents(11)
    const unknown = fakeWebContents(12)

    trustSender(admin, 'ADMIN')
    trustSender(projector, 'PROJECTOR')

    expect(isTrustedSender(admin)).toBe(true)
    expect(isAdminSender(admin)).toBe(true)
    expect(senderRole(admin)).toBe('ADMIN')

    expect(isTrustedSender(projector)).toBe(true)
    expect(isAdminSender(projector)).toBe(false)
    expect(senderRole(projector)).toBe('PROJECTOR')

    expect(isTrustedSender(unknown)).toBe(false)
    expect(isAdminSender(unknown)).toBe(false)
  })
})

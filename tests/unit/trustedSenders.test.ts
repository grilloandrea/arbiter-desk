import { describe, expect, it, vi } from 'vitest'
import type { WebContents } from 'electron'
import {
  isAdminSender,
  isPrintSender,
  isProjectorSender,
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
  it('distinguishes admin, projector and print roles', () => {
    const admin = fakeWebContents(10)
    const projector = fakeWebContents(11)
    const print = fakeWebContents(13)
    const unknown = fakeWebContents(12)

    trustSender(admin, 'ADMIN')
    trustSender(projector, 'PROJECTOR')
    trustSender(print, 'PRINT')

    expect(isTrustedSender(admin)).toBe(true)
    expect(isAdminSender(admin)).toBe(true)
    expect(isProjectorSender(admin)).toBe(false)
    expect(senderRole(admin)).toBe('ADMIN')

    expect(isTrustedSender(projector)).toBe(true)
    expect(isAdminSender(projector)).toBe(false)
    expect(isProjectorSender(projector)).toBe(true)
    expect(senderRole(projector)).toBe('PROJECTOR')

    expect(isTrustedSender(print)).toBe(true)
    expect(isAdminSender(print)).toBe(false)
    expect(isPrintSender(print)).toBe(true)
    expect(isProjectorSender(print)).toBe(false)
    expect(senderRole(print)).toBe('PRINT')

    expect(isTrustedSender(unknown)).toBe(false)
    expect(isAdminSender(unknown)).toBe(false)
    expect(isPrintSender(unknown)).toBe(false)
  })
})

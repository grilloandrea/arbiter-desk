import { afterAll, describe, expect, it, vi } from 'vitest'
import type { WebContents } from 'electron'

const mocks = vi.hoisted(() => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const userData = `${process.env.TEMP ?? process.env.TMPDIR ?? '/tmp'}/arbiterdesk-router-test-${Math.random().toString(36).slice(2)}`
  const display = {
    id: 1,
    label: 'Mock Display',
    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
    workArea: { x: 0, y: 0, width: 1920, height: 1040 }
  }

  return {
    handlers,
    userData,
    display,
    electronMock: {
      app: {
        getPath: () => userData,
        getVersion: () => '0.1.0'
      },
      BrowserWindow: {
        getAllWindows: () => [],
        fromWebContents: () => null
      },
      ipcMain: {
        handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
          handlers.set(channel, handler)
        }
      },
      dialog: {
        showOpenDialog: vi.fn(),
        showSaveDialog: vi.fn()
      },
      screen: {
        getAllDisplays: () => [display],
        getPrimaryDisplay: () => display,
        getDisplayMatching: () => display
      }
    }
  }
})

vi.mock('electron', () => mocks.electronMock)

import { IPC_CHANNELS } from '../../src/shared/ipc'
import { registerIpcRouter } from '../../src/main/ipc/router'
import {
  isAdminSender,
  isPrintSender,
  isTrustedSender,
  trustSender
} from '../../src/main/security/trustedSenders'
import { rmSync } from 'node:fs'

function fakeSender(id: number): WebContents {
  return {
    id,
    once: vi.fn(),
    isDestroyed: () => false,
    send: vi.fn()
  } as unknown as WebContents
}

async function invoke(channel: string, sender: WebContents, ...args: unknown[]): Promise<any> {
  const handler = mocks.handlers.get(channel)

  if (handler === undefined) {
    throw new Error(`No handler registered for ${channel}`)
  }

  return handler({ sender }, ...args)
}

afterAll(() => {
  rmSync(mocks.userData, { recursive: true, force: true })
})

describe('IPC window role enforcement', () => {
  it('rejects mutations and admin projector controls from a PROJECTOR window', async () => {
    registerIpcRouter(isTrustedSender, isAdminSender, isPrintSender)

    const admin = fakeSender(101)
    const projector = fakeSender(102)
    const print = fakeSender(103)
    const untrusted = fakeSender(104)
    trustSender(admin, 'ADMIN')
    trustSender(projector, 'PROJECTOR')
    trustSender(print, 'PRINT')

    const mutation = await invoke(IPC_CHANNELS.roundEnterResult, projector, {
      roundNumber: 1,
      tableNumber: 1,
      result: '1-0'
    })
    expect(mutation.ok).toBe(false)
    expect(mutation.error.code).toBe('FORBIDDEN')

    const adminProjectorControl = await invoke(IPC_CHANNELS.projectorUpdate, projector, {
      theme: 'light'
    })
    expect(adminProjectorControl.ok).toBe(false)
    expect(adminProjectorControl.error.code).toBe('FORBIDDEN')

    const projectorRemoveRecent = await invoke(
      IPC_CHANNELS.preferencesRemoveRecent,
      projector,
      'recent-id'
    )
    expect(projectorRemoveRecent.ok).toBe(false)
    expect(projectorRemoveRecent.error.code).toBe('FORBIDDEN')

    const untrustedRemoveRecent = await invoke(
      IPC_CHANNELS.preferencesRemoveRecent,
      untrusted,
      'recent-id'
    )
    expect(untrustedRemoveRecent.ok).toBe(false)
    expect(untrustedRemoveRecent.error.code).toBe('FORBIDDEN')

    const adminRemoveRecent = await invoke(
      IPC_CHANNELS.preferencesRemoveRecent,
      admin,
      'recent-id'
    )
    expect(adminRemoveRecent).toEqual({ ok: true, data: { removed: false } })

    const projectorDeleteBackup = await invoke(
      IPC_CHANNELS.backupDelete,
      projector,
      'arbiterdesk-demo.db'
    )
    expect(projectorDeleteBackup.ok).toBe(false)
    expect(projectorDeleteBackup.error.code).toBe('FORBIDDEN')

    const untrustedDeleteBackup = await invoke(
      IPC_CHANNELS.backupDelete,
      untrusted,
      'arbiterdesk-demo.db'
    )
    expect(untrustedDeleteBackup.ok).toBe(false)
    expect(untrustedDeleteBackup.error.code).toBe('FORBIDDEN')

    const adminDeleteBackup = await invoke(
      IPC_CHANNELS.backupDelete,
      admin,
      'arbiterdesk-demo.db'
    )
    expect(adminDeleteBackup.ok).toBe(false)
    expect(adminDeleteBackup.error.code).toBe('NO_TOURNAMENT')

    const projectorAudit = await invoke(IPC_CHANNELS.auditList, projector, {})
    expect(projectorAudit.ok).toBe(false)
    expect(projectorAudit.error.code).toBe('FORBIDDEN')

    const untrustedAudit = await invoke(IPC_CHANNELS.auditList, untrusted, {})
    expect(untrustedAudit.ok).toBe(false)
    expect(untrustedAudit.error.code).toBe('FORBIDDEN')

    const adminAudit = await invoke(IPC_CHANNELS.auditList, admin, {})
    expect(adminAudit.ok).toBe(false)
    expect(adminAudit.error.code).toBe('NO_TOURNAMENT')

    const adminInvalidAudit = await invoke(IPC_CHANNELS.auditList, admin, { offset: -1 })
    expect(adminInvalidAudit.ok).toBe(false)
    expect(adminInvalidAudit.error.code).toBe('INVALID_INPUT')

    const projectorOpen = await invoke(IPC_CHANNELS.projectorOpen, projector)
    expect(projectorOpen.ok).toBe(false)
    expect(projectorOpen.error.code).toBe('FORBIDDEN')

    const untrustedMutation = await invoke(IPC_CHANNELS.roundEnterResult, untrusted, {
      roundNumber: 1,
      tableNumber: 1,
      result: '1-0'
    })
    expect(untrustedMutation.ok).toBe(false)
    expect(untrustedMutation.error.code).toBe('FORBIDDEN')

    // The projector can still read its snapshot (no tournament is open here).
    const snapshot = await invoke(IPC_CHANNELS.projectorGetSnapshot, projector, {})
    expect(snapshot.ok).toBe(true)
    expect(snapshot.data.tournamentId).toBeNull()
    expect(snapshot.data.state.view).toBe('PAIRINGS')

    // Admin passes the mutation role guard and reaches the service.
    const adminMutation = await invoke(IPC_CHANNELS.roundEnterResult, admin, {
      roundNumber: 1,
      tableNumber: 1,
      result: '1-0'
    })
    expect(adminMutation.ok).toBe(false)
    expect(adminMutation.error.code).not.toBe('FORBIDDEN')

    const adminState = await invoke(IPC_CHANNELS.projectorGetAdminState, admin)
    expect(adminState.ok).toBe(true)
    expect(adminState.data.displays).toHaveLength(1)

    // The print window only accesses the print channels; trusted reads are rejected.
    const printRead = await invoke(IPC_CHANNELS.tournamentGetSnapshot, print)
    expect(printRead.ok).toBe(false)
    expect(printRead.error.code).toBe('FORBIDDEN')

    const printDocument = await invoke(IPC_CHANNELS.printGetDocument, print)
    expect(printDocument.ok).toBe(false)
    expect(printDocument.error.code).toBe('PRINT_JOB_NOT_FOUND')

    const nonPrintDocument = await invoke(IPC_CHANNELS.printGetDocument, projector)
    expect(nonPrintDocument.ok).toBe(false)
    expect(nonPrintDocument.error.code).toBe('FORBIDDEN')
  })
})

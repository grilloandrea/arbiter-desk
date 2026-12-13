/// <reference types="vite/client" />

import type { ArbiterDeskApi } from '@shared/ipc'

declare global {
  interface Window {
    readonly arbiterDesk: ArbiterDeskApi
  }
}

export {}

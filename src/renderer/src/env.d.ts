/// <reference types="vite/client" />

import type {
  ArbiterDeskApi,
  ArbiterPrintApi,
  ArbiterProjectorApi
} from '@shared/ipc'

declare global {
  interface Window {
    readonly arbiterDesk: ArbiterDeskApi
    readonly arbiterProjector: ArbiterProjectorApi
    readonly arbiterPrint: ArbiterPrintApi
  }
}

export {}

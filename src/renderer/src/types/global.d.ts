import type { ApiPilotBridge } from '../../../preload/api'

declare global {
  interface Window {
    readonly apiPilot: ApiPilotBridge
  }
}

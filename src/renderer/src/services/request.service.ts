import type { SendRequestInput } from '@shared/request'

export const requestService = {
  send: (input: SendRequestInput) => window.apiPilot.request.send(input),
  cancel: (requestId: string) => window.apiPilot.request.cancel(requestId),
  pickFile: () => window.apiPilot.files.pick(),
  saveResponse: (requestId: string) => window.apiPilot.response.save(requestId),
  copyText: (text: string) => window.apiPilot.clipboard.writeText(text)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

export function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`
}

export function statusTone(status: number): 'success' | 'warning' | 'destructive' | 'neutral' {
  if (status >= 200 && status < 300) return 'success'
  if (status >= 300 && status < 400) return 'warning'
  if (status >= 400) return 'destructive'
  return 'neutral'
}

export function statusHint(status: number): string | null {
  if (status === 401) return 'Unauthorized. Check the credentials on the Authorization tab.'
  if (status === 403) return 'Forbidden. These credentials do not allow this action.'
  if (status >= 500) return 'The server reported an error. Its logs should say why.'
  return null
}

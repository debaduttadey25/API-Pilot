export type BodyKind = 'json' | 'html' | 'xml' | 'svg' | 'image' | 'text'

export function contentType(headers: [string, string][]): string {
  const value = headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? ''
  return value.split(';')[0]!.trim().toLowerCase()
}

export function bodyKind(type: string): BodyKind {
  if (type.includes('json')) return 'json'
  if (type === 'image/svg+xml') return 'svg'
  if (type.startsWith('image/')) return 'image'
  if (type.includes('html')) return 'html'
  if (type.includes('xml')) return 'xml'
  return 'text'
}

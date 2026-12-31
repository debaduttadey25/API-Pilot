const EXTENSIONS: [RegExp, string][] = [
  [/json/, 'json'],
  [/html/, 'html'],
  [/svg/, 'svg'],
  [/xml/, 'xml'],
  [/csv/, 'csv'],
  [/pdf/, 'pdf'],
  [/png/, 'png'],
  [/jpe?g/, 'jpg'],
  [/gif/, 'gif'],
  [/webp/, 'webp'],
  [/zip/, 'zip'],
  [/^text\//, 'txt']
]

/** Both the header and the URL come from a server, so only a plain file name survives. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const clean = base
    .replace(/[<>:"|?*\u0000-\u001f]/g, '_')
    .replace(/^\.+|[. ]+$/g, '')
    .slice(0, 120)
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(clean) ? `_${clean}` : clean
}

export function suggestFileName(headers: [string, string][], url: string): string {
  const header = (name: string): string =>
    headers.find(([n]) => n.toLowerCase() === name)?.[1] ?? ''

  const disposition = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(header('content-disposition'))?.[1]
  let path = ''
  try {
    path = disposition ?? new URL(url).pathname
    path = decodeURIComponent(path)
  } catch {
    // A badly encoded name is still usable as it stands.
  }

  const name = safeFileName(path) || 'response'
  if (/\.[a-z0-9]{1,8}$/i.test(name)) return name
  const type = header('content-type').toLowerCase()
  const extension = EXTENSIONS.find(([pattern]) => pattern.test(type))?.[1] ?? 'bin'
  return `${name}.${extension}`
}

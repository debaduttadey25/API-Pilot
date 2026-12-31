const TOKEN = /"[^"\\]*(?:\\.[^"\\]*)*"|[{}[\],:]|[^\s{}[\],:"]+/g
/** Stops absurdly deep documents from producing gigabytes of indentation. */
const MAX_INDENT = 100

/**
 * Re-indents JSON without converting its values, so large integer IDs and number formats
 * survive exactly as the server sent them. Returns null if the text is not JSON.
 */
export function prettyJson(text: string): string | null {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  try {
    JSON.parse(source)
  } catch {
    return null
  }

  const tokens = source.match(TOKEN) ?? []
  const out: string[] = []
  let depth = 0
  const newline = (): string => `\n${'  '.repeat(Math.min(depth, MAX_INDENT))}`

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!
    if (token === '{' || token === '[') {
      const next = tokens[i + 1]
      if (next === '}' || next === ']') {
        out.push(token + next)
        i++
      } else {
        depth++
        out.push(token + newline())
      }
    } else if (token === '}' || token === ']') {
      depth--
      out.push(newline() + token)
    } else if (token === ',') {
      out.push(',' + newline())
    } else {
      out.push(token === ':' ? ': ' : token)
    }
  }
  return out.join('')
}

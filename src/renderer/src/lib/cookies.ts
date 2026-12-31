export interface Cookie {
  name: string
  value: string
  domain?: string
  path?: string
  expires?: string
  sameSite?: string
  httpOnly: boolean
  secure: boolean
}

/** Reads the Set-Cookie headers of a response. */
export function parseCookies(headers: [string, string][]): Cookie[] {
  return headers
    .filter(([name]) => name.toLowerCase() === 'set-cookie')
    .flatMap(([, header]) => {
      const [pair = '', ...attributes] = header.split(';')
      const at = pair.indexOf('=')
      if (at < 0) return []
      const cookie: Cookie = {
        name: pair.slice(0, at).trim(),
        value: pair.slice(at + 1).trim(),
        httpOnly: false,
        secure: false
      }
      let maxAge: string | undefined
      for (const attribute of attributes) {
        const [key = '', ...rest] = attribute.split('=')
        const value = rest.join('=').trim()
        switch (key.trim().toLowerCase()) {
          case 'domain':
            cookie.domain = value
            break
          case 'path':
            cookie.path = value
            break
          case 'expires':
            cookie.expires = value
            break
          case 'max-age':
            maxAge = value
            break
          case 'samesite':
            cookie.sameSite = value
            break
          case 'httponly':
            cookie.httpOnly = true
            break
          case 'secure':
            cookie.secure = true
            break
        }
      }
      // Max-Age takes priority over Expires.
      if (maxAge !== undefined) cookie.expires = `in ${maxAge} s`
      return [cookie]
    })
}

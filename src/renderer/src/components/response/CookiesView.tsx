import type { Cookie } from '@/lib/cookies'

export function CookiesView({ cookies }: { cookies: Cookie[] }) {
  if (cookies.length === 0) {
    return <p className="p-4 text-muted-foreground">This response set no cookies.</p>
  }
  return (
    <div className="h-full overflow-auto">
      <table aria-label="Response cookies" className="w-full text-left font-mono text-xs select-text">
        <thead className="text-muted-foreground">
          <tr className="border-b">
            {['Name', 'Value', 'Domain', 'Path', 'Expires', 'Flags'].map((heading) => (
              <th key={heading} className="px-3 py-1.5 font-semibold">{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cookies.map((c, i) => (
            <tr key={i} className="border-b align-top">
              <th scope="row" className="px-3 py-1.5 font-semibold break-all">{c.name}</th>
              <td className="max-w-80 px-3 py-1.5 break-all">{c.value}</td>
              <td className="px-3 py-1.5">{c.domain ?? '—'}</td>
              <td className="px-3 py-1.5">{c.path ?? '—'}</td>
              <td className="px-3 py-1.5">{c.expires ?? 'Session'}</td>
              <td className="px-3 py-1.5">
                {[c.httpOnly && 'HttpOnly', c.secure && 'Secure', c.sameSite && `SameSite=${c.sameSite}`]
                  .filter(Boolean)
                  .join(', ')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

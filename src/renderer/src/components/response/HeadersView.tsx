import { useState } from 'react'
import { Input } from '@/components/ui/input'

export function HeadersView({ headers }: { headers: [string, string][] }) {
  const [filter, setFilter] = useState('')
  const needle = filter.toLowerCase()
  const shown = headers.filter(([n, v]) => `${n}: ${v}`.toLowerCase().includes(needle))

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b p-2">
        <Input
          value={filter}
          aria-label="Filter headers"
          placeholder="Filter headers"
          className="h-7 max-w-xs text-xs"
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table aria-label="Response headers" className="w-full text-left font-mono text-xs select-text">
          <tbody>
            {shown.map(([name, value], i) => (
              <tr key={i} className="border-b align-top">
                <th scope="row" className="w-1/3 px-3 py-1.5 font-semibold break-all">{name}</th>
                <td className="px-3 py-1.5 break-all text-muted-foreground">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

import type { TestResult } from '@shared/response'
import { CircleCheck, CircleX } from 'lucide-react'

export function TestResults({ tests }: { tests: TestResult[] }) {
  return (
    <ul className="h-full space-y-1.5 overflow-auto p-3 select-text">
      {tests.map((test, i) => (
        <li key={i} className="flex gap-2 text-xs">
          {test.passed ? (
            <CircleCheck className="size-4 shrink-0 text-success" aria-label="Passed" />
          ) : (
            <CircleX className="size-4 shrink-0 text-destructive" aria-label="Failed" />
          )}
          <span>
            {test.name}
            {test.error && <span className="block text-muted-foreground">{test.error}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
